import {span, svg, ensureInView} from '../ui.js';
import {slotName,compoundBase,juxtaposed} from './convert.js';

// Each box carries its extents above and below the math axis, in root em.
// This keeps the base of a tall power aligned even when it contains a fraction.
const em = n => n.toFixed(4)+'em';
const small = (z, ratio=.78) => Math.max(.62,z*ratio);
function box(element, up, down=up) {
  element.up=up; element.down=down;
  element.style.height=em(up+down);
  return element;
}
const total = element => element.up+element.down;
function glyph(value, z=1, style='') {
  const text=span('glyph '+style,value);
  text.style.fontSize=em(z);
  return box(span('letter',text),.62*z);
}
function row(parts, style='') {
  const up=Math.max(...parts.map(p=>p.up),0);
  const down=Math.max(...parts.map(p=>p.down),0);
  const result=box(span('math-row '+style,...parts),up,down);
  for (const part of parts) part.style.marginTop=em(up-part.up);
  return result;
}
function column(parts, axis, style='') {
  const height=parts.reduce((n,p)=>n+total(p),0);
  const up=axis??height/2;
  return box(span('math-column '+style,...parts),up,height-up);
}
function bracket(content, type='round') {
  const edge=side => {
    const d={round:'M8 0Q-5 24 8 48',square:'M8 0H2V48H8',abs:'M5 0V48',
      brace:'M9 0C3 0 6 16 4 22L1 24 4 26C6 32 3 48 9 48'}[type];
    return box(span('math-edge '+side,shape(d,'0 0 10 48')),content.up,content.down);
  };
  return row(type==='brace'?[edge('l'),content]:[edge('l'),content,edge('r')]);
}
function shape(d, viewBox) {
  const s=svg(viewBox,{preserveAspectRatio:'none',fill:'none',stroke:'currentColor','stroke-width':1.45,'stroke-linejoin':'round'});
  const line=document.createElementNS(s.namespaceURI,'path');
  line.setAttribute('d',d);
  line.setAttribute('vector-effect','non-scaling-stroke');
  s.append(line);
  return s;
}
function fraction(a,b) {
  return column([a,box(span('fraction-rule'),.065),b],total(a)+.065,'fraction');
}
function script(base, exponent, sub=false) {
  const height=total(exponent);
  const offset=(sub?base.down:base.up)*.5;
  const lifted=box(span('script',exponent),sub?-offset:offset+height,sub?offset+height:-offset);
  return row([base,lifted]);
}
function radical(body, index) {
  const rad=box(span('radical',shape('M0 32L4 30 8 48 18 0H20','0 0 20 48')),body.up+.13,body.down);
  const line=box(span('radicand',body),body.up+.13,body.down);
  if (!index) return row([rad,line]);
  const root=box(span('root-index',index),Math.max(body.up,.45)+total(index)*.43,0);
  return row([root,rad,line]);
}
function typeset(n,path,z,context) {
  const {model,linear}=context;
  if (typeof n==='string') {
    const value=linear?n:({'*':'×','/':'÷','-':'−'}[n]||n);
    const style=linear?'linear':/[a-zA-Z]/.test(n)?'variable':/[+×÷−=<>*]/.test(value)?'operator':'';
    return glyph(value,z,style);
  }
  const slot=(s,scale=z)=>sequence(n.slots[s],[...path,s],scale,context,slotName(n,s));
  const g=(text,scale=z,style)=>glyph(text,scale,style);
  const sub=small(z), tiny=small(z,.68);
  const count=n.slots.length;
  switch(n.k) {
    case 'atom': {
      if(!n.scientific) return g(n.label);
      const sign=n.label.length>1 && n.label!=='atm'
        ?script(g(n.label[0]),g(n.label.slice(1),sub),true):g(n.label);
      sign.classList.add('scientific-atom');
      sign.title=n.title;
      sign.setAttribute('aria-label','科学常数 '+n.title);
      return sign;
    }
    case 'frac': return fraction(slot(0,small(z,.92)),slot(1,small(z,.92)));
    case 'mixed': return row([slot(0),fraction(slot(1,sub),slot(2,sub))]);
    case 'pow': return script(compoundBase(n.slots[0])?bracket(slot(0)):slot(0),slot(1,sub));
    case 'index': return script(slot(0),slot(1,sub),true);
    case 'exp10': return script(g('10'),slot(0,sub));
    case 'group': return bracket(slot(0));
    case 'abs': return bracket(slot(0),'abs');
    case 'sqrt': return radical(slot(0));
    case 'root': return radical(slot(0),slot(1,tiny));
    case 'log': return row([script(g('log'),slot(1,tiny),true),bracket(slot(0))]);
    case 'factorial': return row([bracket(slot(0)),g('!')]);
    case 'integrate': {
      const body=slot(0), variable=slot(1);
      const h=Math.max(total(body)+.45,2*z);
      const sign=box(span('integral-sign',shape('M19 4C18 -1 13 0 12 5L8 43C7 47 3 50 1 44','0 0 20 48')),h/2);
      const upper=count===4?slot(3,tiny):null;
      const symbol=upper?column([upper,sign,slot(2,tiny)],total(upper)+sign.up,'integral'):sign;
      return row([symbol, body, g('d',z,'differential'),variable]);
    }
    case 'diff':
    case 'partial': {
      const letter=n.k==='diff'?'d':'∂';
      const numerator=count===3?script(g(letter,sub),slot(2,tiny)):g(letter,sub);
      const denominator=row([g(letter,sub),slot(1,sub)]);
      if (count===3) {
        const mirror=sequence(n.slots[2],[...path,2],tiny,{...context,model:null,mirror:true},'阶数');
        return row([fraction(numerator,script(denominator,mirror)),bracket(slot(0))]);
      }
      return row([fraction(numerator,denominator),bracket(slot(0))]);
    }
    case 'limit': {
      const lower=row([slot(1,tiny),g('→',tiny),slot(2,tiny)]);
      return row([column([g('lim'),lower],.62*z),bracket(slot(0))]);
    }
    case 'sum':
    case 'prod': {
      const upper=slot(3,tiny), lower=row([slot(1,tiny),g('=',tiny),slot(2,tiny)]);
      const sign=g(n.k==='sum'?'∑':'∏',1.36*z);
      return row([column([upper,sign,lower],total(upper)+sign.up),bracket(slot(0))]);
    }
    case 'piecewise': return bracket(column([
      row([slot(0),g(',  '),slot(1)]),row([slot(2),g(',  其他',sub)])
    ],null,'cases'),'brace');
    case 'system': return row([bracket(column([slot(0),slot(1)],null,'cases'),'brace'),g('  →  '),slot(2),g(', '),slot(3)]);
    case 'matrix': {
      const rows=[];
      let height=0;
      for (let r=0; r<n.rows; r++) {
        const cells=Array.from({length:n.cols},(_,c)=>slot(r*n.cols+c,small(z,.9)));
        const line=row(cells);
        height+=total(line);
        for (const cell of cells) cell.style.marginBottom=em(line.down-cell.down);
        rows.push(...cells);
      }
      const grid=box(span('matrix-grid',...rows),height/2);
      grid.style.gridTemplateColumns='repeat('+n.cols+',max-content)';
      return bracket(grid,'square');
    }
    default: {
      const args=[];
      n.slots.forEach((_,i)=>{ if(i) args.push(g(', ')); args.push(slot(i)); });
      return row([g(n.name||n.k),bracket(row(args))]);
    }
  }
}

function sequence(seq,path,z,context,label='算式') {
  const {model}=context, id=path.join('.');
  const active=model && id===model.path.join('.');
  const parts=seq.map((n,i)=>{
    let item=typeset(n,[...path,i],z,context);
    if(juxtaposed(seq[i-1],n) && (n.scientific || seq[i-1]?.scientific || n.k==='exp10' || n.k==='mixed' ||
      n.k==='frac' || n.k==='matrix' || seq[i-1]?.k==='atom' && n.k==='atom')) {
      item=row([glyph('×',z,'operator'),item]);
    }
    item.classList.add('math-item');
    item.dataset.index=i;
    if (active) {
      const [start,end]=model.bounds();
      if(i>=start && i<end) item.classList.add('selected');
    }
    return item;
  });
  if (!seq.length) {
    const hole=box(span('hole'),.52*z);
    hole.style.width=em(.66*z);
    parts.push(hole);
  }
  if (active) parts.splice(model.pos,0,box(span('caret'),.6*z));
  const group=row(parts,'sequence'+(active?' active':''));
  group.dataset.path=id;
  group.setAttribute('aria-label',label);
  return group;
}
export function renderSequence(tree, linear=false) {
  return sequence(tree,[],1,{linear});
}

export function mountEditor(model, changed, hint='输入算式', extra='') {
  const area=span('editor '+extra);
  area.tabIndex=0;
  area.setAttribute('role','textbox');
  area.setAttribute('inputmode','none');
  area.setAttribute('aria-label','数学输入');
  function reveal() {
    const pad=area.scrollWidth>area.clientWidth+1?Math.min(27,Math.max(18,area.clientWidth*.075)):8;
    ensureInView(area,area.querySelector('.caret'),pad,4);
  }
  function draw() {
    const linear=model.mode==='line';
    area.classList.toggle('line-mode',linear);
    const formula=sequence(model.root,[],1,{model,linear});
    if (!model.root.length) {
      formula.querySelector('.hole')?.remove();
      formula.append(span('placeholder',hint));
    }
    area.dataset.source=model.text(true);
    area.dataset.slot=model.label();
    area.replaceChildren(formula);
    reveal();
    area.dispatchEvent(new Event('formula-change',{bubbles:true}));
  }
  area.redraw=draw;
  area.reveal=reveal;
  draw();
  function nearest(target,x) {
    const group=target.closest('.sequence')||area.firstElementChild;
    const path=group.dataset.path?group.dataset.path.split('.').map(Number):[];
    let pos=0;
    for (const item of group.children) {
      if (!item.classList.contains('math-item')) continue;
      const rect=item.getBoundingClientRect();
      if (x<rect.left+rect.width/2) break;
      pos++;
    }
    return {path,pos};
  }
  let drag=null,lastPress=null;
  function place(event) {
    if (event.button!==0) return;
    const {path,pos}=nearest(event.target,event.clientX);
    // Drawing the new caret replaces the clicked node, so the browser may
    // not fire dblclick. Track taps against the stable sequence path.
    const now=performance.now(), x=event.clientX, y=event.clientY;
    const repeated=lastPress && now-lastPress.time<420 && lastPress.path===path.join() &&
      Math.hypot(lastPress.x-x,lastPress.y-y)<6;
    lastPress={time:now,x,y,path:path.join()};
    drag=repeated?null:{path,pos};
    model.locate(path,pos,event.shiftKey && path.join()===model.path.join()?model.anchor??model.pos:null);
    if (repeated) model.selectAll();
    area.focus({preventScroll:true});
    draw();
    changed?.();
  }
  let tap=null;
  area.addEventListener('pointerdown',event=>{
    if(event.pointerType==='touch') {
      tap={x:event.clientX,y:event.clientY};
    } else place(event);
  });
  area.addEventListener('pointercancel',()=>{tap=drag=null;});
  area.addEventListener('pointermove',event=>{
    if (!drag || event.buttons!==1 || event.pointerType==='touch') return;
    const at=nearest(event.target,event.clientX);
    if (at.path.join()===drag.path.join() && at.pos!==model.pos) {
      model.locate(at.path,at.pos,drag.pos);
      draw(); changed?.();
    }
  });
  area.addEventListener('pointerup',e=>{
    if(tap && Math.hypot(e.clientX-tap.x,e.clientY-tap.y)<7) place(e);
    drag=tap=null;
  });
  return area;
}

const allowed=new Set('math mi mn mo mrow mspace msup msub msubsup mfrac msqrt mroot mstyle mtext mover munder munderover mtable mtr mtd mfenced menclose mpadded mmultiscripts mprescripts none'.split(' '));
export function output(value) {
  const fallback=()=>span('plain-result',value.text);
  if (!value.math || !window.MathMLElement) return fallback();
  const xml=new DOMParser().parseFromString('<math xmlns="http://www.w3.org/1998/Math/MathML">'+value.math+'</math>','application/xml');
  for (const child of xml.querySelectorAll('*')) {
    if (!allowed.has(child.tagName)) return fallback();
    for (const a of [...child.attributes]) if (!['mathvariant','stretchy','fence','xmlns'].includes(a.name)) child.removeAttribute(a.name);
  }
  const result=document.importNode(xml.documentElement,true);
  result.setAttribute('display','block');
  result.setAttribute('aria-label',value.text);
  return result;
}
