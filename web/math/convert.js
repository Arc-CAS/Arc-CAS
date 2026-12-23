// Natural notation is a tree of editable sequences. Text conversion stays
// independent of the DOM and of the selected engine transport.
export const chars = text => Array.from(text);
export const clone = data => JSON.parse(JSON.stringify(data));
export const node = (k, slots = [], extra = {}) => ({k, slots, ...extra});
export const atom = (value, label = value) => node('atom', [], {value, label});
export const matrix = (rows, cols) => node('matrix', Array.from({length: rows * cols}, () => []), {rows, cols});
export const names = {
  frac: ['分子', '分母'], mixed: ['整数', '分子', '分母'], pow: ['底数', '指数'],
  index: ['变量', '下标'], sqrt: ['被开方数'], root: ['被开方数', '根指数'],
  abs: ['表达式'], group: ['括号内'], log: ['真数', '底数'], factorial: ['表达式'],
  diff: ['函数', '变量', '阶数'], partial: ['函数', '变量', '阶数'],
  integrate: ['被积函数', '变量', '下限', '上限'], limit: ['函数', '变量', '趋近值'],
  sum: ['通项', '变量', '下限', '上限'], prod: ['通项', '变量', '下限', '上限'],
  piecewise: ['第一段', '条件', '其他情况'], exp10: ['指数'],
  solve: ['方程', '变量'], dsolve: ['微分方程', '未知函数'], ode: ['微分方程', '因变量', '自变量', '初值', '导数初值'],
  series: ['函数', '变量', '展开点', '次数'], subs: ['表达式', '变量', '代入值'],
  nsolve: ['方程', '变量', '初值'], system: ['方程一', '方程二', '变量一', '变量二']
};

export function slotName(n, slot) {
  if (n.k === 'matrix') return '第 ' + (Math.floor(slot/n.cols)+1) + ' 行 · 第 ' + (slot%n.cols+1) + ' 列';
  return n.labels?.[slot] || names[n.k === 'fn' ? n.name : n.k]?.[slot] || (n.slots.length === 1 ? '表达式' : '参数 ' + (slot+1));
}

const special = new Set(['sqrt', 'root', 'abs', 'diff', 'partial', 'integrate', 'limit', 'sum', 'prod', 'piecewise', 'frac', 'log', 'factorial']);
export function call(name, slots, labels) {
  if (name === 'int' || name === 'integral') name = 'integrate';
  if (name === 'nthroot') name = 'root';
  if (name === 'lim') name = 'limit';
  if (name === 'product') name = 'prod';
  if (special.has(name) && (names[name].length === slots.length ||
    (name === 'integrate' || name === 'diff' || name === 'partial') && slots.length === 2)) {
    return node(name, slots, {labels});
  }
  return node('fn', slots, {name, labels});
}

// Only structural templates can omit slots. Explicitly typed arguments
// (including trailing commas) must still pass ordinary syntax validation.
const empty=slot=>slot.every(v=>typeof v==='string' && !v.trim());
export function resolveSlots(n) {
  const slots=n.slots;
  if (n.explicit || !slots) return n;
  if (n.k==='integrate' && slots.length===4 && empty(slots[2]) && empty(slots[3])) {
    return node('integrate',slots.slice(0,2));
  }
  if (['diff','partial'].includes(n.k) && slots.length===3 && empty(slots[2])) {
    return node(n.k,slots.slice(0,2));
  }
  if (n.k==='root' && empty(slots[1])) return node('sqrt',[slots[0]]);
  if (n.k==='mixed' && empty(slots[0])) return node('frac',slots.slice(1));
  return n;
}

export function resolveTree(seq) {
  return seq.map(item=>{
    if (typeof item==='string') return item;
    const n=resolveSlots(item);
    return {...n,slots:n.slots.map(resolveTree)};
  });
}

function emitNode(n, draft) {
  if (typeof n === 'string') return n;
  if (n.k === 'atom') return n.value;
  if (!draft) n=resolveSlots(n);
  const args = n.slots.map(seq => convert(seq, draft) || (draft ? '□' : ''));
  const [a,b,c,d] = args;
  switch (n.k) {
    case 'group': return '(' + a + ')';
    case 'frac': return '((' + a + ')/(' + b + '))';
    case 'mixed': return '((' + a + ')+(' + b + ')/(' + c + '))';
    case 'pow': return '((' + a + ')^(' + b + '))';
    case 'index': {
      if (!draft && (!/^[a-zA-Z][a-zA-Z0-9]*$/.test(a) || !/^[0-9a-zA-Z]+$/.test(b))) {
        throw Error('下标变量和下标仅支持字母与数字');
      }
      return a + '_' + b;
    }
    case 'exp10': return '(10^(' + a + '))';
    case 'matrix': {
      const rows = [];
      for (let i = 0; i < n.rows; i++) rows.push(args.slice(i*n.cols, (i+1)*n.cols).join(','));
      return '[' + rows.join(';') + ']';
    }
    case 'system': return 'solve([' + a + ',' + b + '],[' + c + ',' + d + '])';
    default: return (n.name || n.k) + '(' + args.join(',') + ')';
  }
}

const leftFactor = item => typeof item === 'object' || /[a-zA-Z0-9π∞)\]!'²³]/.test(item);
const rightFactor = item => typeof item === 'object' || /[a-zA-Z0-9π∞(√\[]/.test(item);
export function juxtaposed(prev,item) {
  if (prev===undefined || item===undefined) return false;
  if (prev==="'" && item.k==='group') return false;
  return (typeof item === 'object' || typeof prev === 'object') && leftFactor(prev) && rightFactor(item);
}
export function compoundBase(items) {
  return items.some((item,i)=>typeof item==='string' && /[+\-−×÷*/%=<>,]/.test(item) ||
    i>0 && juxtaposed(items[i-1],item));
}
export function convert(seq, draft=false) {
  let output = '';
  for (let i = 0; i < seq.length; i++) {
    const item = seq[i], prev = seq[i-1];
    // Keep a template distinct from an adjacent identifier. Juxtaposition
    // in the editor means multiplication, never a longer function name.
    if (juxtaposed(prev,item)) {
      output += '*';
    }
    output += emitNode(item, draft);
  }
  if (output.length > 4096) throw Error('算式过长，请分步计算');
  return output;
}

export function emptySlot(seq, path=[], requiredOnly=true) {
  for (let i=0; i<seq.length; i++) {
    const item = seq[i];
    if (item === '□') return {path, pos: i, label: '空格'};
    if (!item?.slots) continue;
    const slots=requiredOnly?resolveSlots(item).slots:item.slots;
    for (let s=0; s<item.slots.length; s++) {
      if (!slots.includes(item.slots[s])) continue;
      const next = [...path,i,s];
      if (empty(item.slots[s])) return {path: next, pos: 0, label: slotName(item,s)};
      const missing = emptySlot(item.slots[s], next, requiredOnly);
      if (missing) return missing;
    }
  }
  return null;
}

// Preserve selected physical constants as atomic glyphs in a line editor.
export function linearItems(text,readAtom) {
  if(!readAtom || !text.includes('phys(')) return chars(text);
  const items=[];
  let offset=0;
  for(const match of text.matchAll(/phys\(([a-zA-Z][a-zA-Z0-9]*)\)/g)) {
    if(/[A-Za-z_]\d*$/.test(text.slice(offset,match.index))) continue;
    const item=readAtom(match[1]);
    if(!item) continue;
    items.push(...chars(text.slice(offset,match.index)),item);
    offset=match.index+match[0].length;
  }
  return items.concat(chars(text.slice(offset)));
}

// Parse balanced calculator notation on paste or mode switch.
export function fromText(text,readAtom) {
  if (text.length > 4096) throw Error('算式过长');
  text=text.replaceAll('²','^2').replaceAll('³','^3');
  let i = 0;
  function sequence(depth, stop) {
    if (depth > 48) throw Error('嵌套层数过多');
    const result = [];
    while (i < text.length && !stop.includes(text[i])) {
      const ch = text[i++];
      if (ch === '(' || ch === '[') {
        const start=i-1;
        const end = ch === '(' ? ')' : ']';
        const slots = [], rows = [];
        let cols = 0;
        while (true) {
          slots.push(sequence(depth+1, ',;' + end));
          cols++;
          const delim = text[i++];
          if (delim === end || delim === ';') {
            rows.push(cols);
            cols = 0;
          }
          if (delim === end) break;
          if (!delim || delim === ';' && ch === '(') throw Error('括号未配对');
        }
        if (ch === '[') {
          if (rows.some(v => v !== rows[0]) || Math.max(rows.length, rows[0]) > 12) throw Error('矩阵维度不匹配');
          result.push(node('matrix', slots, {rows: rows.length, cols: rows[0]}));
        } else {
          const name = tailName(result);
          if (name && (name.length > 1 || 'yfghuvFN'.includes(name))) {
            result.splice(-name.length);
            const constant=name==='phys' && typeof readAtom==='function' && slots.length===1 && readAtom(slots[0].join(''));
            result.push(constant||{...call(name, slots),explicit:true});
          } else if (slots.length === 1) {
            // Recognize our own fully parenthesized serialization. Retain
            // user parentheses unless the candidate round-trips verbatim.
            const inner=slots[0].length===1 && slots[0][0];
            const candidate=inner?.k==='pow'?node('pow',[ungroup(inner.slots[0]),inner.slots[1]]):
              inner?.k==='frac'?inner:null;
            result.push(candidate && convert([candidate],true)===text.slice(start,i)?candidate:node('group',slots));
          } else throw Error('未识别的参数');
        }
      } else if (ch === 'π' || ch === '∞') {
        result.push(atom(ch === 'π' ? 'pi' : 'inf', ch));
      } else {
        result.push(ch);
      }
    }
    return foldFractions(foldPowers(result));
  }
  try { return sequence(0, ''); }
  catch { return chars(text); }
}

export function tailName(seq) {
  let name = '';
  for (let i=seq.length-1; i>=0 && typeof seq[i] === 'string' && /[a-zA-Z0-9_]/.test(seq[i]); i--) {
    name = seq[i] + name;
  }
  return name.replace(/^[0-9_]+/, '');
}

const numeric=/^(?:\d+(?:\.\d*)?|\.\d+)(?:[eE][+-]?\d+)?/;
export function numericEnd(seq, start) {
  let text='';
  for(let i=start;i<seq.length && typeof seq[i]==='string' && /[0-9eE+.\-]/.test(seq[i]);i++) text+=seq[i];
  return start+(text.match(numeric)?.[0].length||0);
}

function numericStart(seq, end) {
  let start=end;
  while (start>0 && typeof seq[start-1]==='string' && /[0-9eE.+\-]/.test(seq[start-1])) start--;
  const match=seq.slice(start,end).join('').match(/(?:\d+(?:\.\d*)?|\.\d+)(?:[eE][+-]?\d+)?$/);
  return match?end-match[0].length:end;
}

export function operandStart(seq, pos) {
  if (!pos) return pos;
  while (pos>0 && seq[pos-1]===' ') pos--;
  if(!pos) return seq.length;
  const last = seq[pos-1];
  if (typeof last === 'object') return pos-1;
  if (last === '!' || last === "'") return operandStart(seq, pos-1);
  if (last===')' || last===']') {
    const open=last===')'?'(':'[';
    let depth=0;
    for(let i=pos-1;i>=0;i--) {
      if(seq[i]===last) depth++;
      if(seq[i]===open && --depth===0) {
        const name=tailName(seq.slice(0,i));
        return name.length>1 || name && 'yfghuvFN'.includes(name)?i-name.length:i;
      }
    }
    return pos;
  }
  const number=numericStart(seq,pos);
  if(number<pos && (number===0 || !/[A-Za-z_]/.test(typeof seq[number-1]==='string'?seq[number-1]:''))) return number;
  const name = tailName(seq.slice(0,pos));
  if (name) return pos-name.length;
  if (/[\d.]/.test(last)) {
    while (pos > 0 && typeof seq[pos-1] === 'string' && /[\d.]/.test(seq[pos-1])) pos--;
    return pos;
  }
  if (/[π∞]/.test(last)) return pos-1;
  return pos;
}

function operandEnd(seq, start) {
  let b=start;
  if(seq[b]==='+' || seq[b]==='-') b++;
  const afterSign=b;
  if (typeof seq[b] === 'object') b++;
  else if (typeof seq[b] === 'string' && /[a-zA-Z]/.test(seq[b])) {
    while (b < seq.length && typeof seq[b] === 'string' && /[a-zA-Z0-9_]/.test(seq[b])) b++;
  } else b=numericEnd(seq,b);
  if(b===afterSign) return start;
  while(seq[b]==='!' || seq[b]==="'") b++;
  return b;
}
const ungroup=seq=>seq.length===1 && seq[0].k==='group'?seq[0].slots[0]:seq;
function foldPowers(seq) {
  for (let i=seq.length-2; i>=1; i--) {
    if (seq[i] !== '^' || seq[i-1] === '.') continue;
    const a = operandStart(seq,i);
    const b=operandEnd(seq,i+1);
    if (a>=i || b===i+1 || seq[b]==='^') continue;
    const exponent = seq.slice(i+1,b);
    seq.splice(a, b-a, node('pow',[seq.slice(a,i),ungroup(exponent)]));
    i=a;
  }
  return seq;
}

function foldFractions(seq) {
  for(let i=1;i<seq.length-1;i++) {
    if(seq[i]!=='/' || seq[i-1]==='.') continue;
    const a=operandStart(seq,i),b=operandEnd(seq,i+1);
    if(a>=i || b===i+1 || seq[b]==='^' || seq[a-1]==='^') continue;
    seq.splice(a,b-a,node('frac',[ungroup(seq.slice(a,i)),ungroup(seq.slice(i+1,b))]));
    i=a;
  }
  return seq;
}
