import {el,button,span,icon} from './ui.js';
import {soft,step,wrap,isArrow} from './core.js';
import {ink,compact,sampleAt,viewport} from './plot.js';

const standard=()=>({cx:0,cy:0,width:12,height:null});
const valid=win=>[win.cx,win.cy,win.width,win.height||1].every(x=>Number.isFinite(x)&&Math.abs(x)<=1e9)
  && win.width>=1e-6 && (win.height===null || win.height>=1e-6);

function graphPage(ui) {
  const paint=ui.registry.get('renderer','plot');
  let fields=[ui.editor()], index=0, win=standard();
  let shown=false, data=null, grid=true, trace=null, area, canvas, indicator, timer, revision=0;
  let traceTimer;
  const storage=ui.registry.get('storage','persistent');
  let restorePlot=false,currentEntry=null;
  const snapshot=()=>({fields:fields.map(f=>f.snapshot()),index,shown:shown||restorePlot,view:{...win},grid});
  function hydrate(saved) {
    if(!Array.isArray(saved?.fields)||!saved.fields.length) return;
    fields=saved.fields.slice(0,4).map(row=>{
      const field=ui.editor();
      if(storage) storage.restore(field,row);
      else {
        field.load(row.mode===field.mode?row.root:field.converter.write(row.root,true));
        field.undoStack.length=0;
      }
      return field;
    });
    index=Number.isInteger(saved.index)?Math.max(0,Math.min(saved.index,fields.length-1)):0;
    win=saved.view&&valid(saved.view)?{...saved.view}:standard();
    grid=saved.grid!==false;
    restorePlot=!!saved.shown;
    shown=false;
    data=trace=currentEntry=null;
    revision++;
  }
  hydrate(storage?.cache.graph);
  function rememberView() {
    if(currentEntry) Object.assign(currentEntry.graph,{view:{...win},grid,index});
    ui.persist?.schedule();
  }
  const visible=()=>ui.route==='graph'&&!ui.stack.length;
  const currentView=()=>viewport(win,canvas?.clientWidth||ui.display.clientWidth,canvas?.clientHeight||ui.display.clientHeight*.67);
  function coordinate(point,axis) {
    const {value,relation}=ui.results.select(point,axis);
    if(!value) return axis.toLowerCase()+' 无定义';
    return axis.toLowerCase()+' '+relation+' '+value.text;
  }
  function positionIndex(line,position) {
    return Math.round(position*(data.curves[line].ys.length-1));
  }
  async function coordinates(line,indices) {
    const frame=data, curve=frame.curves[line];
    const cache=curve.coordinates??=new Map();
    const missing=indices.filter(i=>!cache.has(i));
    if(missing.length) {
      const result=await ui.client.run(ui,'coordinates',{
        source:fields[line].text(),min:frame.min,max:frame.max,
        steps:curve.ys.length-1,indices:missing
      });
      missing.forEach((i,j)=>cache.set(i,result.points[j]));
    }
    return indices.map(i=>cache.get(i));
  }
  function settle() {
    clearTimeout(traceTimer);
    if(!trace || trace.point || !data || !shown || !visible()) return;
    const {line,position}=trace, frame=data;
    const i=positionIndex(line,position);
    if(frame.curves[line].coordinates?.has(i)) return;
    traceTimer=setTimeout(async()=>{
      if(!visible() || !shown || !trace || frame!==data || trace.line!==line || trace.position!==position) return;
      if(ui.client.job) {settle();return;}
      try {
        await coordinates(line,[i]);
        if(visible() && trace && frame===data && trace.line===line && trace.position===position) repaint();
      } catch {
        // A moving trace can always fall back to the numeric plot sample.
      }
    },220);
  }
  function repaint() {
    if(!visible()||!shown||!canvas?.isConnected) return;
    paint(canvas,win,data,trace,grid,ui.options.lite);
    indicator.hidden=!trace||!data;
    if(trace&&data) {
      const {x,y}=trace.point||sampleAt(data,trace.line,trace.position);
      const label='Y'+(trace.line+1)+'   ';
      const point=trace.point||data.curves[trace.line].coordinates?.get(positionIndex(trace.line,trace.position));
      if(point) {
        indicator.textContent=label+coordinate(point,'X')+'    '+coordinate(point,'Y');
      } else {
        indicator.textContent=label+'x ≈ '+compact(x,6)+'    y ≈ '+compact(y,7);
      }
      indicator.style.color=ink[trace.line];
      settle();
    }
  }
  function select(i) {index=wrap(i,fields.length);ui.draw();}
  function add() {
    if(fields.length>=4) return ui.toast('最多同时绘制 4 条曲线');
    fields.push(ui.editor());
    select(fields.length-1);
  }
  function remove() {
    if(fields.length===1) fields[0].load('');
    else fields.splice(index,1);
    select(Math.min(index,fields.length-1));
  }
  function examples() {
    ui.list('选择函数',[
      ['正弦曲线','sin(x)'],['抛物线','x^2-2'],['余弦曲线','cos(x)'],
      ['反比例函数','1/x'],['正切曲线','tan(x)'],['指数函数','exp(x)'],['衰减振动','exp(-abs(x)/3)*cos(3*x)']
    ].map(([label,text])=>({label,hint:text,run(){fields[index].load(text);ui.back();}})),{action:'载入'});
  }

  async function sample(initial=false) {
    if(!visible()) return;
    const sources=[],versions=fields.map(f=>f.revision);
    for (let i=0;i<fields.length;i++) {
      try {
        const text=fields[i].text().trim();
        if(!text) throw Error('请输入曲线 '+(i+1)+'，或删除空行');
        sources.push(text);
      } catch(e) {
        shown=false;select(i);throw e;
      }
    }
    const id=++revision;
    const {angle,domain}=ui.options;
    const min=win.cx-win.width/2,max=win.cx+win.width/2;
    const steps=ui.options.lite?Math.min(360,Math.ceil(ui.display.clientWidth/2)*2):
      Math.min(1400,Math.max(160,Math.ceil(ui.display.clientWidth*.8)*2));
    const result=await ui.client.run(ui,'plot',{sources,min,max,steps});
    if(id!==revision||!visible()) return;
    if(fields.length!==sources.length||fields.some((f,i)=>f.revision!==versions[i])) return;
    data=result;
    shown=true;
    if(initial) {
      trace=null;
      const key=JSON.stringify([sources,angle,domain]);
      currentEntry={id:key,sources,angle,domain,graph:snapshot()};
      if(initial!=='restore' || ui.session.drawings.some(d=>d.id===key))
        ui.registry.get('history','record')?.(ui.session,currentEntry);
      ui.draw();
    } else repaint();
    if(data.curves.every(c=>c.ys.every(v=>v==null))) ui.toast('当前范围内没有实数值');
  }
  function schedule() {
    clearTimeout(timer);
    revision++;
    timer=setTimeout(()=>{
      if(!shown||!visible()) return;
      if(ui.client.job) schedule();
      else ui.guard(()=>sample());
    },100);
  }
  function setWindow(next,resample=true) {
    if(!valid(next)) return ui.toast('已达到当前缩放范围');
    win=next;
    rememberView();
    repaint();
    if(resample) schedule();
  }
  function zoom(factor,x=.5,y=.5) {
    const v=currentView();
    setWindow({cx:win.cx+(x-.5)*v.width*(1-factor),cy:win.cy+(.5-y)*v.height*(1-factor),
      width:win.width*factor,height:win.height?win.height*factor:null});
  }
  function autoFit() {
    const values=data.curves.flatMap(c=>c.ys).filter(v=>v!==null && Math.abs(v)<1e8);
    if(!values.length) return ui.toast('当前范围内没有合适的数值');
    const min=Math.min(...values),max=Math.max(...values);
    setWindow({...win,cy:(min+max)/2,height:Math.max(1,(max-min)*1.22)},false);
  }
  function toggleTrace() {
    if(trace) {index=trace.line;trace=null;}
    else trace={line:index,position:.5};
    ui.draw();
  }
  function toEdit() {
    shown=false;
    trace=null;revision++;
    clearTimeout(timer);
    ui.draw();
  }
  async function table() {
    clearTimeout(traceTimer);
    const line=trace?.line??index;
    const frame=data;
    const indices=Array.from({length:21},(_,i)=>positionIndex(line,i/20));
    const points=await coordinates(line,indices);
    if(!visible()||!shown||frame!==data) return;
    ui.list('坐标表 · Y'+(line+1),points.map((p,i)=>({
      label:()=>coordinate(p,'X'),value:()=>coordinate(p,'Y'),arrow:false,
      run:()=>{trace={line,position:i/20};ui.back();}
    })),{index:10,action:'追踪',keys:()=>[soft(ui.results.next,()=>ui.toggleDecimal())]});
  }
  function investigate() {
    const v=currentView();
    ui.invoke('investigate',{
      sources:fields.map(f=>f.text()),line:trace?.line??index,min:v.left,max:v.right,
      choosePoint(point,line){
        if (point.y<v.bottom || point.y>v.top) {
          if(Math.abs(point.y)>1e9) return ui.toast('纵坐标超出可显示范围');
          win={...win,cy:point.y};
        }
        trace={line,position:(point.x-data.min)/(data.max-data.min),point};
        ui.draw();
      }
    });
  }
  function windowForm() {
    const v=currentView(),bounds=[v.left,v.right,v.bottom,v.top],names=['x 最小值','x 最大值','y 最小值','y 最大值'];
    const values=bounds.map(n=>{
      const f=ui.editor('line');f.load(compact(n,10));f.selectAll();return f;
    });
    let at=0;
    const go=i=>{at=wrap(i,4);ui.draw();};
    function apply() {
      const [l,r,b,t]=values.map(f=>Number(f.text().trim().replace('−','-')||'NaN'));
      const next={cx:(l+r)/2,cy:(b+t)/2,width:r-l,height:t-b};
      if(!valid(next) || r<=l || t<=b) throw Error('请输入数值，最大值需大于最小值');
      ui.back();setWindow(next);
    }
    ui.open({
      render() {
        const field=values[at],area=ui.render('input',field,null,'输入数值');
        const body=el('div','guide-view',span('guide-info','输入小数或整数'),span('guide-head',names[at],span('step-count',(at+1)+' / 4')),area);
        return {body,field,area,title:'自定视窗',keys:[
          soft('应用',apply,true),soft('取消',()=>ui.back()),soft('上一项',()=>go(at-1)),soft('下一项',()=>go(at+1))]};
      },
      press(key) {
        if(key==='exec') at===3?apply():go(at+1);
        else if(['up','down','next','prev'].includes(key)) go(at+step(key));
        else return false;
        return true;
      }
    });
  }
  function windowOptions() {
    ui.list('视窗与坐标',[
      {label:'标准视窗',hint:'回到原点，横纵坐标等比例',run(){ui.back();setWindow(standard());}},
      {label:'自动适应高度',run(){ui.back();autoFit();}},
      {label:'自定范围',run(){ui.back();windowForm();}},
      {label:'显示网格',value:grid?'开':'关',run(){grid=!grid;rememberView();ui.back();}},
      {label:'坐标表',hint:'查看选中曲线上的采样点',run(){ui.back();return table();}},
      ...(ui.registry.get('command','investigate')?[{label:'图形分析',hint:'零点、交点、驻点与定积分',run(){ui.back();investigate();}}]:[]),
      {label:'图形操作',run(){ui.message('图形操作','方向键或拖动平移，＋、− 或滚轮缩放。开启追踪后用左右键移动，上下键切换曲线。坐标为数值采样结果。');}}
    ]);
  }
  function gestures() {
    let drag=null,moved=false;
    const follow=e=>{
      const box=canvas.getBoundingClientRect();
      delete trace.point;
      trace.position=Math.max(0,Math.min(1,(e.clientX-box.left)/box.width));
      repaint();
    };
    canvas.addEventListener('pointerdown',e=>{
      canvas.setPointerCapture(e.pointerId);
      drag={x:e.clientX,y:e.clientY,start:win};
      moved=false;
      if(trace) follow(e);
    });
    canvas.addEventListener('pointermove',e=>{
      if(!drag) return;
      if(trace) return follow(e);
      const {start,x,y}=drag;
      const v=currentView();
      if(Math.abs(x-e.clientX)+Math.abs(y-e.clientY)>2) moved=true;
      if(moved) setWindow({...start,cx:start.cx+(x-e.clientX)*v.width/canvas.clientWidth,
        cy:start.cy+(e.clientY-y)*v.height/canvas.clientHeight},false);
    });
    const stop=e=>{
      if(!trace && moved) schedule();
      else if(!trace && e.type==='pointerup') {toggleTrace();follow(e);}
      drag=null;
    };
    canvas.addEventListener('pointerup',stop);
    canvas.addEventListener('pointercancel',stop);
    canvas.addEventListener('wheel',e=>{
      e.preventDefault();
      zoom(e.deltaY>0?1.25:.8,e.offsetX/canvas.clientWidth,e.offsetY/canvas.clientHeight);
    },{passive:false});
  }
  function plotView() {
    canvas=el('canvas','plot');
    canvas.setAttribute('aria-label','函数图形');
    indicator=span('trace-label');
    const legend=el('div','plot-legend',...fields.map((f,i)=>{
      const choice=button('Y'+(i+1)+' = '+f.text(),()=>{index=i;toEdit();},i===(trace?.line??index)?'current':'');
      choice.style.color=ink[i];return choice;
    }));
    const body=el('div','plot-view',canvas,legend,indicator);
    gestures();
    return {body,title:trace?'坐标追踪':'图形',keys:[
      soft('函数',toEdit,true),soft('放大',()=>zoom(.7)),soft('缩小',()=>zoom(1/.7)),
      soft(trace?'退出':'追踪',toggleTrace,!!trace),soft('视窗',windowOptions),
      !trace&&ui.registry.get('command','investigate')?soft('分析',investigate):soft('坐标',table)
    ],ready:repaint};
  }
  const request=()=>ui.guard(()=>sample(true));
  function editorView() {
    const field=fields[index];
    const tabs=el('div','curve-tabs',...fields.map((f,i)=>{
      const choice=button([span('color-dot'),'Y'+(i+1)],()=>select(i),i===index?'current':'');
      choice.style.color=ink[i];return choice;
    }));
    if(fields.length<4) tabs.append(button(icon('add'),add,'','新增函数'));
    if(ui.registry.get('command','drawings')) tabs.append(button(icon('history'),()=>ui.invoke('drawings'),'graph-archive','绘图记录'));
    area=ui.render('panel',field,null,request,'输入关于 x 的式子');
    const line=el('div','curve-input',span('function-name','y ='),area.body);
    line.firstChild.style.color=ink[index];
    const hint=button([icon('tips'),'示例  sin(x)、x² − 2',icon('more')],examples,'plot-examples');
    const body=el('div','plot-editor',tabs,line,hint);
    return {title:'图形',body,area:area.area,field,keys:[
      soft('绘制',request,true),soft('新增',add),soft('删除',remove),soft('示例',examples),
      soft('模板',()=>ui.invoke('templates')),soft('变量',()=>ui.invoke('vars'))
    ],ready(){
      area.update();
      if(restorePlot) {
        restorePlot=false;
        ui.guard(()=>sample('restore'));
      }
    }};
  }
  return {
    id:'graph',render:()=>shown?plotView():editorView(),resize:repaint,
    leave(){clearTimeout(timer);clearTimeout(traceTimer);revision++;},
    enter(){if(shown) schedule();},
    edited(){area.update();area.area.reveal();},
    modeChanged(mode){fields.forEach(f=>f.setMode(mode));},
    settingsChanged(){if(shown&&visible()) schedule();},
    snapshot,
    restore(entry){
      ui.options.angle=entry.angle;
      ui.options.domain=entry.domain;
      hydrate(entry.graph);
      ui.go('graph');
    },
    reset(){fields=[ui.editor()];index=0;win=standard();data=trace=currentEntry=null;shown=restorePlot=false;grid=true;revision++;},
    fromCAS(item){
      fields=[ui.editor()];
      fields[0].load(item.mode===ui.options.mode?item.tree:item.source);
      index=0;shown=restorePlot=false;currentEntry=null;grid=true;win=standard();ui.go('graph');
    },
    edge(key){
      if(['up','down'].includes(key)) {select(index+step(key));return true;}
      return false;
    },
    press(key) {
      if(!shown) {
        if(key==='exec') return sample(true);
        return false;
      }
      if(key==='exit'||key==='clear') trace?toggleTrace():toEdit();
      else if(key==='exec') toggleTrace();
      else if(key==='txt:+'||key==='txt:-') zoom(key==='txt:+'?.7:1/.7);
      else if(key==='txt:0') setWindow(standard());
      else if(isArrow(key)) {
        const dx=key==='left'?-1:key==='right'?1:0,dy=key==='up'?1:key==='down'?-1:0;
        if(trace) {
          delete trace.point;
          trace.position=Math.max(0,Math.min(1,trace.position+dx*.01));
          trace.line=wrap(trace.line-dy,fields.length);
          if(dy) {ui.draw();return true;}
          repaint();
        } else setWindow({...win,cx:win.cx+dx*win.width*.12,cy:win.cy+dy*currentView().height*.12},!!dx);
      } else if(key==='optn') windowOptions();
      else return false;
      return true;
    }
  };
}
export const graph={id:'graph',api:1,needs:['editing','canvas','result-mode'],setup(r){r.add('page','graph',graphPage);}};
