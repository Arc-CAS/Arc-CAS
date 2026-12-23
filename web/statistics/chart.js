import {el,span} from '../ui.js';
import {soft,step,wrap,isArrow} from '../core.js';
import {compact} from '../plot.js';

// The backend supplies the five-number summary, data pairs and fitted curve.
// Only interpolation into canvas coordinates and hit testing occur here.
export function showChart(ui,task,chart) {
  const {box,points,curve}=chart;
  const names=['最小值','下四分位数','中位数','上四分位数','最大值'];
  const xs=box||points.map(p=>p[0]),ys=box?[0]:points.map(p=>p[1]);
  const left=Math.min(...xs),right=Math.max(...xs),bottom=Math.min(...ys),top=Math.max(...ys);
  let canvas,label,selected=0,positions=[];
  function paint() {
    const {width:w,height:h}=canvas.getBoundingClientRect();
    if(!w||!h) return;
    const scale=ui.options.lite?1:Math.min(devicePixelRatio||1,3);
    canvas.width=Math.round(w*scale);
    canvas.height=Math.round(h*scale);
    const c=canvas.getContext('2d');
    c.scale(canvas.width/w,canvas.height/h);
    const f=Math.min(16,Math.max(10,w/30)), x0=box?w*.09:Math.min(w*.24,f*5.4);
    const x1=w-f*1.65,y0=h-f*1.85,y1=f*1.15;
    const px=x=>right===left?(x0+x1)/2:x0+(x-left)/(right-left)*(x1-x0);
    const py=y=>top===bottom?(y0+y1)/2:y0-(y-bottom)/(top-bottom)*(y0-y1);
    const line=(x,y,X,Y,color='#c1c9e4',width=1)=>{
      c.strokeStyle=color;c.lineWidth=width;c.beginPath();c.moveTo(x,y);c.lineTo(X,Y);c.stroke();
    };
    const text=(v,x,y,align='center',max=f*5)=>{
      c.fillStyle='#52607e';c.textAlign=align;c.fillText(compact(v),x,y,max);
    };
    c.font=f+'px system-ui';
    c.textBaseline='middle';
    positions=xs.map((v,i)=>[px(v),py(box?0:ys[i])]);
    if(box) {
      const [a,q,m,r,b]=box.map(px);
      const cy=py(0),dh=Math.min(f*1.75,h*.18);
      line(a,cy,b,cy,'#6555e9',2);
      for(const at of [a,b]) line(at,cy-dh*.65,at,cy+dh*.65,'#6555e9',2);
      c.fillStyle='#dedbfd';
      c.fillRect(q,cy-dh,r-q,dh*2);
      c.strokeStyle='#6555e9';c.lineWidth=2;
      c.strokeRect(q,cy-dh,r-q,dh*2);
      line(m,cy-dh,m,cy+dh,'#087e80',2.5);
      label.textContent=names[selected]+'   '+compact(xs[selected],9);
    } else {
      for(let i=0;i<=4;i++) {
        const y=y0+(y1-y0)*i/4;
        line(x0,y,x1,y,'#e1e5f3');
        const x=x0+(x1-x0)*i/4;
        line(x,y0,x,y1,'#e1e5f3');
      }
      if(top!==bottom) {
        text(top,x0-6,y1,'right',x0-9);
        text(bottom,x0-6,y0,'right',x0-9);
      } else text(top,x0-6,py(top),'right',x0-9);
      if(curve) {
        const gaps=new Set(curve.gaps);
        const cy=curve.ys;
        c.save();
        c.beginPath();c.rect(x0-4,y1-4,x1-x0+8,y0-y1+8);c.clip();
        for(let i=1;i<cy.length;i++) {
          if(gaps.has(i)||cy[i-1]===null||cy[i]===null) continue;
          const dx=(x1-x0)/(cy.length-1);
          if(bottom===top) {
            line(x0,py(top),x1,py(top),'#158886',2);
            break;
          }
          line(x0+(i-1)*dx,py(cy[i-1]),x0+i*dx,py(cy[i]),'#158886',2);
        }
        c.restore();
      }
      positions.forEach(([x,y],i)=>{
        c.beginPath();c.arc(x,y,f*.32,0,2*Math.PI);c.fillStyle='#6555e9';c.fill();
      });
      const [x,y,n]=points[selected];
      label.textContent=(selected+1)+'/'+points.length+'   ('+compact(x,7)+', '+compact(y,7)+')'+(n>1?' × '+n:'');
    }
    if(left===right) text(left,px(left),h-f*.7);
    else {
      text(left,x0-5,h-f*.7,'left');
      text(right,x1+5,h-f*.7,'right');
    }
    const [a,b]=positions[selected];
    c.beginPath();c.arc(a,b,f*.57,0,2*Math.PI);
    c.fillStyle='#f8f9ff';c.fill();c.strokeStyle='#6555e9';c.lineWidth=2;c.stroke();
    c.beginPath();c.arc(a,b,f*.26,0,2*Math.PI);c.fillStyle='#6555e9';c.fill();
  }
  const select=i=>{selected=wrap(i,xs.length);paint();};
  ui.open({
    render(){
      canvas=el('canvas','stat-canvas');
      canvas.addEventListener('click',event=>{
        const distance=positions.map(([x,y])=>Math.hypot(x-event.offsetX,y-event.offsetY));
        select(distance.indexOf(Math.min(...distance)));
      });
      label=span('stat-readout');
      const title=box?task.toUpperCase()+' 箱线图':curve?'回归图':'散点图';
      return {body:el('div','stat-chart',canvas,label),title,ready:paint,keys:[
        soft('返回',()=>ui.back(),true),soft('上一个',()=>select(selected-1)),soft('下一个',()=>select(selected+1))
      ]};
    },
    resize:paint,
    press(key){
      if(isArrow(key)||key==='next'||key==='prev') select(selected+step(key));
      else if(key==='exec'||key==='clear') ui.back();
      else return false;
      return true;
    }
  });
}
