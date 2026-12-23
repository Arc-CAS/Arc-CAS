import {historySession} from '../web/history.js';
import {optionsFor} from './settings.js';

function load() {
  try {
    const raw=JSON.parse(ArcDevice.read());
    if(raw?.readError) throw Error();
    if(raw?.version===1) return raw;
    return {};
  } catch {return {readError:true};}
}

export function restore(field,snapshot) {
  if(!snapshot?.root || !Array.isArray(snapshot.root)) return;
  try {
    const copy=JSON.parse(JSON.stringify(snapshot));
    const same=copy.mode===field.mode;
    field.load(same?copy.root:field.converter.write(copy.root,true));
    if(same) field.locate(copy.path,copy.pos,copy.anchor);
    field.undoStack.length=0;
  } catch {field.load('');}
}

function storage() {
  const cache=load();
  const session=historySession(cache);
  delete cache.history;
  delete cache.drawings;
  let timer,ui,previous='';
  function flush() {
    clearTimeout(timer);
    if(!ui) return false;
    const snapshot={
      version:1,options:ui.options,history:session.history,state:ui.client.state,
      draft:ui.pages.cas.draft(),graph:ui.pages.graph.snapshot(),
      drawings:session.drawings,limits:session.limits,extensions:ui.pageData()
    };
    const encoded=JSON.stringify(snapshot);
    if(encoded===previous) return true;
    if(!ArcDevice.save(encoded)) {
      ui.toast('记录未保存，请检查设备剩余空间',true);
      return false;
    }
    previous=encoded;
    return true;
  }
  function schedule() {
    clearTimeout(timer);
    timer=setTimeout(flush,140);
  }
  function clear() {
    session.drawings.length=0;
    cache.graph=cache.draft=cache.state=cache.extensions=null;
    session.history.length=0;
    session.clipboard=null;
  }
  function options(target,registry) {
    target.systemKeyboard=true;
    for(const [key,,allowed] of optionsFor(registry)) {
      const value=cache.options?.[key];
      if(allowed?.some(([v])=>v===value)) target[key]=value;
    }
  }
  function install(shell) {
    ui=shell;
    ui.persist=api;
    window.arcFlush=flush;
    window.addEventListener('pagehide',flush);
    document.addEventListener('visibilitychange',()=>{if(document.hidden)flush();});
    document.addEventListener('formula-change',schedule);
    if(cache.readError) setTimeout(()=>ui.toast('本机记录读取失败',true),10);
  }
  const api={cache,session,flush,schedule,clear,options,install};
  return api;
}

export const persistence={id:'android-storage',api:1,setup(r){
  const store=storage();
  r.add('storage','android',store);
  r.add('storage','session',()=>store.session);
  r.add('storage','persistent',{cache:store.cache,restore});
  r.add('mount','persistence',store.install);
}};

// Only decorate public page/field boundaries. Core editor, expression
// conversion, template rendering and history navigation are reused unchanged.
export function persistedCAS(factory) {
  return ui=>{
    const store=ui.registry.get('storage','android');
    store.options(ui.options,ui.registry);
    const page=factory(ui);
    const render=page.render;
    let field=render().field;
    restore(field,store.cache.draft);
    page.render=()=>{
      const frame=render();
      field=frame.field;
      return frame;
    };
    const reset=page.reset;
    page.reset=()=>{reset();field=render().field;};
    page.draft=()=>field.snapshot();
    return page;
  };
}
