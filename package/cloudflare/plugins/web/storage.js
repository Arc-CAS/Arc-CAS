import {historySession} from '../web/history.js';
// Persistent values never leave this origin. Store math and UI together
// so the last acknowledged answer matches the tape after a restart.
import {names} from '../web/math/convert.js';

const key='qingchen-cas:v1';
function validTree(seq,depth=0) {
  if(depth>64 || !Array.isArray(seq) || seq.length>4096) return false;
  return seq.every(n=>{
    if(typeof n==='string') return true;
    if(!Array.isArray(n?.slots) || typeof n.k!=='string') return false;
    if(n.k==='matrix') {
      if(![n.rows,n.cols].every(v=>Number.isInteger(v)&&v>0&&v<=12) || n.rows*n.cols!==n.slots.length) return false;
    } else if(n.k==='atom') {
      if(typeof n.value!=='string' || typeof n.label!=='string') return false;
    } else if(n.k==='fn') {
      if(typeof n.name!=='string') return false;
    } else if(!Object.hasOwn(names,n.k) || (n.slots.length!==names[n.k].length &&
      !(n.slots.length===2 && ['integrate','diff','partial'].includes(n.k)))) return false;
    return n.slots.every(slot=>validTree(slot,depth+1));
  });
}
function openDatabase() {
  return new Promise((resolve,reject)=>{
    const task=indexedDB.open('qingchen-cas',1);
    task.onupgradeneeded=()=>task.result.createObjectStore('sessions');
    task.onerror=()=>reject(task.error);
    task.onblocked=()=>reject(Error('blocked'));
    task.onsuccess=()=>resolve(task.result);
  });
}
function access(db,value) {
  return new Promise((resolve,reject)=>{
    const tx=db.transaction('sessions',value===undefined?'readonly':'readwrite');
    const store=tx.objectStore('sessions');
    const op=value===undefined?store.get(key):store.put(value,key);
    tx.oncomplete=()=>resolve(op.result);
    tx.onabort=()=>reject(tx.error);
  });
}

export async function createStorage() {
  let db,cache={},ui,timer,previous='',paused=false,dirty=false,writingNow=false;
  let disabled=false,pending=null;
  try {
    db=await openDatabase();
    cache=await access(db)||{};
    db.onversionchange=()=>db.close();
  } catch {db=null;}
  // WebKit and some mobile browsers can abandon an in-flight IDB
  // transaction when the last document closes. Recover the newer journal.
  try {
    const journal=JSON.parse(localStorage.getItem(key)||'null');
    if(journal?.version===1 && (!db || (journal.savedAt||0)>(cache.savedAt||0))) cache=journal;
  } catch {disabled=!db;}
  if(cache?.version!==1) cache={};
  const session=historySession(cache,validTree);
  delete cache.history;
  delete cache.drawings;
  const remember=()=>({
    version:1,history:session.history,state:ui.client.state,math:ui.client.snapshot,
    options:{...ui.options,layout:ui.layout.preference},route:ui.route,
    draft:ui.pages.cas.draft(),graph:ui.pages.graph.snapshot(),drawings:session.drawings,limits:session.limits,
    extensions:ui.pageData()
  });

  let writing=Promise.resolve(true);
  async function flush() {
    clearTimeout(timer);
    if(disabled) return false;
    if(!ui || paused || !dirty) return writing;
    dirty=false;
    try {
      const data=remember();
      const encoded=JSON.stringify(data);
      if(encoded===previous) return writing;
      previous=encoded;
      data.savedAt=Math.max(Date.now(),(pending?.savedAt||cache.savedAt||0)+1);
      pending=data;
      writingNow=true;
      const write=db?access(db,data):Promise.resolve(localStorage.setItem(key,JSON.stringify(data)));
      writing=write.then(()=>{
        if(pending===data) {
          writingNow=false;
          if(db) {
            try {
              const journal=JSON.parse(localStorage.getItem(key)||'null');
              if(journal && journal.savedAt<=data.savedAt) localStorage.removeItem(key);
            } catch { /* IndexedDB already holds the committed version. */ }
          }
        }
        return true;
      },()=>{
        previous='';
        journal();
        ui.toast('浏览器存储不足，当前记录未保存',true);
        return false;
      });
    } catch {
      previous='';
      ui.toast('浏览器拒绝保存，本次记录可能丢失',true);
      return false;
    }
    return writing;
  }
  function journal() {
    if(!db || !writingNow || paused) return;
    try {localStorage.setItem(key,JSON.stringify(pending));} catch { /* Best effort at page exit. */ }
  }
  function checkpoint() {
    flush();
    journal();
  }
  function schedule() {
    if(paused || !ui || disabled) return;
    dirty=true;
    clearTimeout(timer);
    timer=setTimeout(flush,110);
  }
  function clear() {
    session.history.length=0;
    session.clipboard=null;
    session.drawings.length=0;
    cache.draft=cache.graph=cache.state=cache.math=cache.extensions=null;
    schedule();
  }
  function mount(shell) {
    ui=shell;
    ui.persist=store;
    window.addEventListener('pagehide',checkpoint);
    document.addEventListener('visibilitychange',()=>{if(document.hidden)checkpoint();});
    document.addEventListener('formula-change',schedule);
    if(disabled) setTimeout(()=>ui.toast('浏览器存储不可用，记录仅保留至本次关闭',true),120);
  }
  const store={session,cache,flush,schedule,clear,mount,
    get paused(){return paused;},
    set paused(value){paused=value;},
    get available(){return !disabled;}
  };
  return {id:'browser-storage',api:1,setup(r){
    r.add('storage','browser',store);
    r.add('storage','session',()=>session);
    r.add('storage','persistent',{cache,restore});
    r.add('mount','browser-storage',mount);
  }};
}

export function restore(field,data) {
  if(!data || !validTree(data.root)) return;
  try {
    const same=field.mode===data.mode;
    field.load(same?data.root:field.converter.write(data.root,true));
    if(same && Array.isArray(data.path) && Number.isInteger(data.pos)) {
      field.locate([...data.path],data.pos,data.anchor);
    }
    field.undoStack.length=0;
  } catch {field.load('');}
}

export function workspace(factory) {
  return ui=>{
    const page=factory(ui);
    const original=page.render;
    let field=original().field;
    restore(field,ui.sessionData.cache.draft);
    page.render=()=>{
      const frame=original();
      field=frame.field;
      return frame;
    };
    const clear=page.reset;
    page.reset=()=>{clear();field=original().field;};
    page.draft=()=>field.snapshot();
    return page;
  };
}
