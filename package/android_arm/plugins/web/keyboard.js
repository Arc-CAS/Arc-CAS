// Switch native focus only for taps, never for caret moves or a swipe.
function install(ui) {
  let tap=null,composing=null,activeField=null;
  const enabled=()=>ui.options.systemKeyboard;
  function dismiss() {
    activeField=composing=null;
    ArcDevice.ime('hide');
  }
  function configure() {
    activeField=composing=null;
    ArcDevice.ime(enabled()?'enable':'disable');
  }
  configure();
  ui.ime={dismiss,configure};
  document.addEventListener('pointerdown',e=>{
    tap=null;
    const area=e.target.closest('.editor');
    if(!area || !ui.field || !enabled()) {
      if(activeField) dismiss();
      return;
    }
    tap={area,x:e.clientX,y:e.clientY,id:e.pointerId,field:ui.field};
  },true);
  document.addEventListener('pointercancel',()=>{tap=null;});
  document.addEventListener('pointerup',e=>{
    if (tap && e.pointerId===tap.id && tap.area.isConnected && ui.field===tap.field &&
        Math.hypot(e.clientX-tap.x,e.clientY-tap.y)<7 && enabled()) {
      activeField=ui.field;
      composing=null;
      ArcDevice.ime('open');
    }
    tap=null;
  });
  window.arcInput=(action,text)=>{
    if (!enabled() || !activeField || ui.field!==activeField) return;
    const field=activeField;
    if(action==='finish') { composing=null;return; }
    if(action==='commit'||action==='compose'||action==='text') {
      // Some keyboards send the entire composing word on each edit. Replace
      // the previous composition instead of appending duplicate characters.
      if(composing && composing.field===field && composing.revision===field.revision) {
        Object.assign(field,composing.before);
        field.undoStack.splice(composing.start);
      }
      const before=field.snapshot(),start=field.undoStack.length;
      const symbols={'（':'(', '）':')', '，':',', '。':'.','×':'*','÷':'/','−':'-','＝':'='};
      const chars=Array.from(text.replace(/[^²³]+/gu,part=>part.normalize('NFKC')));
      if(chars.length>4096) return ui.toast('输入内容过长',true);
      if(chars.length>96 || (ui.view.paste && /[\t\n\r]/.test(text))) ui.paste(chars.join(''));
      else for(const ch of chars) {
        if(ch==='\n' || ch==='\r') {dismiss();ui.press('exec');return;}
        ui.press('txt:'+(symbols[ch]||ch),{physical:true});
      }
      if(!chars.length) {ui.fieldElement?.redraw();ui.view.edited?.();}
      composing=action==='compose'?{field,before,start,revision:field.revision}:null;
    } else {
      composing=null;
      if(action==='exec') dismiss();
      ui.press(action,{physical:true});
    }
  };
  window.addEventListener('pagehide',dismiss);
  document.addEventListener('visibilitychange',()=>{if(document.hidden)dismiss();});
}
export const keyboard={id:'android-ime',api:1,setup(r){r.add('mount','android-ime',install);}};
