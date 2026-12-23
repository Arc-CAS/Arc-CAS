// Android WebView may hit-test the compatibility click after pointerup.
// Keep the grid mounted until that click so it cannot land on the next view.
// The shared grid still owns press/slide previews and rejects a slide's click.
function install(ui) {
  ui.body.addEventListener('pointerup',event=>{
    if (event.pointerType!=='touch' && event.pointerType!=='pen') return;
    if (event.target.closest('.template-grid .template-key')) {
      event.stopPropagation();
    }
  },true);
}

export const templateTouch={
  id:'android-template-touch',api:1,needs:['template-grid'],
  setup(registry){registry.add('mount','android-template-touch',install);}
};
