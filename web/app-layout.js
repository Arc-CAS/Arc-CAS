import {button,el,icon,span} from './ui.js';
import {templateItems} from './catalog.js';
import {templateIcon} from './templates.js';

const tabs=[['basic','123','基本计算'],['templates','数学模板','数学模板'],['letters','ABC','字母键盘'],['tools','常用','常用功能']];
const captions={
  '↑':['up','上'],'↓':['down','下'],'←':['left','左'],'→':['right','右'],
  '⌫':['delete','退格'],'AC':['clear','清空输入'],'EXE':['exec','执行'],
  '×':['txt:*'],'÷':['txt:/'],'−':['txt:-'],'π':['tpl:pi'],'√':['tpl:sqrt','平方根'],
  'x²':['tpl:square','平方'],'xⁿ':['tpl:power','任意次幂'],'分数':['tpl:frac'],
  'sin':['tpl:sin'],'cos':['tpl:cos'],'tan':['tpl:tan'],'Ans':['tpl:Ans','上次结果'],
  'ln':['tpl:ln'],'log':['tpl:log10'],'10ˣ':['power10'],'eˣ':['tpl:exp'],'×10ⁿ':['tpl:exp10'],
  'sin⁻¹':['tpl:asin'],'cos⁻¹':['tpl:acos'],'tan⁻¹':['tpl:atan'],'∞':['tpl:inf'],
  'M+':['memory:add'],'M−':['memory:subtract'],'MR':['tpl:M'],'MC':['memory:clear'],
  '≈':['approx','近似计算'],'≔':['txt::=','赋值'],'′':["txt:'"],'空格':['txt: '],
  '上一项':['prev','上一个参数'],'下一项':['next','下一个参数'],'符号':['symbols'],'目录':['catalog'],
  '复位':['txt:0','标准视窗'],
  '撤销':['undo'],'重做':['redo'],'复制':['copy'],'粘贴':['paste'],'全选':['selectAll'],
  '返回':['exit'],'菜单':['menu'],'设置':['settings'],'⇧':['case','切换大小写']
};
const basic=[
  ['sin','cos','tan','x²','√','分数'],
  ['x','π','(',')','AC','⌫'],
  ['7','8','9','÷','←','→'],
  ['4','5','6','×','↑','↓'],
  ['1','2','3','−','=','xⁿ'],
  ['0','.','Ans','+','EXE']
];
const tools=[
  ['sin⁻¹','cos⁻¹','tan⁻¹','ln','log','eˣ'],
  ['10ˣ','×10ⁿ','∞','e','i','≈'],
  ['M+','M−','MR','MC','≔','符号'],
  ['[',']',',',';','′','目录'],
  ['撤销','重做','全选','复制','粘贴','⌫'],
  ['菜单','设置','返回','上一项','下一项','EXE']
];
const wideBasic=[
  ['sin','cos','tan','AC','⌫','7','8','9','÷'],
  ['x²','xⁿ','√','分数','π','4','5','6','×'],
  ['x','(',')','↑','=','1','2','3','−'],
  ['Ans','←','↓','→','返回','0','.','EXE','+']
];
const plotKeys=['菜单','复位','←','↑','↓','→','返回'];
const navigation=['菜单','返回','←','↑','↓','→','EXE'];
const shortNames={log:'对数',system:'方程组',power:'乘方',root:'方根'};
const arrows=['left','right','up','down'];
const glyphs={delete:'M9 5h12v14H9L2 12zM12 9l6 6m0-6-6 6',
  fold:'M3 4h18v11H3zM7 8h.1m3.2 0h.1m3.2 0h.1m3.2 0h.1M9 11.5h6M9 18l3 3 3-3',
  case:'M12 3 2 13h6v8h8v-8h6Z'};
function mark(key) {
  const image=icon(key);
  if(glyphs[key]) image.firstChild.setAttribute('d',glyphs[key]);
  return image;
}

function mount(ui) {
  const device=ui.device;
  let tab='basic',upper=false,collapsed=false,previous=ui.layout?'auto':'joined';
  let dock,bar,body,fold,signature='',wide=false,observer;
  const active=()=>ui.options.layout==='app';

  function toggle() {
    // A compact editor belongs to the screen-only layout. Finish it first.
    const compact=ui.stack.findIndex(sheet=>sheet.compact);
    if(compact>=0) ui.stack.length=compact;
    ui.setLayout(active()?previous:'app');
  }
  function switchTab(id) {
    tab=id;
    refresh();
  }
  function build() {
    body=el('div','app-keys');
    body.id='app-keys';
    bar=el('div','app-tabs');
    bar.setAttribute('role','group');
    bar.setAttribute('aria-label','键盘类型');
    for(const [id,label,title] of tabs) {
      const b=button(label,()=>switchTab(id),'app-tab',title);
      b.dataset.tab=id;
      bar.append(b);
    }
    fold=button('',()=>{
      const tape=ui.body.querySelector('.tape');
      const pinned=tape && tape.scrollHeight-tape.clientHeight-tape.scrollTop<2;
      collapsed=!collapsed;
      refresh();
      if(pinned) tape.scrollTop=tape.scrollHeight;
      ui.fieldElement?.reveal();
    },'app-fold');
    fold.setAttribute('aria-controls',body.id);
    dock=el('section','app-keyboard',el('div','app-toolbar',bar,fold),body);
    dock.id='app-keyboard';
    dock.setAttribute('aria-label','大屏 APP 键盘');
    dock.addEventListener('pointerdown',e=>{
      if(e.pointerType==='mouse') e.preventDefault();
    });
    device.append(dock);
    const measure=()=>{
      wide=(device.clientWidth>=540 && device.clientWidth>device.clientHeight)
        || (device.clientWidth>=315 && device.clientHeight<400);
      refresh();
    };
    observer=new ResizeObserver(measure);
    observer.observe(device);
    measure();
  }
  function openField() {
    if(!ui.stack.length && ui.route==='home') ui.go('cas');
    if(ui.body.querySelector('.cas-page.browsing')) ui.press('exit');
  }
  function press(command) {
    if(command==='case') {upper=!upper;refresh();return;}
    if(!ui.stack.length && ui.route==='home' && (ui.view.shortcut?.(command)??-1)<0 && !arrows.includes(command) &&
        !['exec','exit','menu','settings'].includes(command)) openField();
    ui.press(command);
    if(upper && /^txt:[A-Z]$/.test(command)) {upper=false;refresh();}
  }
  function key(label) {
    const [command,title=label]=captions[label]||['txt:'+label];
    const symbol=arrows.includes(command)||glyphs[command]?mark(command):
      label==='分数'?templateIcon('frac'):label;
    const b=button(symbol,()=>press(command),'app-key',title);
    b.dataset.command=command;
    if(command==='case') b.setAttribute('aria-pressed',String(upper));
    if(command==='exec') b.classList.add('primary');
    else if(command==='clear'||command==='delete') b.classList.add('erase');
    else if(['×','÷','−','+','='].includes(label)) b.classList.add('operator');
    else if(arrows.includes(command)||['case','exit','menu','settings','prev','next'].includes(command)) b.classList.add('control');
    else if(label.length>1||/^[xπ√()]$/.test(label)) b.classList.add('function');
    return b;
  }
  function letterRows() {
    const letters=s=>[...(upper?s.toUpperCase():s)];
    return [...(wide?[]:[[...'1234567890']]),letters('qwertyuiop'),letters('asdfghjkl'),
      ['⇧',...letters('zxcvbnm'),'⌫'],['(',')',',','_','空格','.','←','→','EXE']];
  }
  function templateKey({label,key:id}) {
    const b=button([templateIcon(id),span('',shortNames[id]||label)],()=>ui.guard(()=>{
      openField();
      // Resolve the current field and selection at tap time, including guides.
      const item=templateItems(ui).find(t=>t.key===id);
      if(!item||!ui.field) return;
      if(!/^(add|remove)/.test(id)) switchTab('basic');
      item.run();
    }),'app-key app-template',label);
    b.dataset.template=id;
    return b;
  }
  function refresh() {
    if(!active()) return;
    const matrix=tab==='templates' && !!ui.field?.matrixInfo();
    const context=ui.view.shortcutKeys?'shortcuts':ui.field||(!ui.stack.length&&ui.route==='home')?'edit':
      ui.body.querySelector('.plot-view')?'plot':'menu';
    const next=[tab,upper,collapsed,matrix,context,wide,ui.view.shortcutKeys].join(':');
    if(signature===next) return;
    signature=next;
    device.toggleAttribute('data-folded',collapsed);
    device.toggleAttribute('data-wide-keys',wide);
    bar.hidden=body.hidden=collapsed;
    const label=collapsed?'打开键盘':'收起键盘';
    fold.title=label;
    fold.setAttribute('aria-label',label);
    fold.setAttribute('aria-expanded',String(!collapsed));
    fold.replaceChildren(mark(collapsed?'keyboard':'fold'));
    if(collapsed) return;
    const editable=context==='edit';
    dock.dataset.context=context;
    bar.hidden=!editable;
    for(const b of bar.children) b.setAttribute('aria-pressed',String(b.dataset.tab===tab));
    body.dataset.group=editable?tab:context;
    body.replaceChildren();
    if(!editable) {
      if(context==='shortcuts') {
        const keys=ui.view.shortcutKeys;
        body.append(el('div','app-row',...[...keys.slice(0,10)].map(key)));
        if(keys.length>10) body.append(el('div','app-row',...[...keys.slice(10)].map(key)));
        else body.append(el('div','app-row',...['AC','⌫'].map(key)));
      }
      body.append(el('div','app-row',...(context==='plot'?plotKeys:navigation).map(key)));
    } else if(tab==='templates') {
      const items=templateItems(ui);
      body.style.setProperty('--cols',matrix?7:6);
      body.append(...items.map(templateKey));
    } else {
      let rows=tab==='letters'?letterRows():tab==='tools'?tools:wide?wideBasic:basic;
      if(wide && tab==='tools') {
        const all=tools.flat();
        rows=[0,9,18,27].map(start=>all.slice(start,start+9));
      }
      for(const row of rows) body.append(el('div','app-row',...row.map(key)));
    }
  }
  function sync() {
    if(!active()) {
      const mode=ui.layout?.preference||ui.options.layout;
      if(mode!=='screen') previous=mode;
      if(dock) {
        observer.disconnect();
        dock.remove();
        dock=null;
        bar=fold=body=null;
        signature='';
        device.removeAttribute('data-folded');
        device.removeAttribute('data-wide-keys');
      }
      return;
    }
    if(!dock) {collapsed=false;ui.clearLayer();build();}
    refresh();
  }
  ui.body.addEventListener('formula-change',()=>{if(tab==='templates') refresh();});
  ui.panel={get active(){return active();},toggle,sync};
}

export const appLayout={id:'app-layout',api:1,needs:['keypad','catalog','template-grid'],setup(r){
  r.add('layout','app',{id:'app',label:'大屏 APP'});
  r.add('mount','app-layout',mount);
}};
