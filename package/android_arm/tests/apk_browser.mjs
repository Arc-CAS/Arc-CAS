// Execute the actual APK web assets and Python archives with a host bridge.
// No emulator, device user data, network access or Java implementation needed.
import assert from 'node:assert/strict';
import {spawn,execFileSync} from 'node:child_process';
import {createInterface} from 'node:readline';
import {mkdirSync,readFileSync,existsSync,readdirSync} from 'node:fs';
import {resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {chromium} from 'playwright';

const here=fileURLToPath(new URL('../',import.meta.url));
const python=process.env.PYTHON||'python';
const work=resolve(here,'.work/apk-browser');
mkdirSync(work,{recursive:true});
const extract=String.raw`
from pathlib import Path
import sys
from zipfile import ZipFile
sys.path.insert(0,'.')
from build import APK
target=Path('.work/apk-browser')
with ZipFile(APK) as apk:
    for name in apk.namelist():
        if name.startswith(('assets/android/', 'assets/web/')) and not name.endswith('/'):
            path = target/name
            assert path.resolve().is_relative_to(target.resolve())
            path.parent.mkdir(parents=True,exist_ok=True)
            path.write_bytes(apk.read(name))
    for name in ['app.imy','requirements-common.imy']:
        (target/name).write_bytes(apk.read('assets/chaquopy/'+name))
`;
execFileSync(python,['-B','-I','-S','-X','utf8','-c',extract],{cwd:here,windowsHide:true});
const bootstrap=String.raw`
import sys,os
sys.path[:0]=[os.path.abspath(name) for name in ('app.imy','requirements-common.imy')]
import android_cas
assert 'app.imy' in android_cas.__file__
os.makedirs('session',exist_ok=True)
android_cas.run('{"op":"reset"}','session')
for line in sys.stdin:
    print(android_cas.run(line,'session'),flush=True)
`;
const options={headless:true};
if(!existsSync(chromium.executablePath())) {
  const root=resolve(process.env.LOCALAPPDATA,'ms-playwright');
  for(const folder of readdirSync(root).filter(n=>n.startsWith('chromium-')).sort().reverse()) {
    const exe=resolve(root,folder,'chrome-win64/chrome.exe');
    if(existsSync(exe)){options.executablePath=exe;break;}
  }
}
const browser=await chromium.launch(options);
const child=spawn(python,['-B','-I','-S','-X','utf8','-u','-c',bootstrap],{cwd:work,windowsHide:true,stdio:['pipe','pipe','inherit']});
const stream=createInterface({input:child.stdout})[Symbol.asyncIterator]();
const calls=[],errors=[];
const p=await browser.newPage({viewport:{width:360,height:752},deviceScaleFactor:2,isMobile:true,hasTouch:true});
p.setDefaultTimeout(16000);
p.on('pageerror',e=>errors.push(e.message));
await p.exposeFunction('requestCAS',async raw=>{
  calls.push(JSON.parse(raw).op);
  child.stdin.write(raw+'\n');
  const result=await stream.next();
  assert(!result.done);
  return result.value;
});
await p.addInitScript(()=>{
  window.imeLog=[];
  window.ArcDevice={
    read:()=>sessionStorage.getItem('test')||'{}',
    save:text=>{sessionStorage.setItem('test',text);return true;},
    ime:key=>imeLog.push(key),
    run:(id,raw)=>requestCAS(raw).then(reply=>window.arcResponse(id,reply))
  };
});
const base='https://appassets.androidplatform.net/';
await p.route('**/*',route=>{
  const url=route.request().url();
  if(!url.startsWith(base)) {errors.push(url);return route.abort();}
  const name=new URL(url).pathname.slice(1);
  const file=resolve(work,'assets',name);
  if(!/^(web|android)\/[a-z0-9/_\-.]+$/i.test(name)||name.includes('..')||!existsSync(file)) return route.fulfill({status:404,body:''});
  const contentType={js:'text/javascript',css:'text/css',html:'text/html',svg:'image/svg+xml'}[name.split('.').at(-1)];
  return route.fulfill({status:200,contentType,body:readFileSync(file)});
});
const tap=s=>p.tap(s);
const pad=async(...keys)=>{for(const key of keys) await p.locator('#pad [data-key="'+key+'"]').last().tap();};
const fn=index=>tap('[data-fn=F'+index+']');
const source=()=>p.locator('.editor').getAttribute('data-source');
const ime=(action,text='')=>p.evaluate(([action,text])=>arcInput(action,text),[action,text]);
const shot=name=>p.screenshot({path:resolve(work,name+'.png')});
try {
  await p.goto(base+'android/index.html');
  await p.waitForSelector('.tile.statistics');
  assert.deepEqual(await p.locator('.tile-name').allTextContents(),['CAS 计算','图形','统计','设置']);
  assert.equal(calls[0],'inspect');
  await tap('.tile.cas');await tap('.editor');
  await ime('commit','x²');
  await pad('delete');assert.equal(await source(),'((x)^(2))');
  await pad('delete');assert.equal(await source(),'((x)^(□))');
  await pad('delete');assert.equal(await source(),'x');
  await pad('clear','f2');
  await tap('.template-key[data-template="sqrt"]');
  assert.equal(await source(),'sqrt(□)');
  await pad('clear');
  await tap('.editor');await ime('commit','phys(G)*1e11');await ime('exec');
  await p.waitForSelector('.history-answer');
  assert.equal(await p.locator('.answer-note').count(),0);
  for(const [input,expected] of [['a:=x^2','x^2'],['diff(a,x)','2*x'],['assume(x,positive)','x'],
    ['diff(a,x)','2*x'],['a-x^2','0'],['clear(x)','x'],['diff(a,x)','2*x']]) {
    await p.keyboard.type(input);await p.keyboard.press('Enter');
    await p.locator('.editor[data-source=""]').waitFor();
    assert.equal(await p.locator('.history-answer').last().getAttribute('data-value'),expected,input);
  }
  console.log('PASS seven natural-input assumption checks from APK');
  await pad('menu','txt:3');
  await tap('.editor');await ime('commit','1\t=2*X1+1\t1\n2\t=2*X2+1\t2\n3\t=2*X3+1\t1');
  await p.waitForSelector('[data-cell="Y3"][title="7"]');
  await shot('table');
  await fn(2);await tap('[data-item="0"]');
  await p.waitForSelector('[data-metric="b"][data-value="2"]');
  await fn(6);await p.waitForSelector('.stat-chart');await shot('regression');
  await p.evaluate(()=>{arcBack();arcBack();});
  await tap('[data-cell=Y2]');await tap('.expand');
  await tap('.app-key[data-command="txt:5"]');
  assert.equal(await source(),'5');
  await p.evaluate(()=>arcFlush());
  await p.reload();
  await tap('.tile.statistics');
  await p.waitForSelector('[data-cell="Y2"][title="5"]');
  assert.equal(await source(),'5');
  await tap('.app-key[data-command="exec"]');
  await fn(1);await tap('[data-item="2"]');
  await p.waitForSelector('[data-metric="r"][data-value="1"]');
  assert.equal(await p.locator('[data-metric=n]').getAttribute('data-value'),'4');
  await p.keyboard.press('F9');await p.keyboard.press('F4');
  await tap('[data-setting=capacity]');await tap('[aria-label="增加计算历史"]');
  assert.deepEqual(await p.locator('.capacity-value').allTextContents(),['110','10']);
  await fn(1);
  await tap('[data-setting=systemKeyboard]');await tap('[data-item="1"]');
  assert((await p.evaluate(()=>imeLog)).includes('disable'));
  await tap('[data-setting=reset]');await fn(1);
  await tap('.tile.statistics');
  assert.equal(await source(),'');
  assert.equal(await p.locator('[data-cell=Y2]').textContent(),'');
  assert.deepEqual(errors,[]);
  console.log('PASS signed APK assets, archived Python, home shortcuts, templates, IME events, DEL, statistics, fit, chart, reload, storage, reset');
} catch(error) {
  console.error(await p.locator('#display').innerText({timeout:2000}).catch(()=>''));
  await shot('failure').catch(()=>{});
  throw error;
} finally {
  child.stdin.end();
  await browser.close();
}
