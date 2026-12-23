import {el,span,button,icon,ensureInView} from '../web/ui.js';
import {soft,step,wrap,isArrow,panelLayouts} from '../web/core.js';

const flag=[[true,'开'],[false,'关']];
const digits=values=>values.map(n=>[n,n+' 位']);
const optionsFor=r=>[
  ['mode','输入方式',[['natural','自然书写'],['line','单行输入']]],
  ['expert','操作模式',[[false,'引导'],[true,'专业']]],
  ['angle','角度单位',[['rad','弧度 RAD'],['deg','角度 DEG']]],
  ['domain','计算数域',[['real','实数'],['complex','复数']]],
  ['decimal','结果显示',[[false,'精确'],[true,'近似']]],
  ['digits','显示有效位数',digits([6,8,10,12,16,24,32,50])],
  ['precision','数值求解精度',digits([16,32,50,80,100])],
  ['layout','面板布局',[['auto','自动'],...panelLayouts(r)]],
  ['systemKeyboard','允许弹出系统自带键盘',flag],
  ['lite','低功耗模式',flag],
  ['drawings','绘图记录'],['capacity','数据存储容量'],['help','使用帮助'],['reset','清空浏览器记录']
];

export function restoreOptions(ui) {
  const saved=ui.sessionData.cache.options;
  const params=new URLSearchParams(location.search);
  ui.options.systemKeyboard=true;
  ui.options.layout='auto';
  for(const [key,,values] of optionsFor(ui.registry)) {
    if(values?.some(([v])=>v===saved?.[key])) ui.options[key]=saved[key];
  }
  if(params.has('lite')) ui.options.lite=params.get('lite')==='1';
  if(params.get('layout')==='auto'||panelLayouts(ui.registry).some(([id])=>id===params.get('layout'))) ui.options.layout=params.get('layout');
  if(ui.fixed) ui.options.layout='screen';
}

function settingsPage(ui) {
  const choices=optionsFor(ui.registry);
  let index=0;
  const current=key=>key==='layout'?ui.layout.preference:ui.options[key];
  function open(i) {
    index=i;
    const [key,label,values]=choices[i];
    if(!values) return ui.invoke(key);
    ui.list(label,values.map(([value,name])=>({
      label:name,value:()=>value===current(key)?'✓':'',arrow:false,
      run(){
        if(key==='layout') ui.layout.set(value);
        else if(key==='decimal') ui.results.set(value);
        else ui.options[key]=value;
        if(key==='mode') ui.notifyPages('modeChanged',value);
        if(key==='systemKeyboard') ui.ime.configure();
        ui.back();
        ui.persist.flush();
      }
    })),{index:Math.max(0,values.findIndex(([v])=>v===current(key)))});
  }
  return {
    id:'settings',
    render(){
      const body=el('div','list-body settings-list');
      choices.forEach(([key,label,values],i)=>{
        const value=values?.find(([v])=>v===current(key))?.[1];
        const row=button([span('item-text',label),span('item-value',value),icon('more')],()=>open(i),
          'list-item'+(index===i?' current':'')+(key==='reset'?' danger':''));
        row.dataset.setting=key;
        body.append(row);
      });
      return {body,title:'设置',keys:[soft('更改',()=>open(index),true),soft('返回',()=>ui.back()),
        soft('帮助',()=>ui.invoke('help')),null,null,soft('键盘',()=>open(8))],
        ready:()=>ensureInView(body,body.children[index])};
    },
    press(key){
      if(isArrow(key)||key==='next'||key==='prev'){index=wrap(index+step(key),choices.length);ui.draw();}
      else if(key==='exec') open(index);
      else if(/^txt:[1-9]$/.test(key)) open(Number(key.at(-1))-1);
      else return false;
      return true;
    }
  };
}

export const settings={id:'browser-settings',api:1,needs:['browser-storage'],setup(r){
  r.add('page','settings',settingsPage);
  r.add('command','reset',ui=>ui.message('清空浏览器记录',
    '将删除本站的'+ui.recordLabels('历史','草稿','绘图','变量','函数')+'、Ans 和存储器，保留设置。此操作无法撤销。',{
    label:'清空',run:async()=>{
      await ui.client.run(ui,'reset');
      ui.persist.clear();
      ui.notifyPages('reset');
      const saved=await ui.persist.flush();
      ui.go('home');
      if(saved) ui.toast('已清空浏览器记录');
      else ui.toast('当前记录已清空，请检查浏览器站点数据',true);
    }
  }));
}};
