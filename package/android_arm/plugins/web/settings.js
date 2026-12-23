import {el,span,button,icon,ensureInView} from '../web/ui.js';
import {soft,step,wrap,isArrow,panelLayouts} from '../web/core.js';

const flag=[[true,'开'],[false,'关']];
export const optionsFor=r=>[
  ['mode','输入方式',[['natural','自然书写'],['line','单行输入']]],
  ['expert','操作模式',[[false,'引导'],[true,'专业']]],
  ['angle','角度单位',[['rad','弧度 RAD'],['deg','角度 DEG']]],
  ['domain','计算数域',[['real','实数'],['complex','复数']]],
  ['decimal','结果显示',[[false,'精确'],[true,'近似']]],
  ['digits','显示有效位数',[6,8,10,12,16,24,32,50].map(n=>[n,n+' 位'])],
  ['precision','数值求解精度',[16,32,50,80,100].map(n=>[n,n+' 位'])],
  ['layout','面板布局',panelLayouts(r)],
  ['systemKeyboard','允许弹出系统自带键盘',flag],
  ['lite','低功耗模式',flag],
  ['drawings','绘图记录'],['capacity','数据存储容量'],['help','使用帮助'],['reset','清空本机记录']
];

function page(ui) {
  const choices=optionsFor(ui.registry);
  let index=0;
  function open(i) {
    index=i;
    const [key,label,values]=choices[i];
    if(!values) return ui.invoke(key);
    ui.list(label,values.map(([v,name])=>({
      label:name,value:()=>v===ui.options[key]?'✓':'',arrow:false,
      run(){
        if(key==='decimal') ui.results.set(v);
        else ui.options[key]=v;
        if(key==='mode') ui.notifyPages('modeChanged',v);
        if(key==='systemKeyboard') ui.ime.configure();
        ui.back();
        ui.persist.flush();
      }
    })),{index:Math.max(0,values.findIndex(([v])=>v===ui.options[key]))});
  }
  return {
    id:'settings',
    render(){
      const body=el('div','list-body settings-list');
      for(const [i,[key,label,values]] of choices.entries()) {
        const value=values?.find(([v])=>v===ui.options[key])?.[1];
        const b=button([span('item-text',label),span('item-value',value),icon('more')],()=>open(i),
          'list-item'+(index===i?' current':'')+(key==='reset'?' danger':'')+(key==='systemKeyboard'?' android-ime':''));
        b.dataset.setting=key;
        body.append(b);
      }
      return {body,title:'设置',keys:[soft('更改',()=>open(index),true),soft('返回',()=>ui.back()),
        soft('帮助',()=>ui.invoke('help')),null,null,soft('键盘',()=>open(8))],
        ready:()=>ensureInView(body,body.children[index])};
    },
    press(key){
      if(isArrow(key)||key==='next'||key==='prev'){index=wrap(index+step(key),choices.length);ui.draw();}
      else if(key==='exec')open(index);
      else if(/^txt:[1-9]$/.test(key))open(Number(key.at(-1))-1);
      else return false;
      return true;
    }
  };
}

export const settings={id:'android-settings',api:1,setup(r){
  r.add('page','settings',page);
  r.add('command','reset',ui=>ui.message('清空本机记录',
    '将删除'+ui.recordLabels('历史','草稿','绘图','变量','函数')+'、Ans 和存储器，保留设置。此操作无法撤销。',{
    label:'清空',run:async()=>{
      await ui.client.run(ui,'reset');
      ui.persist.clear();
      ui.notifyPages('reset');
      ui.go('home');
      if(ui.persist.flush()) ui.toast('已清空本机记录');
    }
  }));
}};
