import {el,span,icon,button,ensureInView} from './ui.js';

export const defaults={angle:'rad',domain:'real',mode:'natural',digits:12,precision:32,layout:'joined',decimal:false,expert:false,lite:false};
export const panelLayouts=r=>[['joined','一体'],['split','分离'],['screen','仅屏幕'],
  ...r.all('layout').map(({id,label})=>[id,label])];
export class Registry {
  plugins=new Set();
  groups=new Map();
  use(...plugins) {
    for (const p of plugins) {
      if (p.api!==1 || this.plugins.has(p.id) || p.needs?.some(k=>!this.plugins.has(k))) throw Error('插件不兼容 '+p.id);
      p.setup(this);
      this.plugins.add(p.id);
    }
    return this;
  }
  add(group,key,value) {
    if (!this.groups.has(group)) this.groups.set(group,new Map());
    const map=this.groups.get(group);
    if (map.has(key)) throw Error('重复注册 '+group+'/'+key);
    map.set(key,value);
  }
  get(group,key) { return this.groups.get(group)?.get(key); }
  all(group) { return [...(this.groups.get(group)?.values()||[])]; }
  async optionalPages() {
    for(const name of (document.documentElement.dataset.pages||'').split(' ')) {
      if(!/^[a-z][a-z0-9-]*$/.test(name)) continue;
      const style=el('link');
      style.rel='stylesheet';
      style.href=new URL('./'+name+'/style.css',import.meta.url).href;
      try {
        const css=new Promise((resolve,reject)=>{
          style.onload=resolve;
          style.onerror=reject;
          document.head.append(style);
        });
        const [module]=await Promise.all([import('./'+name+'/index.js'),css]);
        this.use(module.default);
      } catch(error) {
        style.remove();
        console.warn('可选页面未加载',name,error);
      }
    }
  }
}

const identifier=()=>Array.from(crypto.getRandomValues(new Uint32Array(4)),n=>n.toString(36)).join('-');
class Client {
  sid=identifier();
  job=null;
  state={variables:{},functions:{},assumptions:{},memory:'0',hasAns:false};
  async send(route,data={},keepalive=false) {
    let response;
    try {
      response=await fetch('/api/'+route,{method:'POST',headers:{'Content-Type':'application/json'},
        body:JSON.stringify({...data,sid:this.sid}),keepalive});
    } catch { throw Error('未连接计算服务，请检查本地程序'); }
    if(!response.ok) throw Error('计算服务未响应，请重新启动');
    return response.json();
  }
  async run(ui,op,data={},background=op==='coordinates') {
    if(this.reading) await this.reading;
    if(this.job) throw Error('正在计算，可按 EXIT 取消');
    const job=identifier();
    this.job=job;
    this.operation=op;
    let release;
    if(background) this.reading=new Promise(resolve=>{release=resolve;});
    else ui.header();
    try {
      const result=await this.send('run',{op,job,options:ui.options,...data});
      if (job!==this.job) throw Error('计算已取消');
      if(!result.ok) throw Error(result.error);
      this.state=result.state;
      return result;
    } finally {
      if(this.job===job) this.job=null;
      this.operation=null;
      if(release) {this.reading=null;release();}
      else ui.header();
    }
  }
  async cancel() {
    if (this.job) await this.send('cancel',{job:this.job});
  }
  drop() { return this.send('drop',{},true).catch(()=>{}); }
}

export const local={
  id:'local',api:1,
  setup(r) {
    r.add('transport','cas',()=>new Client());
    r.add('storage','session',()=>r.get('history','session')?.()??{history:[],clipboard:null});
    r.add('display','default',{ratio:'4/3'});
  }
};

export const soft=(label,run,accent=false)=>({label,run,accent});
export const isArrow=key=>['left','right','up','down'].includes(key);
export const step=key=>['left','up','prev'].includes(key)?-1:1;
export const wrap=(value,n)=>(value%n+n)%n;

export class Shell {
  layer='';
  options={...defaults};
  route='home';
  stack=[];
  keys=[];
  pages={};
  constructor(registry) {
    this.registry=registry;
    // Android restores and renders persisted history in its page factory.
    this.results=registry.get('display','results')(this);
    this.client=registry.get('transport','cas')();
    this.session=registry.get('storage','session')();
    this.device=document.querySelector('#device');
    this.display=document.querySelector('#display');
    this.body=document.querySelector('#content');
    this.status=document.querySelector('#status');
    this.footer=document.querySelector('#softkeys');
    this.notice=document.querySelector('#toast');
    this.display.style.setProperty('--screen-ratio',registry.get('display','default').ratio);
    const params=new URLSearchParams(location.search);
    this.options.lite=params.get('lite')==='1' || (!params.has('lite') && navigator.hardwareConcurrency<=2);
    const fixed=/^(\d{3,4})x(\d{3,4})$/.exec(params.get('display'));
    if (fixed) {
      this.options.layout='screen';
      this.fixed={w:Number(fixed[1]),h:Number(fixed[2])};
    } else if (panelLayouts(registry).some(([id])=>id===params.get('layout'))) this.options.layout=params.get('layout');
    for (const create of registry.all('page')) {
      const p=create(this);
      this.pages[p.id]=p;
    }
    for (const install of registry.all('mount')) install(this);
    window.addEventListener('pagehide',()=>this.client.drop());
    window.addEventListener('pageshow',e=>{ if(e.persisted) location.reload(); });
    this.observer=new ResizeObserver(()=>{this.fieldElement?.reveal(); this.view.resize?.();});
    this.observer.observe(this.display);
    this.notice.addEventListener('click',()=>this.hideNotice());
    this.draw();
    // Let each transport warm its engine after the first view is mounted.
    this.guard(()=>this.client.send('open'));
  }
  get view() {return this.stack.at(-1)||this.pages[this.route];}
  notifyPages(method,...args) {
    for(const page of Object.values(this.pages)) page[method]?.(...args);
  }
  pageData() {
    const saved={...this.registry.get('storage','persistent')?.cache.extensions};
    for(const page of Object.values(this.pages)) if(page.save) saved[page.id]=page.save();
    return saved;
  }
  recordLabels(...base) {
    return [...base,...Object.values(this.pages).map(page=>page.dataLabel)].filter(Boolean).join('、');
  }
  editor(mode=this.options.mode) {return this.registry.get('editor','default')(mode);}
  render(name,...args) {return this.registry.get('renderer',name)(...args);}
  invoke(key,...args) {return this.registry.get('command',key)(this,...args);}
  guard(fn) {
    try {
      const result=fn();
      if(result?.catch) result.catch(e=>this.error(e));
      return result;
    } catch(e) {this.error(e);}
  }
  error(error) {
    this.fieldElement?.redraw();
    this.view.edited?.();
    this.toast(error.message||'操作未完成',true);
  }
  go(route) {
    if(!this.pages[route]) return;
    this.pages[this.route].leave?.();
    this.stack=[];
    this.route=route;
    this.clearLayer();
    this.hideNotice();
    this.pages[route].enter?.();
    this.draw();
  }
  open(sheet) { this.stack.push(sheet); this.draw(); }
  back() {
    if(this.stack.length) {
      const old=this.stack.pop();
      old.close?.();
      this.draw();
    } else this.go('home');
  }
  dismiss() {this.stack=[]; this.draw();}
  clearLayer() {
    this.layer='';
    this.device.dataset.layer='';
  }
  setLayout(layout) {
    this.options.layout=layout;
    this.draw();
  }
  draw() {
    this.hideNotice();
    const layout=this.options.layout;
    this.device.dataset.layout=layout;
    this.device.toggleAttribute('data-lite',this.options.lite);
    this.device.dataset.page=this.route;
    this.device.toggleAttribute('data-fixed',!!this.fixed && layout==='screen');
    if (this.fixed) {
      this.device.style.setProperty('--fixed-width',this.fixed.w+'px');
      this.display.style.setProperty('--screen-ratio',layout==='screen'?this.fixed.w+'/'+this.fixed.h:this.registry.get('display','default').ratio);
    }
    const frame=this.view.render();
    this.title=frame.title;
    this.field=frame.field;
    this.fieldElement=frame.area;
    this.body.replaceChildren(frame.body);
    this.panel?.sync();
    this.header();
    this.setKeys(frame.keys,frame.caption);
    this.fieldElement?.reveal();
    frame.ready?.();
    this.scrolling?.sync();
  }
  setKeys(keys=[],caption=null) {
    this.keys=keys;
    this.footer.hidden=!this.keys.length;
    this.footer.replaceChildren();
    this.keys.forEach((item,i)=>{
      if (!item) return;
      const b=button(item.label,()=>this.press('f'+(i+1)),'soft'+(item.accent?' accent':''));
      b.style.gridColumn=String(i+1);
      b.dataset.fn='F'+(i+1);
      b.title='F'+(i+1)+' · '+item.label;
      this.footer.append(b);
    });
    if(caption) this.footer.append(caption);
  }
  header() {
    const home=this.route==='home'&&!this.stack.length;
    const active=this.options.layout==='screen';
    const left=home?span('logo',icon('brand')):button(icon(this.stack.length?'back':'home'),()=>this.back(),'status-icon',this.stack.length?'返回':'主菜单');
    const title=el('h1','',this.title||'弧光 CAS 计算');
    const meta=el('div','indicators');
    if(this.client.job && !this.client.reading) {
      meta.append(button([span('spinner'),'停止'],()=>this.guard(()=>this.client.cancel()),'running','停止计算'));
    } else {
      if (this.client.state.memory!=='0') meta.append(span('memory-lit','M'));
      if (this.layer) meta.append(span('layer-lit',this.layer==='shift'?'S':this.layer==='alpha'?'A':'A↑'));
      else meta.append(button(this.results.label,()=>this.toggleDecimal(),'mode-status','切换精确与近似'));
      meta.append(button(this.options.angle.toUpperCase(),()=>this.changeAngle(),'mode-status angle','切换弧度和角度'));
    }
    if (active && this.field && !this.view.compact && this.registry.get('command','compact')) {
      meta.append(button(icon('keyboard'),()=>this.invoke('compact'),'status-icon inline-keyboard','打开屏内键盘'));
    }
    const expanded=this.panel?this.panel.active:active;
    meta.append(button(icon(expanded?'collapse':'expand'),()=>this.panel?this.panel.toggle():this.setLayout(active?'joined':'screen'),
      'status-icon expand',expanded?'显示完整面板':this.panel?'大屏 APP':'仅显示屏幕'));
    this.status.replaceChildren(left,title,meta);
  }
  changeAngle() {
    this.options.angle=this.options.angle==='rad'?'deg':'rad';
    this.header();
    this.notifyPages('settingsChanged');
    this.toast(this.options.angle==='rad'?'弧度制 · π rad = 180°':'角度制 · 180° = π rad');
  }
  toggleDecimal() {
    this.results.toggle();
  }
  toast(message,warn=false) {
    this.hideNotice();
    this.notice.textContent=message;
    this.notice.className=warn?'warn':'';
    this.notice.hidden=false;
    this.timer=setTimeout(()=>this.hideNotice(),warn?5200:2500);
  }
  hideNotice() {clearTimeout(this.timer);this.notice.hidden=true;}
  press(key,mod={}) {
    this.guard(()=>{
      this.hideNotice();
      if(key==='shift'||key==='alpha') {
        this.layer=key==='alpha' && this.layer==='alpha'?'alpha-lock':this.layer.startsWith(key)?'':key;
        this.device.dataset.layer=this.layer;
        this.header();
        return;
      }
      if(this.layer && this.layer!=='alpha-lock') {this.clearLayer();this.header();}
      if (key==='menu') return this.go('home');
      if (key==='settings') return this.go('settings');
      if (key==='angle') return this.changeAngle();
      if (key==='toggle') return this.toggleDecimal();
      if (key==='exit' && this.client.job && !this.client.reading) return this.client.cancel();
      if (/^f[1-6]$/.test(key) && this.keys.length) return this.keys[Number(key.slice(1))-1]?.run();
      const handled=this.view.press?.(key,mod);
      if(handled) return handled;
      if(key==='exit') return this.back();
      if(this.field) return this.invoke('input',key,mod);
    });
  }
  copy(cut=false) { return this.invoke('copy',cut); }
  paste(data) { return this.guard(()=>this.view.paste?.(data) || this.invoke('paste',data)); }
  list(title,items,opts={}) {
    let index=opts.index||0;
    const choose=i=>this.guard(()=>items[i].run?.(i));
    const ui=this;
    function select(next) {
      index=wrap(next,items.length);
      ui.draw();
    }
    this.open({
      render() {
        const list=el('div','list-body '+(opts.className||''));
        items.forEach((item,i)=>{
          const hint=typeof item.hint==='function'?item.hint():item.hint;
          const label=typeof item.label==='function'?item.label():item.label;
          const name=span('item-text',span('item-name',label),hint?span('item-hint',hint):null);
          const value=typeof item.value==='function'?item.value():item.value;
          const design=item.mark?span('item-mark',item.mark):null;
          const b=button([design,name,value!=null?span('item-value',value):null,item.arrow===false?null:icon('more')],
            ()=>{index=i;choose(i);},'list-item'+(index===i?' current':''));
          b.dataset.item=String(i);
          list.append(b);
        });
        const keys=[soft(opts.action||'选择',()=>choose(index),true),soft('返回',()=>ui.back()),...(opts.keys?.(()=>index,select)||[])];
        return {body:list,title,keys,ready:()=>ensureInView(list,list.children[index])};
      },
      press(key) {
        if (isArrow(key) || key==='next' || key==='prev') select(index+step(key));
        else if (key==='exec') choose(index);
        else if (/^txt:[1-9]$/.test(key)&&items[key.at(-1)-1]) {index=Number(key.at(-1))-1;choose(index);}
        else if (key==='delete') ui.back();
        else return false;
        return true;
      }
    });
  }
  message(title,text,action=null) {
    const ui=this;
    const done=()=>{ui.back();return action?.run();};
    let body;
    this.open({
      render(){
        body=el('div','message',...(Array.isArray(text)?text:[text]).map(t=>el('p','',t)));
        const keys=[soft(action?.label||'知道了',done,true)];
        if(action) keys.push(soft('取消',()=>ui.back()));
        return {body,title,keys};
      },
      press(key) {
        if (key==='exec') ui.guard(done);
        else if (isArrow(key)) body.scrollTop+=step(key)*body.clientHeight*.6;
        else return false;
        return true;
      }
    });
  }
}
