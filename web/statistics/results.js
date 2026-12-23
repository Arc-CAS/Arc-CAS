import {button,el,span,icon,ensureInView} from '../ui.js';
import {soft,isArrow,step,wrap} from '../core.js';
import {pan} from '../scroll.js';
import {showChart} from './chart.js';

export const models=[
  ['linear','线性回归','y = a + bx'],
  ['quadratic','二次回归','y = a + bx + cx²'],
  ['cubic','三次回归','y = a + bx + cx² + dx³'],
  ['log','对数回归','y = a + b ln(x)'],
  ['exp','指数回归','y = a eᵇˣ'],
  ['power','幂回归','y = a xᵇ'],
  ['inverse','反比回归','y = a + b/x']
];
const labels={
  n:['n','数据总数'],mean:['x̄','平均值'],sum:['Σx','总和'],squares:['Σx²','平方和'],
  std:['σx','总体标准差'],variance:['σx²','总体方差'],sampleStd:['sx','样本标准差'],
  sampleVar:['sx²','样本方差'],min:['min','最小值'],q1:['Q₁','下四分位数'],
  median:['Med','中位数'],q3:['Q₃','上四分位数'],max:['max','最大值'],range:['R','极差'],
  products:['Σxy','乘积和'],cov:['Cov','总体协方差'],sampleCov:['Sxy','样本协方差'],
  r:['r','相关系数'],r2:['R²','决定系数'],a:['a','系数 a'],b:['b','系数 b'],c:['c','系数 c'],d:['d','系数 d']
};

function describe(key,task) {
  const [axis,name]=key.includes('.')?key.split('.'):['',key];
  const [symbol,label]=labels[name];
  const mark=axis==='Y'?symbol.replace('x','y'):symbol;
  const text=(task==='pair' && axis?axis+' ':'')+label;
  return {mark,text};
}

export function showResults(ui,title,task,{metrics,chart}) {
  const items=Object.entries(metrics);
  const formula=models.find(m=>m[0]===task)?.[2];
  const transformed=['exp','power','log','inverse'].includes(task);
  const hint=transformed?'r 和 R² 按线性化后的数据计算。':'';
  let index=0, list;
  const close=()=>ui.back();
  function copy() {
    const pair=items[index][1];
    if(!pair) return ui.toast('此统计量无定义');
    ui.session.clipboard=ui.results.select(pair).value.text;
    ui.toast('已复制，可在算式中粘贴');
  }
  function toCAS() {
    const pair=items[index][1];
    if(!pair) return ui.toast('此统计量无定义');
    const value=ui.results.select(pair).value.text;
    if(value.length>4096) return ui.toast('结果过长，请先切换为近似值');
    ui.go('cas');
    ui.field.load(value);
    ui.draw();
  }
  function detail() {
    const [key,pair]=items[index];
    const {mark,text}=describe(key,task);
    if(!pair) {
      return ui.message(text,key==='r'||key==='r2'?'数据没有足够的变化，此系数无定义。':'样本统计量至少需要两次观测。');
    }
    let scroll;
    ui.open({
      render(){
        const {value,relation}=ui.results.select(pair);
        const answer=el('div','math-output',span('relation',mark+' '+relation),ui.render('result',value));
        answer.dataset.value=value.text;
        scroll=el('div','result-detail',span('stat-context',formula||title),answer);
        if(hint) scroll.append(el('div','answer-note',hint));
        return {title:text,body:scroll,keys:[soft('带入',toCAS,true),soft('返回',close),
          soft(ui.results.next,()=>ui.toggleDecimal()),soft('复制',copy)]};
      },
      press(key) {
        if(key==='exec') toCAS();
        else if(key==='left'||key==='right') pan(scroll,step(key));
        else if(key==='up'||key==='down') scroll.scrollTop+=step(key)*scroll.clientHeight*.6;
        else return false;
        return true;
      }
    });
  }
  function select(i) {
    list.children[index]?.classList.remove('current');
    index=wrap(i,items.length);
    list.children[index].classList.add('current');
    ensureInView(list,list.children[index]);
  }
  ui.open({
    statReport:true,
    render() {
      const body=el('div','stat-report');
      if(formula) body.append(el('div','stat-model',formula,
        transformed?button([icon('tips'),'线性化'],()=>ui.message('回归说明',hint),'stat-tip'):null));
      list=el('div','list-body stat-metrics');
      items.forEach(([key,pair],i)=>{
        const {mark,text}=describe(key,task);
        const {value,relation}=pair?ui.results.select(pair):{value:{text:'—'},relation:''};
        const row=button([span('stat-mark',mark),span('stat-label',text),span('stat-value',relation+' '+value.text),icon('more')],
          ()=>{select(i);detail();},'stat-metric'+(index===i?' current':''));
        row.dataset.metric=key;
        row.dataset.value=value.text;
        list.append(row);
      });
      body.append(list);
      return {body,title,keys:[soft('详情',detail,true),soft('返回',close),soft(ui.results.next,()=>ui.toggleDecimal()),
        soft('复制',copy),soft('带入',toCAS),chart?soft('图表',()=>showChart(ui,task,chart),true):null],ready:()=>select(index)};
    },
    press(key) {
      if(key==='exec') detail();
      else if(isArrow(key)||['next','prev'].includes(key)) select(index+step(key));
      else if(key==='home'||key==='end') select(key==='home'?0:items.length-1);
      else if(key==='copy') copy();
      else if(key==='clear'||key==='delete') close();
      else return false;
      return true;
    }
  });
}
