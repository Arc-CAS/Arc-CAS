import {el,span} from './ui.js';
import {compact} from './plot.js';
import {soft,step,wrap} from './core.js';

function analyze(ui,{sources,line,min,max,choosePoint}) {
  const bounds={min,max};
  const interval='['+compact(bounds.min,6)+', '+compact(bounds.max,6)+']';
  const label=i=>'Y'+(i+1);
  const series=label(line);
  const actions=[
    ['roots','零点','曲线与横轴的交点'],
    ['stationary','驻点','一阶导数等于零的位置'],
    ['intersection','交点','自动查找视窗内两条曲线的交点'],
    ['integral','定积分','横坐标范围内的有向积分']
  ];
  function show(result,title) {
    let index=0,details;
    const points=result.points;
    const choose=()=>{
      if(!points.length) {ui.back();return;}
      ui.dismiss();
      choosePoint(points[index],line);
    };
    const cycle=delta=>{index=wrap(index+delta,points.length);ui.draw();};
    ui.open({
      render() {
        const current=points[index];
        const notes=el('div','analysis-note',result.notes.join(' · '));
        details=el('div','analysis-result',span('analysis-interval','x ∈ '+interval));
        if(current) {
          const xy=el('div','analysis-point');
          for(const axis of ['X','Y']) {
            const {value,relation}=ui.results.select(current,axis);
            const coordinate=span('',axis.toLowerCase()+' '+relation+' ',ui.render('result',value));
            coordinate.dataset.value=value.text;
            xy.append(coordinate);
          }
          details.append(xy);
        } else if (result.exact || result.approx) {
          const {value,relation}=ui.results.select(result);
          const answer=el('div','math-output',relation==='≈'?span('relation',relation):null,ui.render('result',value));
          answer.dataset.value=value.text;
          details.append(answer);
        }
        if(result.notes.length) details.append(notes);
        const keys=[soft(current?'标记':'返回',choose,true)];
        if(current) keys.push(soft('返回',()=>ui.back()));
        if(points.length>1) keys.push(soft('上一个',()=>cycle(-1)),soft('下一个',()=>cycle(1)));
        if(current ? !current.numeric : result.exact && result.approx?.text!==result.exact.text) {
          keys[5]=soft(ui.results.next,()=>ui.toggleDecimal());
        }
        return {title:title+(current?' '+(index+1)+'/'+points.length:''),body:details,keys};
      },
      press(key) {
        if(key==='exec') choose();
        else if (['left','right'].includes(key)) details.scrollLeft+=step(key)*details.clientWidth*.5;
        else if (['up','down'].includes(key)) details.scrollTop+=step(key)*details.clientHeight*.6;
        else return false;
        return true;
      }
    });
  }
  async function request(kind,title,other,otherIndex) {
    const anchor=ui.view;
    const result=await ui.client.run(ui,'investigate',{kind,...bounds,source:sources[line],other});
    if (ui.view===anchor) show(result,series+(other?' ∩ '+label(otherIndex):'')+' '+title);
  }
  function select(kind,title) {
    if(kind!=='intersection') return request(kind,title);
    if(sources.length===1) {ui.toast('请先添加第二条曲线');return;}
    ui.list('与 '+series+' 求交点',sources.flatMap((source,i)=>i===line?[]:[
      {label:label(i)+' = '+source,run:()=>request(kind,title,source,i)}
    ]));
  }
  ui.list('分析 '+series,actions.map(([kind,label,hint])=>({
    label,hint,run:()=>select(kind,label)
  })),{keys:()=>[soft('范围',()=>ui.message('分析范围','取当前横坐标区间 '+interval+'。若要换一条曲线，请开启追踪并按上下键。'))]});
}
export const analysis={id:'plot-analysis',api:1,needs:['graph','result-mode'],setup(r){
  r.add('command','investigate',analyze);
}};
