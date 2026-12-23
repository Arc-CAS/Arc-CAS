import {el,button,span} from './ui.js';

const selector='.editor,.history-source,.history-answer,.tape,.result-detail,.list-body,.message,.analysis-result,.guide-steps,.constant-list,.tiles.multiple';
const clamp=(x,max)=>Math.max(0,Math.min(x,max));
export function pan(view,direction) {
  const distance=Math.max(32,Math.floor(view.clientWidth*.68));
  view.scrollLeft+=direction*distance;
}

// Controls sit outside scrollable content. They never add to scrollWidth
// or scrollHeight and never nest buttons in a clickable history row.
function attach(ui) {
  const root=ui.body;
  const layer=el('aside','scroll-layer');
  let pending=0;
  const controls=new Map();
  const observe=new ResizeObserver(schedule);
  function schedule() {
    if(!pending) pending=requestAnimationFrame(refresh);
  }
  function edges(view) {
    const pair=el('div','scroll-edges');
    for (const sign of [-1,1]) {
      const key=button(span('triangle'),()=>{pan(view,sign);schedule();},
        sign<0?'scroll-arrow before':'scroll-arrow after',sign<0?'向左查看':'向右查看');
      key.addEventListener('pointerdown',e=>{if(e.pointerType==='mouse') e.preventDefault();});
      pair.append(key);
    }
    layer.append(pair);
    return pair;
  }
  function scrollbar(view,container=layer) {
    const thumb=span('scroll-thumb');
    const rail=el('div','scroll-rail',thumb);
    let offset=0;
    function drag(y) {
      const top=rail.getBoundingClientRect().top;
      const track=rail.clientHeight-thumb.offsetHeight;
      if(track>0) view.scrollTop=clamp(y-top-offset,track)/track*(view.scrollHeight-view.clientHeight);
      schedule();
    }
    rail.addEventListener('pointerdown',e=>{
      if(e.button!==0) return;
      e.preventDefault();
      rail.setPointerCapture(e.pointerId);
      const rect=thumb.getBoundingClientRect();
      offset=e.clientY>=rect.top && e.clientY<=rect.bottom?e.clientY-rect.top:rect.height/2;
      drag(e.clientY);
    });
    rail.addEventListener('pointermove',e=>{if(rail.hasPointerCapture(e.pointerId)) drag(e.clientY);});
    rail.addEventListener('wheel',e=>{e.preventDefault();view.scrollTop+=e.deltaY;},{passive:false});
    container.append(rail);
    return rail;
  }
  function updateThumb(rail,height,view,maxY) {
    const thumb=Math.min(height,Math.max(12,height*view.clientHeight/view.scrollHeight));
    rail.style.height=height+'px';
    rail.firstChild.style.height=thumb+'px';
    rail.firstChild.style.transform='translateY('+(height-thumb)*clamp(view.scrollTop,maxY)/maxY+'px)';
  }
  const page=document.scrollingElement;
  let pageRail;
  function pageScroll() {
    const overflow=page.scrollHeight-page.clientHeight;
    if(overflow>1) {
      pageRail??=scrollbar(page,document.body);
      pageRail.hidden=false;
      updateThumb(pageRail,page.clientHeight-6,page,overflow);
    } else if(pageRail) pageRail.hidden=true;
  }
  function refresh() {
    if(pending) cancelAnimationFrame(pending);
    pending=0;
    const base=root.getBoundingClientRect();
    const tape=root.querySelector('.tape')?.getBoundingClientRect();
    for(const [view,state] of controls) {
      const rect=view.getBoundingClientRect();
      const row=view.classList.contains('history-source')||view.classList.contains('history-answer');
      const maxX=view.scrollWidth-view.clientWidth, maxY=view.scrollHeight-view.clientHeight;
      // Ignore fractional rounding from font metrics. A row's height is
      // entirely owned by the tape, never by a separate vertical track.
      const vertical=!row && maxY>1 && rect.height>16;
      const left=maxX>1 && view.scrollLeft>1;
      const right=maxX>1 && view.scrollLeft<maxX-1;
      view.classList.toggle('clipped-left',left);
      view.classList.toggle('clipped-right',right);
      const top=Math.max(rect.top,row && tape?tape.top:base.top);
      const bottom=Math.min(rect.bottom,row && tape?tape.bottom:base.bottom);
      if(left || right) {
        const pair=state.edges??=edges(view);
        pair.hidden=bottom-top<12;
        pair.style.left=(rect.left-base.left)+'px';
        pair.style.top=(top-base.top)+'px';
        pair.style.width=(rect.width-(vertical?6:0))+'px';
        pair.style.height=Math.max(0,bottom-top)+'px';
        pair.firstChild.hidden=!left;
        pair.lastChild.hidden=!right;
      } else if(state.edges) state.edges.hidden=true;
      if(vertical) {
        const rail=state.rail??=scrollbar(view);
        rail.hidden=false;
        const height=rect.height-6;
        rail.style.right=(base.right-rect.right)+'px';
        rail.style.top=(rect.top-base.top+3)+'px';
        updateThumb(rail,height,view,maxY);
      } else if(state.rail) state.rail.hidden=true;
    }
  }
  function sync() {
    if(layer.parentNode!==root) root.append(layer);
    for (const [view,state] of controls) {
      if(!root.contains(view)) {
        observe.unobserve(view);
        state.rail?.remove();
        state.edges?.remove();
        controls.delete(view);
      }
    }
    for (const view of root.querySelectorAll(selector)) {
      if(!controls.has(view)) {
        observe.observe(view);
        controls.set(view,{});
      }
    }
    refresh();
  }
  root.addEventListener('scroll',schedule,{capture:true,passive:true});
  observe.observe(root);
  window.addEventListener('scroll',pageScroll,{passive:true});
  window.addEventListener('resize',pageScroll);
  new ResizeObserver(pageScroll).observe(document.body);
  // Editors replace only their local formula on a keystroke.
  root.addEventListener('formula-change',schedule);
  document.fonts?.ready.then(schedule);
  ui.scrolling={sync,schedule};
}

export const scrolling={id:'scroll',api:1,setup(r){
  r.add('mount','scroll',attach);
}};
