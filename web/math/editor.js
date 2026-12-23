import {chars, clone, node, atom, call, names, slotName, convert, emptySlot, fromText, operandStart, tailName, resolveTree} from './convert.js';

export class Editor {
  constructor(mode='natural',converter={write:convert,read:fromText,missing:emptySlot,resolve:resolveTree}) {
    this.converter=converter;
    this.mode = mode;
    this.root = [];
    this.path = [];
    this.pos = 0;
    this.anchor = null;
    this.undoStack = [];
    this.redoStack = [];
    this.revision = 0;
  }
  seq(path=this.path) {
    let seq = this.root;
    for (let i=0; i<path.length; i+=2) seq=seq[path[i]].slots[path[i+1]];
    return seq;
  }
  parent(path=this.path) {
    if (!path.length) return null;
    const outer = path.slice(0,-2), index = path.at(-2);
    return {outer,index,item:this.seq(outer)[index],slot:path.at(-1)};
  }
  locate(path, pos, anchor=null) {
    this.path = path;
    this.pos = Math.max(0, Math.min(pos, this.seq().length));
    this.anchor = anchor;
  }
  label() {
    const p = this.parent();
    return p ? slotName(p.item,p.slot) : '';
  }
  snapshot() {
    return clone({root:this.root,path:this.path,pos:this.pos,anchor:this.anchor,mode:this.mode});
  }
  mutate(fn) {
    const old = this.snapshot();
    try {
      fn();
      if (this.path.length > 88) throw Error('嵌套过深，请分步计算');
      this.converter.write(this.root,true);
    } catch(error) {
      Object.assign(this,old);
      throw error;
    }
    if (this.undoStack.length >= 60) this.undoStack.shift();
    this.undoStack.push(old);
    this.redoStack.length=0;
    this.revision++;
  }
  undo(redo=false) {
    const [a,b] = redo ? [this.redoStack,this.undoStack] : [this.undoStack,this.redoStack];
    if (!a.length) return false;
    b.push(this.snapshot());
    Object.assign(this,a.pop());
    this.revision++;
    return true;
  }
  setMode(mode) {
    if (mode === this.mode) return;
    const text = this.text(true);
    if (mode === 'line') {
      this.naturalCopy = this.snapshot();
      this.root = this.linear(text);
    } else if (this.naturalCopy && this.converter.write(this.naturalCopy.root,true)===text) {
      Object.assign(this,this.naturalCopy);
    } else this.root = this.converter.read(text);
    this.mode = mode;
    this.locate([],this.root.length);
    this.undoStack.length=this.redoStack.length=0;
    this.revision++;
  }
  linear(text) {return (this.converter.linear||chars)(text);}
  submission() {
    const missing=this.converter.missing(this.root);
    if (missing) {
      this.locate(missing.path,missing.pos);
      throw Error('请填写' + missing.label);
    }
    const tree=this.converter.resolve?.(this.root)??this.root;
    return {tree,source:this.converter.write(tree,false)};
  }
  text(draft=false) {
    return draft?this.converter.write(this.root,true):this.submission().source;
  }
  load(value) {
    this.mutate(() => {
      this.root = typeof value === 'string' ? (this.mode==='line' ? this.linear(value) : this.converter.read(value)) : clone(value);
      if (this.mode === 'line' && typeof value!=='string') this.root = this.linear(this.converter.write(this.root,true));
      this.locate([],this.root.length);
    });
  }
  selectAll(outer=false) {
    if (outer) this.path=[];
    this.locate(this.path,this.seq().length,0);
  }
  bounds() {
    const anchor = this.anchor ?? this.pos;
    return [Math.min(this.pos,anchor),Math.max(this.pos,anchor)];
  }
  selected() {
    return this.seq().slice(...this.bounds());
  }
  take() {
    const [a,b]=this.bounds();
    this.anchor=null;
    this.pos=a;
    return this.seq().splice(a,b-a);
  }
  put(items) {
    this.take();
    if (this.seq()[this.pos]==='□') this.seq().splice(this.pos,1);
    this.seq().splice(this.pos,0,...items);
    this.pos+=items.length;
  }
  paste(value) {
    this.mutate(() => {
      const items=typeof value==='string' ? (this.mode==='line' ? chars(value) : this.converter.read(value)) : clone(value);
      this.put(this.mode==='line' ? this.linear(this.converter.write(items,true)) : items);
    });
  }
  // An operation on a selected sub-expression wraps it as the first slot.
  insert(block, {capture=false, focus, wrap=true, whole=false}={}) {
    this.mutate(() => {
      if (whole && !this.selected().length && this.root.length) this.selectAll(true);
      let filling=this.take();
      if (!filling.length && capture) {
        const start=operandStart(this.seq(),this.pos);
        filling=this.seq().splice(start,this.pos-start);
        this.pos=start;
      }
      const n=clone(block);
      if (filling.length && wrap && n.slots.length) n.slots[0]=filling;
      let slot = focus ?? n.slots.findIndex(s => !s.length);
      if (this.mode==='line') {
        const value=this.converter.write([n],true), start=this.pos;
        const items=this.linear(value);
        this.put(items);
        const blank=items.indexOf('□');
        if (blank>=0) this.pos=start+blank;
      } else {
        const index=this.pos;
        this.put([n]);
        if (slot>=0 && slot<n.slots.length) this.locate([...this.path,index,slot],n.slots[slot].length);
      }
    });
  }
  template(k) {
    if (['square','cube','inverse','power'].includes(k)) {
      const power={square:'2',cube:'3',inverse:'-1',power:''}[k];
      return this.insert(node('pow',[[],chars(power)],{preset:power}),{capture:true});
    }
    if (['pi','inf','Ans','M'].includes(k)) return this.insert(atom(k, {pi:'π',inf:'∞'}[k]||k),{wrap:false});
    if (k==='cbrt') return this.insert(node('root',[[],['3']],{preset:'3'}));
    if (k==='exp10') {
      const n=node('exp10',[[]]);
      return this.insert(n,{wrap:false});
    }
    if (['group','frac','mixed','sqrt','root','abs','factorial','index','log'].includes(k)) {
      return this.insert(node(k,names[k].map(()=>[])),{capture:['frac','index','factorial'].includes(k)});
    }
    this.insert(call(k,[[]]));
  }
  // Typed delimiters navigate the surrounding structure. A comma may leave
  // an exponent first and still reach the enclosing function's next slot.
  joinScientific(ch) {
    if (!/^[0-9]$/.test(ch) || this.selected().length) return false;
    const seq=this.seq(),end=this.pos;
    const e=end-(['+','-'].includes(seq[end-1])?2:1);
    if (!['e','E'].includes(seq[e]) || e<1) return false;
    let parent=seq[e-1],path=[...this.path,e-1,1],slot;
    while(parent?.typed && ['frac','pow'].includes(parent.k)) {
      slot=parent.slots[1];
      const content=slot.join('');
      if (/^[+-]?(?:\d+(?:\.\d*)?|\.\d+)$/.test(content)) {
        this.mutate(()=>{
          slot.push(...seq.splice(e,end-e),ch);
          this.locate(path,slot.length);
        });
        return true;
      }
      parent=slot.at(-1);
      path.push(slot.length-1,1);
    }
    return false;
  }
  // Pair a newly typed delimiter only within the current argument/equation side.
  surround(right) {
    const seq=this.seq();
    const boundary=v=>typeof v==='string' && /[=<>≤≥≠,;:\[\]()]/.test(v);
    let [start,end]=this.bounds();
    if(start===end) {
      if(right) {
        while(start>0 && !boundary(seq[start-1])) start--;
        if(start===end || /[+\-*/^%]$/.test(seq[end-1])) return false;
      } else {
        if(/[+*/^%]/.test(seq[start])) return false;
        while(end<seq.length && !boundary(seq[end])) end++;
        if(start===end) return false;
      }
    }
    this.mutate(()=>{
      const group=node('group',[seq.slice(start,end)]);
      seq.splice(start,end-start,group);
      this.locate(this.path,start+1);
    });
    return true;
  }
  type(ch) {
    if (this.mode==='natural') {
      if(ch===' ' && (!this.pos || this.seq()[this.pos-1]===' ')) return;
      if(ch==='²'||ch==='³') return this.template(ch==='²'?'square':'cube');
      if(this.joinScientific(ch)) return;
      if (ch==='^' && this.seq()[this.pos-1]!=='.') {
        return this.insert(node('pow',[[],[]],{typed:true}),{capture:true});
      }
      // Physical keyboard entry follows linear precedence. The dedicated
      // power template remains open until an arrow or a slot command.
      let parent=this.parent();
      while(['pow','frac'].includes(parent?.item.k) && parent.item.typed && parent.slot===1 &&
        this.pos>0 && this.pos===this.seq().length && !this.selected().length) {
        const slot=this.seq(),prev=slot.at(-1),text=slot.join('');
        const variable=tailName(slot);
        const group=ch==='(' && variable.length===1 && !'yfghuvFN'.includes(variable);
        const coefficient=/[a-zA-Zπ∞(]/.test(ch) && (group || /^[π∞]$/.test(ch) ||
          typeof prev==='object' || /\d/.test(prev) && (!/[a-zA-Z_]\d+$/.test(text) || /^[+-]?[\d.]+[eE][+-]?\d+$/.test(text)));
        if((!coefficient&&!/^[+\-*/=<>% ]$/.test(ch)) || /^[+-]$/.test(text)) break;
        this.locate(parent.outer,parent.index+1);
        parent=this.parent();
      }
      if(ch==='/' && this.seq()[this.pos-1]!=='.' &&
        (this.selected().length || operandStart(this.seq(),this.pos)<this.pos)) {
        return this.insert(node('frac',[[],[]],{typed:true}),{capture:true});
      }
      if (ch==='√') return this.template('sqrt');
      if (ch==='π' || ch==='∞') return this.template(ch==='π'?'pi':'inf');
      if (ch==='(') {
        const name=tailName(this.seq().slice(0,this.pos));
        if (!this.selected().length && name && (name.length>1 || 'yfghuvFN'.includes(name))) {
          return this.mutate(() => {
            this.seq().splice(this.pos-name.length,name.length);
            this.pos-=name.length;
            const start=this.pos;
            this.put([node('fn',[[]],{name,typed:true})]);
            this.locate([...this.path,start,0],0);
          });
        }
        if(this.surround(false)) return;
        return this.template('group');
      }
      if(ch==='[') return this.insert(node('matrix',[[]],{rows:1,cols:1,typed:true}));
      if (ch===')' || ch===',' || ch===']' || ch===';') {
        if(ch===')' && this.selected().length && this.surround(true)) return;
        let path=this.path;
        while (path.length) {
          const p=this.parent(path);
          if(p.item.k==='matrix') {
            if(ch===']') {this.locate(p.outer,p.index+1);return;}
            if(ch===')') break;
            const {cols,rows,slots}=p.item;
            const next=ch===';'?(Math.floor(p.slot/cols)+1)*cols:p.slot+1;
            if(ch===',' && p.item.typed && rows===1 && next===cols) this.resizeMatrix(0,1);
            else if(ch===';' && next===slots.length) this.resizeMatrix(1,0);
            if(p.item.slots[next]) this.locate([...p.outer,p.index,next],0);
            return;
          }
          if (['group','fn','sqrt','abs','root','integrate','limit','diff','partial','sum','prod','log','piecewise','system'].includes(p.item.k)) {
            if(ch===']' || ch===';') break;
            if (ch===')') {
              if(p.item.typed) {
                const finished=call(p.item.name,p.item.slots);
                const constant=p.item.name==='phys' && p.item.slots.length===1 &&
                  this.converter.readAtom?.(p.item.slots[0].join(''));
                if(constant || finished.k!=='fn') {
                  return this.mutate(()=>{
                    this.seq(p.outer)[p.index]=constant||{...finished,explicit:true};
                    this.locate(p.outer,p.index+1);
                  });
                }
              }
              this.locate(p.outer,p.index+1);
              return;
            }
            if (p.slot+1 < p.item.slots.length) {
              this.locate([...p.outer,p.index,p.slot+1],0);
              return;
            }
            if (p.item.typed) {
              return this.mutate(() => {
                p.item.slots.push([]);
                this.locate([...p.outer,p.index,p.slot+1],0);
              });
            }
            break;
          }
          path=p.outer;
        }
        if(ch===')') {
          // A physical ^ or / leaves the caret in the final slot. Include
          // that whole operand when wrapping the preceding expression.
          let p=this.parent();
          while(p?.item.typed && ['pow','frac'].includes(p.item.k) && p.slot===1 &&
                this.pos && this.pos===this.seq().length) {
            this.locate(p.outer,p.index+1);
            p=this.parent();
          }
          if(this.surround(true)) return;
        }
      }
    }
    this.mutate(()=>this.put(chars(ch)));
  }
  unwrap(path,index,atStart=false) {
    const seq=this.seq(path),items=[...seq[index].slots[0]];
    // An atom previously separated adjacent factors. Removing its wrapper
    // must not turn two numbers into a longer literal or join identifiers.
    const joins=(a,b)=>typeof a==='string' && typeof b==='string' &&
      /[a-zA-Z0-9_.π∞]$/.test(a) && /^[a-zA-Z0-9_.π∞]/.test(b);
    const left=joins(seq[index-1],items[0]);
    const right=joins(items.at(-1),seq[index+1]);
    seq.splice(index,1,...(left?['*']:[]),...items,...(right?['*']:[]));
    this.locate(path,index+Number(left)+(atStart?0:items.length));
  }
  delete(forward=false) {
    if (this.selected().length) return this.mutate(()=>this.take());
    const seq=this.seq(), i=this.pos+(forward?0:-1), adjacent=seq[i];
    const direction=forward?'right':'left';
    if (adjacent!==undefined) {
      // The factorial mark is a postfix operator, with no editable suffix.
      if(!forward && adjacent.k==='factorial' && adjacent.slots[0].length) {
        return this.mutate(()=>this.unwrap(this.path,i));
      }
      // Enter a filled template before editing its contents. Cursor-only
      // steps must not consume an undo step or discard a pending redo.
      if (adjacent.slots?.some(slot=>slot.length)) {
        if(this.path.length>=88) throw Error('嵌套过深，请分步计算');
        return this.move(direction);
      }
      return this.mutate(()=>{
        seq.splice(i,1);
        this.locate(this.path,i);
      });
    }
    const p=this.parent();
    if (!p) return;
    const {item,slot,outer,index}=p;
    const unusedPreset=item.preset && !slot && !seq.length &&
      item.slots.length===2 && item.slots[1].join('')===item.preset;
    if (unusedPreset || item.slots.every(s=>!s.length)) {
      return this.mutate(()=>{
        this.seq(outer).splice(index,1);
        this.locate(outer,index);
      });
    }
    // The last digit and its exponent box are distinct editing targets.
    // Only remove the wrapper if no other populated argument would be lost.
    const emptyTail=slot===1 && !seq.length && ['pow','index','frac'].includes(item.k);
    const edge=slot===0 && (!forward || item.slots.length===1);
    if ((emptyTail || edge) && item.slots.slice(1).every(s=>!s.length)) {
      return this.mutate(()=>this.unwrap(outer,index,edge&&!forward));
    }
    this.move(direction);
  }
  move(dir, select=false) {
    const seq=this.seq(), p=this.parent();
    if(dir==='before'||dir==='after') {
      const right=dir==='after';
      if(p) this.locate(p.outer,p.index+Number(right));
      else this.locate([],right?this.root.length:0);
      return true;
    }
    const fwd=['right','down','next','end'].includes(dir);
    const step=fwd?1:-1;
    if (!select && this.selected().length && ['left','right'].includes(dir)) {
      this.locate(this.path,this.bounds()[fwd?1:0]); return true;
    }
    if (select && this.anchor===null) this.anchor=this.pos;
    if (!select) this.anchor=null;
    if (dir==='home' || dir==='end') {
      this.pos=fwd?seq.length:0; return true;
    }
    if (dir==='up' || dir==='down') {
      let path=this.path;
      while (path.length) {
        const {outer,index,item,slot}=this.parent(path);
        const pairs={
          frac:[0,1], mixed:[1,2], pow:[1,0], index:[0,1], root:[1,0], log:[0,1],
          integrate:[3,2], sum:[3,2], prod:[3,2], diff:[0,1], partial:[0,1],
          limit:[0,1], piecewise:[0,2], system:[0,1]
        };
        let target;
        if (item.k==='matrix') target=slot+step*item.cols;
        else if (pairs[item.k]) {
          const [upper,lower]=pairs[item.k];
          target=fwd?lower:upper;
          if (slot===target) target=-1;
        } else target=slot+step;
        if (item.slots[target]) {
          this.locate([...outer,index,target],Math.min(this.pos,item.slots[target].length));
          return true;
        }
        path=outer;
      }
      return false;
    }
    if (dir==='next' || dir==='prev') {
      if (this.mode==='line') {
        const at=fwd?seq.indexOf('□',this.pos+1):seq.lastIndexOf('□',this.pos-1);
        this.pos=at<0?(fwd?seq.length:0):at;
        return true;
      }
      if (!p) {
        const missing=this.converter.missing(this.root,[],false);
        if (missing) this.locate(missing.path,missing.pos);
        return !!missing;
      }
    } else {
      const index=fwd?this.pos:this.pos-1;
      if (index>=0 && index<seq.length) {
        const n=seq[index];
        if (!select && n.slots?.length) {
          const slot=fwd?0:n.slots.length-1;
          this.locate([...this.path,index,slot],fwd?0:n.slots[slot].length);
        } else this.pos+=step;
        return true;
      }
    }
    if (!p || select) return false;
    const slot=p.slot+step;
    if (p.item.slots[slot]) {
      this.locate([...p.outer,p.index,slot],fwd?0:p.item.slots[slot].length);
    } else this.locate(p.outer,p.index+(fwd?1:0));
    return true;
  }
  matrixInfo() {
    let path=this.path;
    while (path.length) {
      const p=this.parent(path);
      if (p.item.k==='matrix') return p;
      path=p.outer;
    }
    return null;
  }
  resizeMatrix(dRows,dCols) {
    const p=this.matrixInfo();
    if (!p) throw Error('请把光标移入矩阵');
    this.mutate(()=>{
      const n=p.item, rows=n.rows+dRows, cols=n.cols+dCols;
      if (Math.min(rows,cols)<1 || Math.max(rows,cols)>12) throw Error('行列数须在 1 到 12 之间');
      const slots=[];
      for (let r=0; r<rows; r++) for (let c=0; c<cols; c++) {
        slots.push(r<n.rows && c<n.cols ? n.slots[r*n.cols+c] : []);
      }
      const row=Math.min(rows-1,Math.floor(p.slot/n.cols)), col=Math.min(cols-1,p.slot%n.cols);
      Object.assign(n,{rows,cols,slots});
      this.locate([...p.outer,p.index,row*cols+col],0);
    });
  }
}
