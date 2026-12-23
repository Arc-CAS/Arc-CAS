import test from 'node:test';
import assert from 'node:assert/strict';
import {Editor} from '../web/math/editor.js';
import {node, matrix, convert, fromText, chars, emptySlot, operandStart} from '../web/math/convert.js';
import {Registry} from '../web/core.js';
import {catalog, entries, block} from '../web/catalog.js';
import {viewport, sampleAt, ticks} from '../web/plot.js';
import {notation,editor} from '../web/math/plugin.js';
import {constants,categories} from '../web/constants.js';
import {historySession,recordDrawing} from '../web/history.js';
import {selectOutput} from '../web/results.js';
import {editing} from '../web/input.js';
import {scrolling} from '../web/scroll.js';

const type=(m,s)=>{for(const ch of s) m.type(ch);};
const expression=s=>{const m=new Editor();type(m,s);return m;};
const move=(m,...dirs)=>dirs.forEach(dir=>m.move(dir));

test('fraction cursor, vertical navigation and placeholders',()=>{
  const m=new Editor();
  m.template('frac');
  assert.deepEqual(m.path,[0,0]);
  assert.throws(()=>m.text(),/分子/);
  type(m,'12');
  m.move('down');m.type('5');
  assert.equal(m.text(),'((12)/(5))');
  m.move('up');assert.equal(m.label(),'分子');
  move(m,'down','right');assert.deepEqual(m.path,[]);
  m.type('+');m.type('7');
  assert.equal(m.text(),'((12)/(5))+7');
  m.template('frac');
  assert.equal(m.label(),'分母');
  assert.throws(()=>m.text(),/分母/);
});

test('a nested radical of a definite integral over a limit',()=>{
  const m=new Editor();
  m.template('sqrt');m.template('frac');
  m.insert(node('integrate',[[],[],[],[]]));
  m.template('sin');m.type('x');move(m,'right','right');m.type('x');
  m.move('right');m.type('1');m.move('up');m.type('2');
  move(m,'right','down');
  m.insert(node('limit',[[],[],[]]));
  m.type('x');m.template('power');
  assert.equal(m.label(),'指数');
  assert.throws(()=>m.text(),/指数/);
  m.type('2');move(m,'right','right');m.type('x');m.move('right');m.type('1');
  assert.equal(m.text(),'sqrt(((integrate(sin(x),x,1,2))/(limit(((x)^(2)),x,1))))');
  assert.equal(emptySlot(m.root),null);
  const before=m.snapshot().root;
  m.setMode('line');m.setMode('natural');
  assert.deepEqual(m.root,before);
});

test('template inference is recursive and preserves unfinished drafts and undo history',()=>{
  const m=new Editor();
  const integral=node('integrate',[['x'],['x'],[],[]]);
  m.load([node('frac',[[integral],[node('root',[['9'],[]])]])]);
  assert.equal(m.text(true),'((integrate(x,x,□,□))/(root(9,□)))');
  const before=m.snapshot();
  assert.equal(m.text(),'((integrate(x,x))/(sqrt(9)))');
  const saved=m.submission().tree;
  assert.equal(saved[0].slots[0][0].slots.length,2);
  assert.equal(saved[0].slots[1][0].k,'sqrt');
  assert.deepEqual(m.snapshot(),before);
  m.load([node('diff',[['t'],['t'],[]])]);
  assert.equal(m.text(),'diff(t,t)');
  m.load([node('mixed',[[],['1'],['3']])]);
  assert.equal(m.text(),'((1)/(3))');
  m.load([node('partial',[['x'],['x'],[' ']])]);
  assert.equal(m.text(),'partial(x,x)');
  m.load([node('integrate',[['x'],['x'],['0'],['0']])]);
  assert.equal(m.text(),'integrate(x,x,0,0)');
});

test('only genuinely optional template slots may be omitted',()=>{
  const m=new Editor();
  for(const [name,slots,label] of [
    ['integrate',['x','x','1',''],'上限'],['integrate',['x','x','','1'],'下限'],
    ['integrate',['x','','',''],'变量'],['integrate',['','x','',''],'被积函数'],
    ['sum',['k','k','',''],'下限'],['prod',['k','k','1',''],'上限'],
    ['limit',['x','x',''],'趋近值'],['pow',['x',''],'指数'],['log',['8',''],'底数'],
    ['diff',['x','',''],'变量'],['frac',['1',''],'分母'],['mixed',['','','3'],'分子']
  ]) {
    m.load([node(name,slots.map(chars))]);
    assert.throws(()=>m.text(),new RegExp(label));
    assert.equal(m.label(),label);
  }
  m.load([node('integrate',[['x'],['x'],[node('sqrt',[[]])],[]])]);
  assert.throws(()=>m.text(),/被开方数/);
  for(const source of ['integrate(x,x,,)','root(4,)','diff(x,x,)']) {
    m.load(source);
    assert.throws(()=>m.text(),/请填写/);
    assert.throws(()=>expression(source).text(),/请填写/);
  }
});

test('physical typing, paste and mode changes preserve semantics',()=>{
  for(const text of ['-2^2','(-2)^2','2^3^2','sin(x)^2+cos(x)^2','x(x+1)','2sin(x)','2π(x+1)',
    'solve(x^2-4=0,x)','solve([x+y=3,x-y=1],[x,y])',"ode(y''(x)+y(x)=0,y,x,0,1)",
    'integrate(x^2,x,0,1)','det([1,2;3,4])','(x+1)^2','2x^2','1+2*3','exp(x)','1/3']) {
    const m=expression(text);
    assert.equal(m.text(),convert(fromText(text)),text);
    const source=m.text();
    m.setMode('line');
    assert.equal(m.text(),source);
    m.setMode('natural');
    assert.equal(m.text(),source);
  }
  assert.equal(expression('x^2-4=0').text(),'((x)^(2))-4=0');
  assert.equal(expression('-2^2').text(),'-((2)^(2))');
  assert.equal(expression('(-2)^2').text(),'(((-2))^(2))');
  assert.equal(expression("y''(x)").text(),"y''(x)");
});

test('template powers allow nested exponents and exit on Right',()=>{
  const m=expression('2x');
  m.template('power');type(m,'a+');
  m.template('frac');m.type('1');m.move('down');m.type('3');
  move(m,'right','right');m.type('+');m.type('4');
  assert.equal(m.text(),'2*((x)^(a+((1)/(3))))+4');
  m.template('square');assert.equal(m.pos,m.root.length);
  assert.equal(m.path.length,0);
  assert.equal(operandStart(chars('sin(x)'),6),0);
});

test('pasted superscripts, stored powers and nested fractions reopen without growing parentheses',()=>{
  for (const source of ['x²','x³','(x+1)^2','sin(1/3)^2','sqrt(x^2/4)','(-2)^2','(1/2)^(-2)','1/(1+2/3)']) {
    const m=new Editor();m.load(source);
    const written=m.text();
    for(let i=0;i<5;i++) {m.load(m.text());assert.equal(m.text(),written,source);}
    if(source.startsWith('x')) {
      for(const input of [m,expression(source)]) {
        input.delete();assert.deepEqual(input.path,[0,1]);
        input.delete();assert.equal(input.text(true),'((x)^(□))');
        input.delete();assert.equal(input.text(),'x');
      }
    }
  }
  const m=expression('x+sqrt(1/3');
  const depth=m.path.length, rev=m.revision;
  m.move('after');assert.equal(m.path.length,depth-2);
  m.move('before');assert.equal(m.pos,2);
  assert.equal(m.revision,rev);
  assert.equal(m.text(),'x+sqrt(((1)/(3)))');
});

test('typed fractions and scientific notation preserve factor boundaries',()=>{
  for (const text of ['1/2+3/4','2e-3^2','x^2x','1/x^2','1/3/4','1/2x','2^1e-2','2^3!','2^3^2',
    '1/x(y+1)','2/xπ','2^xπ','1/2e','2^1e+3','1/2e-2e','2^2e3x']) {
    assert.equal(expression(text).text(),convert(fromText(text)),text);
  }
  assert.equal(expression('x^2x').text(),'((x)^(2))*x');
  assert.equal(expression('2e-3^2').text(),'((2e-3)^(2))');
  assert.equal(expression('1/2+1/3').text(),'((1)/(2))+((1)/(3))');
});

test('subexpression selection, wrapping, replacement and undo',()=>{
  const m=expression('1+23');
  m.move('left',true);m.move('left',true);
  assert.deepEqual(m.selected(),['2','3']);
  m.template('sqrt');assert.equal(m.text(),'1+sqrt(23)');
  assert(m.undo());assert.equal(m.text(),'1+23');
  m.type('9');assert.equal(m.text(),'1+9');
  assert(!m.undo(true));
  m.selectAll(true);m.template('frac');m.type('2');
  assert.equal(m.text(),'((1+9)/(2))');
  m.selectAll();m.delete();assert.throws(()=>m.text(),/分母/);
  m.undo();assert.equal(m.text(),'((1+9)/(2))');
  m.undo(true);assert.throws(()=>m.text(),/分母/);
});

test('resize matrices and navigate cells',()=>{
  const m=new Editor();
  m.insert(matrix(2,2));m.type('1');m.move('right');m.type('2');
  m.move('down');m.type('4');m.move('left');m.move('left');m.type('3');
  assert.equal(m.text(),'[1,2;3,4]');
  m.resizeMatrix(1,0);m.resizeMatrix(0,1);
  assert.equal(m.text(true),'[1,2,□;3,4,□;□,□,□]');
  m.resizeMatrix(-1,0);m.resizeMatrix(0,-1);
  assert.equal(m.text(),'[1,2;3,4]');
  assert.throws(()=>m.resizeMatrix(11,0),/行列数/);
  assert.equal(m.text(),'[1,2;3,4]');
});

test('linear slots, editing invalid input and upper bounds',()=>{
  const m=new Editor('line');
  m.template('sin');m.type('3');m.type('0');
  assert.equal(m.text(),'sin(30)');
  m.move('end');m.template('square');
  assert.equal(m.text(),'((sin(30))^(2))');
  m.load('1+(');assert.equal(m.text(),'1+(');
  assert.throws(()=>m.paste('2'.repeat(4097)),/过长/);
  assert.equal(m.text(),'1+(');
});

test('catalog templates are fully populated by examples and have no answers',()=>{
  const r=new Registry().use(catalog);
  const list=entries(r).flatMap(group=>group.items);
  assert(list.length>=65);
  for(const item of list) {
    assert.equal(item.labels.length,item.samples.length,item.label);
    const n=block(item,item.samples.map(fromText));
    assert.equal(emptySlot([n]),null);
    assert(!convert([n]).includes('undefined'));
    assert(!('answer' in item));
  }
  assert.throws(()=>r.use(catalog),/插件/);
});

test('DEL enters a completed power, erases digits and only then lifts the base',()=>{
  for(const input of ['x^2','x^23','(x+2)^2','2x^2']) {
    const m=expression(input),before=m.snapshot();
    m.delete();
    if(input==='x^23') {
      assert.equal(m.text(),'((x)^(2))');
      m.delete();
    }
    assert.equal(m.seq().length,0);
    assert.throws(()=>m.text(),/指数/);
    m.delete();
    assert.equal(m.text(),input.split('^')[0].replace('2x','2*x'));
    m.undo();m.undo();if(input==='x^23')m.undo();
    assert.deepEqual(m.snapshot(),before);
  }
  for(const key of ['square','cube','inverse']) {
    const m=expression('x');
    m.template(key);
    const old=m.text(),revision=m.revision;
    m.delete();
    assert.equal(m.text(),old);
    assert.deepEqual(m.path,[0,1]);assert.equal(m.pos,m.seq().length);
    assert.equal(m.revision,revision);
    if(key==='inverse') {m.delete();assert.deepEqual(m.seq(),['-']);}
    m.delete();assert.equal(m.text(true),'((x)^(□))');
    m.delete();assert.equal(m.text(),'x');
    m.undo();m.undo();assert.deepEqual(m.path,[0,1]);
    m.move('right');m.delete();assert(m.undo(true));
    m.type('4');assert.equal(m.text(),'((x)^(4))');
  }
});

test('DEL and forward delete respect slots, selections, adjacent factors and flat text',()=>{
  for(const key of ['square','cube','inverse','cbrt']) {
    const empty=new Editor();empty.template(key);empty.delete();
    assert.equal(empty.text(),'',key);
  }
  const factorial=expression('12');
  factorial.template('factorial');factorial.delete();assert.equal(factorial.text(),'12');
  const m=expression('x');
  m.template('power');m.delete();assert.equal(m.text(),'x');
  m.template('frac');m.delete();assert.equal(m.text(),'x');
  m.load('sqrt(x)');m.delete();assert.equal(m.text(),'sqrt(x)');
  m.move('home');m.delete();assert.equal(m.text(),'x');
  m.load('2(34)');m.delete();m.move('home');m.delete();assert.equal(m.text(),'2*34');
  m.load('sin(x)');m.move('home');m.delete(true);assert.equal(m.text(),'sin(x)');
  m.move('end');m.delete(true);assert.equal(m.text(),'x');
  m.load('1/3');m.delete();assert.equal(m.label(),'分母');
  m.delete();assert.equal(m.text(true),'((1)/(□))');
  m.delete();assert.equal(m.text(),'1');
  m.template('square');m.template('square');
  m.delete();m.delete();m.delete();assert.equal(m.text(),'((1)^(2))');
  m.move('left',true);m.delete();assert.equal(m.text(),'');
  m.setMode('line');m.load('x^2');m.delete();assert.equal(m.text(),'x^');
  m.delete();assert.equal(m.text(),'x');
  m.move('home');const revision=m.revision;m.delete();assert.equal(m.revision,revision);
});

test('existing content can be parenthesized from either edge or a selection',()=>{
  const m=expression('x+2');
  m.type(')');m.template('square');
  assert.equal(m.text(),'(((x+2))^(2))');
  m.undo();m.undo();assert.equal(m.text(),'x+2');
  m.move('home');m.type('(');assert.equal(m.text(),'(x+2)');
  m.load('x+23');m.move('left',true);m.move('left',true);m.type(')');
  assert.equal(m.text(),'x+(23)');
  assert.equal(expression('a=x+2)').text(),'a=(x+2)');
  assert.equal(expression('x+1/3)').text(),'(x+((1)/(3)))');
  assert.equal(expression('sin(x+2)').text(),'sin(x+2)');
  const line=new Editor('line');type(line,'x+2)');
  assert.equal(line.text(),'x+2)');
});

test('all science symbols survive switching, pasting and multiplying by variables',()=>{
  const r=new Registry().use(notation,editor,catalog,editing,scrolling,constants);
  const make=r.get('editor','default');
  assert.deepEqual(categories.map(v=>v[1].length),[9,7,17,9,4]);
  for(const [id] of categories.flatMap(g=>g[1])) {
    const m=make('natural');
    const source='phys('+id+')';
    m.paste(source);assert.equal(m.root[0].scientific,true,id);
    m.setMode('line');assert.equal(m.root[0].scientific,true,id);
    m.type('c');assert.equal(m.text(),source+'*c');
    m.setMode('natural');assert.equal(m.text(),source+'*c');
    assert.equal(m.root[0].scientific,true);
    m.load('');type(m,source);assert.equal(m.root[0].scientific,true);
  }
});

test('bounded history restores newest entries, retains explicit limits and deduplicates plots',()=>{
  const history=Array.from({length:123},(_,i)=>({source:String(i),exact:{text:'1'},approx:{text:'1'},tree:[],notes:[]}));
  history[100].notes=['CODATA 2022 推荐值，未传播不确定度','其他提示'];
  const session=historySession({history});
  assert.deepEqual(session.history[77].notes,['其他提示']);
  assert.equal(session.history.length,100);assert.equal(session.history[0].source,'23');
  for(let id=0;id<12;id++) recordDrawing(session,{id,angle:'rad',domain:'real',sources:['x+'+id],graph:{fields:[]}});
  assert.equal(session.drawings.length,10);
  recordDrawing(session,session.drawings.at(-1));
  assert.equal(session.drawings[0].id,2);assert.equal(new Set(session.drawings.map(v=>v.id)).size,10);
  const limited=historySession({...session,limits:{calculations:20,drawings:3}});
  assert.equal(limited.history.length,20);assert.equal(limited.drawings.length,3);
  assert.deepEqual(historySession({limits:{calculations:-1,drawings:1e8}}).limits,{calculations:100,drawings:10});
  const legacy={source:'((9)/(2))',exact:{text:'9/2'},approx:{text:'4.5'}};
  assert.equal(selectOutput(legacy,false).value.text,'4.5');
  assert.equal(selectOutput({...legacy,source:'18/4'},false).value.text,'9/2');
});

test('graph coordinates use actual sample positions',()=>{
  assert.deepEqual(ticks(-4.1,3.2,2),[-2,-1,0,1]);
  assert(ticks(1e9-1e-6,1e9,1e-8).length<=128);
  const v=viewport({cx:1,cy:0,width:10},400,200);
  assert.deepEqual(v,{left:-4,right:6,top:2.5,bottom:-2.5,width:10,height:5});
  const data={min:-2,max:2,curves:[{ys:[4,1,0,1,4]}]};
  assert.deepEqual(sampleAt(data,0,.5),{x:0,y:0});
  assert.deepEqual(sampleAt(data,0,.8),{x:1,y:1});
});

test('randomized editing keeps valid paths, anchors and cursors',()=>{
  let seed=123987;
  const rand=n=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed%n;};
  const pick=(...a)=>a[rand(a.length)];
  for(let trial=0;trial<100;trial++) {
    const m=new Editor();
    for(let i=0;i<190;i++) {
      const key=pick('insert','digit','char','digit','navigate','navigate','navigate','navigate',
        'cmd','delete','wrap','select','undo','redo','type','left','right','resize','pwr');
      try {
        if(key==='insert') m.insert(matrix(2,3));
        if(key==='digit') m.type(String(rand(10)));
        if(key==='char') m.type(pick('x','y','z','π','∞','n','1',',',';',':'));
        if(key==='navigate') m.move(pick('left','right','up','down','home','end','next','prev'),rand(3)===0);
        if(key==='cmd') m.template(pick('sqrt','frac','mixed','Ans','root','sin'));
        if(key==='delete') m.delete(rand(2)===1);
        if(key==='wrap') m.template(pick('square','cube','power','frac','index'));
        if(key==='select') m.selectAll(rand(3)===1);
        if(key==='undo'||key==='redo') m.undo(key==='redo');
        if(key==='type') m.type(pick('(','^',')','[',']','/','+','-','!',' ','*'));
        if(key==='left'||key==='right') m.move(key);
        if(key==='resize'&&m.matrixInfo()) m.resizeMatrix(0,pick(1,-1));
        if(key==='pwr') m.type('^');
      } catch(e) {assert.match(e.message,/行列数|过长|嵌套过深/);}
      assert(m.pos>=0 && m.pos<=m.seq().length && (m.anchor===null || m.anchor>=0 && m.anchor<=m.seq().length));
      assert.doesNotThrow(()=>m.text(true));
    }
  }
});
