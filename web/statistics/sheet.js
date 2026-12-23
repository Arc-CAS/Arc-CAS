// A sheet stores expressions only. Calculated values live in the CAS response.
export const columns=['X','Y','F'];
export const limit=160;
export const blank=()=>['','',''];
export const address=(row,col)=>columns[col]+(row+1);
const validRow=row=>Array.isArray(row) && row.length===3 &&
  row.every(text=>typeof text==='string' && text.length<=512);
const inRange=(i,n)=>Number.isInteger(i) && i>=0 && i<n;
const copy=rows=>rows.map(row=>row.slice());
// Consume complete exponents as part of a number (1e3X1 refers to X1).
const refs=/(?:\d+\.?\d*|\.\d+)(?:[eE][+-]?\d+)?|[A-Za-z][A-Za-z0-9_]*/g;

function check(rows) {
  if(rows.length>limit) throw Error('统计表最多 160 行');
  if(!rows.every(validRow)) throw Error('每格最多 512 个字符');
  if(new TextEncoder().encode(JSON.stringify(rows)).length>56000) throw Error('统计表过大，请缩短算式或减少行数');
  while(rows.length && !rows.at(-1).some(Boolean)) rows.pop();
  return rows;
}

// Match complete calculator identifiers (including those after a coefficient).
function retarget(text,move) {
  return text.replace(refs,name=>{
    if(!/^[XYF][1-9][0-9]*$/i.test(name)) return name;
    const row=Number(name.slice(1))-1;
    if(!inRange(row,limit)) return name;
    const target=move(row);
    if(target===null) throw Error(name+' 仍被其他行引用，请先修改公式');
    if(!inRange(target,limit)) throw Error('引用超出 160 行');
    return name[0]+(target+1);
  });
}

export class Sheet {
  rows=[];
  row=0;
  col=0;
  frequency=false;
  undoStack=[];
  redoStack=[];
  constructor(saved) {
    if(!Array.isArray(saved?.rows)) return;
    try {
      this.rows=check(saved.rows.slice());
      this.frequency=saved.frequency===true;
      this.focus(saved.row,saved.col);
    } catch {this.rows=[];}
  }
  get width() {return this.frequency?3:2;}
  get current() {return this.rows[this.row]?.[this.col]||'';}
  get name() {return address(this.row,this.col);}
  focus(row,col) {
    this.row=inRange(row,limit)?row:0;
    this.col=inRange(col,this.width)?col:0;
  }
  snapshot() {
    return {rows:this.rows,row:this.row,col:this.col,frequency:this.frequency};
  }
  change(rows,frequency=this.frequency) {
    check(rows);
    if(this.undoStack.length>=30) this.undoStack.shift();
    this.undoStack.push(this.snapshot());
    this.redoStack.length=0;
    this.rows=rows;
    this.frequency=frequency;
    this.col=Math.min(this.width-1,this.col);
  }
  undo(redo=false) {
    const [from,to]=redo?[this.redoStack,this.undoStack]:[this.undoStack,this.redoStack];
    if(!from.length) throw Error(redo?'没有可重做的表格操作':'没有可撤销的表格操作');
    to.push(this.snapshot());
    Object.assign(this,from.pop());
  }
  write(block) {
    if(!block.length || this.row+block.length>limit) throw Error('统计表最多 160 行');
    const rows=copy(this.rows);
    let frequency=this.frequency;
    while(rows.length<this.row+block.length) rows.push(blank());
    block.forEach((line,i)=>{
      if(this.col+line.length>3) throw Error('粘贴区域超出 X、Y 和频数三列');
      if(this.col+line.length===3) frequency=true;
      line.forEach((text,j)=>{rows[this.row+i][this.col+j]=text.trim();});
    });
    this.change(rows,frequency);
  }
  paste(text) {
    this.write(text.replace(/\r\n?/g,'\n').replace(/\n+$/,'').split('\n').map(line=>line.split('\t')));
  }
  rearrange(order,move) {
    const rows=order.map(old=>old===null?blank():this.rows[old].map(src=>retarget(src,move)));
    this.change(rows);
  }
  insert() {
    if(this.row>=this.rows.length) throw Error('当前已是空行，可直接输入');
    const order=this.rows.map((_,i)=>i);
    order.splice(this.row,0,null);
    this.rearrange(order,i=>i>=this.row?i+1:i);
  }
  remove() {
    if(this.row>=this.rows.length) throw Error('此行为空');
    const order=this.rows.map((_,i)=>i);
    order.splice(this.row,1);
    this.rearrange(order,i=>i===this.row?null:i>this.row?i-1:i);
  }
  sort(order) {
    const inverse=new Map(order.map((old,i)=>[old,i]));
    this.rearrange(order,i=>inverse.get(i)??i);
    this.row=inverse.get(this.row)??0;
  }
  fill() {
    if(!this.current || this.row>=this.rows.length-1) throw Error('请先选中有内容且下方有数据的单元格');
    const rows=copy(this.rows);
    for(let i=this.row+1;i<rows.length;i++) {
      rows[i][this.col]=retarget(this.current,ref=>ref+i-this.row);
    }
    this.change(rows);
  }
}
