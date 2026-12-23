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
import {persistence,persistedCAS} from './persistence.js';
import {transport} from './transport.js';
import {keyboard} from './keyboard.js';
import {templateTouch} from './template-touch.js';
import {settings} from './settings.js';

class AndroidRegistry extends Registry {
  add(group,key,service) {
    if(group==='page' && key==='cas') service=persistedCAS(service);
    if(this.owner==='home' && group==='page' && key==='settings') return;
    if(this.owner==='editing' && group==='command' && key==='reset') return;
    super.add(group,key,service);
  }
  use(...plugins) {
    for(const plugin of plugins) {this.owner=plugin.id;super.use(plugin);}
    this.owner=null;
    return this;
  }
}

class AndroidShell extends Shell {
  draw() {
    super.draw();
    this.persist?.schedule();
  }
  header() {
    super.header();
    this.persist?.schedule();
  }
  list(title,items,options) {
    if(title==='使用帮助') {
      items=items.slice(0,-1);
      items.push({label:'本机记录与键盘',run:()=>this.message('本机记录与键盘',[
        this.recordLabels('计算历史','绘图')+'与设置保存在本机。可在设置中清空本机记录。',
        '轻点公式可调出系统键盘。可在设置中关闭「允许弹出系统自带键盘」，仅使用面板。'
      ])});
      items.push(about(this,'Android ARM64 · 本地离线计算'));
    }
    return super.list(title,items,options);
  }
}

const registry=new AndroidRegistry().use(
  persistence,transport,results,scrolling,keypad,home,notation,editor,templates,catalog,
  editing,cas,canvasRenderer,graph,analysis,touch,templateTouch,keyboard,settings,appLayout,constants,records
);
registry.optionalPages().then(()=>{
  const app=new AndroidShell(registry);
  window.arcBack=()=>{
    if(app.route==='home' && !app.stack.length) return false;
    app.press('exit');
    return true;
  };
});
