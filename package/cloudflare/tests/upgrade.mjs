// Exercise genuine Service Worker activation. Do not register against a live site.
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {existsSync,readFileSync} from 'node:fs';
import {resolve} from 'node:path';
import {preview} from '../preview.mjs';

// Use the original distribution if available. In a fresh checkout also
// exercise release switching with the current files and a second build ID.
function legacySite(work) {
  const zip=resolve('output','Arc-CAS-v0.0.6-Cloudflare.zip');
  if(!existsSync(zip)) return null;
  const directory=resolve(work,'upgrade-006');
  const files=execFileSync(process.env.PYTHON||'python',['-B','-c',`
import hashlib,sys
from pathlib import Path
from zipfile import ZipFile
zip_path=Path(sys.argv[1])
assert hashlib.sha256(zip_path.read_bytes()).hexdigest()==zip_path.with_suffix('.zip.sha256').read_text().split()[0]
root=Path(sys.argv[2]).resolve()
with ZipFile(zip_path) as archive:
    for name in archive.namelist():
        path=(root/name).resolve()
        assert path.is_relative_to(root)
        path.parent.mkdir(parents=True,exist_ok=True)
        path.write_bytes(archive.read(name))
        print(name)
`,zip,directory],{windowsHide:true,encoding:'utf8'}).trim().split(/\r?\n/);
  return new Map(files.map(file=>[file,readFileSync(resolve(directory,file))]));
}

export async function testUpgrade(browser,calculate,work) {
  const legacy=legacySite(work);
  const registered=JSON.parse(readFileSync('output/manifest.json','utf8'));
  const asset=name=>readFileSync(resolve('output/site',name),'utf8');
  const build=/data-build="([a-f0-9]+)"/.exec(asset('index.html'))[1];
  const next='abcde0123456789f';
  let release=legacy?'legacy':'current',requests=[];
  const {server,url}=await preview(0,(_,path)=>requests.push(path),file=>{
    if(release==='legacy') return {bytes:legacy.get(file)||Buffer.from(''),status:legacy.has(file)?200:404};
    if(release==='broken' && file==='web/home.js') return {bytes:Buffer.from('failed'),status:503};
    if(release!=='current' && ['index.html','sw.js'].includes(file)) {
      return {bytes:Buffer.from(asset(file).replaceAll(build,next))};
    }
    return null;
  });
  const context=await browser.newContext();
  const page=await context.newPage();
  const errors=[];
  let loads=0;
  page.on('pageerror',e=>errors.push(e.message));
  page.on('framenavigated',frame=>{if(frame===page.mainFrame()) loads++;});
  page.setDefaultTimeout(35000);
  const ready=async id=>{
    if(id) await page.waitForSelector('html[data-build="'+id+'"]',{state:'attached'});
    await page.waitForSelector('#engine[data-phase=ready]',{state:'attached',timeout:125000});
    await page.evaluate(()=>navigator.serviceWorker.ready.then(()=>true));
  };
  const keys=()=>page.evaluate(()=>caches.keys());
  const check=()=>page.evaluate(async()=>{
    const registration=await navigator.serviceWorker.ready;
    await registration.update();
  });
  const noDownload=()=>assert.deepEqual(requests.filter(path=>/^(\/runtime|\/engine|\/web|\/plugins)\//.test(path)),[]);
  try {
    await page.goto(url+'?layout=app');
    await ready();
    await page.evaluate(()=>caches.open('qingchen-unrelated').then(()=>true));
    await page.click('.tile.cas');
    assert.equal(await calculate(page,'a:=x^2'),'x^2');
    assert.equal(await calculate(page,'assume(x,positive)'),'x');
    await page.keyboard.type('12+');
    await page.waitForTimeout(250);
    const start=loads;
    requests=[];
    if(legacy) {
      assert.equal(await page.getAttribute('html','data-build'),null);
      release='current';
      // Simulate the first visit after deploying over a legacy cache. No
      // update message or explicit registration.update from the test.
      await page.reload({waitUntil:'commit'});
      await ready(build);
      assert.equal(loads,start+2);
      assert.equal(await page.locator('.editor').getAttribute('data-source'),'12+');
      assert.equal(await page.locator('.history-answer').count(),2);
      assert.equal(await calculate(page,'diff(a,x)'),'2*x');
      assert.equal(await calculate(page,'a-x^2'),'0');
      assert(!requests.some(p=>p.includes('pyodide.asm.wasm')));
      assert(requests.some(p=>p.startsWith('/engine/')));
      console.log('PASS v0.0.6 controlled page migrated to',registered.version,'with original state and cached Pyodide');
    }
    assert.deepEqual((await keys()).sort(),['qingchen-app-'+build,'qingchen-unrelated'].sort());
    const before=loads;
    requests=[];
    await page.reload();await ready(build);await check();await page.waitForTimeout(350);
    assert.equal(loads,before+1);
    noDownload();
    release='broken';
    await page.evaluate(async()=>{
      const registration=await navigator.serviceWorker.ready;
      await registration.update().catch(()=>{});
      const pending=registration.installing;
      if(pending) await new Promise(resolve=>pending.addEventListener('statechange',()=>{
        if(['redundant','activated'].includes(pending.state)) resolve();
      }));
    });
    await page.waitForTimeout(350);
    assert(requests.includes('/web/home.js'));
    assert.equal(loads,before+1);
    assert.deepEqual((await keys()).sort(),['qingchen-app-'+build,'qingchen-unrelated'].sort());
    assert.equal(await calculate(page,'diff(a,x)'),'2*x');
    await page.keyboard.type('3+4');
    requests=[];
    release='next';
    await page.evaluate(()=>window.dispatchEvent(new Event('online')));
    await ready(next);
    assert.equal(loads,before+2);
    assert.equal(await page.locator('.editor').getAttribute('data-source'),'3+4');
    assert.equal(await page.evaluate(()=>location.search),'?layout=app');
    assert(!requests.some(p=>p.startsWith('/engine/')||p.startsWith('/runtime/')));
    assert.deepEqual((await keys()).sort(),['qingchen-app-'+next,'qingchen-unrelated'].sort());
    requests=[];
    await check();await page.waitForTimeout(500);
    assert.equal(loads,before+2);
    noDownload();
    // Disconnect the actual origin. Protocol-level offline emulation in
    // some WebKit builds blocks navigation before the worker gets a fetch.
    server.close();
    server.closeAllConnections();
    await page.reload();await ready(next);
    assert.equal(await calculate(page,'a-x^2'),'0');
    assert.deepEqual(errors,[]);
    console.log('PASS same build cache hits, failed install rollback, one live reload, query, saved draft and offline calculation');
  } finally {
    await context.close();
    if(server.listening) server.close();
  }
}
