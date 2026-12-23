import {button,el,span,icon} from './ui.js';

// Each key declares its normal command, SHIFT command and ALPHA character.
// The same commands can be sent by a system keyboard or an external keypad.
const navigation = [
  ['SHIFT','shift','','',null,'shift'], ['OPTN','optn','CAT','catalog'], ['VARS','vars','MATH','templates'], ['MENU','menu','SET UP','settings'],
  ['ALPHA','alpha','','',null,'alpha'], ['x²','tpl:square','√','tpl:sqrt'], ['xⁿ','tpl:power','ⁿ√','tpl:root'], ['EXIT','exit','↶','undo']
];
const science = [
  ['x','txt:x','∠','angle','a','italic'], ['log','tpl:log10','10ˣ','power10','b'], ['ln','tpl:ln','eˣ','tpl:exp','c'],
  ['sin','tpl:sin','sin⁻¹','tpl:asin','d'], ['cos','tpl:cos','cos⁻¹','tpl:acos','e'], ['tan','tpl:tan','tan⁻¹','tpl:atan','f'],
  ['fraction','tpl:frac','a b/c','tpl:mixed','g'], ['S⇔D','toggle','≈','approx','h'],
  ['(','txt:(','|x|','tpl:abs','i'], [')','txt:)','x⁻¹','tpl:inverse','j'], [',','txt:,','!','txt:!','k'], ['=','txt:=',':=','txt::=','l']
];
const numeric = [
  ['7','txt:7','∫','tpl:integrate','m'],['8','txt:8','d/dx','tpl:diff','n'],['9','txt:9','lim','tpl:limit','o'],
  ['DEL','delete','INS','edit',null,'delete'], ['AC','clear','CLR','reset',null,'clear'],
  ['4','txt:4','M+','memory:add','p'],['5','txt:5','M−','memory:subtract','q'],['6','txt:6','MR','tpl:M','r'],
  ['×','txt:*','[','txt:[','s','operator'], ['÷','txt:/',']','txt:]','t','operator'],
  ['1','txt:1','Σ','tpl:sum','u'],['2','txt:2','Π','tpl:prod','v'],['3','txt:3','MAT','matrix','w'],
  ['+','txt:+','<','txt:<','x','operator'],['−','txt:-','>','txt:>','y','operator'],
  ['0','txt:0','π','tpl:pi','z'],['.','txt:.','e','txt:e'],['×10ⁿ','tpl:exp10','∞','tpl:inf',null,'exponent'],
  ['(−)','txt:-','Ans','tpl:Ans',null,'negative'],['EXE','exec','≈','approx',null,'exe']
];

function key(ui, spec) {
  const [label,code,shiftLabel,shiftCode,alpha,kind='']=spec;
  const main=label==='fraction'?span('key-fraction',span(''),span('')):label;
  const legend=span('legend',span('shift-label',shiftLabel||''),span('alpha-label',alpha||''));
  const name=label==='fraction'?'分数':label;
  const target=button([legend,span('cap',main)],()=>{
    const shifted=ui.layer==='shift', letter=ui.layer.startsWith('alpha') || ui.view?.shortcutLetter?.(alpha);
    const command=shifted && shiftCode ? shiftCode : letter && alpha ? 'txt:'+alpha : code;
    ui.press(command,{shift:shifted && !shiftCode});
  },'key '+kind);
  target.dataset.key=code;
  target.setAttribute('aria-label',name);
  target.title=[name,shiftLabel?'SHIFT  '+shiftLabel:'',alpha?'ALPHA  '+alpha:''].filter(Boolean).join('  ·  ');
  return target;
}
function mount(ui) {
  const pad=document.querySelector('#pad');
  const fn=el('div','fn-grid');
  for (let i=1;i<=6;i++) fn.append(key(ui,['F'+i,'f'+i]));
  const nav=el('div','nav-grid',...navigation.map(n=>key(ui,n)));
  const dpad=el('div','dpad');
  for (const [dir,name] of Object.entries({left:'左',right:'右',up:'上',down:'下',exec:'确认'})) {
    const k=button(dir==='exec'?'OK':icon(dir),()=>ui.press(dir,{shift:ui.layer==='shift'}),'direction '+dir,name);
    k.dataset.key=dir;
    dpad.append(k);
  }
  pad.replaceChildren(fn,el('div','control-row',nav,dpad),
    el('div','science-grid',...science.map(n=>key(ui,n))),
    el('div','number-grid',...numeric.map(n=>key(ui,n))));
  pad.addEventListener('pointerdown',e=>{
    if (e.pointerType==='mouse' && e.target.closest('button')) e.preventDefault();
  });
}

function keyboard(ui,e) {
  if (e.isComposing || e.altKey) return;
  const map={ArrowLeft:'left',ArrowRight:'right',ArrowUp:'up',ArrowDown:'down',Enter:'exec',Backspace:'delete',
    Escape:'exit',Delete:'forward',Home:'home',End:'end',Tab:e.shiftKey?'prev':'next',F7:'optn',F8:'vars',F9:'menu',F10:'clear'};
  let command=map[e.key];
  if (e.ctrlKey || e.metaKey) {
    command={z:e.shiftKey?'redo':'undo',y:'redo',a:'selectAll',Enter:'approx',
      ArrowLeft:'before',ArrowRight:'after'}[e.key];
  } else if (/^F[1-6]$/.test(e.key)) command=e.key.toLowerCase();
  else if (e.key.length===1) command='txt:'+e.key;
  if (!command) return;
  e.preventDefault();
  if (e.repeat && !['up','down','left','right','delete','forward'].includes(command) && !command.startsWith('txt:')) return;
  ui.press(command,{shift:e.shiftKey,physical:true});
}

export const keypad={
  id:'keypad',api:1,
  setup(r) {
    r.add('mount','panel',ui=>{
      mount(ui);
      document.addEventListener('keydown',e=>keyboard(ui,e));
      document.addEventListener('paste',e=>{
        if (!ui.field) return;
        e.preventDefault();
        const data=e.clipboardData.getData('text/plain');
        if(data) ui.paste(data);
      });
      for (const type of ['copy','cut']) document.addEventListener(type,e=>{
        if(!ui.field || window.getSelection()?.toString()) return;
        e.preventDefault();
        const text=ui.copy(type==='cut');
        e.clipboardData.setData('text/plain',text);
      });
    });
  }
};
