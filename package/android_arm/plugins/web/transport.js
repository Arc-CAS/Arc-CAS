// No HTTP server or fetch. Requests are passed to a private bound service.
let sequence=0;
const pending=new Map();
window.arcResponse=(id,raw)=>{
  const ticket=pending.get(id);
  if(!ticket) return;
  pending.delete(id);
  try {
    const response=JSON.parse(raw);
    if(!response.ok) throw Error(response.error||'计算未完成');
    ticket.resolve(response);
  } catch(e) {ticket.reject(e);}
};

export class NativeClient {
  state={variables:{},functions:{},assumptions:{},memory:'0',hasAns:false};
  job=null;
  constructor(state) {
    if(state) this.state=state;
  }
  request(id,payload) {
    return new Promise((resolve,reject)=>{
      pending.set(id,{resolve,reject});
      ArcDevice.run(id,JSON.stringify(payload));
    }).finally(()=>pending.delete(id));
  }
  send(route) {
    if (route==='open') {
      // Bind the service and restore Python state without creating a user job.
      if(!this.warming) {
        this.warmId=++sequence;
        this.warming=this.request(this.warmId,{op:'inspect'}).then(result=>{
          this.state=result.state;
          if(result.warning) this.warning=result.warning;
        }).catch(()=>{}).finally(()=>{this.warmId=null;});
      }
      return this.warming.then(()=>({ok:true}));
    }
    if (route==='drop') return this.drop();
    throw Error('不支持此操作');
  }
  drop() { window.arcFlush?.();return Promise.resolve({ok:true}); }
  cancel() {
    if(!this.job) return;
    this.cancelled=this.job;
    ArcDevice.cancel(this.warmId||this.job);
  }
  async run(ui,op,data={},background=op==='coordinates') {
    if(this.reading) await this.reading;
    if(this.job) throw Error('正在计算，可按 EXIT 取消');
    const id=++sequence;
    this.job=id;
    this.operation=op;
    let release;
    if(background) this.reading=new Promise(resolve=>{release=resolve;});
    else ui.header();
    try {
      const payload={op,options:{...ui.options},...data};
      if(this.warmId) await this.warming;
      if(this.cancelled===id) throw Error('计算已取消');
      const response=await this.request(id,payload);
      this.state=response.state;
      const warning=response.warning||this.warning;
      this.warning=null;
      if(warning) setTimeout(()=>ui.toast(warning,true),60);
      return response;
    } finally {
      this.job=null;
      this.operation=null;
      if(release) {this.reading=null;release();}
      else {
        ui.header();
        ui.persist?.schedule();
      }
    }
  }
}

export const transport={id:'android-transport',api:1,setup(r){
  r.add('transport','cas',()=>new NativeClient(r.get('storage','android').cache.state));
  r.add('display','default',{ratio:'4/3'});
}};
