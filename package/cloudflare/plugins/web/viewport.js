// Size the real panels, keeping coordinate mapping and canvas DPI intact.
function mount(ui) {
  const stage=document.querySelector('#stage'), device=ui.device;
  let preference=ui.options.layout, width=0, height=0;
  const coarse=matchMedia('(pointer:coarse)');
  const mobile=coarse.matches || (navigator.maxTouchPoints>0 && !matchMedia('(hover:hover)').matches);
  device.toggleAttribute('data-mobile',mobile);
  const pixels=(key,n)=>stage.style.setProperty('--'+key,Math.floor(n)+'px');
  let frame,restoreTimer,locked=false;

  function fit(explicit=false) {
    const vv=window.visualViewport;
    if(vv && Math.abs(vv.scale-1)>.015 && width) return;
    const w=Math.round(Math.min(innerWidth,vv?.width||innerWidth));
    let h=Math.round(Math.min(innerHeight,vv?.height||innerHeight));
    if(w<1||h<1) return;
    if(locked && Math.abs(w-width)<36) {
      if(!explicit) return;
      h=height;
    } else if(locked) ui.ime?.hide();
    width=w; height=h;
    pixels('stage-w',width); pixels('stage-h',height);
    if(ui.registry.get('layout',preference)) {
      device.dataset.layout=ui.options.layout=preference;
      return;
    }
    const cs=getComputedStyle(stage);
    const x=width-parseFloat(cs.paddingLeft)-parseFloat(cs.paddingRight);
    const y=height-parseFloat(cs.paddingTop)-parseFloat(cs.paddingBottom);
    const landscape=x>y && (mobile || (y<650 && x>1.24*y));
    const mode=preference==='screen'?'screen':landscape && (mobile||preference==='auto')?'split':
      preference==='auto'?'joined':preference;
    device.dataset.layout=ui.options.layout=mode;
    const row=mode==='split' && x>y;
    device.toggleAttribute('data-stacked',mode==='split' && !row);
    device.toggleAttribute('data-compact',row?y<510:y<Math.min(x*1.98,688));
    const gap=Math.max(6,Math.min(24,Math.round(x*.018)));
    const edge=(mode==='screen' && mobile)?0:Math.min(12,Math.floor(Math.min(x,y)*.015));
    const availableW=x-2*edge, availableH=y-2*edge;
    pixels('gap',gap);
    if(mode==='screen') {
      const ratio=ui.fixed?ui.fixed.w/ui.fixed.h:4/3;
      pixels('fit-w',Math.min(ui.fixed?.w||800,availableW,availableH*ratio));
      return;
    }
    // Measure once at a reference width. Container units size the actual keys.
    pixels('fit-w',400); pixels('key-w',400);
    const pad=document.querySelector('#pad-shell').getBoundingClientRect().height/400;
    const display=document.querySelector('#display-shell').getBoundingClientRect().height/400;
    if(row) {
      const total=availableW-gap;
      const right=Math.min(466,availableH/pad,total*.49);
      pixels('key-w',right);
      pixels('fit-w',Math.min(600,total-right,availableH/display));
    } else {
      const ratio=(device.getBoundingClientRect().height-(mode==='split'?gap:0))/400;
      const panel=Math.min(availableW,(availableH-(mode==='split'?gap:0))/ratio,mobile?520:454);
      pixels('fit-w',panel);
      pixels('key-w',panel);
    }
  }
  function resize() {
    cancelAnimationFrame(frame);
    frame=requestAnimationFrame(()=>fit());
  }
  function set(value) {
    preference=value;
    fit(true);
  }
  function freeze() {
    clearTimeout(restoreTimer);
    locked=true;
  }
  function thaw() {
    // VisualViewport can animate for a few frames after blur.
    clearTimeout(restoreTimer);
    restoreTimer=setTimeout(()=>{locked=false;resize();},360);
  }
  ui.layout={fit,set,freeze,thaw,mobile,get preference(){return preference;}};
  addEventListener('resize',resize);
  addEventListener('pageshow',resize);
  window.visualViewport?.addEventListener('resize',resize);
  screen.orientation?.addEventListener('change',()=>{ui.ime?.hide();resize();});
  fit();
}
export const viewport={id:'browser-viewport',api:1,needs:['keypad'],setup(r){
  r.add('mount','viewport',mount);
}};
