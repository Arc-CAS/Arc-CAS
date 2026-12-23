import {el,span,button,svg,icon,ensureInView} from './ui.js';
import {soft,step,isArrow,wrap,panelLayouts} from './core.js';

// Original vector marks for the built-in applications.
function artwork(id) {
  const root=svg('0 0 76 76',{class:'tile-art'});
  const marks={
    cas:'<path d="M15 54c-.2 5.8 6.4 8.7 11 5.6 3.4-2.2 4.3-9.2 5.1-16l3.5-18.3c1.2-6.2 2.9-10 7.5-10.6 4.5-.6 8.2 2.7 7.7 6.8" stroke-width="5.3"/><path d="M40 39c3-3.4 6-2.7 7.2.8L51 51c1.2 3.4 3.8 4.3 7 .5M39 52.9c3 2.3 5 1 7-1.9l7-10.6c2.3-3.6 4.6-3.5 6.1-2" stroke-width="3.4"/>',
    graph:'<path d="M15 14v47h47" stroke-width="4.4"/><path d="M15 49c13 0 13-22 21-22 9 0 6 16 14 16 6 0 10-11 12-26" stroke-width="5"/><circle cx="36" cy="27" r="4.5" fill="currentColor"/>',
    settings:'<path d="m32 12 12 0 2 7 5 3 7-2 6 10-5 5v6l5 5-6 10-7-2-5 3-2 7H32l-2-7-5-3-7 2-6-10 5-5v-6l-5-5 6-10 7 2 5-3z" stroke-width="4.5"/><circle cx="38" cy="38" r="9.8" stroke-width="4.5"/>'
  };
  // Static paths only, no expression text is inserted as markup.
  root.innerHTML='<g stroke="currentColor" fill="none" stroke-linecap="round" stroke-linejoin="round">'+
    (marks[id]||'<path d="M16 16h44v44H16zM16 38h44M38 16v44" stroke-width="4"/>')+'</g>';
  return root;
}
export function about(ui,details) {
  return {label:'关于弧光 CAS 计算',run:()=>ui.message('弧光 CAS 计算',[
    'JREion & 青尘工作室联合开发','v0.0.7 · SymPy 1.14.0',details
  ])};
}
function help(ui) {
  ui.list('使用帮助',[
    ['第一次计算','在主菜单选择「CAS 计算」。输入 2 ÷ 6 并按 EXE。S⇔D 可在精确分数与近似小数间切换。'],
    ['不会写函数','进入 CAS 计算，按 F1 选运算。先选要做的事，再按 F3 查看并载入例题，修改数字后按 EXE。'],
    ['填写数学模板','按 F2 打开图标网格。用方向键或滑动查看底栏名称，点图标或按 EXE 插入。定积分的上下限同时留空时按不定积分计算，只填一端会提示补全。'],
    ['科学常数','按 F3 选择「科学常数」。输入类别编号和常数编号，例如 1、3 插入光速。青绿色符号与普通变量独立，数值使用国际单位制。'],
    ['查看计算历史','输入栏为空时按 ↑，依次选中上次的结果、算式和更早记录。按 EXE 带入，按 EXIT 或 AC 返回。长公式用左右键、边缘三角或滑动查看。'],
    ['怎样画图','打开「图形」，输入关于 x 的式子，例如 x²−1，按 EXE 绘图。方向键平移，＋、− 缩放，按追踪查看坐标。'],
    ...ui.registry.all('help-topic'),
    ['按键与快捷键','SHIFT 调用紫色小字，ALPHA 输入绿色字母，连按两次锁定。MENU 回主菜单，EXIT 返回或停止计算。系统键盘可用 F1 至 F6、Enter、Esc 和 Tab。仅屏幕布局下，可点顶部键盘图标打开屏内键盘。'],
    ['大屏 APP','点右上角展开图标切换布局。在算式下方选 123、数学模板、ABC 或常用，点右侧键盘图标收起或展开。菜单与图形会显示导航键。仅屏幕布局可从「设置 → 面板布局」进入。'],
    ['结果显示','顶栏精确／近似与 S⇔D 控制计算结果、历史和图形分析的显示，不改写输入。精确结果与原式相同时固定显示近似值。只能数值求出的坐标用 ≈ 表示。'],
  ].map(([label,text])=>({label,run:()=>ui.message(label,text)}))
    .concat(about(ui,'历史、变量和设置只保留在内存里。关闭或刷新后重新开始。')));
}
function homePage(ui) {
  let selected=0;
  const entries=[
    ['cas','CAS 计算','化简、解方程、微积分'],
    ['graph','图形','绘制曲线，追踪坐标'],
    ...ui.registry.all('home-entry'),
    ['settings','设置','输入方式、角度与布局']
  ];
  // Visual order is the only source of shortcuts, including extension pages.
  const shortcuts='1234567890ABCDEFGHIJKLMNOPQRSTUVWXYZ'.slice(0,entries.length);
  const columns=Math.min(entries.length,4);
  function shortcut(key) {
    const match=/^(?:txt:([0-9a-z])|f([1-6]))$/i.exec(key);
    return match?shortcuts.indexOf((match[1]||match[2]).toUpperCase()):-1;
  }
  return {
    id:'home',shortcut,
    render() {
      const tiles=el('div','tiles'+(entries.length>columns?' multiple':''));
      tiles.style.setProperty('--tile-count',columns);
      tiles.classList.toggle('compact',columns===4);
      entries.forEach(([id,name,,art=artwork],index)=>{
        const card=button([span('shortcut',shortcuts[index]||''),span('art',art(id)),span('tile-name',name)],()=>{
          selected=index;
          ui.go(id);
        },'tile '+id+(index===selected?' current':''));
        card.dataset.page=id;
        card.setAttribute('aria-label',name);
        tiles.append(card);
      });
      const desc=el('div','home-description',span('focus-dot'),entries[selected][2]);
      const hints=el('div','home-actions',
        button([span('nav-symbols',icon('left'),icon('right')),'选择'],()=>ui.press('right'),''),
        button([span('exe-hint','EXE'),'打开'],()=>ui.press('exec'),''),
        button([icon('help'),'帮助'],()=>help(ui),'help-link'));
      return {title:'主菜单',body:el('div','home-view',tiles,desc,hints),
        ready:()=>{if(entries.length>columns) ensureInView(tiles,tiles.children[selected]);}};
    },
    press(key) {
      const index=shortcut(key);
      if (isArrow(key) || key==='next' || key==='prev') {
        const vertical=entries.length>columns && (key==='up'||key==='down');
        selected=wrap(selected+step(key)*(vertical?columns:1),entries.length);
        ui.draw();
      } else if (key==='exec' || key==='txt: ') ui.go(entries[selected][0]);
      else if (index>=0) {selected=index;ui.go(entries[selected][0]);}
      else if(key==='optn'||key==='f6') help(ui);
      else if(key==='exit') {selected=0;ui.draw();}
      else return false;
      return true;
    }
  };
}

function settingsPage(ui) {
  let index=0;
  const options=ui.options;
  const settings=[
    ['mode','输入方式',[['natural','自然书写'],['line','单行输入']]],
    ['expert','操作模式',[[false,'引导'],[true,'专业']]],
    ['angle','角度单位',[['rad','弧度 RAD'],['deg','角度 DEG']]],
    ['domain','计算数域',[['real','实数'],['complex','复数']]],
    ['decimal','结果显示',[[false,'精确'],[true,'近似']]],
    ['digits','显示有效位数',[6,8,10,12,16,24,32,50].map(n=>[n,n+' 位'])],
    ['precision','数值求解精度',[16,32,50,80,100].map(n=>[n,n+' 位'])],
    ['layout','面板布局',panelLayouts(ui.registry)],
    ['lite','低功耗模式',[[false,'关'],[true,'开']]],
    ['help','使用帮助'],['reset','清空本次会话']
  ];
  function open(i) {
    index=i;
    const [name,title,choices]=settings[i];
    if(name==='help') return help(ui);
    if(name==='reset') return ui.invoke('reset');
    ui.list(title,choices.map(([value,label])=>({
      label,value:()=>options[name]===value?'✓':'',arrow:false,
      run(){
        if(name==='decimal') ui.results.set(value);
        else options[name]=value;
        if(name==='angle'||name==='domain') ui.notifyPages('settingsChanged');
        if(name==='mode') ui.notifyPages('modeChanged',value);
        ui.back();
      }
    })),{index:choices.findIndex(([v])=>v===options[name])});
  }
  return {
    id:'settings',
    render() {
      const body=el('div','list-body settings-list');
      for (const [i,[name,label,choices]] of settings.entries()) {
        const value=choices?.find(([v])=>v===options[name])?.[1];
        const entry=button([span('item-text',label),span('item-value',value),icon('more')],()=>open(i),
          'list-item'+(index===i?' current':'')+(name==='reset'?' danger':''));
        entry.dataset.setting=name;
        body.append(entry);
      }
      return {body,title:'设置',keys:[soft('更改',()=>open(index),true),soft('返回',()=>ui.back()),soft('帮助',()=>help(ui))],
        ready:()=>ensureInView(body,body.children[index])};
    },
    press(key) {
      if(isArrow(key) || key==='next' || key==='prev') {index=wrap(index+step(key),settings.length);ui.draw();}
      else if(key==='exec') open(index);
      else if(/^txt:[1-9]$/.test(key)) open(Number(key.at(-1))-1);
      else return false;
      return true;
    }
  };
}
export const home={id:'home',api:1,setup(r){
  r.add('page','home',homePage);
  r.add('page','settings',settingsPage);
  r.add('command','help',help);
}};
