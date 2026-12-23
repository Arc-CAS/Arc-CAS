import {button,el,span,svg} from './ui.js';
import {soft,step,wrap} from './core.js';

// Every editable slot uses the same open outline in a 44×32 viewBox.
function box(x,y,w=9,h=10) {
  return '<rect x="'+x+'" y="'+y+'" width="'+w+'" height="'+h+'" rx="1.3" fill="none"/>';
}
const stroke=d=>'<path d="'+d+'"/>';
const text=(x,y,value,size=15)=>'<text x="'+x+'" y="'+y+'" font-size="'+size+'">'+value+'</text>';
const integral=stroke('M16 4C11 2 11 6 10 15S9 30 4 28')+box(18,11,8,10)+text(28,21,'dx',14);
const radical=stroke('M6 17l4-2 4 11 6-20h18')+box(23,11,11,12);
const fraction=x=>box(x,3,11,10)+stroke('M'+(x-5)+' 16h21')+box(x,19,11,10);
const series=sign=>stroke(sign==='sum'?'M21 9H8l7 7-7 7h13':'M6 9H22M9 10V23M19 10V23')+
  box(11,1,6,5)+box(11,26,6,5)+box(27,11,9,10);
const braces=stroke('M11 3Q7 3 7 7V12Q7 16 3 16Q7 16 7 20V25Q7 29 11 29');
const matrix=stroke('M10 4H6V28H10M34 4H38V28H34')+box(12,7,8,7)+box(24,7,8,7)+box(12,18,8,7)+box(24,18,8,7);
const icons={
  frac:fraction(16.5),
  sqrt:radical,
  power:box(10,12,13,15)+box(26,4,8,9),
  definite:integral+box(19,1,6,6)+box(10,25,6,6),
  diff:text(9,13,'d')+stroke('M3 16H23')+text(5,28,'dx',13)+box(27,10,10,12),
  limit:text(2,16,'lim',16)+box(3,21,5,6)+stroke('M11 24h7m-3-3 3 3-3 3')+box(21,21,5,6)+box(30,8,10,12),
  matrix,
  indefinite:integral,
  higher:text(7,13,'d')+box(16,1,6,6)+stroke('M2 16H25')+text(3,29,'dx',13)+box(17,19,6,6)+box(29,11,9,11),
  partial:text(9,13,'∂',16)+stroke('M3 16H23')+text(5,29,'∂x',14)+box(27,10,10,12),
  sum:series('sum'),
  prod:series('prod'),
  mixed:box(5,10,10,12)+box(23,3,10,10)+stroke('M19 16H37')+box(23,19,10,10),
  cube:box(10,11,13,15)+text(25,14,'3',16),
  cbrt:radical+text(5,12,'3',13),
  root:radical+box(4,3,8,8),
  abs:stroke('M10 5V27M34 5V27')+box(16,10,12,12),
  inverse:text(18,13,'1')+stroke('M11 16H33')+box(16,19,12,10),
  factorial:box(11,9,12,14)+text(26,24,'!',22),
  index:box(10,5,13,15)+box(26,19,8,9),
  log:text(1,19,'log',15)+box(21,21,7,7)+box(30,9,10,12),
  piecewise:braces+box(14,5,10,8)+box(14,19,10,8)+stroke('M28 9h11M28 23h11M30 6l-3 3 3 3'),
  vector:stroke('M7 8H3V24H7M37 8H41V24H37')+box(9,12,6,8)+box(19,12,6,8)+box(29,12,6,8),
  system:braces+box(14,5,8,8)+box(14,19,8,8)+text(24,13,'=',12)+text(24,27,'=',12)+box(34,5,7,8)+box(34,19,7,8)
};
export function templateIcon(key) {
  const root=svg('0 0 44 32',{class:'template-icon',stroke:'currentColor','stroke-width':1.8,
    'stroke-linecap':'round','stroke-linejoin':'round',fill:'none'});
  // Only static local geometry is used here, never user expressions.
  if(icons[key]) root.innerHTML=icons[key];
  else {
    const row=key.endsWith('Row');
    const band=row?box(7,22,20,6):box(23,6,6,20);
    root.innerHTML=stroke(row?'M7 4H27V18H7ZM7 11H27M17 4V18':'M4 6H19V26H4ZM4 16H19M11.5 6V26')+band+
      stroke('M31 16H41'+(key.startsWith('add')?'M36 11V21':''));
  }
  return root;
}

function templateGrid(ui,items) {
  let index=0,grid,caption;
  function select(next) {
    const current=grid.children[index];
    current.classList.remove('current');
    current.removeAttribute('aria-current');
    index=wrap(next,items.length);
    const target=grid.children[index];
    target.classList.add('current');
    target.setAttribute('aria-current','true');
    caption.textContent=items[index].label;
  }
  const choose=()=>ui.guard(()=>items[index].run());
  ui.open({
    render() {
      grid=el('div','template-grid'+(items.length===28?' with-matrix':''));
      caption=span('template-caption');
      caption.setAttribute('aria-live','polite');
      let contact=null;
      items.forEach(({label,key},i)=>{
        const b=button(templateIcon(key),()=>{select(i);choose();},'template-key');
        b.setAttribute('aria-label',label);
        b.dataset.template=key;
        b.addEventListener('pointerenter',e=>{if(e.pointerType!=='touch')select(i);});
        b.addEventListener('focus',()=>{if(!contact?.slid)select(i);});
        grid.append(b);
      });
      // Touch devices capture pointer events on the first key. Hit-test
      // the moving contact so sliding previews the item under the finger.
      grid.addEventListener('pointerdown',e=>{
        const b=e.target.closest('.template-key');
        contact=null;
        if(!b || e.pointerType==='mouse') return;
        e.preventDefault();
        contact={id:e.pointerId,first:b,slid:false};
        select([...grid.children].indexOf(b));
      });
      grid.addEventListener('pointermove',e=>{
        if(!contact || e.pointerId!==contact.id) return;
        const b=document.elementFromPoint(e.clientX,e.clientY)?.closest('.template-key');
        if(!b || !grid.contains(b)) return;
        if(b!==contact.first) contact.slid=true;
        select([...grid.children].indexOf(b));
      });
      grid.addEventListener('pointercancel',()=>{contact=null;});
      grid.addEventListener('pointerup',e=>{
        if(contact?.id!==e.pointerId) return;
        const end=document.elementFromPoint(e.clientX,e.clientY)?.closest('.template-key');
        if(end===contact.first && !contact.slid) {
          e.preventDefault();
          choose();
        }
      });
      grid.addEventListener('click',e=>{
        if(contact?.slid) {
          e.preventDefault();e.stopPropagation();
        }
        contact=null;
      },true);
      select(index);
      return {title:'数学模板',body:grid,caption,keys:[
        soft('选择',choose,true),soft('返回',()=>ui.back())
      ]};
    },
    press(key) {
      if (key==='exec') choose();
      else if (key==='delete'||key==='clear') ui.back();
      else if (key==='up'||key==='down') {
        const columns=Number(getComputedStyle(grid).getPropertyValue('--columns'));
        select(index+step(key)*columns);
      } else if(['left','right','prev','next'].includes(key)) select(index+step(key));
      else if(/^txt:[1-9]$/.test(key)) {select(Number(key.at(-1))-1);choose();}
      else return false;
      return true;
    }
  });
}

export const templates={id:'template-grid',api:1,setup(r){
  r.add('renderer','templates',templateGrid);
}};
