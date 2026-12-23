import {constants} from '../web/constants.js';
import {records} from '../web/history.js';
import {Shell,Registry} from '../web/core.js';
import {keypad} from '../web/keypad.js';
import {home,about} from '../web/home.js';
import {catalog} from '../web/catalog.js';
import {editing} from '../web/input.js';
import {cas} from '../web/cas.js';
import {canvasRenderer} from '../web/plot.js';
import {graph} from '../web/graph.js';
import {touch} from '../web/compact.js';
import {appLayout} from '../web/app-layout.js';
import {notation,editor} from '../web/math/plugin.js';
import {analysis} from '../web/analysis.js';
import {templates} from '../web/templates.js';
import {scrolling} from '../web/scroll.js';
import {results} from '../web/results.js';
import {createStorage,workspace} from './storage.js';
import {transport} from './transport.js';
import {settings,restoreOptions} from './settings.js';
import {viewport} from './viewport.js';
import {keyboard} from './keyboard.js';
import {smallWindow} from './window.js';
import {watchUpdates} from './updates.js';

class BrowserRegistry extends Registry {
  add(group,key,value) {
    if(group==='page' && key==='cas') value=workspace(value);
    if(group==='page' && key==='home') {
      const create=value;
      value=ui=>{restoreOptions(ui);return create(ui);};
    }
    if(this.owner==='home' && group==='page' && key==='settings') return;
    if(this.owner==='editing' && group==='command' && key==='reset') return;
    super.add(group,key,value);
  }
  use(...plugins) {
    for(const p of plugins) {this.owner=p.id;super.use(p);}
    this.owner=null;
    return this;
  }
}

class BrowserShell extends Shell {
  get sessionData(){return this.registry.get('storage','browser');}
  setLayout(layout) {
    this.layout.set(layout);
    this.draw();
  }
  press(key,mod) {
    if(!this.persist.paused) super.press(key,mod);
  }
  header() {
    const engine=document.getElementById('engine');
    super.header();
    this.status.querySelector('h1').after(engine);
    if(this.windowButton && !this.client.job && !this.stack.length) {
      this.status.querySelector('.indicators').prepend(this.windowButton());
    }
    this.persist?.schedule();
  }
  list(title,items,options) {
    if(title==='使用帮助') {
      items=items.slice(0,-1);
      items.push({label:'浏览器记录与键盘',run:()=>this.message('浏览器记录与键盘',[
        this.recordLabels('计算','绘图')+'与设置保存在当前浏览器。可在设置里查看绘图记录或清空数据。清除站点数据也会移除记录。',
        '触摸输入栏可以调出系统键盘。在设置里关闭「允许弹出系统自带键盘」可仅用计算器面板。'
      ])});
      items.push(about(this,'网页版 · 数学引擎在界面就绪后加载，算式在本机处理。'));
    }
    return super.list(title,items,options);
  }
}

async function start() {
  let activation,updates;
  // Browsers with site storage disabled may throw on property access.
  try {
    const service=navigator.serviceWorker;
    if(service && !service.controller) {
      activation=new Promise(resolve=>{
        const finish=()=>{
          clearTimeout(timer);
          service.removeEventListener('controllerchange',finish);
          resolve();
        };
        const timer=setTimeout(finish,1500);
        service.addEventListener('controllerchange',finish);
      });
    }
    if(service) updates=watchUpdates(service);
  } catch { /* Offline cache is optional. */ }
  const registry=new BrowserRegistry().use(
    await createStorage(),transport,results,scrolling,keypad,home,notation,editor,templates,
    catalog,editing,cas,canvasRenderer,graph,analysis,touch,viewport,keyboard,settings,smallWindow,appLayout,constants,records
  );
  registry.get('storage','browser').activation=activation;
  await registry.optionalPages();
  const app=new BrowserShell(registry);
  app.client.ui=app;
  const route=app.sessionData.cache.route;
  if(Object.hasOwn(app.pages,route) && !['home','settings'].includes(route)) app.go(route);
  updates?.(app);
  document.querySelector('#stage').removeAttribute('inert');
  document.querySelector('#boot').hidden=true;
}
start().catch(error=>{
  console.error(error);
  document.querySelector('#boot').textContent='无法启动，请刷新页面或使用新版浏览器';
});
