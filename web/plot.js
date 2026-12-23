// Rendering and coordinate transforms only. Values come from the CAS.
export const ink=['#614de7','#078c83','#e06834','#c93789'];
export const compact=(v,digits=5)=>v==null?'无定义':Number(v.toPrecision(digits)).toString();
export function viewport(win,w,h) {
  const width=win.width, height=win.height || width*h/w;
  return {left:win.cx-width/2, right:win.cx+width/2, bottom:win.cy-height/2,
    top:win.cy+height/2, width,height};
}
export function sampleAt(data,line,position) {
  const points=data.curves[line].ys;
  const i=Math.round(Math.min(1,Math.max(0,position))*(points.length-1));
  return {x:data.min+i*(data.max-data.min)/(points.length-1), y:points[i]};
}
function spacing(range,pixels,target) {
  const step=range*target/pixels;
  const scale=10**Math.floor(Math.log10(step));
  return [1,2,5,10].find(n=>n*scale>=step)*scale;
}
const clamp=(x,a,b)=>Math.max(a,Math.min(x,b));
// Integer tick indices at very large centers can exceed safe integer
// precision. Iterate a bounded local offset instead of incrementing them.
export function ticks(start,end,spacing) {
  const first=Math.ceil(start/spacing);
  const count=Math.min(128,Math.max(0,Math.floor(end/spacing)-first+1));
  return Array.from({length:count},(_,i)=>first+i);
}

export function paint(canvas,win,data,trace,grid,lite=false) {
  const {width:w,height:h}=canvas.getBoundingClientRect();
  if(!w||!h) return;
  const density=lite?1:Math.min(devicePixelRatio||1,3);
  const width=Math.round(w*density),height=Math.round(h*density);
  if(canvas.width!==width||canvas.height!==height) {
    canvas.width=width;canvas.height=height;
  }
  const c=canvas.getContext('2d');
  c.setTransform(width/w,0,0,height/h,0,0);
  c.fillStyle='#fcfcff';c.fillRect(0,0,w,h);
  const v=viewport(win,w,h);
  const px=x=>(x-v.left)*w/v.width, py=y=>(v.top-y)*h/v.height;
  const x0=px(0),y0=py(0);
  const size=clamp(w*.031,10,16);
  const dx=spacing(v.width,w,size*3.35),dy=spacing(v.height,h,size*2.15);
  const line=(x,y,b,r,color,weight=1)=>{
    c.beginPath();c.moveTo(x,y);c.lineTo(b,r);
    c.lineWidth=weight;c.strokeStyle=color;c.stroke();
  };
  c.font=size+'px "Segoe UI",sans-serif';
  c.fillStyle='#636d89';
  c.textAlign='center';
  const yTicks=clamp(y0+size+3,size+2,h-3);
  for(const i of ticks(v.left,v.right,dx)) {
    const x=px(i*dx);
    if(grid) line(x,0,x,h,'#e0e4f2',.85);
    if(i!==0 && x>size && x<w-size) c.fillText(compact(i*dx),x,yTicks,Math.max(16,px(dx)-px(0)-3));
  }
  c.textAlign='right';
  const xTicks=clamp(x0-5,2*size,w-3);
  for(const i of ticks(v.bottom,v.top,dy)) {
    const y=py(i*dy);
    if(grid) line(0,y,w,y,'#e0e4f2',.85);
    if(i!==0 && y>size*.6 && y<h-size*.5) c.fillText(compact(i*dy),xTicks,y+size*.34,Math.min(xTicks-1,size*4.4));
  }
  if(x0>=0 && x0<=w) line(x0,0,x0,h,'#929bb5',1.2);
  if(y0>=0 && y0<=h) line(0,y0,w,y0,'#929bb5',1.2);
  if(x0>12 && x0<w && y0>0 && y0<h-size-2) c.fillText('0',x0-4,y0+size+2);
  if(!data) return;
  c.lineCap='round';c.lineJoin='round';
  data.curves.forEach(({ys,gaps},i)=>{
    c.strokeStyle=ink[i]; c.lineWidth=clamp(w*.006,1.7,3.5);
    const breaks=new Set(gaps);
    c.beginPath();
    let previous=null;
    for(let j=0;j<ys.length;j++) {
      if(ys[j]==null){previous=null;continue;}
      const x=px(data.min+(data.max-data.min)*j/(ys.length-1));
      const y=clamp(py(ys[j]),-h*4,h*5);
      if(previous==null || breaks.has(j) || Math.abs(y-previous)>h*2) c.moveTo(x,y);
      else c.lineTo(x,y);
      previous=y;
    }
    c.stroke();
  });
  if (trace) {
    const point=trace.point||sampleAt(data,trace.line,trace.position);
    const x=px(point.x),y=py(point.y);
    c.setLineDash([3,3]);
    line(x,0,x,h,'#858caf',1.2);
    if(point.y!==null) {
      line(0,y,w,y,'#858caf',1.2);
      c.setLineDash([]);
      c.beginPath();c.arc(x,y,4.3,0,2*Math.PI);
      c.fillStyle=ink[trace.line];c.fill();
      c.strokeStyle='#fff';c.lineWidth=1.6;c.stroke();
    }
  }
}

export const canvasRenderer={id:'canvas',api:1,setup(r){
  r.add('renderer','plot',paint);
}};
