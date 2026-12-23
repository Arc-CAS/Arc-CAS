import {el,button,span,icon} from './ui.js';
import {soft} from './core.js';
import {clone} from './math/convert.js';
import {pan} from './scroll.js';

function historyItem(ui,item,reuse,detail) {
  const question=el('div','formula',ui.render('expression',item.tree,item.mode==='line'));
  const {value,relation}=ui.results.select(item);
  const result=span('math-output',ui.render('result',value));
  const head=button(question,()=>ui.guard(()=>reuse(item)),'history-source','重新编辑 '+item.source);
  const symbol=span('relation',relation);
  const answer=button([symbol,result],()=>detail(item),'history-answer','查看结果 '+value.text);
  answer.dataset.value=value.text;
  const notes=item.notes.length?el('div','answer-note',item.notes.join(' · ')):null;
  return el('article','history-item',head,answer,notes);
}

function page(ui) {
  let field=ui.editor(),cursor=-1,input,tape,body,first;
  const history=()=>ui.session.history;
  const reuse=(item,answer=false)=>{
    const content=answer?ui.results.select(item).value.text:(item.mode===field.mode?item.tree:item.source);
    field.load(content);
    cursor=-1;
    ui.dismiss();
  };
  function detail(item) {
    ui.results.preview(null);
    const index=history().indexOf(item);
    const toEditor=()=>reuse(item);
    let scroll;
    ui.open({
      render() {
        const {value,relation}=ui.results.select(item);
        const question=el('div','formula',ui.render('expression',item.tree,item.mode==='line'));
        const answer=el('div','math-output',span('relation',relation),ui.render('result',value));
        answer.dataset.value=value.text;
        scroll=el('div','result-detail',question,answer,
          el('div','answer-note',item.notes.join(' · ')));
        return {body:scroll,title:'计算结果 '+(index+1),keys:[
          soft('重用',toEditor,true),soft('返回',()=>ui.back()),
          soft(ui.results.next,()=>ui.toggleDecimal()),
          soft('复制',()=>{ui.session.clipboard=value.text;ui.toast('已复制结果，可在编辑菜单粘贴');}),
          ui.pages.graph?soft('绘图',()=>ui.pages.graph.fromCAS(item)):null,
          soft('删除',()=>{history().splice(index,1);cursor=-1;ui.dismiss();})]};
      },
      press(key) {
        if(key==='exec') toEditor();
        else if(key==='left'||key==='right') pan(scroll,key==='left'?-1:1);
        else if(key==='up'||key==='down') scroll.scrollTop+=(key==='up'?-1:1)*scroll.clientHeight/2;
        else return false;
        return true;
      }
    });
  }
  function records() {
    if(!history().length) return ui.toast('计算后会在这里留下本次记录');
    ui.results.preview(null);
    const reversed=[...history()].reverse();
    ui.list('计算历史',reversed.map(item=>({
      label:item.source,hint:()=>{
        const {relation,value}=ui.results.select(item);
        return relation+' '+value.text;
      },run:()=>detail(item)
    })),{action:'查看',keys:i=>[
      soft('重用',()=>reuse(reversed[i()])),
      soft('清空',()=>ui.message('清空历史','删除本次计算历史，保留 Ans 和变量。',{label:'清空',run(){
        history().length=0;cursor=-1;ui.dismiss();
      }})),
      soft(ui.results.next,()=>ui.toggleDecimal())
    ]});
  }
  function loadEarlier(until) {
    const start=Math.max(0,Math.min(until,first-(ui.options.lite?2:5)));
    const before=tape.scrollHeight;
    const rows=history().slice(start,first).map(item=>historyItem(ui,item,reuse,detail));
    tape.prepend(...rows);
    first=start;
    tape.scrollTop+=tape.scrollHeight-before;
    ui.scrolling?.sync();
  }
  function fillTape() {
    while(first && tape.scrollHeight<=tape.clientHeight+1) loadEarlier(first-1);
  }
  function selectedRow() {
    return tape.children[Math.floor(cursor/2)-first]?.children[cursor%2];
  }
  function showSelection(direction='up') {
    if(cursor<0) return;
    const index=Math.floor(cursor/2);
    if(index<first) loadEarlier(index);
    const row=selectedRow();
    tape.querySelector('.current')?.classList.remove('current');
    row.classList.add('current');
    body.classList.add('browsing');
    row.id='tape-'+cursor;
    tape.setAttribute('aria-activedescendant',row.id);
    const bounds=tape.getBoundingClientRect(),rect=row.getBoundingClientRect();
    if(rect.height>bounds.height-4) {
      tape.scrollTop+=direction==='up'?rect.bottom-bounds.bottom:rect.top-bounds.top;
    } else if(rect.top<bounds.top+2) tape.scrollTop+=rect.top-bounds.top-2;
    else if(rect.bottom>bounds.bottom-2) tape.scrollTop+=rect.bottom-bounds.bottom+2;
    ui.scrolling?.schedule();
  }
  function resume() {
    cursor=-1;
    tape.querySelector('.current')?.classList.remove('current');
    body.classList.remove('browsing');
    tape.removeAttribute('aria-activedescendant');
    tape.scrollTop=tape.scrollHeight;
    ui.setKeys(workKeys());
    ui.scrolling?.schedule();
  }
  function historyMove(direction) {
    if(!history().length || field.root.length) return false;
    if(cursor<0 && (direction==='left'||direction==='right')) {
      const newest=tape.lastElementChild;
      const overflow=row=>row.scrollWidth>row.clientWidth+1;
      const part=[1,0].find(i=>overflow(newest.children[i]));
      if(part===undefined) return false;
      cursor=(history().length-1)*2+part;
      ui.setKeys(browseKeys());
      showSelection();
      pan(selectedRow(),direction==='left'?-1:1);
      return true;
    }
    if(!['up','down'].includes(direction)) return false;
    if(cursor<0) {
      if(direction==='down') return false;
      cursor=history().length*2-1;
      ui.setKeys(browseKeys());
    } else {
      const row=selectedRow().getBoundingClientRect(),bounds=tape.getBoundingClientRect();
      if(row.height>bounds.height && (direction==='up'?row.top<bounds.top-1:row.bottom>bounds.bottom+1)) {
        const amount=direction==='up'?row.top-bounds.top:row.bottom-bounds.bottom;
        tape.scrollTop+=Math.sign(amount)*Math.min(Math.abs(amount),bounds.height*.8);
        return true;
      }
      cursor=Math.max(0,cursor+(direction==='up'?-1:1));
      if(cursor>=history().length*2) {resume();return true;}
    }
    showSelection(direction);
    return true;
  }
  function recall() {
    if(cursor>=0) reuse(history()[Math.floor(cursor/2)],cursor%2===1);
  }
  function browseKeys() {
    return [
      soft('带入',recall,true),soft('返回',resume),
      soft('详情',()=>detail(history()[Math.floor(cursor/2)])),
      soft(ui.results.next,()=>ui.toggleDecimal()),soft('历史',records)
    ];
  }
  async function calculate(approximate=false) {
    if (ui.client.job && !ui.client.reading) return ui.toast('正在计算，按 EXIT 停止');
    if (!field.root.length) {
      if (!history().length) return ui.toast('请先输入算式，或按 F1 选择运算');
      if (approximate) {
        ui.results.preview(history().at(-1));
        ui.draw();
        return;
      }
      reuse(history().at(-1));return;
    }
    const submitted=field.submission();
    const source=submitted.source, tree=clone(submitted.tree),mode=field.mode;
    const version=field.revision;
    const response=await ui.client.run(ui,'calculate',{source});
    const {exact,approx,notes,numeric}=response;
    const item={tree,mode,source,exact,approx,notes,numeric,autoApprox:!!response.autoApprox};
    history().push(item);
    ui.results.preview(approximate?item:null);
    if (history().length>(ui.session.limits?.calculations??100)) history().shift();
    if (field.revision===version) field.load('');
    cursor=-1;
    if (ui.view===ui.pages.cas) ui.draw();
  }
  const execute=()=>ui.guard(()=>cursor<0?calculate():recall());
  const starter=()=>{
    const tasks=[['解方程','解方程'],['求导','求导'],['积分','不定积分']];
    const actions=tasks.map(([label,name])=>button(label,()=>ui.invoke('guide',name),'quick-task'));
    return el('div','starter',
      el('div','starter-title',icon('tips'),'从常用运算开始'),
      el('div','quick-tasks',...actions));
  };
  function workKeys() {
    return [
      soft('运算',()=>ui.invoke('catalog'),true),soft('模板',()=>ui.invoke('templates')),
      soft('变量',()=>ui.invoke('vars')),soft('编辑',()=>ui.invoke('edit')),
      soft('历史',records),soft('计算',execute,true)
    ];
  }
  function render() {
    tape=el('div','tape');
    tape.setAttribute('role','group');
    tape.setAttribute('aria-label','本次计算记录');
    const entries=history();
    first=Math.max(0,entries.length-(ui.options.lite?2:5));
    if(cursor>=0) first=Math.min(first,Math.floor(cursor/2));
    if(entries.length) tape.append(...entries.slice(first).map(item=>historyItem(ui,item,reuse,detail)));
    else if(!ui.options.expert) tape.append(starter());
    tape.addEventListener('scroll',e=>{
      if(e.target===tape && first && tape.scrollTop<=1 && cursor<0) loadEarlier(first-1);
    });
    input=ui.render('panel',field,()=>{if(cursor>=0)resume();},execute,ui.options.expert?'输入表达式':'输入算式，按 EXE 计算');
    body=el('div','cas-page',tape,input.body);
    const keys=cursor>=0?browseKeys():workKeys();
    return {body,title:'CAS 计算',field,area:input.area,keys,ready(){
      input.update();
      fillTape();
      tape.scrollTop=tape.scrollHeight;
      showSelection();
    }};
  }
  return {
    id:'cas',render,
    leave(){cursor=-1;ui.results.preview(null);},
    resize(){
      // Folding the app keyboard may reveal more than the initial history batch.
      if(ui.panel?.active && tape?.isConnected) fillTape();
      showSelection();
    },
    reset(){field=ui.editor();cursor=-1;ui.results.preview(null);},
    modeChanged(mode){field.setMode(mode);cursor=-1;},
    edge(key){return historyMove(key);},
    edited(){
      if(cursor>=0) resume();
      input.update();
      const tape=ui.body.querySelector('.tape');
      if(tape) tape.scrollTop=tape.scrollHeight;
      input.area.reveal();
    },
    press(key) {
      if(cursor>=0) {
        if(key==='exec') {recall();return true;}
        if(key==='exit'||key==='clear') {resume();return true;}
        if(key==='up'||key==='down') return historyMove(key);
        if(key==='left'||key==='right') {pan(selectedRow(),key==='left'?-1:1);return true;}
        if(key==='home'||key==='end') {
          const row=selectedRow();
          row.scrollLeft=key==='home'?0:row.scrollWidth;
          return true;
        }
        resume();
      }
      if(key==='exec'||key==='approx') return calculate(key==='approx');
      if(key==='exit'&&field.path.length) {field.locate([],field.root.length);input.area.redraw();input.update();return true;}
      if(!field.root.length && history().length && ['txt:+','txt:*','txt:/','tpl:square','tpl:power'].includes(key)) field.template('Ans');
      return false;
    }
  };
}
export const cas={id:'cas',api:1,needs:['editing','result-mode'],setup(r){r.add('page','cas',page);}};
