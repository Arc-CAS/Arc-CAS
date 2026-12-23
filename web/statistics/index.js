import {button,el,span,svg,ensureInView} from '../ui.js';
import {soft,isArrow,step} from '../core.js';
import {Sheet,columns,limit,address} from './sheet.js';
import {models,showResults} from './results.js';

const help='选中单元格后直接输入，EXE 写入并向下移动。点下方算式或按「修改」编辑原式，EXIT 放弃修改。可输入 sqrt(2)、sin(30) 或 2*X1+1。按「统计」选 X、Y 或双变量，按「回归」拟合。在结果页按「图表」查看分布或趋势。频数留空按 1 次计。在「表格」中可排序、插行、填充、撤销或打开示例。';
const methods=[['x','单变量统计 · X'],['y','单变量统计 · Y'],['pair','双变量统计 · X, Y']];
const glyph=()=>{
  const image=svg('0 0 76 76',{class:'tile-art',fill:'currentColor'});
  image.innerHTML='<rect x="13" y="36" width="12" height="25" rx="4"/><rect x="32" y="14" width="12" height="47" rx="4"/><rect x="51" y="25" width="12" height="36" rx="4"/>';
  return image;
};

function page(ui) {
  const storage=ui.registry.get('storage','persistent');
  const saved=storage?.cache.extensions?.statistics;
  let sheet=new Sheet(saved), cells=[], field, editing=false, revision, panel, grid, body, active;
  let generation=0, timer, pending, scroll=0;
  const here=()=>ui.route==='statistics';
  const payload=()=>({rows:sheet.rows,frequency:sheet.frequency});
  const dirty=()=>field.revision!==revision;
  function load() {
    editing=false;
    field=ui.editor();
    field.load(sheet.current);
    field.undoStack.length=0;
    field.selectAll(true);
    revision=field.revision;
  }
  load();
  if(saved?.draft && storage) {
    storage.restore(field,saved.draft);
    editing=true;
    revision=-1;
  }

  function tellError(message) {
    if(here() && !ui.stack.length) ui.toast(message,true);
  }
  function schedule() {
    clearTimeout(timer);
    const id=++generation;
    cells=[];
    if(!sheet.rows.length) return;
    async function preview() {
      if(!here() || id!==generation) return;
      if(ui.client.job) {timer=setTimeout(preview,100);return;}
      try {
        pending=ui.client.run(ui,'table',{task:'preview',...payload()},true);
        const result=await pending;
        if(id!==generation || !here()) return;
        cells=result.cells;
        if(grid?.isConnected) refreshCells();
      } catch(error) {
        if(id===generation) tellError(error.message);
      } finally {pending=null;}
    }
    timer=setTimeout(preview,100);
  }
  function cellText(row,col) {
    const value=cells[row]?.[col];
    if(value?.error) return '错误';
    if(value) {
      const approx=ui.options.decimal || !value.exact;
      return (approx && value.exact!==value.approx?'≈':'')+(approx?value.approx:value.exact);
    }
    return sheet.rows[row]?.[col] || (col===2 && sheet.rows[row]?.slice(0,2).some(Boolean)?'1':'');
  }
  function refreshCells() {
    for(const cell of grid.querySelectorAll('.stat-cell')) {
      const row=Number(cell.dataset.row),col=Number(cell.dataset.col);
      const error=cells[row]?.[col]?.error,text=cellText(row,col);
      cell.textContent=text;
      cell.classList.toggle('invalid',!!error);
      cell.title=error || text;
      cell.setAttribute('aria-label',address(row,col)+' '+(error||text||'空白'));
    }
    const error=cells[sheet.row]?.[sheet.col]?.error;
    if(error && !editing) tellError(error);
  }
  function commit() {
    if(dirty()) {
      const source=field.text().trim();
      if(sheet.current!==source) {
        sheet.write([[source]]);
        schedule();
      }
    }
    editing=false;
    revision=field.revision;
  }
  function focus(row,col) {
    if(grid?.isConnected) scroll=grid.scrollTop;
    sheet.focus(Math.max(0,Math.min(limit-1,row)),Math.max(0,Math.min(sheet.width-1,col)));
    load();
    ui.draw();
  }
  function select(row,col) {
    if(row===sheet.row && col===sheet.col) return edit();
    commit();
    focus(row,col);
  }
  function submit(across=0) {
    commit();
    const next=sheet.col+across;
    if(across && next>=0 && next<sheet.width) return focus(sheet.row,next);
    const row=sheet.row+(across||1);
    if(row<0 || row>=limit) {
      focus(sheet.row,sheet.col);
      return ui.toast(row<0?'已到第一行':'已到最后一行');
    }
    focus(row,!across?sheet.col:across>0?0:sheet.width-1);
  }
  function edit() {
    if(!editing) {
      field.locate([],field.root.length);
      panel.area.redraw();
      edited(true);
    } else ui.invoke('edit');
  }
  function edited(force=false) {
    if(!editing && (force || dirty() || field.anchor===null)) {
      editing=true;
      body?.classList.add('editing');
      if(ui.view===view) ui.setKeys(keys());
    }
    panel?.update();
    panel?.area.reveal();
  }
  function change(fn) {
    fn();
    if(ui.stack.length) ui.stack.length=0;
    schedule();
    focus(sheet.row,sheet.col);
  }
  function confirm(title,description,fn) {
    ui.message(title,description,{label:'确定',run:()=>change(fn)});
  }
  async function request(task,extra={}) {
    const id=generation,source=field;
    if(pending) await pending.catch(()=>{});
    if(!here() || id!==generation || ui.stack.length || source!==field || dirty()) return;
    try {
      const result=await ui.client.run(ui,'table',{task,...payload(),...extra});
      if(here() && id===generation && source===field && !dirty() && !ui.stack.length) return result;
    } catch(error) {
      if(!here() || id!==generation || source!==field || dirty()) return;
      const cell=/^([XYF])(\d+)\b/.exec(error.message);
      if(cell && !ui.stack.length) focus(Number(cell[2])-1,columns.indexOf(cell[1]));
      throw error;
    }
  }
  async function analyze(task,title) {
    ui.dismiss();
    const result=await request(task);
    if(result) showResults(ui,title,task,result);
  }
  function analysis(fit=false) {
    commit();
    load();
    ui.list(fit?'回归模型':'选择统计量',(fit?models:methods).map(([task,label,hint],i)=>({
      label,mark:String(i+1),hint,run:()=>analyze(task,label)
    })),{index:!fit && sheet.col===1?1:0});
  }
  async function sort(reverse) {
    ui.dismiss();
    const result=await request('sort',{column:sheet.col,reverse});
    if(result) change(()=>sheet.sort(result.order));
  }
  function tools() {
    commit();
    load();
    const col=columns[sheet.col];
    const reset=()=>sheet.change([]);
    const examples=()=>{
      sheet.change([['1','2*X1+1',''],['2','2*X2+1',''],['3','2*X3+1',''],['4','2*X4+1','']],false);
      sheet.focus(0,1);
    };
    ui.list('表格操作',[
      {label:sheet.frequency?'隐藏频数列':'显示频数列',hint:'留空按 1 次计，隐藏后等权统计',run:()=>change(()=>sheet.change(sheet.rows.slice(),!sheet.frequency))},
      {label:'插入空行',run:()=>change(()=>sheet.insert())},
      {label:'删除第 '+(sheet.row+1)+' 行',run:()=>change(()=>sheet.remove())},
      {label:'向下填充',hint:'填至末行，引用按行递增',run:()=>confirm('向下填充','用 '+sheet.name+' 的公式覆盖本列下方各行？',()=>sheet.fill())},
      ...(sheet.col===2?[]:[false,true].map(reverse=>({
        label:'按 '+col+' '+(reverse?'降序':'升序')+'排列',hint:'整行移动，保留配对与引用',run:()=>sort(reverse)
      }))),
      {label:'撤销表格操作',run:()=>change(()=>sheet.undo())},
      {label:'重做表格操作',run:()=>change(()=>sheet.undo(true))},
      {label:'清空 '+col+' 列',run:()=>confirm('清空列','删除 '+col+' 列的所有内容？',()=>sheet.change(sheet.rows.map(row=>row.map((s,j)=>j===sheet.col?'':s))))},
      {label:'清空表格',run:()=>confirm('清空表格','删除所有数据和公式，包括隐藏的频数？',reset)},
      {label:'载入示例',hint:'用 X 列计算 Y，试试线性回归',run:()=>sheet.rows.length?confirm('载入示例','用示例替换当前表格？',examples):change(examples)},
      {label:'使用帮助',run:()=>ui.message('统计表使用帮助',help)}
    ]);
  }
  function keys() {
    return [soft('统计',()=>analysis(),true),soft('回归',()=>analysis(true)),soft('表格',tools),
      soft(editing?'编辑':'修改',edit),soft('模板',()=>ui.invoke('templates')),soft('写入',()=>submit(),true)];
  }
  function reveal() {
    if(active?.isConnected) ensureInView(grid,active,0,0);
  }
  function render() {
    if(grid?.isConnected) scroll=grid.scrollTop;
    const head=el('div','stat-head',span('stat-index','#'));
    const count=Math.min(limit,Math.max(12,sheet.rows.length+4,sheet.row+4));
    grid=el('div','stat-grid list-body');
    grid.setAttribute('role','grid');
    grid.setAttribute('aria-label','统计数据表');
    grid.addEventListener('scroll',event=>{if(event.target===grid) scroll=grid.scrollTop;},{passive:true});
    for(let j=0;j<sheet.width;j++) {
      const label=j===2?'频数':columns[j];
      const b=button(label,()=>ui.guard(()=>select(0,j)),'stat-column'+(j===sheet.col?' current':''),'跳到 '+label+' 列首行');
      head.append(b);
    }
    for(let i=0;i<count;i++) {
      const row=el('div','stat-row',span('stat-index',String(i+1)));
      row.setAttribute('role','row');
      for(let j=0;j<sheet.width;j++) {
        const selected=i===sheet.row && j===sheet.col;
        const cell=button('',()=>ui.guard(()=>select(i,j)),'stat-cell'+(selected?' current':''));
        cell.dataset.row=i;
        cell.dataset.col=j;
        cell.dataset.cell=address(i,j);
        cell.dataset.column=columns[j];
        cell.setAttribute('role','gridcell');
        cell.setAttribute('aria-selected',String(selected));
        if(selected) active=cell;
        row.append(cell);
      }
      grid.append(row);
    }
    refreshCells();
    panel=ui.render('panel',field,()=>edited(true),()=>ui.guard(()=>submit()),
      sheet.col===2?'频数，默认 1':'输入数值或函数');
    panel.body.prepend(button(sheet.name,()=>ui.guard(edit),'stat-address','修改 '+sheet.name));
    body=el('div','stat-page'+(sheet.frequency?' weighted':'')+(editing?' editing':''),head,grid,panel.body);
    return {title:'统计',body,field,area:panel.area,keys:keys(),ready(){
      panel.update();
      grid.scrollTop=scroll;
      reveal();
    }};
  }
  function press(key) {
    if(key==='exec'||key==='approx') {submit();return true;}
    if(editing) {
      if(key==='exit') {focus(sheet.row,sheet.col);return true;}
      if((key==='next'||key==='prev') && !field.path.length) {submit(step(key));return true;}
      return false;
    }
    if(isArrow(key)) {
      const vertical=key==='up'||key==='down';
      focus(sheet.row+(vertical?step(key):0),sheet.col+(vertical?0:step(key)));
    } else if(key==='home'||key==='end') focus(key==='home'?0:Math.max(0,sheet.rows.length-1),sheet.col);
    else if(key==='next'||key==='prev') submit(step(key));
    else if(key==='undo'||key==='redo') change(()=>sheet.undo(key==='redo'));
    else if(['delete','forward','clear'].includes(key)) {
      if(sheet.current) change(()=>sheet.write([['']]));
    } else return false;
    return true;
  }
  const view={
    id:'statistics',dataLabel:'统计表',render,press,edited,resize:reveal,
    enter(){schedule();},
    leave(){clearTimeout(timer);generation++;},
    settingsChanged(){
      if(!here()) return;
      schedule();
      if(ui.stack.some(item=>item.statReport)) {
        ui.dismiss();
        ui.toast('角度已改变，请重新统计');
      } else if(grid?.isConnected) refreshCells();
    },
    modeChanged(mode){if(editing) field.setMode(mode);else load();},
    reset(){clearTimeout(timer);generation++;sheet=new Sheet();cells=[];scroll=0;load();},
    save(){return {...sheet.snapshot(),draft:dirty()?field.snapshot():null};},
    paste(text) {
      if(typeof text!=='string' || !/[\t\n\r]/.test(text)) return false;
      change(()=>sheet.paste(text));
      return true;
    }
  };
  return view;
}

export default {id:'stat-table',api:1,needs:['editing','result-mode','template-grid','scroll'],setup(r){
  r.add('page','statistics',page);
  r.add('home-entry','statistics',['statistics','统计','录入表格，统计与回归',glyph]);
  r.add('help-topic','statistics',['表格统计',help]);
}};
