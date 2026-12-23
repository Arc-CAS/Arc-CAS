import assert from 'node:assert/strict';
import {existsSync,mkdirSync,mkdtempSync,readdirSync,realpathSync,rmSync} from 'node:fs';
import {resolve} from 'node:path';
import {chromium,firefox,webkit} from 'playwright';
import {preview} from '../preview.mjs';
import {testUpgrade} from './upgrade.mjs';

const engine=process.argv[2]||'chromium';
const driver={chromium,firefox,webkit}[engine];
const work=resolve('.work','browser',engine);
mkdirSync(work,{recursive:true});
const options={headless:true,ignoreDefaultArgs:['--hide-scrollbars']};
if(process.env.BROWSER_PATH) options.executablePath=process.env.BROWSER_PATH;
else if(!existsSync(driver.executablePath()) && process.platform==='win32') {
  const root=resolve(process.env.LOCALAPPDATA,'ms-playwright');
  for(const dir of readdirSync(root).filter(dir=>dir.startsWith(engine+'-')).sort().reverse()) {
    const exe=resolve(root,dir,{chromium:'chrome-win64/chrome.exe',firefox:'firefox/firefox.exe',webkit:'Playwright.exe'}[engine]);
    if(existsSync(exe)){options.executablePath=exe;break;}
  }
}
const calls=[],errors=[];
const {url,server}=process.env.CAS_PREVIEW_URL?{url:process.env.CAS_PREVIEW_URL}
  :await preview(0,(method,path)=>calls.push(method+' '+path));
assert.match(url,/^http:\/\/127\.0\.0\.1:\d+\/$/);
let browser;
function observe(context) {
  context.on('page',page=>{
    page.setDefaultTimeout(6000);
    page.on('pageerror',e=>{errors.push(String(e));console.error(e);});
    page.on('console',msg=>{if(msg.type()==='error') console.log(engine,msg.type(),msg.text().slice(0,1600));});
    page.on('response',res=>{if(res.status()>=400) console.log(res.status(),res.url());});
  });
  context.on('request',req=>{
    if(!req.url().startsWith(url) || req.method()!=='GET' || req.url().startsWith(url+'api/')) {
      errors.push(req.method()+' '+req.url());
    }
  });
  return context;
}
async function open(context) {
  const page=await context.newPage();
  await page.goto(url);
  await page.waitForSelector('#boot',{state:'hidden'});
  assert.equal(await page.title(),'弧光 CAS 计算');
  return page;
}
const shot=(p,name)=>p.screenshot({path:resolve(work,name+'.png')});
const key=(p,k)=>p.keyboard.press(k);
async function wait(page,selector) {
  await page.waitForSelector(selector+ ', #toast.warn:not([hidden])',{timeout:125000});
  if(!await page.locator(selector).count()) throw Error(await page.locator('#toast').innerText());
}
async function paste(page,formula) {
  await page.evaluate(text=>{
    const e=new Event('paste',{bubbles:true,cancelable:true});
    Object.defineProperty(e,'clipboardData',{value:{getData:()=>text}});
    document.dispatchEvent(e);
  },formula);
}
async function calculate(page,formula) {
  await key(page,'F10');
  await paste(page,formula);
  await key(page,'Enter');
  await wait(page,'.editor[data-source=""]');
  return page.locator('.history-answer').last().getAttribute('data-value');
}

async function assumptions() {
  const context=observe(await browser.newContext());
  const page=await open(context);
  await page.click('.tile.cas');
  for(const [input,expected] of [['a:=x^2','x^2'],['diff(a,x)','2*x'],['assume(x,positive)','x'],
    ['diff(a,x)','2*x'],['a-x^2','0'],['clear(x)','x'],['diff(a,x)','2*x']]) {
    assert.equal(await calculate(page,input),expected,input);
    if(input==='assume(x,positive)' || input==='clear(x)') {
      await page.reload();
      await page.waitForSelector('.editor');
    }
  }
  await context.close();
  console.log(engine,'assumptions, reload and stored expressions OK');
}
async function startup() {
  const context=observe(await browser.newContext({viewport:{width:390,height:844}}));
  const page=await context.newPage();
  let release;
  const held=new Promise(resolve=>{release=resolve;});
  await page.route('**/plugins/entry.js',async route=>{await held;await route.continue();});
  await page.goto(url,{waitUntil:'commit'});
  await page.waitForSelector('#boot [role=progressbar]');
  const credit='JREion & 青尘工作室联合开发';
  assert.equal(await page.locator('#boot small').textContent(),credit);
  await page.waitForSelector('#stage[inert]',{state:'attached'});
  assert.match(await page.locator('#stage').evaluate(el=>getComputedStyle(el).filter),/blur/);
  try {
    for(const [width,height] of [[1240,820],[844,390],[320,240],[390,844]]) {
      await page.setViewportSize({width,height});
      const ring=await page.locator('#boot .ring').boundingBox();
      const label=await page.locator('#boot small').boundingBox();
      assert(Math.abs(ring.x+ring.width/2-width/2)<1 && Math.abs(ring.y+ring.height/2-height/2)<1);
      assert(label.y>=ring.y+ring.height && label.y+label.height<=height);
    }
  } finally {release();}
  await page.waitForLoadState();
  await page.waitForSelector('#boot',{state:'hidden'});
  assert(!await page.locator('#stage').evaluate(el=>el.inert));
  await page.click('.help-link');
  await page.getByText('关于弧光 CAS 计算').click();
  await page.locator('.message').getByText(credit).waitFor();
  assert.match(await page.locator('.message').innerText(),/v0\.0\.7/);
  await shot(page,'about');
  await key(page,'Escape');
  await key(page,'Escape');
  await page.click('.tile.cas');
  assert.equal(await page.locator('.history-answer').count(),0);
  assert.equal(await calculate(page,'23+19'),'42');
  assert.equal(await page.locator('.history-answer').count(),1);
  assert.equal(page.workers().length,1);
  await context.close();
  console.log(engine,'loading overlay, credits, queued calculation OK');
}
async function desktop() {
  const first=calls.length;
  const context=observe(await browser.newContext({viewport:{width:1240,height:820}}));
  const page=await open(context);
  await shot(page,'home');
  await page.waitForSelector('#engine[data-phase=ready]',{state:'attached',timeout:125000});
  if(server) assert(calls.slice(first).some(path=>path.includes('/engine/')));
  assert.equal(await page.locator('.running').count(),0);
  await page.click('.tile.cas');
  const start=performance.now();
  assert.equal(await calculate(page,'2/6'),'1/3');
  console.log(engine,'first result after preheat',(performance.now()-start).toFixed(0)+'ms');
  assert.equal(await calculate(page,'integrate(sin(x),x,0,pi)'),'2');
  await calculate(page,'f(x):=x^2+1');
  assert.equal(await calculate(page,'a:=7'),'7');
  await page.click('[data-key=shift]');
  await page.click('[data-key="txt:4"]');
  await page.waitForSelector('.memory-lit');
  await page.click('.mode-status:not(.angle)');
  await page.keyboard.type('23+');
  await shot(page,'calc');
  await page.waitForTimeout(270);
  let fresh;
  if(engine==='webkit') {
    // Playwright's Windows WebKit port can block page.close while owning
    // a WebAssembly Worker. A reload also discards the JS heap and Worker.
    await page.reload();
    fresh=page;
  } else {
    await page.close();
    fresh=await open(context);
  }
  assert.equal(await fresh.locator('.editor').getAttribute('data-source'),'23+');
  assert.equal(await fresh.locator('.history-answer').count(),4);
  assert.equal(await fresh.locator('.mode-status:not(.angle)').innerText(),'近似');
  assert.match(await fresh.locator('.history-answer').first().getAttribute('data-value'),/^0\.333/);
  await fresh.click('.mode-status:not(.angle)');
  assert.equal(await fresh.locator('.history-answer').first().getAttribute('data-value'),'1/3');
  assert.equal(await calculate(fresh,'Ans+a'),'14');
  assert.equal(await calculate(fresh,'M+f(3)'),'17');
  await key(fresh,'F9');
  await fresh.click('.tile.graph');
  await paste(fresh,'x+2');
  await key(fresh,'F2');
  await paste(fresh,'sin(x)');
  await key(fresh,'Enter');
  await wait(fresh,'.plot');
  await shot(fresh,'graph');
  await key(fresh,'F6');
  await fresh.click('[data-item="2"]');
  await fresh.click('[data-item="0"]');
  await wait(fresh,'.analysis-point');
  const point=await fresh.locator('.analysis-point [data-value]').evaluateAll(nodes=>nodes.map(n=>Number(n.dataset.value)));
  assert(Math.abs(point[1]-Math.sin(point[0]))<1e-8 && Math.abs(point[1]-point[0]-2)<1e-8,JSON.stringify(point));
  console.log(engine,'intersection',point);
  await key(fresh,'Enter');
  await key(fresh,'F2');
  await fresh.waitForTimeout(500);
  await key(fresh,'F5');
  await fresh.click('[data-item="3"]');
  await fresh.waitForTimeout(200);
  await fresh.reload();
  await wait(fresh,'.plot');
  assert.equal(await fresh.locator('.plot-legend button').count(),2);
  await key(fresh,'F5');
  assert.equal(await fresh.locator('[data-item="3"] .item-value').innerText(),'关');
  await key(fresh,'Escape');
  await key(fresh,'F1');
  await fresh.click('.graph-archive');
  assert.match(await fresh.locator('.item-name').first().innerText(),/sin/);
  await key(fresh,'Enter');
  await wait(fresh,'.plot');
  console.log(engine,'history, results, memory, Ans, variable, function and graph restore OK');
  await context.close();
}
async function appLayout() {
  const context=observe(await browser.newContext({viewport:{width:390,height:844},hasTouch:true,
    isMobile:engine!=='firefox',deviceScaleFactor:1}));
  const p=await open(context);
  const tab=id=>p.tap('.app-tab[data-tab='+id+']');
  const cmd=code=>p.tap('.app-key[data-command="'+code+'"]');
  const layout=()=>p.locator('#device').getAttribute('data-layout');
  const source=()=>p.locator('.editor').getAttribute('data-source');
  const sizes=[[390,844],[360,640],[320,568],[240,320],[320,240],[568,320],[640,280],
    [844,390],[768,1024],[1280,820],[390,844]];
  await p.tap('.tile.cas');
  const original=await p.locator('#device').boundingBox();
  await p.tap('.expand');
  assert.equal(await layout(),'app');
  assert(!await p.locator('#pad').isVisible());
  assert.equal(await p.locator('.app-tab').count(),4);
  const metrics=()=>p.evaluate(()=>{
    const rect=s=>document.querySelector(s).getBoundingClientRect();
    const d=rect('#display'),k=rect('#app-keyboard');
    const off=[...document.querySelectorAll('#app-keyboard button,#softkeys button,#status button,.editor')].filter(b=>{
      const r=b.getBoundingClientRect();
      return r.width && (r.left<-.5 || r.right>innerWidth+.5 || r.bottom>innerHeight+.5 ||
        r.top<-.5 || r.height<1 || document.elementFromPoint(r.x+r.width/2,r.y+r.height/2)?.closest('button,.editor')!==b);
    });
    return {bars:[rect('#status').height,rect('#softkeys').height],height:d.height,off:off.map(b=>b.title||b.textContent),
      bounds:[Math.round(d.width),Math.round(k.bottom)],fold:innerWidth-rect('.app-fold').right};
  });
  for(const [width,height] of sizes) {
    await p.setViewportSize({width,height});
    await waitForStage(p,width,height);
    const initial=await metrics();
    assert.deepEqual(initial.bounds,[width,height]);
    for(const group of ['templates','letters','tools','basic']) {
      await tab(group);
      const now=await metrics();
      assert.deepEqual(now.off,[],JSON.stringify({width,height,group,now}));
      assert.equal(now.height,initial.height);
      if(width===390||width===844) await shot(p,'app-'+group+'-'+width);
    }
    await p.tap('.app-fold');
    assert.equal(await p.locator('#app-keyboard button:visible').count(),1);
    const full=await metrics();
    assert(full.height>initial.height && full.fold<16,JSON.stringify(full));
    assert(full.bars.every((value,i)=>Math.abs(value-initial.bars[i])<.1));
    await p.tap('.app-fold');
  }
  await tab('templates');
  assert.equal(await p.locator('.app-template').count(),24);
  await p.tap('.app-template[data-template=definite]');
  for(const c of ['txt:x','right','txt:x','right','txt:0','right','txt:4']) await cmd(c);
  assert.equal(await source(),'integrate(x,x,0,4)');
  await p.tap('.expand');
  assert.equal(await layout(),'joined');
  assert.deepEqual(await p.locator('#device').boundingBox(),original);
  await p.tap('.expand');
  await cmd('exec');
  await wait(p,'.history-answer[data-value="8"]');
  await tab('letters');
  await cmd('case');await cmd('txt:A');await cmd('txt:b');
  assert.equal(await source(),'Ab');
  await p.tap('.app-fold');
  await shot(p,'app-expanded');
  await p.reload();
  await p.waitForSelector('#app-keyboard');
  assert.equal(await source(),'Ab');
  await p.tap('.editor');
  assert.equal(await p.evaluate(()=>document.activeElement.id),'ime');
  const before=await metrics();
  await p.setViewportSize({width:390,height:432});
  await p.waitForTimeout(120);
  assert.equal((await metrics()).height,before.height);
  await p.setViewportSize({width:390,height:844});
  await tab('tools');
  await cmd('settings');
  await p.tap('[data-setting=layout]');
  await p.getByText('仅屏幕',{exact:true}).tap();
  assert.equal(await layout(),'screen');
  await p.tap('[data-fn=F2]');
  await p.tap('.tile.cas');
  await p.tap('.inline-keyboard');
  await p.tap('.expand');
  assert.equal(await layout(),'app');
  assert.equal(await p.locator('.mini-pad').count(),0);
  await context.close();
  console.log(engine,'app keys, orientation, heights, fold, persistence, IME and screen-only isolation OK');
}
async function waitForStage(p,width,height) {
  await p.waitForFunction(([w,h])=>{
    const r=document.querySelector('#stage').getBoundingClientRect();
    return Math.abs(r.width-w)<1 && Math.abs(r.height-h)<1;
  },[width,height]);
}
async function mobile() {
  const context=observe(await browser.newContext({viewport:{width:390,height:844},hasTouch:true,
    isMobile:engine!=='firefox',deviceScaleFactor:1}));
  const p=await open(context);
  await p.tap('.tile.cas');
  const sizes=[[320,568],[360,640],[375,667],[390,844],[412,915],[768,1024],
    [1024,768],[568,320],[667,375],[844,390],[640,280],[800,360],[390,745]];
  for(const [width,height] of sizes) {
    await p.setViewportSize({width,height});
    await waitForStage(p,width,height);
    const metrics=await p.evaluate(()=>{
      const bounds=node=>{const b=node.getBoundingClientRect();return [b.left,b.top,b.right,b.bottom];};
      const outside=[...document.querySelectorAll('#pad button,#display,#device')].filter(node=>{
        const [l,t,r,b]=bounds(node);
        return l<-.5||t<-.5||r>innerWidth+.5||b>innerHeight+.5||r-l<1;
      });
      return {layout:document.querySelector('#device').dataset.layout,scroll:[scrollX,scrollY],
        bounds:bounds(document.querySelector('#device')),off:outside.map(n=>n.id||n.dataset.key)};
    });
    assert.equal(metrics.layout,width>height?'split':'joined',JSON.stringify({width,height,metrics}));
    assert.deepEqual(metrics.scroll,[0,0]);
    assert.equal(metrics.off.length,0,JSON.stringify({width,height,metrics}));
    if([320,390,568,844].includes(width)) await shot(p,width+'x'+height);
  }
  await p.tap('[data-fn=F2]');
  await p.tap('[data-template=definite]');
  const source=()=>p.locator('.editor').getAttribute('data-source');
  assert.equal(await source(),'integrate(□,□,□,□)');
  await key(p,'F10');
  const position=()=>p.locator('#device').boundingBox();
  const original=await position();
  await p.tap('.editor');
  const active=()=>p.evaluate(()=>document.activeElement.id);
  assert.equal(await active(),'ime');
  await p.setViewportSize({width:390,height:400});
  await p.waitForTimeout(100);
  assert.deepEqual(await position(),original);
  await p.keyboard.insertText('３＋９');
  assert.equal(await source(),'3+9');
  await key(p,'Backspace');
  assert.equal(await source(),'3+');
  await p.setViewportSize({width:390,height:745});
  await p.tap('[data-key=menu]');
  await p.tap('.tile.settings');
  await p.tap('[data-fn=F6]');
  await p.tap('[data-item="1"]');
  await shot(p,'settings');
  assert.equal(await p.locator('#ime').count(),0);
  await p.tap('[data-key=menu]');
  await p.tap('.tile.cas');
  await p.tap('.editor');
  assert.notEqual(await active(),'ime');
  await p.tap('[data-key="txt:2"]');
  assert.equal(await source(),'3+2');
  await p.waitForTimeout(180);
  await p.reload();
  await p.waitForSelector('.editor');
  assert.equal(await source(),'3+2');
  assert.equal(await p.locator('#ime').count(),0);
  await p.tap('.expand');
  assert.equal((await position()).y,0);
  assert(!await p.locator('#pad').isVisible());
  await p.tap('.expand');
  assert(await p.locator('#pad').isVisible());
  await p.tap('[data-key=menu]');
  await p.tap('.tile.graph');
  await p.tap('.editor');
  assert.equal(await p.locator('input,textarea,[contenteditable=true]').count(),0);
  await p.tap('[data-key=menu]');
  await p.tap('.tile.settings');
  await p.tap('[data-fn=F6]');
  await p.tap('[data-item="0"]');
  await p.tap('[data-key=menu]');
  await p.tap('.tile.graph');
  await p.tap('.editor');
  assert.equal(await active(),'ime');
  await p.keyboard.insertText('x²');
  assert.equal(await source(),'((x)^(2))');
  await p.setViewportSize({width:844,height:390});
  await p.waitForSelector('#device[data-layout=split]');
  assert.notEqual(await active(),'ime');
  console.log(engine,sizes.length,'mobile layouts, IME lock, keyboard setting, templates OK');
  await context.close();
}
async function popout() {
  const context=observe(await browser.newContext({viewport:{width:1350,height:900}}));
  const p=await open(context);
  await p.click('.tile.cas');
  await p.keyboard.type('456');
  const opening=context.waitForEvent('page',{timeout:6000});
  await p.click('#popout');
  const win=await opening;
  await p.waitForSelector('#away:not([hidden])');
  const pip=await p.evaluate(()=>!!window.documentPictureInPicture?.window);
  const sub=pip?win.frameLocator('iframe'):win;
  await sub.locator('.editor').waitFor();
  console.log(engine,'window',pip?'PiP':'popup',win.url());
  assert.equal(await sub.locator('.editor').getAttribute('data-source'),'456');
  await sub.locator('[data-key="txt:7"]').click();
  await win.waitForTimeout(200);
  await p.click('#resume');
  await p.waitForSelector('.editor[data-source="4567"]');
  assert(!await p.locator('#away').isVisible());
  console.log(engine,'small window OK');
  await context.close();
}
async function statistics() {
  const context=observe(await browser.newContext({viewport:{width:390,height:844},hasTouch:true,isMobile:engine!=='firefox'}));
  const p=await open(context);
  const press=async(...keys)=>{for(const k of keys) await key(p,k);};
  const tile=()=>p.locator('.tile-name').allTextContents();
  const metric=name=>p.locator('[data-metric="'+name+'"]').getAttribute('data-value');
  const input=()=>p.locator('.editor').getAttribute('data-source');
  assert.deepEqual(await tile(),['CAS 计算','图形','统计','设置']);
  await p.tap('.tile.statistics');
  await paste(p,'1\t2*X1+1\t1\n2\t2*X2+1\t2\n3\t2*X3+1\t4');
  await wait(p,'[data-cell="Y3"][title="7"]');
  await p.tap('[data-fn=F2]');
  await p.tap('[data-item="0"]');
  await wait(p,'.stat-report');
  assert.equal(await metric('a'),'1');
  assert.equal(await metric('b'),'2');
  assert.equal(await metric('n'),'7');
  await p.tap('[data-fn=F6]');
  await p.tap('[data-fn=F3]');
  assert.match(await p.locator('.stat-readout').innerText(),/2\/3.*2, 5.*2/);
  await shot(p,'statistics-plot');
  await press('Escape','Escape');
  await p.tap('[data-cell="Y1"]');
  assert.equal(await input(),'2*X1+1');
  await p.tap('.editor');
  assert.equal(await p.evaluate(()=>document.activeElement.id),'ime');
  await press('Escape');
  await p.tap('.expand');
  await p.tap('.app-key[data-command="down"]');
  await p.tap('.app-key[data-command="left"]');
  assert.equal(await input(),'2');
  await p.tap('.app-key[data-command="txt:4"]');
  await p.tap('.app-key[data-command="tpl:square"]');
  await p.tap('.app-key[data-command="delete"]');
  assert.equal(await input(),'((4)^(2))');
  await p.tap('.app-key[data-command="delete"]');
  assert.equal(await input(),'((4)^(□))');
  await p.tap('.app-key[data-command="delete"]');
  assert.equal(await input(),'4');
  await p.tap('.app-key[data-command="exec"]');
  await wait(p,'[data-cell="Y2"][title="9"]');
  await p.tap('.app-key[data-command="clear"]');
  await p.tap('.app-key[data-command="tpl:sqrt"]');
  await p.tap('.app-key[data-command="txt:9"]');
  await shot(p,'statistics-draft');
  await p.waitForTimeout(280);
  await p.reload();
  await p.waitForSelector('#boot',{state:'hidden'});
  assert.equal(await input(),'sqrt(9)');
  assert.equal(await p.locator('.stat-cell.current').getAttribute('data-cell'),'X3');
  await wait(p,'[data-cell="Y2"][title="9"]');
  await p.tap('[data-fn=F1]');
  await p.tap('[data-item="0"]');
  await wait(p,'.stat-report');
  assert.equal(await metric('X.mean'),'3');
  assert.equal(await metric('X.sum'),'21');
  await press('F9','4');
  await p.tap('[data-setting=reset]');
  await press('Enter');
  await wait(p,'.tile.statistics');
  await p.tap('.tile.statistics');
  assert.equal(await input(),'');
  assert.equal(await p.locator('[data-cell="Y2"]').textContent(),'');
  assert.equal(await p.locator('.stat-page.weighted').count(),0);
  await context.close();
  console.log(engine,'statistics, regression, touch edit, native input, three-step DEL, draft and reset OK');
}
async function retention() {
  const context=observe(await browser.newContext({viewport:{width:390,height:844},hasTouch:true,isMobile:engine!=='firefox'}));
  const p=await open(context);
  const tap=s=>p.tap(s);
  const press=async(...keys)=>{for(const k of keys) await key(p,k);};
  const capacity=async()=>{await press('F9','4');await tap('[data-setting=capacity]');};
  const read=()=>p.locator('.capacity-value').allTextContents();
  await capacity();
  assert.deepEqual(await read(),['100','10']);
  await shot(p,'capacity');
  await tap('[aria-label="增加计算历史"]');await tap('[aria-label="减少绘图历史"]');
  assert.deepEqual(await read(),['110','9']);
  await tap('[aria-label="减少计算历史"]');
  await press('ArrowLeft');
  assert.deepEqual(await read(),['90','9']);
  await tap('[data-key="txt:+"]');await press('ArrowRight');
  assert.deepEqual(await read(),['110','9']);
  await press('ArrowDown','ArrowRight');
  assert.deepEqual(await read(),['110','10']);
  await press('ArrowUp');
  await tap('[data-key="txt:-"]');
  assert.deepEqual(await read(),['100','10']);
  await tap('[aria-label="减少计算历史"]');
  assert.deepEqual(await read(),['90','10']);
  await tap('[data-fn=F1]');
  await p.getByText('已保存数据存储容量').waitFor();
  await p.reload();
  await p.waitForSelector('#boot',{state:'hidden'});
  await capacity();
  assert.deepEqual(await read(),['90','10']);
  await tap('[aria-label="增加计算历史"]');
  await tap('[data-fn=F1]');
  await capacity();
  await press('Escape');await capacity();assert.deepEqual(await read(),['100','10']);
  await press('F9','1');
  assert.equal(await calculate(p,'9/2'),'4.5');
  await press('F3');
  await p.getByText('科学常数',{exact:true}).tap();
  await p.locator('.categories button').nth(2).tap();
  await shot(p,'science');
  await tap('[data-constant=mtau]');
  assert.equal(await p.locator('.editor').getAttribute('data-source'),'phys(mtau)');
  await press('F10','F3');
  await p.getByText('科学常数',{exact:true}).tap();
  await tap('[data-constant=c]');await press('c','Enter');
  await wait(p,'.history-answer[data-value="299792458*c"]');
  await press('F9','2');
  for(const source of ['x+1','x+2','x+3']) {
    await press('F10');await paste(p,source);await press('Enter');
    await wait(p,'.plot');
    await press('F1');
  }
  await capacity();await press('1','ArrowDown','2','Enter');
  assert.match(await p.locator('.message').innerText(),/1 条计算记录和 1 组绘图记录/);
  await press('Escape','Escape','F9','1','F5');
  assert.equal(await p.locator('.list-item').count(),2);
  await capacity();await press('1','ArrowDown','2','Enter','Enter');
  await p.getByText('已保存数据存储容量').waitFor();
  await p.reload();
  await p.waitForSelector('#boot',{state:'hidden'});
  await capacity();
  assert.deepEqual(await read(),['1','2']);
  await press('F9','1');
  assert.equal(await p.locator('.scientific-atom').count(),1);
  assert.equal(await p.locator('.history-answer').count(),1);
  assert.equal(await calculate(p,'Ans/c'),'299792458');
  assert.equal(await p.locator('.history-answer').count(),1);
  await press('F9','2');
  await tap('.graph-archive');
  assert.deepEqual(await p.locator('.item-name').allTextContents(),['x+3','x+2']);
  await press('Enter');await wait(p,'.plot');
  await press('F1','F10');
  await paste(p,'phys(c)/299792458*x');await press('Enter');await wait(p,'.plot');
  await press('F1');await tap('.graph-archive');
  assert.equal(await p.locator('.list-item').count(),2);
  await press('F3','F1');
  await tap('.graph-archive');
  assert.match(await p.locator('.message').innerText(),/最近的 2 组/);
  await press('F9','1');
  await tap('.expand');
  await press('F3');
  await p.getByText('科学常数',{exact:true}).tap();
  await tap('[data-command="txt:3"]');
  await shot(p,'app-constants');
  await tap('[data-command="txt:A"]');
  assert.equal(await p.locator('.editor').getAttribute('data-source'),'phys(lambdaCn)');
  await capacity();
  await shot(p,'app-capacity');
  await tap('[data-command="right"]');
  assert.deepEqual(await read(),['11','2']);
  await context.close();
  console.log(engine,'capacity, pruning, constants, exact Ans and restoration OK');
}
async function storage() {
  for(const mode of ['normal','fallback','temporary']) {
    const context=observe(await browser.newContext());
    if(mode!=='normal') await context.addInitScript(mode=>{
      Object.defineProperty(window,'indexedDB',{get(){throw new Error('Storage unavailable');}});
      if(mode==='temporary') Object.defineProperty(window,'localStorage',{get(){throw new Error('No disk');}});
    },mode);
    const p=await open(context);
    if(mode==='temporary') await p.getByText(/浏览器存储不可用/).waitFor();
    await p.click('.tile.cas');
    await p.keyboard.type('123');
    if(engine==='webkit') await p.reload();
    else await p.close({runBeforeUnload:true});
    const fresh=engine==='webkit'?p:await open(context);
    if(mode==='temporary') await fresh.click('.tile.cas');
    await fresh.waitForSelector('.editor');
    assert.equal(await fresh.locator('.editor').getAttribute('data-source'),mode==='temporary'?'':'123',mode);
    console.log(engine,'storage',mode,'OK');
    await context.close();
  }
}
async function restart() {
  const directory=mkdtempSync(resolve(work,'profile-'));
  const start=async()=>observe(await driver.launchPersistentContext(directory,{...options,viewport:{width:450,height:824}}));
  const first=await start();
  try {
    const page=await open(first);
    await page.click('.tile.cas');
    assert.equal(await calculate(page,'4/14'),'2/7');
    await key(page,'F9');
    await page.click('.tile.graph');
    await paste(page,'x^2');
    await key(page,'Enter');
    await wait(page,'.plot');
    await page.waitForTimeout(250);
  } finally {await first.close();}
  const second=await start();
  try {
    const page=await open(second);
    await wait(page,'.plot');
    assert.match(await page.locator('.plot-legend').innerText(),/x/);
    await key(page,'F9');
    await page.click('.tile.cas');
    assert.equal(await page.locator('.history-answer').getAttribute('data-value'),'2/7');
    assert.equal(await calculate(page,'Ans*7'),'2');
    console.log(engine,'persisted across browser process restarts');
  } finally {
    await second.close();
    // Only remove the temporary browser profile this test just created.
    if(realpathSync(directory).startsWith(resolve(realpathSync(work),'profile-'))) {
      rmSync(directory,{recursive:true,force:true,maxRetries:3});
    }
  }
}
async function offline() {
  const context=observe(await browser.newContext());
  const page=await open(context);
  await page.waitForSelector('#engine[data-phase=ready]',{state:'attached',timeout:125000});
  const paths=await page.evaluate(async()=>{
    const cache=await caches.open((await caches.keys()).find(k=>k.startsWith('qingchen-')));
    return (await cache.keys()).map(r=>new URL(r.url).pathname).filter(v=>/^\/(engine|runtime)\//.test(v));
  });
  assert.equal(paths.length,6,paths.join(' '));
  await context.setOffline(true);
  await page.reload();
  await page.waitForSelector('#boot',{state:'hidden'});
  assert.equal(await page.locator('.tile').count(),4);
  await page.click('.tile.cas');
  await key(page,'2');
  await key(page,'Enter');
  await page.click('.running');
  await page.waitForSelector('#toast.warn:not([hidden])');
  assert.equal(await calculate(page,'b:=5'),'5');
  await page.waitForTimeout(200);
  await page.reload();
  await page.waitForSelector('.history-answer');
  assert.equal(await calculate(page,'b*Ans'),'25');
  await key(page,'F9');
  await page.click('.tile.settings');
  await page.click('[data-setting="reset"]');
  await key(page,'Enter');
  await page.waitForSelector('.tile.cas');
  await page.getByText('已清空浏览器记录').waitFor();
  await page.reload();
  await page.click('.tile.cas');
  assert.equal(await page.locator('.history-answer').count(),0);
  assert.equal(await calculate(page,'b'),'b');
  console.log(engine,'cancellation, offline CAS, clear OK');
  await context.close();
}
async function catalog() {
  const context=observe(await browser.newContext());
  const p=await open(context);
  const result=await p.evaluate(async()=>{
    const {Registry}=await import('/web/core.js');
    const {catalog,entries,block}=await import('/web/catalog.js');
    const {convert,fromText}=await import('/web/math/convert.js');
    const registry=new Registry().use(catalog);
    const items=entries(registry).flatMap(group=>group.items);
    const worker=new Worker('/plugins/worker.js');
    const receive=payload=>new Promise((resolve,reject)=>{
      const timer=setTimeout(()=>reject(Error('timeout '+JSON.stringify(payload))),40000);
      worker.onmessage=({data})=>{
        if(data.kind==='stage') return;
        clearTimeout(timer);
        if(data.kind==='error') reject(Error('Worker error'));
        else resolve(data.result);
      };
      worker.postMessage(payload);
    });
    await receive({kind:'start'});
    const failures=[];
    let id=0;
    for(const item of items) {
      const source=convert([block(item,item.samples.map(fromText))]);
      const payload={op:'calculate',source,options:{domain:item.name==='conjugate'?'complex':'real'}};
      const result=await receive({kind:'run',id:++id,payload});
      if(!result.ok || !result.exact?.text) failures.push([source,result.error]);
    }
    worker.terminate();
    return {count:id,failures};
  });
  console.log(engine,result.count,'examples',result.failures);
  assert(result.count>70);
  assert.deepEqual(result.failures,[]);
  await context.close();
}
try {
  browser=await driver.launch(options);
  const tests={startup,assumptions,mobile,appLayout,statistics,desktop,catalog,popout,storage,retention,
    ...(engine==='chromium'?{offline,restart}:{})};
  if(!process.env.CAS_PREVIEW_URL && (engine==='chromium'||process.argv.includes('upgrade'))) {
    tests.upgrade=()=>testUpgrade(browser,calculate,work);
  }
  for(const test of (process.argv.length>3?process.argv.slice(3):Object.keys(tests))) await tests[test]();
  assert.deepEqual(errors,[]);
  assert(!calls.some(path=>path.includes('/api/')||!path.startsWith('GET ')));
  console.log(engine,'OK',server?calls.length+' local requests':'Wrangler on loopback');
} catch(e) {
  console.log(calls.slice(-10));
  for(const c of browser?.contexts()||[]) for(const p of c.pages()) {
    if(!p.isClosed()) await shot(p,'failure').catch(()=>{});
  }
  throw e;
} finally {await browser?.close();server?.close();}
