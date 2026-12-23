// Only a different activated build can trigger a reload. Keep checks off the
// startup path and let an active calculation commit its result before leaving.
export function watchUpdates(service) {
  const current=document.documentElement.dataset.build;
  let app, next, timer, refreshing=false;
  async function refresh() {
    clearTimeout(timer);
    if(!app || !next || next===current || refreshing || app.persist.paused) return;
    if(app.client.job) {timer=setTimeout(refresh,200);return;}
    refreshing=true;
    if(!app.persist.available || !await app.persist.flush()) {
      app.toast('新版已就绪，记录未保存，请保存所需内容后手动刷新',true);
      return;
    }
    location.reload();
  }
  service.addEventListener('message',event=>{
    if(event.source!==service.controller || event.data?.type!=='arc:build') return;
    event.ports[0]?.postMessage('received');
    next=event.data.build;
    refresh();
  });
  const probe=()=>service.controller?.postMessage({type:'arc:check'});
  service.addEventListener('controllerchange',probe);
  probe();
  const controlled=!!service.controller;
  service.register('/sw.js',{updateViaCache:'none'}).then(registration=>{
    const check=()=>{
      if(!registration.installing && navigator.onLine) registration.update().catch(()=>{});
    };
    if(controlled) check();
    window.addEventListener('online',check);
    document.addEventListener('visibilitychange',()=>{
      if(!document.hidden) check();
    });
  }).catch(()=>console.warn('当前环境无法启用离线缓存'));
  return shell=>{app=shell;refresh();};
}
