import {button,span,svg} from '../web/ui.js';

const child=new URLSearchParams(location.search).has('window');
function mount(ui) {
  if(child || ui.layout.mobile || window!==top) return;
  const cover=document.querySelector('#away');
  const resume=document.querySelector('#resume');
  let active=null,timer;

  function back() {
    clearInterval(timer);
    const target=active;
    active=null;
    if(target && !target.closed) target.close();
    // Let the child's pagehide transaction finish before reading it again.
    setTimeout(()=>location.reload(),160);
  }
  async function open() {
    if(active || ui.client.job || ui.persist.paused) return;
    if(!ui.persist.available) return ui.toast('需要允许浏览器存储才能在小窗中继续',true);
    const width=Math.min(418,Math.max(265,Math.floor((screen.availHeight-96)/2)),screen.availWidth-12);
    const height=ui.options.layout==='screen'?Math.ceil(width*.75+12):Math.floor(width*1.99);
    const source=new URL('/?window=1',location.origin);
    ui.persist.schedule();
    const saved=ui.persist.flush();
    ui.persist.paused=true;
    cover.hidden=false;
    ui.device.inert=true;
    try {
      if(window.documentPictureInPicture?.requestWindow) {
        try {
          const pip=await documentPictureInPicture.requestWindow({width,height});
          active=pip;
          pip.document.title=document.title;
          const frame=pip.document.createElement('iframe');
          frame.title=document.title;
          frame.style.cssText='position:fixed;inset:0;width:100%;height:100%;border:0';
          frame.src=source;
          pip.document.body.append(frame);
          frame.focus();
        } catch { active?.close();active=null; }
      }
      if(!active) active=window.open(source,'qingchen-cas',
        'popup=yes,resizable=yes,width='+width+',height='+height);
      if(!active) throw Error('请允许本站打开弹出窗口后再试');
      if(!await saved) throw Error('无法保存当前记录，请检查浏览器存储空间');
      ui.client.stop();
      timer=setInterval(()=>{if(active?.closed) back();},400);
    } catch(error) {
      active?.close();
      active=null;
      cover.hidden=true;
      ui.device.inert=false;
      ui.persist.paused=false;
      ui.toast(error.message,true);
    }
  }
  resume.onclick=back;
  addEventListener('focus',()=>{if(active?.closed) back();});
  ui.windowButton=()=>{
    const mark=svg('0 0 20 20');
    mark.innerHTML='<g stroke="currentColor" fill="none" stroke-width="1.7"><rect x="2" y="3" width="16" height="14" rx="2.5"/><rect fill="currentColor" x="10" y="10" width="5" height="4" rx=".6"/></g>';
    const control=button([mark,span('','小窗')],open,'','在小窗中打开');
    control.id='popout';
    return control;
  };
}
export const smallWindow={id:'browser-window',api:1,needs:['browser-viewport'],setup(r){
  r.add('mount','small-window',mount);
}};
