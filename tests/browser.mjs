import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {once} from 'node:events';
import {createInterface} from 'node:readline';
import {existsSync, mkdirSync,readdirSync} from 'node:fs';
import {resolve} from 'node:path';
import {chromium, firefox, webkit} from 'playwright';
import {Registry} from '../web/core.js';
import {catalog,entries,block} from '../web/catalog.js';
import {convert,fromText} from '../web/math/convert.js';

const python=process.env.PYTHON || (process.platform==='win32'?'.venv/Scripts/python.exe':'.venv/bin/python');
const engine=process.env.BROWSER||'chromium';
const family={chromium,firefox,webkit}[engine];
const folder=resolve('build','browser',engine);
mkdirSync(folder,{recursive:true});
let browser,page,server,base;
const executable=process.env.ARC_BIN;
const errors=[];
const simulatedMissing=new Set();
const pictures=[];
async function setup() {
  if(process.env.ARC_URL) base=process.env.ARC_URL;
  else {
    const packed=executable?.endsWith('.pyz');
    const command=executable&&!packed?resolve(executable):python;
    const args=executable?[...(packed?['-I','-S',resolve(executable)]:[]),'--no-browser','--port','0']:
      ['-X','utf8','tests/serve.py'];
    server=spawn(command,args,{windowsHide:true,stdio:['pipe','pipe','inherit']});
    const lines=createInterface({input:server.stdout});
    [base]=await Promise.race([once(lines,'line'),once(server,'exit').then(()=>{throw Error('Test server failed');})]);
    if(executable) base=base.split('  ')[1];
    assert.match(base,/^http:\/\/127\.0\.0\.1:\d+\/$/);
  }
  // Chromium headless normally hides OS scrollbars by itself. Keep them
  // enabled so this test also checks the application's suppression rules.
  const options={headless:true,ignoreDefaultArgs:['--hide-scrollbars']};
  if(process.env.BROWSER_PATH) options.executablePath=process.env.BROWSER_PATH;
  else if(!existsSync(family.executablePath()) && process.platform==='win32') {
    const root=resolve(process.env.LOCALAPPDATA,'ms-playwright');
    const installs=existsSync(root)?readdirSync(root).filter(dir=>dir.startsWith(engine+'-')).sort().reverse():[];
    for(const dir of installs) {
      const local=resolve(root,dir,{firefox:'firefox/firefox.exe',webkit:'Playwright.exe',chromium:'chrome-win64/chrome.exe'}[engine]);
      if(existsSync(local)) {options.executablePath=local;break;}
    }
  }
  browser=await family.launch(options);
  page=await browser.newPage({viewport:{width:1280,height:900},deviceScaleFactor:1});
  page.setDefaultTimeout(5000);
  watch(page);
  await goto();
  const logo=await page.request.get(base+'arc.svg');
  assert(logo.ok() && (await logo.text()).includes('<svg'));
}
function watch(p) {
  p.on('pageerror',e=>{console.error(e);errors.push(String(e));});
  p.on('requestfailed',req=>{
    if(simulatedMissing.has(req.url())) return;
    const reason=req.failure()?.errorText;
    // Firefox may cancel its independent favicon request on rapid reload.
    if(req.url()===base+'arc.svg' && reason==='NS_BINDING_ABORTED') return;
    if(!req.url().endsWith('/drop') && reason!=='net::ERR_ABORTED') errors.push(req.url()+' '+reason);
  });
  p.on('request',req=>{if(!req.url().startsWith(base))errors.push('unexpected network: '+req.url());});
}
async function goto(query='') {
  await page.goto(base+query,{waitUntil:'load'});
  await page.locator('.tile.cas').waitFor();
}
const display=()=>page.locator('#display');
const source=()=>page.locator('.editor').getAttribute('data-source');
const result=()=>page.locator('.history-answer').last().getAttribute('data-value');
const press=async(...keys)=>{for(const key of keys) await page.keyboard.press(key);};
const type=text=>page.keyboard.type(text);
const pad=async(...keys)=>{
  for(const key of keys) {
    const b=page.locator('#pad [data-key="'+key+'"]').last();
    await b.click();
  }
};
async function shot(name,selector='#display') {
  const path=resolve(folder,name+'.png');
  const settings={path,animations:'disabled'};
  if (selector) await page.locator(selector).screenshot(settings);
  else await page.screenshot(settings);
  pictures.push(name);
}
async function submit(action=()=>press('Enter'),ok=true) {
  const response=page.waitForResponse(r=>r.url().endsWith('/api/run'),{timeout:25000});
  await action();
  const data=await (await response).json();
  await page.locator('.running').waitFor({state:'hidden'});
  if(ok) assert(data.ok, JSON.stringify(data));
  else assert(!data.ok);
  return data;
}
async function caretVisible() {
  const dims=await page.evaluate(()=>{
    const rect=selector=>document.querySelector(selector).getBoundingClientRect().toJSON();
    return {field:rect('.editor'),caret:rect('.editor .caret'),display:rect('#display')};
  });
  const {caret:c}=dims;
  for(const r of [dims.field,dims.display]) {
    assert(c.top>=r.top-1&&c.bottom<=r.bottom+1&&c.left>=r.left-1&&c.right<=r.right+1,JSON.stringify(dims));
  }
}
async function noOverflow() {
  const report=await page.evaluate(()=> {
    const outer=document.querySelector('#display').getBoundingClientRect();
    return [...document.querySelectorAll('#status,#content,#softkeys:not([hidden]),.soft,.indicator,.guide-info,.slot-label,.editor,.tile')].filter(item=>{
      const r=item.getBoundingClientRect();
      return r.left<outer.left-1 || r.right>outer.right+1 || r.top<outer.top-1 || r.bottom>outer.bottom+1 ||
        (item.classList.contains('soft')&& item.scrollWidth>item.clientWidth+1);
    }).map(e=>[e.className,e.textContent]);
  });
  assert.deepEqual(report,[]);
}
async function homeAndCas() {
  await page.setViewportSize({width:1280,height:900});
  await goto();
  assert.equal(await page.title(),'弧光 CAS 计算');
  await page.click('.help-link');
  await page.getByText('关于弧光 CAS 计算').click();
  await page.getByText('JREion & 青尘工作室联合开发').waitFor();
  assert.match(await page.locator('.message').innerText(),/v0\.0\.7/);
  await press('Escape','Escape');
  assert.equal(await page.locator('.tile').count(),4);
  assert.equal(await page.locator('.fn-grid .key').count(),6);
  const rect=await display().boundingBox();
  assert(Math.abs(rect.width/rect.height-4/3)<.01);
  const chassis=await page.locator('#device').boundingBox();
  assert(chassis.height<=900 && chassis.width<chassis.height);
  await shot('home',null);
  await shot('device','#device');
  await pad('exec');
  await shot('cas');
  await pad('tpl:frac','txt:1','down','txt:3');
  assert.equal(await source(),'((1)/(3))');
  await submit(()=>pad('exec'));
  assert.match(await result(),/^0\.3333/);
  await pad('toggle');
  assert.match(await result(),/^0\.3333/);
  await pad('txt:*','txt:3');
  await submit(()=>pad('f6'));
  assert.equal(await result(),'1');
  await pad('toggle','f1','txt:3','txt:5','f3');
  await shot('guide');
  await pad('f6');
  await shot('integral');
  await submit(()=>pad('exec'));
  assert.equal(await result(),'2');
  await shot('integral-result');
  await pad('f5','f3');
  assert.equal(await source(),'integrate(sin(x),x,0,pi)');
  await pad('clear','txt:5','shift','txt:4');
  await page.waitForFunction(()=>document.querySelector('.memory-lit'));
  await pad('clear','shift','txt:6','txt:+','txt:2');
  await submit(()=>pad('exec'));
  assert.equal(await result(),'7');
  await pad('f1','txt:2','txt:5','f3','f6');
  await submit(()=>pad('exec'));
  assert.match(await result(),/^y\(x\) = /);
  await shot('ode-result');
  await pad('f1','txt:2','txt:1','f3','f6');
  await submit(()=>pad('exec'));
  assert.equal(await result(),'{2, 3}');
  await pad('f1','txt:3','txt:1','txt:x','tpl:square','f1');
  await submit(()=>pad('f1'));
  assert.equal(await result(),'2*x');
  await pad('txt:1','txt:/','txt:0');
  await submit(()=>pad('exec'),false);
  assert.match(await page.locator('#toast').innerText(),/除数/);
  assert.equal(await source(),'((1)/(0))');
  await pad('clear');
  await pad('txt:x','tpl:square','txt:+','txt:1','f3','txt:6','txt:1');
  assert.match(await source(),/^f\(x\):=/);
  await submit(()=>pad('exec'));
  await pad('f3','txt:2','txt:3');
  await submit(()=>pad('exec'));
  assert.equal(await result(),'10');
  await type("f'(3)");
  await submit();
  assert.equal(await result(),'6');
  await pad('menu','txt:2','vars','txt:2','txt:x');
  const curve=await submit(()=>pad('f1'));
  assert.equal(curve.curves[0].ys[0],37);
  console.log('PASS home, panel-only CAS, precision, history, memory, guide, ODE, errors');
}
async function editor() {
  await goto();await pad('txt:1');
  await pad('shift','tpl:square','tpl:frac','f2','txt:4','tpl:sin','txt:x','right','right','txt:x',
    'right','txt:1','up','txt:2','right','down','f2','txt:6','txt:x','tpl:power');
  assert.equal(await source(),'sqrt(((integrate(sin(x),x,1,2))/(limit(((x)^(□)),□,□))))');
  await caretVisible();
  await shot('nested');
  await pad('txt:2','right','right','txt:x','right','txt:1');
  await caretVisible();
  const expr=await source();
  assert.equal(expr,'sqrt(((integrate(sin(x),x,1,2))/(limit(((x)^(2)),x,1))))');
  await page.locator('.editor .sequence[aria-label="下限"]').click();
  assert.equal(await page.locator('.editor').getAttribute('data-slot'),'下限');
  await page.locator('.editor .sequence[aria-label="下限"]').dblclick();
  await pad('txt:0');
  assert.match(await source(),/x,0,2/);
  await press('Control+z');assert.equal(await source(),expr);
  await press('Control+y');assert.match(await source(),/x,0,2/);
  await submit();
  assert.match(await result(),/sqrt/);
  await type('diff(sin(x)^2+cos(x)^2,x)');await submit();
  assert.equal(await result(),'0');
  await type('solve(x^2-9=0,x)');await submit();
  assert.equal(await result(),'{-3, 3}');
  await type('det([1,2;3,4])');await shot('matrix');await submit();
  assert.equal(await result(),'-2');
  await pad('shift','txt:3','f1','txt:1','right','txt:2','right','txt:3','right','txt:4');
  assert.equal(await source(),'[1,2;3,4]');
  await pad('f2','txt:1');assert.equal(await source(),'[1,2;3,4;□,□]');
  await pad('f2','txt:3');assert.equal(await source(),'[1,2;3,4]');
  await pad('clear');
  await type('x+123');await press('Shift+ArrowLeft','Shift+ArrowLeft','Shift+ArrowLeft');
  await pad('shift','tpl:square');
  assert.equal(await source(),'x+sqrt(123)');
  await pad('clear','tpl:frac','txt:2','exec');
  assert.match(await page.locator('#toast').innerText(),/分母/);
  await pad('clear');
  await type('1234567890+'.repeat(8)+'1');
  await caretVisible();
  await press('Home');
  await caretVisible();
  await press('End');
  await caretVisible();
  await pad('clear');
  await press('F2','1','2','ArrowDown','F2','1','3','ArrowDown','F2','1','4','ArrowDown','5');
  await caretVisible();
  await shot('nested-fractions');
  await pad('clear','menu');
  console.log('PASS structured editing, touch targets, selection, undo, matrices and scrolling');
}
async function appLayout() {
  await page.setViewportSize({width:420,height:840});
  await goto();
  const cmd=async(...commands)=>{
    for(const code of commands) await page.click('#app-keys [data-command="'+code+'"]');
  };
  const tab=id=>page.click('.app-tab[data-tab='+id+']');
  const template=id=>page.click('.app-template[data-template='+id+']');
  const layout=()=>page.locator('#device').getAttribute('data-layout');
  await pad('txt:4','txt:8','txt:4');
  assert.equal(await layout(),'app');
  await cmd('menu');
  await page.click('.tile.cas');
  await cmd('txt:2','txt:+','txt:3');
  await submit(()=>cmd('exec'));
  assert.equal(await result(),'5');
  await cmd('up','exec');
  assert.equal(await source(),'5');
  await cmd('clear');
  await tab('templates');
  assert.equal(await page.locator('.app-template').count(),24);
  await template('definite');
  await cmd('txt:x','right','txt:x','right','txt:0','right','txt:4');
  assert.equal(await source(),'integrate(x,x,0,4)');
  await shot('app-natural',null);
  await submit(()=>cmd('exec'));
  assert.equal(await result(),'8');
  await tab('templates');
  await template('matrix');
  await cmd('exec');
  await tab('templates');
  assert.equal(await page.locator('.app-template').count(),28);
  await template('addRow');
  assert.equal(await source(),'[□,□;□,□;□,□]');
  await template('removeRow');
  await tab('basic');
  await cmd('clear');
  await tab('templates');
  const ids=await page.locator('.app-template').evaluateAll(keys=>keys.map(k=>k.dataset.template));
  for(const id of ids) {
    await tab('templates');
    await template(id);
    if(['matrix','vector'].includes(id)) await cmd('exec');
    assert((await source()).length>0,id);
    await cmd('clear');
  }
  await page.click('[data-fn=F1]');
  await page.click('[data-item="2"]');
  await page.click('[data-item="4"]');
  await tab('templates');
  await template('sqrt');
  await cmd('txt:9');
  assert.equal(await source(),'sqrt(9)');
  await press('F9','1');
  assert.equal(await source(),'');
  await tab('letters');
  await cmd('case','txt:A','txt:b','txt:c');
  assert.equal(await source(),'Abc');
  await tab('tools');
  await cmd('undo','redo','selectAll','copy');
  await tab('basic');
  await cmd('clear');
  await tab('tools');
  await cmd('paste');
  assert.equal(await source(),'Abc');
  await cmd('settings');
  await page.click('[data-setting=mode]');
  await page.getByText('单行输入',{exact:true}).click();
  await press('F9','1');
  await tab('basic');
  await cmd('clear');
  await tab('templates');
  await template('diff');
  await cmd('txt:x');
  await tab('tools');
  await cmd('next');
  await tab('basic');
  await cmd('txt:x');
  assert.equal(await source(),'diff(x,x)');
  await submit(()=>cmd('exec'));
  assert.equal(await result(),'1');
  await tab('letters');
  await cmd('case','txt:A','txt:b','txt:c');
  await tab('tools');
  await cmd('settings');
  await page.click('[data-setting=mode]');
  await page.getByText('自然书写',{exact:true}).click();
  await page.click('[data-setting=layout]');
  await page.getByText('分离',{exact:true}).click();
  assert.equal(await layout(),'split');
  await page.click('.expand');
  await page.click('.expand');
  assert.equal(await layout(),'split');
  assert.equal(await page.locator('#app-keyboard').count(),0);
  await pad('menu','txt:4','txt:8','txt:3');
  assert.equal(await layout(),'screen');
  await press('F9','1');
  await page.click('.inline-keyboard');
  await page.click('.expand');
  assert.equal(await layout(),'app');
  assert.equal(await page.locator('.mini-pad').count(),0);
  assert.equal(await source(),'Abc');
  await page.setViewportSize({width:1220,height:780});
  await page.waitForSelector('[data-wide-keys]');
  await tab('basic');
  await cmd('clear');
  await press('F9','2');
  await cmd('txt:x','tpl:square');
  await submit(()=>cmd('exec'));
  const canvas=page.locator('.plot');
  const before=await canvas.boundingBox();
  await page.click('.app-fold');
  await page.waitForFunction(()=>document.querySelector('.plot').height===Math.round(document.querySelector('.plot').getBoundingClientRect().height));
  assert((await canvas.boundingBox()).height>before.height);
  await page.click('.app-fold');
  await cmd('right','exit');
  await noOverflow();
  console.log('PASS app keypad, templates, matrix, letters, history, layout isolation and canvas');
}
async function settings() {
  await goto();await pad('txt:4','txt:1','txt:2','txt:2','txt:2','txt:3','txt:2');
  assert.match(await display().innerText(),/单行输入/);
  assert.match(await display().innerText(),/专业/);
  await pad('txt:8','txt:2');
  assert.equal(await page.locator('#device').getAttribute('data-layout'),'split');
  await shot('split',null);
  await pad('menu','txt:1');
  await type('sin(30)');await submit();
  assert.equal(await result(),'1/2');
  await pad('f1','txt:3','txt:1');
  assert.equal(await source(),'diff(□,□)');
  await type('x^3');await press('Tab');await type('x');await submit();
  assert.equal(await result(),'3*x^2');
  await type('det([1,2;3,4])');await submit();assert.equal(await result(),'-2');
  await shot('linear');
  await pad('menu','txt:4','txt:4','txt:2','menu','txt:1');
  await type('sqrt(-1)');await submit();assert.equal(await result(),'I');
  await pad('shift','clear','f1');
  await page.waitForSelector('.tiles');
  await pad('txt:1');await type('Ans');await submit(undefined,false);
  assert.match(await page.locator('#toast').innerText(),/上一次/);
  console.log('PASS professional and linear modes, split layout, degree/complex settings, session reset');
}
async function graph() {
  await goto();await pad('txt:2');
  await pad('tpl:sin','txt:x','right','f2','tpl:cos','txt:x','right');
  const data=await submit(()=>pad('f1'));
  assert.equal(data.curves.length,2);
  assert(Math.abs(data.curves[0].ys[0]-Math.sin(-6))<1e-12);
  await shot('curves');
  const roots=await submit(()=>pad('f6','txt:1'));
  assert(roots.points.some(p=>Math.abs(p.x-Math.PI/2)<1e-12));
  await shot('zeros');
  await pad('f1','f4');
  await pad('f4','right','right','up');
  await pad('toggle');
  await page.waitForTimeout(400);
  const label=await page.locator('.trace-label').textContent();
  assert.match(label,/Y1/);
  const coordinates=label.match(/x [=≈] (.+?) +y [=≈] (.+)/);
  assert(Math.abs(Math.sin(+coordinates[1])-(+coordinates[2]))<1e-5);
  await shot('trace');
  await submit(()=>pad('f2'));
  await pad('f6');
  await page.locator('.list-body').waitFor();
  await pad('f1');
  await pad('f4','f5','txt:3');await press('Control+a','-','2');
  await submit(()=>pad('f1'));
  await pad('f1','f3','clear');
  await type('1/x');await submit();
  await shot('pole');
  await pad('exit','clear');await type('z+x');
  await submit(undefined,false);
  assert.match(await page.locator('#toast').innerText(),/赋值/);
  console.log('PASS graph sampling, trace, zoom, limits, invalid curves');
}
async function optionalPages() {
  const url=new URL('statistics/index.js',base).href;
  simulatedMissing.add(url);
  await page.route(url,route=>route.fulfill({status:404,body:''}));
  try {
    await goto();
    assert.deepEqual(await page.locator('.tile-name').allTextContents(),['CAS 计算','图形','设置']);
    assert.equal(await page.locator('.settings .shortcut').textContent(),'3');
    await press('F3');
    await page.locator('.settings-list').waitFor();
    await press('F9','3');
    await page.locator('.settings-list').waitFor();
    await press('F9','2');
    await page.locator('.plot-editor').waitFor();
    await press('F9','1','2','+','5');
    await submit();assert.equal(await result(),'7');
  } finally {await page.unroute(url);simulatedMissing.delete(url);}
  // Exercise a future installation with more than one extension. The test
  // module is supplied by this page route, never added to a distribution.
  await page.route(url,route=>route.fulfill({contentType:'text/javascript',body:`
    export default {id:'extra-pages',api:1,setup(r){
      for(const name of ['a','b','c']){
        r.add('home-entry',name,[name,name.toUpperCase(),'可选页面']);
        r.add('page',name,()=>({id:name,render:()=>({title:name,body:document.createElement('div')})}));
      }
    }};`}));
  try {
    await goto('?display=240x180');
    assert.equal(await page.locator('.tile').last().getAttribute('data-page'),'settings');
    assert.equal(await page.locator('.settings .shortcut').textContent(),'6');
    await press('ArrowDown','ArrowRight');
    assert.equal(await page.locator('.tile.current').getAttribute('data-page'),'settings');
    const bounds=await page.locator('.tiles').boundingBox();
    const current=await page.locator('.tile.current').boundingBox();
    assert(current.y>=bounds.y-1 && current.y+current.height<=bounds.y+bounds.height+1);
    await press('Enter');await page.locator('.settings-list').waitFor();
    await press('F9','5');assert.equal(await page.locator('#device').getAttribute('data-page'),'c');
    await press('F9','F6');await page.locator('.settings-list').waitFor();
    await press('F9');await page.click('.tile.settings');await page.locator('.settings-list').waitFor();
  } finally {await page.unroute(url);}
  console.log('PASS optional plugin unavailable, settings re-numbered, core routes and CAS usable');
}
async function statistics() {
  await goto();
  assert.deepEqual(await page.locator('.tile').evaluateAll(tiles=>tiles.map(t=>[t.dataset.page,t.querySelector('.shortcut').textContent])),
    [['cas','1'],['graph','2'],['statistics','3'],['settings','4']]);
  await press('F4');
  await page.locator('.settings-list').waitFor();
  await pad('menu','f3');
  await page.locator('.stat-page').waitFor();
  await press('F9');
  await page.click('.expand');
  await page.click('.app-key[data-command="txt:4"]');
  await page.locator('.settings-list').waitFor();
  await press('F9');
  await page.click('.app-key[data-command="txt:3"]');
  await page.locator('.stat-page').waitFor();
  await page.click('.expand');
  await press('F9');
  const selected=()=>page.locator('.stat-cell.current').getAttribute('data-cell');
  const cell=id=>page.locator('[data-cell="'+id+'"]');
  const value=id=>page.locator('[data-metric="'+id+'"]').getAttribute('data-value');
  const paste=async text=>page.evaluate(text=>{
    const event=new Event('paste',{bubbles:true,cancelable:true});
    Object.defineProperty(event,'clipboardData',{value:{getData:()=>text}});
    document.dispatchEvent(event);
  },text);
  const waitValue=(id,text)=>page.waitForFunction(([id,text])=>
    document.querySelector('[data-cell="'+id+'"]')?.textContent===text,[id,text],{timeout:25000});
  await press('3');
  assert.equal(await selected(),'X1');
  await pad('txt:1','exec','txt:2','exec','txt:3','exec','txt:4','exec');
  assert.equal(await selected(),'X5');
  await press('Home','ArrowRight');
  await type('2*x1+1');await press('Enter','ArrowUp');
  await waitValue('Y1','3');
  await press('F3','4','Enter');
  await waitValue('Y4','9');
  await shot('stat-sheet');
  await press('F2','1');
  await page.locator('.stat-report').waitFor({timeout:25000});
  assert.equal(await value('a'),'1');assert.equal(await value('b'),'2');
  assert.equal(await value('r2'),'1');
  await shot('stat-fit');
  await press('F6','ArrowRight');
  assert.match(await page.locator('.stat-readout').innerText(),/2\/4.*2, 5/);
  await shot('stat-fit-chart');await press('Escape');
  await press('Escape','F1','3');
  assert.equal(await value('products'),'70');assert.equal(await value('r'),'1');
  await press('F6','ArrowLeft');
  assert.match(await page.locator('.stat-readout').innerText(),/4\/4.*4, 9/);
  await press('Escape');
  assert.equal(await value('X.mean'),'5/2');
  await press('F3');assert.equal(await value('X.mean'),'2.5');
  await press('F3','Escape');
  await cell('Y1').click();
  assert.equal((await source()).toLowerCase(),'2*x1+1');
  await press('F4','Backspace','3','Escape');
  assert.equal((await source()).toLowerCase(),'2*x1+1');
  await press('ArrowLeft','5','Enter');
  await waitValue('Y1','11');
  await press('Control+z');
  await waitValue('Y1','3');
  await press('Home','ArrowLeft');
  await paste('1\t2\t2\r\n2\t4\t1\r\n3\t6\t2\r\n4\t8\t1\r\n');
  await waitValue('F1','2');
  await shot('stat-weighted');
  await press('F1','1');
  assert.equal(await value('n'),'6');
  assert.equal(await value('X.mean'),'7/3');
  await shot('stat-results');
  await press('F6','ArrowRight','ArrowRight');
  assert.match(await page.locator('.stat-readout').innerText(),/中位数.*2.5/);
  await shot('stat-box');await press('Escape');
  await press('ArrowDown','Enter');
  assert.equal(await page.locator('.result-detail .math-output').getAttribute('data-value'),'7/3');
  await press('F3');assert.equal(await page.locator('.result-detail .math-output').getAttribute('data-value'),'2.33333333333');
  await press('F3','F1');
  assert.equal(await source(),'((7)/(3))');
  await submit();assert.equal(await result(),'2.33333333333');
  await press('F9','3');
  await cell('X2').click();
  await press('Delete','F1','3');
  await page.locator('#toast.warn').waitFor({timeout:25000});
  assert.match(await page.locator('#toast').innerText(),/X2.*为空/);
  assert.equal(await selected(),'X2');
  await press('2','Enter','F3','1');
  await page.locator('.stat-page:not(.weighted)').waitFor();
  assert.equal(await selected(),'X3');
  await press('F4','Backspace');await type('sqrt(9)');await press('Enter');
  await waitValue('X3','3');
  await press('F3','6');
  await waitValue('X1','4');await waitValue('Y1','8');
  await press('F3','1');await waitValue('F1','1');
  await press('Home','ArrowLeft','F10');
  await type('1/0');await press('Enter');await waitValue('X1','错误');
  await press('ArrowUp','F10','F5');
  await page.locator('.template-key').first().click();
  assert((await source()).includes('□'));
  await press('Escape','F9','1');
  await type('phys(G)*1e11');await submit();
  assert.equal(await page.locator('.answer-note').count(),0);
  for(const size of ['240x180','320x240','240x320','640x480']) {
    await goto('?display='+size);
    await shot('stat-home-'+size);
    await page.click('.tile.statistics');
    await paste(Array.from({length:24},(_,i)=>(i+1)+'\tsqrt('+((i+1)**2)+')\t2').join('\n'));
    await waitValue('Y2','2');
    await press('End','ArrowRight');
    await shot('stat-sheet-'+size);
    const bounds=await page.locator('.stat-cell.current').boundingBox();
    const grid=await page.locator('.stat-grid').boundingBox();
    assert(grid.height>=bounds.height*1.95 && bounds.y>=grid.y-1 && bounds.y+bounds.height<=grid.y+grid.height+1);
    assert.equal(await page.locator('.scroll-rail:visible').count(),1);
    await page.click('[data-fn=F1]');
    await page.locator('.list-item').nth(2).click();
    assert.equal(await value('r'),'1');
    await shot('stat-results-'+size);
  }
  await goto('?layout=app');
  await press('1');await type('12+');await press('F9','3','2','Enter');
  await press('F1','1');
  await page.locator('.stat-report').waitFor();
  await press('F5','Control+z');
  assert.equal(await source(),'12+');
  await press('F9','3');
  for(const [width,height] of [[240,320],[320,240],[568,320],[390,844],[844,390]]) {
    await page.setViewportSize({width,height});
    await page.waitForTimeout(80);
    const dims=await page.evaluate(()=>{
      const height=s=>Math.round(document.querySelector(s).getBoundingClientRect().height);
      return ['#display','.stat-head','.stat-grid','.stat-cell.current','.input-panel'].map(height);
    });
    await shot('stat-app-'+width+'x'+height,null);
    assert(dims[2]>=dims[3]-1,JSON.stringify({width,height,dims}));
  }
  await page.setViewportSize({width:1280,height:900});
  console.log('PASS table entry, formulas, references, fill, undo, regression, precision, validation, sorting and small screens');
}
async function assumptions() {
  await goto();
  await press('1');
  for(const [input,expected] of [['a:=x^2','x^2'],['diff(a,x)','2*x'],['assume(x,positive)','x'],
    ['diff(a,x)','2*x'],['a-x^2','0'],['clear(x)','x'],['diff(a,x)','2*x']]) {
    await type(input);
    await submit();
    assert.equal(await result(),expected,input);
  }
  await shot('assumptions');
  console.log('PASS assumptions preserve saved x through seven natural-input calculations');
}
async function science() {
  await goto();
  await pad('txt:1','txt:x','txt:+','txt:2','txt:)','tpl:square');
  assert.equal(await source(),'(((x+2))^(2))');
  await pad('delete');assert.equal(await source(),'(((x+2))^(2))');
  await pad('delete');assert.equal(await source(),'(((x+2))^(□))');
  await pad('delete');assert.equal(await source(),'(x+2)');
  await pad('delete','left','left','left','delete');assert.equal(await source(),'x+2');
  await pad('clear','txt:9','txt:/','txt:2');
  await submit(()=>pad('exec'));
  assert.equal(await result(),'4.5');
  await pad('toggle');assert.equal(await result(),'4.5');
  await pad('toggle','f5','exec');
  assert.equal(await page.locator('.result-detail .math-output').getAttribute('data-value'),'4.5');
  await press('Escape','Escape');
  await type('Ans*2');await submit();assert.equal(await result(),'9');
  await type('18/4');await submit();assert.equal(await result(),'9/2');
  const open=async()=>{
    await press('F3');
    const menu=await page.locator('.item-name').allTextContents();
    assert(!menu.includes('上次结果'));
    assert.equal(menu[menu.indexOf('常量、符号和不等式')+1],'科学常数');
    await page.getByText('科学常数',{exact:true}).click();
  };
  await open();
  await shot('constants');
  await pad('txt:1','txt:3','alpha','tpl:ln');
  assert.equal(await source(),'phys(c)*c');
  assert.equal(await page.locator('.editor .scientific-atom').count(),1);
  await shot('constant-variable');
  await submit();assert.equal(await result(),'299792458*c');
  await type('c');await submit();assert.equal(await result(),'c');
  await open();await pad('txt:3','txt:x');
  assert.equal(await source(),'phys(lambdaCn)');
  await pad('clear');await open();await pad('txt:3','alpha','tpl:frac');
  assert.equal(await source(),'phys(mtau)');
  await pad('clear');await open();await press('3','0');
  assert.equal(await source(),'phys(lambdaCp)');
  await pad('clear');await open();await press('ArrowDown','ArrowRight','ArrowDown','Escape');
  assert.equal(await page.locator('.categories .current .shortcut-id').innerText(),'2');
  await press('Enter','Enter');
  assert.equal(await source(),'phys(muB)');
  await press('F10','F9','4','1','2','F9','1');
  await open();await press('1','3','c');
  assert.equal(await source(),'phys(c)*c');
  await submit();assert.equal(await result(),'299792458*c');
  await press('F9','4');
  assert(!await page.locator('[data-setting=capacity]').count());
  for(const size of ['320x240','240x180','240x320','640x480']) {
    await goto('?display='+size);
    await press('1');await open();
    for(const [i,n] of [9,7,17,9,4].entries()) {
      await page.locator('.categories button').nth(i).click();
      await page.waitForTimeout(75);
      assert.equal(await page.locator('.constants button').count(),n);
      const overflowing=await page.locator('.constant-list').evaluateAll(cols=>cols.filter(c=>c.scrollHeight>c.clientHeight+1).length);
      assert.equal(await page.locator('.scroll-rail:visible').count(),overflowing);
      if(i===2) {
        await press('ArrowUp');
        await shot('constants-'+size);
        const b=await page.locator('.constants .current').boundingBox();
        const list=await page.locator('.constants').boundingBox();
        assert(b.y>=list.y-1 && b.y+b.height<=list.y+list.height+1);
      }
    }
  }
  console.log('PASS auto approximation, DEL, smart grouping, scientific constants and scrollbars');
}
async function limits() {
  await goto();
  await press('1');
  for(let i=0;i<102;i++) {await type(String(i));await submit();}
  await press('F5');
  assert.equal(await page.locator('.list-item').count(),100);
  assert.equal(await page.locator('.item-name').last().innerText(),'2');
  await press('F9','2');
  for(let i=0;i<12;i++) {
    await press('F10');await type('x+'+i);await submit();await press('F1');
  }
  await page.click('.graph-archive');
  assert.equal(await page.locator('.list-item').count(),10);
  assert.equal(await page.locator('.item-name').last().innerText(),'x+2');
  await submit(()=>page.locator('.list-item').last().click());
  assert.match(await page.locator('.plot-legend').innerText(),/x\+2/);
  await page.reload();await page.locator('.tile.graph').waitFor();await press('2');await page.click('.graph-archive');
  assert.match(await page.locator('.message').innerText(),/10/);
  console.log('PASS desktop history retention, restoration and session cleanup');
}
async function resultMode() {
  await goto();
  await press('1');
  const chip=page.locator('#status .mode-status:not(.angle)');
  const listHint=()=>page.locator('.list-item.current .item-hint').innerText();
  const detail=()=>page.locator('.result-detail .math-output').getAttribute('data-value');
  const calls=[];
  const count=req=>{if(req.url().endsWith('/api/run'))calls.push(req.postDataJSON().op);};
  page.on('request',count);
  await type('2/6');await submit();
  await type('sqrt(8)/2');await submit();
  const original=await page.locator('.history-source').allTextContents();
  await type('1/7+sqrt(5)');
  const draft=await source();
  await press('ArrowLeft');
  const slot=await page.locator('.editor').getAttribute('data-slot');
  await chip.click();
  assert.match(await result(),/^1\.414/);
  assert.deepEqual(await page.locator('.history-source').allTextContents(),original);
  assert.equal(await source(),draft);
  assert.equal(await page.locator('.editor').getAttribute('data-slot'),slot);
  await press('F5');
  assert.match(await listHint(),/^≈ 1\.414/);
  await press('ArrowDown');
  assert.match(await listHint(),/^≈ 0\.333/);
  const line=await page.locator('.current .item-name').innerText();
  await pad('toggle');
  assert.equal(await listHint(),'= 1/3');
  assert.equal(await page.locator('.current .item-name').innerText(),line);
  await press('F5');
  assert.match(await listHint(),/^≈ 0\.333/);
  await shot('history-mode');
  await press('Enter');
  assert.match(await detail(),/^0\.333/);
  const formula=await page.locator('.result-detail .formula').innerHTML();
  await chip.click();
  assert.equal(await detail(),'1/3');
  await press('F3');
  assert.equal(await chip.innerText(),'近似');
  assert.equal(await page.locator('.result-detail .formula').innerHTML(),formula);
  await shot('detail-decimal');
  await pad('toggle');
  assert.equal(await detail(),'1/3');
  await press('Escape','Escape');
  assert.equal(await source(),draft);
  assert.equal(await result(),'sqrt(2)');
  assert.deepEqual(calls,['calculate','calculate']);
  await press('F10');
  await type('Ans^2');await submit();
  assert.equal(await result(),'2');
  await type('2/14');await submit(()=>press('Control+Enter'));
  assert.match(await result(),/^0\.1428/);
  await chip.click();assert.equal(await result(),'1/7');
  await press('F5','Enter');await pad('toggle');
  assert.match(await detail(),/^0\.1428/);
  await press('Escape','Escape');
  await type('a:=1/3');await submit();
  await press('F3');
  assert.match(await page.locator('[data-item="1"] .item-value').innerText(),/^0\.333/);
  await chip.click();
  assert.equal(await page.locator('[data-item="1"] .item-value').innerText(),'1/3');
  await press('Escape','F9','4','1','2','F9','1');
  await type('sqrt(2)+1/3');await submit();
  await press('F5','Enter');
  await chip.click();await press('F1');
  assert.equal(await source(),'sqrt(2)+1/3');
  await press('F9','2');
  await type('sin(x)+1/3');
  await chip.click();
  assert.equal(await source(),'sin(x)+1/3');
  page.off('request',count);
  console.log('PASS result-only global toggle, original input, history, detail, memory of Ans and linear reuse');
}

async function intersections() {
  await goto();
  const chip=page.locator('#status .mode-status:not(.angle)');
  const xy=()=>page.locator('.analysis-point > span').evaluateAll(nodes=>nodes.map(n=>n.dataset.value));
  async function draw(a,b) {
    await press('2');await type(a);await press('F2');await type(b);await submit();
  }
  const intersection=()=>submit(()=>press('F6','3','1'));
  await draw('X+2','sin(X)');
  const legend=await page.locator('.plot-legend').innerText();
  const res=await intersection();
  assert.equal(res.points.length,1);
  const [x,y]=(await xy()).map(Number);
  assert(Math.abs(x+2-y)<1e-10 && Math.abs(Math.sin(x)-y)<1e-10);
  assert.match(await page.locator('.analysis-point').innerText(),/≈/);
  assert.doesNotMatch(await display().innerText(),/ConditionSet|未列举/i);
  await shot('intersection-numeric');
  await chip.click();
  assert.deepEqual((await xy()).map(Number),[x,y]);
  await press('F1');
  assert.match(await page.locator('.trace-label').innerText(),/≈ -2\.55419/);
  assert.equal(await page.locator('.plot-legend').innerText(),legend);
  await shot('intersection-marker');
  await goto();await draw('x/2','sin(x)');
  assert.equal((await intersection()).points.length,3);
  await press('F4');assert.deepEqual(await xy(),['0','0']);
  await press('F4');assert(+((await xy())[0])>1.89);
  await press('F3');assert.deepEqual(await xy(),['0','0']);
  await goto();await draw('ln(x)','x-1');
  const tangent=await intersection();
  assert.equal(tangent.points.length,1);
  assert.deepEqual(await xy(),['1','0']);
  await goto();await draw('x^2','2');
  await intersection();
  assert.deepEqual(await xy(),['-sqrt(2)','2']);
  await press('F4');assert.equal((await xy())[0],'sqrt(2)');
  await press('F6');assert.match((await xy())[0],/^1\.4142/);
  await shot('intersection-decimal');
  await pad('toggle');
  assert.equal((await xy())[0],'sqrt(2)');
  await shot('intersection-exact');
  await press('F1');
  assert.match(await page.locator('.trace-label').innerText(),/sqrt\(2\)/);
  await chip.click();
  assert.match(await page.locator('.trace-label').innerText(),/1\.4142/);
  await goto();await press('2');await type('1/7');await submit();
  const input=await page.locator('.plot-legend').innerText();
  await submit(()=>press('F6','4'));
  const integral=()=>page.locator('.analysis-result .math-output').getAttribute('data-value');
  assert.equal(await integral(),'12/7');
  await chip.click();assert.match(await integral(),/^1\.714/);
  await press('Escape','Escape','F4');
  await page.waitForFunction(()=>document.querySelector('.trace-label')?.textContent.includes('0.142857142857'));
  await chip.click();
  assert.match(await page.locator('.trace-label').innerText(),/y = 1\/7/);
  await press('F6');
  const entry=page.locator('.list-item.current .item-value');
  assert.equal(await entry.innerText(),'y = 1/7');
  await press('F3');assert.match(await entry.innerText(),/^y ≈ 0\.142/);
  await press('F1');
  assert.equal(await page.locator('.plot-legend').innerText(),input);
  console.log('PASS discrete trig/log points, multi-point cycling, exact markers, integrals, coordinates and graph legend');
}
async function small() {
  for(const [w,h] of [[240,320],[320,240],[240,180]]) {
    const size=w+'x'+h;
    await page.setViewportSize({width:w,height:h});
    await goto('?display='+size);
    const rect=await display().boundingBox();
    assert(Math.abs(rect.width-w)<1 && Math.abs(rect.height-h)<1,JSON.stringify(rect));
    await noOverflow();await shot(size+'-home');
    await page.locator('.tile.cas').click();
    await page.locator('.inline-keyboard').click();
    const mini=async key=>page.locator('.mini-key[data-key="'+key+'"]').click();
    await mini('txt:2');await mini('txt:+');await mini('txt:3');
    await shot(size+'-compact');await noOverflow();await caretVisible();
    await page.locator('.soft[data-fn="F1"]').click();
    await submit(()=>page.locator('.submit').click());
    assert.equal(await result(),'5');
    await press('F9');
    await press('1','F1','3','5','F3');
    await noOverflow();await shot(size+'-guide');
    await press('F6');await caretVisible();await noOverflow();
    await submit();assert.equal(await result(),'2');
    await shot(size+'-result');
    await press('F9','2','F4','1');await submit();
    await noOverflow();await shot(size+'-plot');
    await press('F9','4','ArrowUp');await noOverflow();
  }
  await page.setViewportSize({width:360,height:760});
  await goto();
  await noOverflow();await shot('phone',null);
  assert((await page.locator('#device').boundingBox()).height<=760);
  const mobile=await browser.newPage({viewport:{width:390,height:844},deviceScaleFactor:2,hasTouch:true});
  watch(mobile);
  mobile.setDefaultTimeout(6000);
  await mobile.goto(base);
  await mobile.locator('.tile.cas').tap();
  await mobile.locator('.editor').waitFor();
  await mobile.locator('.soft[data-fn="F2"]').tap();
  await mobile.locator('[data-template="definite"]').tap();
  assert.equal(await mobile.locator('.editor').getAttribute('data-source'),'integrate(□,□,□,□)');
  await mobile.locator('#pad .clear').tap();
  for(const key of ['tpl:frac','txt:1','down','txt:2']) {
    await mobile.locator('#pad [data-key="'+key+'"]').last().tap();
    if(process.env.TRACE_TOUCH) console.log(key,await mobile.locator('.editor').getAttribute('data-source'));
  }
  await mobile.locator('#pad .exe').tap();
  try { await mobile.locator('.history-answer[data-value="0.5"]').waitFor(); }
  catch(e) {
    console.error(await mobile.locator('#display').innerText());
    await mobile.screenshot({path:resolve(folder,'touch.png')});
    throw e;
  }
  await mobile.close();
  console.log('PASS 240×320, 320×240, 240×180, phone viewport and touch');
}
async function catalogCheck() {
  const groups=entries(new Registry().use(catalog));
  let count=0;
  for (const group of groups) for(const item of group.items) {
    const source=convert([block(item,item.samples.map(fromText))]);
    const response=await page.request.post(base+'api/run',{data:{
      sid:'examples',job:String(++count),op:'calculate',source,
      options:{domain:item.name==='conjugate'?'complex':'real'}
    }});
    const result=await response.json();
    assert(result.ok,JSON.stringify({source,result}));
    assert(result.exact.text.length>0);
  }
  await page.request.post(base+'api/drop',{data:{sid:'examples'}});
  console.log('PASS all '+count+' menu examples via HTTP and SymPy');
}
async function templates() {
  await page.setViewportSize({width:1280,height:900});
  await goto();
  await pad('txt:1','f2');
  const caption=()=>page.locator('.template-caption').innerText();
  const keys=page.locator('.template-key');
  const hollow=()=>keys.evaluateAll(buttons=>buttons.every(b=>b.querySelector('rect') &&
    [...b.querySelectorAll('rect')].every(rect=>getComputedStyle(rect).fill==='none')));
  assert.equal(await keys.count(),24);
  assert(await hollow());
  assert.equal(await caption(),'分数');
  await pad('right','right','right');
  assert.equal(await caption(),'定积分');
  await shot('templates');
  await shot('templates-device','#device');
  await pad('down');
  assert.equal(await caption(),'偏导数');
  await pad('up');
  await page.locator('[data-template="indefinite"]').hover();
  assert.equal(await caption(),'不定积分');
  await page.locator('[data-template="definite"]').click();
  await pad('txt:x','tpl:square','right','txt:x');
  assert.equal(await source(),'integrate(((x)^(2)),x,□,□)');
  await submit(()=>pad('exec'));
  assert.equal(await result(),'x^3/3');
  assert.equal(await page.locator('.history-source .hole').count(),0);
  await shot('implicit-integral');
  await pad('f2','txt:4','txt:x','right','txt:x','right','txt:1','exec');
  assert.match(await page.locator('#toast').innerText(),/上限/);
  assert.equal(await page.locator('.editor').getAttribute('data-slot'),'上限');
  await pad('txt:3');
  await submit(()=>pad('exec'));
  assert.equal(await result(),'4');
  await pad('f2','txt:9','txt:x','tpl:square','right','txt:x');
  await submit(()=>pad('exec'));
  assert.equal(await result(),'2*x');
  await pad('f1','txt:3','txt:5','txt:x','f6');
  assert.equal(await source(),'integrate(x,x)');
  await submit();assert.equal(await result(),'x^2/2');
  await pad('f2','txt:7','f1','f2');
  assert.equal(await keys.count(),28);
  assert(await hollow());
  await shot('matrix-templates');
  await pad('f2','clear','f2');
  await keys.first().hover();
  for(const size of ['320x240','240x320','240x180']) {
    await goto('?display='+size);
    await press('1','F2');
    await noOverflow();
    const fits=await page.locator('.template-grid').evaluate(grid=>
      grid.scrollHeight<=grid.clientHeight+1 && grid.scrollWidth<=grid.clientWidth+1 &&
      [...grid.children].every(b=>b.clientWidth>=30 && b.clientHeight>=24));
    assert(fits,'grid overflow '+size);
    await press('ArrowDown');
    assert.equal(await caption(),size==='240x320'?'求导':'矩阵');
    await shot(size+'-templates');
    await press('F2');
    assert.equal(await source(),'');
  }
  console.log('PASS template gallery, descriptions, 2D navigation, inference, validation and sizing');
}
async function history() {
  await page.setViewportSize({width:1280,height:900});
  await goto('?display=400x300');
  await press('1');
  await page.locator('.mode-status.angle').click();
  for(let i=0;i<2;i++) {await type('89*105');await submit();}
  await type('89*105');
  await shot('short-9345');
  assert.equal(await result(),'9345');
  assert.equal(await page.locator('.scroll-arrow:visible,.scroll-rail:visible').count(),0);
  const sizes=await page.locator('.history-answer').evaluateAll(rows=>rows.map(row=>({
    w:row.offsetWidth-row.clientWidth,h:row.offsetHeight-row.clientHeight,
    overflow:row.scrollHeight-row.clientHeight,height:row.clientHeight,
    child:row.querySelector('.math-output').getBoundingClientRect().height
  })));
  assert(sizes.length===2 && sizes.every(r=>!r.w && !r.h && r.overflow<=1),JSON.stringify(sizes));
  await goto();
  await pad('txt:1');
  for(const expression of ['2+3','2/6','3+4','sqrt(8)','89*105','89*105']) {
    await type(expression);await submit();
  }
  const selected=()=>page.locator('.tape .current');
  await type('89*105');
  await pad('up');
  assert.equal(await source(),'89*105');
  await shot('short-result');
  assert.equal(await page.locator('.history-answer').last().evaluate(row=>
    getComputedStyle(row).overflowY==='hidden' && row.scrollWidth<=row.clientWidth+1),true);
  assert.equal(await page.locator('.scroll-arrow:visible').count(),0);
  assert.equal(await page.locator('.scroll-rail:visible').count(),1);
  await pad('clear','up');
  assert.equal(await selected().getAttribute('data-value'),'9345');
  assert.equal(await source(),'');
  assert.equal(await page.locator('.editor .caret').isVisible(),false);
  await shot('history-output');
  await pad('up');
  assert.equal(await selected().getAttribute('aria-label'),'重新编辑 89*105');
  await pad('up');
  assert.equal(await selected().getAttribute('data-value'),'9345');
  await pad('exec');
  assert.equal(await source(),'9345');
  await pad('clear','up','up','exec');
  assert.equal(await source(),'89*105');
  await pad('clear','up','exit');
  assert.equal(await source(),'');
  await pad('up','up','down','exit');
  assert.equal(await source(),'');
  await pad('up','clear');
  assert.equal(await source(),'');
  await caretVisible();
  await press('ArrowUp','ArrowDown');
  assert.equal(await selected().count(),0);
  for (let i=0;i<11;i++) await press('ArrowUp');
  assert.equal(await selected().getAttribute('data-value'),'5');
  const visible=await selected().evaluate(row=>{
    const view=row.closest('.tape').getBoundingClientRect(),rect=row.getBoundingClientRect();
    return rect.bottom<=view.bottom+1 && rect.top>=view.top-1;
  });
  assert(visible);
  await press('ArrowDown','ArrowDown');
  assert.equal(await selected().getAttribute('data-value'),'1/3');
  await press('Enter');
  assert.equal(await source(),'((1)/(3))');
  await press('F10','ArrowUp','ArrowUp','ArrowUp','ArrowUp','ArrowUp','Enter');
  assert.match(await source(),/sqrt\(2\)/);
  await press('F10');
  await type('1/3');await submit();
  await pad('toggle','up','exec');
  assert.match(await source(),/^0\.33333/);
  await goto('?lite=1');
  await press('1');
  for(const expr of ['2^3','5*5','6*6','7*7']) {await type(expr);await submit();}
  for (let i=0;i<7;i++) await press('ArrowUp');
  await press('Enter');assert.equal(await source(),'8');
  await goto();
  await press('4','1','2','F9','1');
  await type('2/14');await submit();
  await press('ArrowUp','Enter');
  assert.equal(await source(),'1/7');
  await press('F10');
  await type('integrate(x,x,,)');
  await submit(undefined,false);
  assert.equal(await source(),'integrate(x,x,,)');
  console.log('PASS tape selection order, copy, dismissal, nonempty input, paging and short answers');
}
async function scrolling() {
  await goto('?display=320x240');
  await press('1');
  const long='1234567890'.repeat(7);
  const left=page.locator('.scroll-arrow.before:visible');
  const right=page.locator('.scroll-arrow.after:visible');
  await type(long+'+0');
  await caretVisible();
  await left.click();
  const editor=page.locator('.editor');
  await right.waitFor();
  const x=await editor.evaluate(t=>t.scrollLeft);
  await right.click();
  assert(await editor.evaluate(t=>t.scrollLeft)>x);
  await press('Home');
  await left.waitFor({state:'hidden'});
  await caretVisible();
  await shot('long-editor');
  await submit();
  await press('ArrowRight');
  assert(await page.locator('.tape .current').evaluate(row=>row.scrollLeft)>0);
  await press('Home');
  await shot('long-result');
  const active=page.locator('.tape .current');
  await press('ArrowRight');
  assert(await active.evaluate(n=>n.scrollLeft)>0);
  await shot('long-middle');
  await press('End');
  assert(await active.evaluate(n=>Math.abs(n.scrollWidth-n.scrollLeft-n.clientWidth)<=1));
  await left.last().click();
  const offset=await active.evaluate(n=>n.scrollLeft);
  await press('ArrowLeft');
  assert(await active.evaluate(n=>n.scrollLeft)<offset);
  await press('F3','ArrowRight');
  assert(await page.locator('.result-detail').evaluate(t=>t.scrollLeft)>0);
  await press('F2');
  assert.equal(await active.getAttribute('data-value'),long);
  await press('Enter');
  assert.equal(await source(),long);
  await press('F10','F1');
  await shot('scroll-list');
  const rail=page.locator('.scroll-rail:visible').last();
  const r=await rail.boundingBox();
  await page.mouse.move(r.x+r.width/2,r.y+4);
  await page.mouse.down();
  await page.mouse.move(r.x+r.width/2,r.y+r.height-2,{steps:5});
  await page.mouse.up();
  assert(await page.locator('.list-body').evaluate(t=>t.scrollTop)>0);
  await goto('?display=400x300');
  await press('1');
  await type('expand((x+1)^12)');await submit();
  await press('ArrowUp','ArrowRight');
  await shot('symbolic-pan');
  assert(await active.evaluate(n=>n.scrollLeft>0 && n.scrollWidth>n.clientWidth));
  const expanded=await result();
  await press('Enter');
  const replay=await submit();
  assert.equal(replay.exact.text,expanded);
  assert.equal(await result(),replay.approx.text);
  await goto('?display=320x240');
  await press('1','F2','7','9','ArrowDown','9','Enter');
  await page.locator('.scroll-rail:visible').waitFor();
  await caretVisible();
  for(let i=0;i<8;i++) await press('ArrowDown');
  await caretVisible();
  assert(await editor.evaluate(t=>t.scrollTop>0));
  await press('F10');
  await page.locator('.scroll-rail:visible').waitFor({state:'hidden'});
  console.log('PASS directional triangles, scroll position, draggable slim scrollbar');
}

async function touchPan() {
  if (engine!=='chromium') return;
  const mobile=await browser.newPage({viewport:{width:375,height:812},deviceScaleFactor:2,hasTouch:true,isMobile:true});
  watch(mobile);
  mobile.setDefaultTimeout(5000);
  const controller=await mobile.context().newCDPSession(mobile);
  const point=async selector=>{
    const b=await mobile.locator(selector).boundingBox();
    return {x:b.x+b.width/2,y:b.y+b.height/2};
  };
  const touch=(type,points)=>controller.send('Input.dispatchTouchEvent',{type,touchPoints:points});
  const tap=async selector=>{
    await touch('touchStart',[await point(selector)]);
    await mobile.waitForTimeout(70);
    await touch('touchEnd',[]);
    await mobile.waitForTimeout(100);
  };
  const swipe=async (start,end)=>{
    await touch('touchStart',[start]);
    for(let i=1;i<=10;i++) {
      await touch('touchMove',[{x:start.x+(end.x-start.x)*i/10,y:start.y+(end.y-start.y)*i/10}]);
      await mobile.waitForTimeout(21);
    }
    await mobile.waitForTimeout(140);
    await touch('touchEnd',[]);
    await mobile.waitForTimeout(550);
  };
  try {
    await mobile.goto(base);
    if(process.env.TRACE_TOUCH) await mobile.evaluate(()=>{
      window.log=[];
      for(const type of ['pointerdown','pointerup','pointercancel','touchstart','touchend','click','touchcancel']) {
        document.addEventListener(type,e=>window.log.push([type,e.pointerId,e.target.className,e.target.dataset.template,e.touches?.length]),true);
      }
    });
    await mobile.locator('.tile.cas').tap();
    await mobile.locator('.soft[data-fn="F2"]').tap();
    await swipe(await point('[data-template="frac"]'),await point('[data-template="definite"]'));
    assert.equal(await mobile.locator('.template-caption').innerText(),'定积分');
    await tap('[data-template="sqrt"]');
    assert.equal(await mobile.locator('.editor').getAttribute('data-source'),'sqrt(□)');
    await mobile.keyboard.press('F10');
    const digits='314159265358979323846'.repeat(4);
    await mobile.keyboard.type(digits+'+0');
    const area=mobile.locator('.editor');
    const pos=await point('.editor');
    const initial=await area.evaluate(a=>a.scrollLeft);
    await swipe({x:pos.x-80,y:pos.y},{x:pos.x+80,y:pos.y});
    assert(await area.evaluate(a=>a.scrollLeft)<initial);
    await tap('#pad .exe');
    const answer=mobile.locator('.history-answer');
    await answer.waitFor();
    const center=await point('.history-answer');
    await swipe({x:center.x+85,y:center.y},{x:center.x-85,y:center.y});
    assert(await answer.evaluate(a=>a.scrollLeft)>0);
    assert.equal(await area.getAttribute('data-source'),'');
    await tap('.scroll-arrow.before:visible');
    await tap('#pad [data-key="up"]');
    await tap('.soft[data-fn="F1"]');
    assert.equal(await area.getAttribute('data-source'),digits);
    console.log('PASS touch preview, tap to insert, swipe editor and result without activation');
  } catch(e){
    console.log(await mobile.locator('#display').innerText(),await mobile.evaluate(()=>window.log));
    await mobile.screenshot({path:resolve(folder,'swipe-failure.png')});
    throw e;
  } finally {
    await mobile.close();
  }
}
async function lifetime() {
  await page.setViewportSize({width:960,height:780});
  await goto('?lite=1');
  assert(await page.locator('#device').evaluate(d=>d.hasAttribute('data-lite')));
  await press('1');
  await type('a:=7');await submit();
  await type('integrate(sin(x^123)*exp(x^17),x)');
  const pending=page.waitForResponse(r=>r.url().endsWith('/api/run'));
  await press('Enter');
  await page.locator('.running').waitFor();
  await press('F10','4','2','Escape');
  const stopped=await (await pending).json();
  assert(!stopped.ok && stopped.error.includes('取消'),JSON.stringify(stopped));
  await page.locator('.running').waitFor({state:'hidden'});
  assert.equal(await source(),'42');
  await press('F10');
  await type('a+Ans');await submit();assert.equal(await result(),'14');
  await page.reload();await page.locator('.tile.cas').waitFor();await press('1');
  assert.equal(await page.locator('.history-answer').count(),0);
  await type('Ans');await submit(undefined,false);
  await press('F10');await type('a');await submit();assert.equal(await result(),'a');
  const storage=await page.evaluate(()=>[localStorage.length,sessionStorage.length,document.cookie]);
  assert.deepEqual(storage,[0,0,'']);
  console.log('PASS lite mode, editing during computation, cancellation, restart and page cleanup');
}
async function main() {
  await setup();
  const tests={assumptions,optionalPages,science,statistics,limits,resultMode,intersections,templates,history,scrolling,touchPan,homeAndCas,editor,settings,graph,small,catalogCheck,lifetime,appLayout};
  for(const [name,test] of Object.entries(tests)){
    if(!process.env.ONLY || process.env.ONLY.split(',').includes(name)) await test();
  }
  assert.deepEqual(errors,[]);
  console.log(engine+' passed. '+pictures.length+' screenshots in '+folder);
}
try {await main();}
catch(e) {
  console.error(e);
  if(page && !page.isClosed()){
    console.error((await display().innerText({timeout:1500}).catch(()=>'')));
    await shot('failure',null).catch(()=>{});
  }
  process.exitCode=1;
} finally {
  await browser?.close();
  if (server) {
    if (executable) server.kill();
    else server.stdin.end();
  }
}
