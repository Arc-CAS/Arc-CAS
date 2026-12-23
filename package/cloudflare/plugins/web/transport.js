const emptyState=()=>({variables:{},functions:{},assumptions:{},memory:'0',hasAns:false});

class BrowserCAS {
  job=null;
  worker=null;
  counter=0;
  phase='idle';
  constructor(store) {
    this.store=store;
    this.snapshot=typeof store.cache.math==='string'?store.cache.math:'';
    this.state=this.snapshot && store.cache.state?.variables?store.cache.state:emptyState();
  }
  async send(route) {
    if(route==='open') this.start();
    else if(route==='drop') this.drop();
    else throw Error('未知网页操作');
    return {ok:true};
  }
  drop() {this.store.flush();this.stop();}
  status(phase,label='') {
    this.phase=phase;
    const bar=document.getElementById('engine');
    bar.dataset.phase=phase;
    bar.textContent=label;
    bar.hidden=!label;
  }
  start() {
    if(this.phase!=='idle') return;
    this.status('loading','加载数学引擎');
    let worker;
    try {worker=new Worker(new URL('./worker.js',import.meta.url));}
    catch {
      this.stop('无法启动计算线程，请使用支持 WebAssembly 的现代浏览器');
      return;
    }
    this.worker=worker;
    this.timer=setTimeout(()=>this.stop('加载超时，请检查网络后重试'),120000);
    worker.onmessage=({data})=>{
      if(this.worker!==worker) return;
      if(data.kind==='stage') this.status('loading',data.label);
      if(data.kind==='ready') {
        clearTimeout(this.timer);
        this.status('ready');
        if(data.warning) this.ui?.toast(data.warning,true);
        this.dispatch();
      } else if(data.kind==='result' && this.ticket?.id===data.id) {
        clearTimeout(this.timer);
        const {result}=data;
        if(result.ok) {
          if('snapshot' in result) this.snapshot=result.snapshot;
          this.state=result.state;
          this.ticket.resolve(result);
        } else this.ticket.reject(Error(result.error));
      } else if(data.kind==='error') {
        console.warn('CAS Worker:',data.reason);
        this.stop(this.phase==='ready'?'计算线程异常，请重新计算':'数学引擎加载失败，请检查网络后重试');
      }
    };
    worker.onerror=()=>{if(this.worker===worker)this.stop('数学引擎启动失败，请使用支持 WebAssembly 的现代浏览器');};
    // Allow a fresh cache to claim this page while the Worker starts.
    Promise.resolve(this.store.activation).then(()=>{
      if(this.worker===worker) worker.postMessage({kind:'start',snapshot:this.snapshot});
    });
  }
  dispatch() {
    if(!this.ticket || this.phase!=='ready') return;
    const {id,payload}=this.ticket;
    this.timer=setTimeout(()=>this.stop('计算超时，已停止。请分步计算或缩小范围'),18000);
    this.worker.postMessage({kind:'run',id,payload});
  }
  stop(reason) {
    clearTimeout(this.timer);
    this.worker?.terminate();
    this.worker=null;
    this.status('idle');
    if(this.ticket) this.ticket.reject(Error(reason||'计算已取消'));
    else if(reason) this.ui?.toast(reason,true);
  }
  cancel() {this.stop('计算已取消');}
  async run(ui,op,data={},background=op==='coordinates') {
    if(this.reading) await this.reading;
    if(this.job) throw Error('正在计算，可按 EXIT 取消');
    this.ui=ui;
    if(op==='reset') {
      this.stop();
      this.snapshot='';
      this.state=emptyState();
      ui.header();
      return {ok:true,state:this.state};
    }
    const id=++this.counter;
    this.job=id;
    this.operation=op;
    let release;
    if(background) this.reading=new Promise(resolve=>{release=resolve;});
    else ui.header();
    try {
      const result=await new Promise((resolve,reject)=>{
        this.ticket={id,resolve,reject,payload:{op,options:{...ui.options},...data}};
        if(this.worker) this.dispatch();
        else this.start();
      });
      if(result.warning) setTimeout(()=>ui.toast(result.warning,true),60);
      return result;
    } finally {
      this.ticket=null;
      this.job=this.operation=null;
      if(release) { this.reading=null; release(); }
      else {
        ui.header();
        this.store.schedule();
      }
    }
  }
}
export const transport={id:'browser-cas',api:1,needs:['browser-storage'],setup(r){
  r.add('transport','cas',()=>new BrowserCAS(r.get('storage','browser')));
  r.add('display','default',{ratio:'4/3'});
}};
