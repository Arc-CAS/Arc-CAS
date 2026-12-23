export function el(tag, className='', ...children) {
  const element = document.createElement(tag);
  if (className) element.className=className;
  element.append(...children.filter(v=>v!=null));
  return element;
}
export const span=(classes,...children)=>el('span',classes,...children);
export function button(label, fn, classes='', title='') {
  const b=el('button',classes,...(Array.isArray(label)?label:[label]));
  b.type='button';
  if (title) {
    b.title=title;
    b.setAttribute('aria-label',title);
  }
  if (fn) b.addEventListener('click',fn);
  return b;
}
const paths = {
  home:'M3 10 12 3l9 7v10a1 1 0 0 1-1 1h-5v-7H9v7H4a1 1 0 0 1-1-1Z',
  back:'M20 12H4m7-7-7 7 7 7',
  more:'m9 5 7 7-7 7',
  left:'m14 6-6 6 6 6', right:'m10 6 6 6-6 6', up:'m6 14 6-6 6 6', down:'m6 10 6 6 6-6',
  check:'m4 13 5 5L20 6', close:'M6 6l12 12M6 18 18 6', add:'M5 12h14M12 5v14',
  minus:'M5 12h14', target:'M12 2v5m0 10v5M2 12h5m10 0h5M4 12a8 8 0 1 0 16 0 8 8 0 1 0-16 0',
  undo:'M4 10h10a6 6 0 0 1 0 12M9 5l-5 5 5 5', redo:'M20 10H10a6 6 0 0 0 0 12M15 5l5 5-5 5',
  expand:'M9 4H4v5m11-5h5v5M4 15v5h5m6 0h5v-5',
  collapse:'M4 9h5V4m6 0v5h5M4 15h5v5m6 0v-5h5',
  history:'M3 11a9 9 0 1 1 2 7M3 4v7h6m3-4v6l3 2',
  help:'M2 12a10 10 0 1 0 20 0 10 10 0 1 0-20 0m7-3a3 3 0 1 1 5 2c-1 1-2 1-2 3m0 3v.2',
  tips:'M9 21h6m-5-3h4c0-4 5-4 5-9A7 7 0 0 0 5 9c0 5 5 5 5 9Z',
  angle:'M19 5 3 19h18m-8 0a10 10 0 0 0-2-6',
  menu:'M4 6h16M4 12h16M4 18h16',
  graph:'M4 3v17h17M2 14c7 0 7-8 11-8s3 10 9 10',
  keyboard:'M3 5h18a1 1 0 0 1 1 1v12a1 1 0 0 1-1 1H3a1 1 0 0 1-1-1V6a1 1 0 0 1 1-1ZM6 9h.2M10 9h.2M14 9h.2M18 9h.2M6 12h.2M10 12h.2M14 12h.2M18 12h.2M8 15.5h8',
  copy:'M9 8h11v13H9zM5 16H4V3h10v1',
  clear:'M4 7h16M9 7V4h6v3M6 7l1 14h10l1-14m-8 4v6m4-6v6',
  book:'M12 6C8 3 5 3 2 4v15c4-1 7-1 10 2 3-3 6-3 10-2V4c-4-1-7 0-10 2v15',
  calc:'M6 3h12a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2Zm2 5h8m-8 5h.1m3.9 0h.1m3.9 0h.1M8 17h.1m3.9 0h.1m3.9 0h.1',
  settings:'M4 6h6m5 0h5M4 12h10m5 0h1M4 18h2m5 0h9M10 4v4m5 2v4M7 16v4',
  enter:'M20 5v10H4m5-5-5 5 5 5',
  edit:'m4 15-1 6 6-1L21 8l-5-5ZM13 6l5 5',
  grid:'M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h7v7h-7z',
  brand:'M2 14C6 14 8 3 13 3c5 0-1 18 4 18 3 0 4-6 5-10M3 19C7 15 10 12 19 10',
};
export function svg(viewBox, attrs={}) {
  const s=document.createElementNS('http://www.w3.org/2000/svg','svg');
  s.setAttribute('viewBox',viewBox);
  s.setAttribute('aria-hidden','true');
  for (const [k,v] of Object.entries(attrs)) s.setAttribute(k,v);
  return s;
}
export function icon(key) {
  const s=svg('0 0 24 24',{class:'icon',fill:'none',stroke:'currentColor','stroke-width':key==='brand'?2.6:1.85,
    'stroke-linejoin':'round','stroke-linecap':'round'});
  const path=document.createElementNS(s.namespaceURI,'path');
  path.setAttribute('d',paths[key]||'');
  s.append(path);
  return s;
}

export function ensureInView(container, target, pad=4, verticalPad=pad) {
  if (!target || !container || !target.isConnected) return;
  const base=container.getBoundingClientRect(), rect=target.getBoundingClientRect();
  if (rect.left<base.left+pad) container.scrollLeft+=rect.left-base.left-pad;
  else if (rect.right>base.right-pad) container.scrollLeft+=rect.right-base.right+pad;
  if (rect.top<base.top+verticalPad) container.scrollTop+=rect.top-base.top-verticalPad;
  else if (rect.bottom>base.bottom-verticalPad) container.scrollTop+=rect.bottom-base.bottom+verticalPad;
}
