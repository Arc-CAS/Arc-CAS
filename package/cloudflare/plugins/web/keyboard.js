// Keep the formula tree as the sole editor. A plain-text focus target at
// the top of the viewport receives mobile input without scrolling the formula.
function mount(ui) {
  let input=null,tap=null,composing=false;
  try {
    if(navigator.virtualKeyboard) navigator.virtualKeyboard.overlaysContent=true;
  } catch { /* Layout lock also works on browsers without the overlay API. */ }
  function reset() {
    if(!input) return;
    // An IME needs a preceding character in order to send a backspace.
    input.value=' ';
    input.setSelectionRange(1,1);
  }
  function hide() {
    tap=null;
    if(input && document.activeElement===input) input.blur();
  }
  function insert(text) {
    if(!text || !ui.field) return;
    const chars=text.replace(/[！-～]/g,c=>String.fromCharCode(c.charCodeAt(0)-0xfee0))
      .replaceAll('−','-').replaceAll('×','*').replaceAll('÷','/');
    if(chars.length===1) ui.press('txt:'+chars,{physical:true});
    else ui.paste(chars);
  }
  function show() {
    ui.layout.freeze();
    input.focus({preventScroll:true});
    if(document.activeElement!==input) ui.layout.thaw();
    else reset();
  }
  function configure() {
    if(!ui.options.systemKeyboard) {
      hide();
      input?.remove();
      input=null;
      return;
    }
    if(input) return;
    input=document.createElement('textarea');
    input.id='ime';
    input.tabIndex=-1;
    input.setAttribute('aria-label','公式键盘输入');
    input.setAttribute('autocorrect','off');
    Object.assign(input,{inputMode:'text',enterKeyHint:'done',autocomplete:'off',autocapitalize:'none',spellcheck:false});
    input.addEventListener('blur',()=>{composing=false;ui.layout.thaw();});
    input.addEventListener('compositionstart',()=>{composing=true;});
    input.addEventListener('compositionend',event=>{
      composing=false;
      insert(event.data);
      reset();
    });
    input.addEventListener('beforeinput',event=>{
      if(!event.cancelable || composing || event.isComposing) return;
      const command={deleteContentBackward:'delete',deleteContentForward:'forward',
        insertLineBreak:'exec',insertParagraph:'exec'}[event.inputType];
      if(command) {
        event.preventDefault();
        if(command==='exec') hide();
        ui.press(command);
        reset();
      }
    });
    input.addEventListener('input',event=>{
      if(composing || event.isComposing) return;
      const type=event.inputType||'';
      if(type.startsWith('delete')) ui.press(type.includes('Forward')?'forward':'delete');
      else if(type==='insertLineBreak'||type==='insertParagraph') {hide();ui.press('exec');}
      // Firefox also sends a final non-composing input after compositionend.
      else if(!type.includes('Composition')) insert(event.data??input.value.slice(1));
      reset();
    });
    // Named physical keys go to the calculator's existing key map. Leave
    // mobile IME composition events to the textarea (Android reports 229).
    input.addEventListener('keydown',e=>{
      if(e.isComposing||composing||e.keyCode===229||e.key==='Unidentified') e.stopPropagation();
      else if(e.key==='Enter'||e.key==='Escape') hide();
    });
    document.body.append(input);
    reset();
  }
  document.addEventListener('pointerdown',e=>{
    const area=e.target.closest('.editor');
    tap=null;
    if(!input || !area || e.pointerType==='mouse' || !e.isPrimary) {hide();return;}
    tap={x:e.clientX,y:e.clientY,id:e.pointerId};
  },true);
  document.addEventListener('pointercancel',()=>{tap=null;},true);
  document.addEventListener('pointerup',e=>{
    if(tap && tap.id===e.pointerId && input && ui.field && Math.hypot(e.clientX-tap.x,e.clientY-tap.y)<7) show();
    tap=null;
  });
  // Some mobile browsers send a compatibility mousedown after pointerup.
  document.addEventListener('mousedown',e=>{
    if(input && document.activeElement===input && e.target.closest('.editor')) e.preventDefault();
  },true);
  // WebKit sometimes omits the click after the grid consumes pointerdown.
  // Preserve the grid's pointerup action and swallow only a compatibility
  // click retargeted onto the page underneath, never a new finger press.
  let released=null;
  document.addEventListener('pointerdown',()=>{released=null;},true);
  ui.body.addEventListener('pointerup',e=>{
    const grid=e.target.closest('.template-grid');
    if(grid && e.pointerType!=='mouse') released={grid,time:performance.now()};
  },true);
  document.addEventListener('click',e=>{
    if(released && !released.grid.isConnected && performance.now()-released.time<600 && e.detail) {
      e.preventDefault();
      e.stopImmediatePropagation();
    }
    released=null;
  },true);
  addEventListener('pagehide',hide);
  ui.ime={configure,hide};
  configure();
}
export const keyboard={id:'browser-keyboard',api:1,needs:['browser-viewport','template-grid'],setup(r){
  r.add('mount','keyboard',mount);
}};
