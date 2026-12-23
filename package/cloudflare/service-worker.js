// Each release has an independent cache. Only activate after a complete install.
const build='@BUILD@';
const key='qingchen-app-'+build;
const core=@CORE@;
const math='/@MATH@';
const runtime='/@RUNTIME@';
const owned=name=>/^qingchen-(?:app-)?[0-9a-f]{16}$/.test(name);
const previous=async()=>(await caches.keys()).filter(name=>owned(name) && name!==key);

async function install() {
  const cache=await caches.open(key);
  const old=await previous();
  try {
    // Mutable URLs must bypass the browser's HTTP cache on a new build.
    await cache.addAll(core.map(path=>new Request(path,{cache:'reload'})));
    const html=await (await cache.match('/')).text();
    if(!html.includes('data-build="'+build+'"')) throw Error('Deployment changed during install');
    if(self.registration.active || old.length) {
      // Engine archives and Pyodide have immutable, versioned paths. Reuse
      // only those exact URLs and stage the new math code before taking over.
      const paths=['pyodide.js','pyodide.asm.js','pyodide.asm.wasm','pyodide-lock.json','python_stdlib.zip'];
      const resources=paths.map(file=>runtime+file).concat(math);
      const sources=await Promise.all(old.map(name=>caches.open(name)));
      await Promise.all(resources.map(async path=>{
        for(const source of sources) {
          const hit=await source.match(path);
          if(hit) return cache.put(path,hit);
        }
        return cache.add(path);
      }));
    }
  } catch(error) {
    await caches.delete(key);
    throw error;
  }
  await self.skipWaiting();
}

function notify(client,legacy) {
  const message={type:'arc:build',build};
  if(!legacy) {client.postMessage(message);return;}
  // v0.0.6 and earlier cannot handle an update message. Give newer pages
  // a chance to acknowledge it before navigating an old document once.
  return new Promise(resolve=>{
    const channel=new MessageChannel();
    const finish=()=>{clearTimeout(timer);channel.port1.close();resolve();};
    const timer=setTimeout(()=>{
      // Do not await navigation here: its fetch waits for activation.
      client.navigate(client.url).catch(()=>{});
      finish();
    },1000);
    channel.port1.onmessage=finish;
    client.postMessage(message,[channel.port2]);
  });
}

async function activate() {
  const old=await previous();
  const legacy=old.some(name=>/^qingchen-[0-9a-f]{16}$/.test(name));
  await self.clients.claim();
  const windows=await self.clients.matchAll({type:'window'});
  await Promise.all(old.map(name=>caches.delete(name)));
  await Promise.all(windows.filter(client=>{
    const url=new URL(client.url);
    return url.origin===self.location.origin && ['/', '/index.html'].includes(url.pathname);
  }).map(client=>notify(client,legacy)));
}

self.addEventListener('install',event=>event.waitUntil(install()));
self.addEventListener('activate',event=>event.waitUntil(activate()));
self.addEventListener('message',event=>{
  if(event.data?.type==='arc:check' && event.source) notify(event.source,false);
});
self.addEventListener('fetch',event=>{
  const req=event.request,url=new URL(req.url);
  if(req.method!=='GET'||url.origin!==self.location.origin) return;
  const path=url.pathname==='/index.html'?'/':url.pathname;
  if(path!==math && !path.startsWith(runtime) && !core.includes(path)) return;
  event.respondWith((async()=>{
    let cache;
    try {
      cache=await caches.open(key);
      const hit=await cache.match(path);
      if(hit) return hit;
    } catch {return fetch(req);}
    const result=await fetch(req);
    if(result.ok && result.type==='basic') {
      try {await cache.put(path,result.clone());} catch { /* Browsing remains available without disk quota. */ }
    }
    return result;
  })());
});
