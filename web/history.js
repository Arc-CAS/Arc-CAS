import {button,el,icon,span} from './ui.js';
import {soft} from './core.js';

const defaults={calculations:100,drawings:10};
const limits={calculations:1000,drawings:100};
const steps={calculations:10,drawings:1};
const labels={calculations:'计算历史',drawings:'绘图历史'};

export function historySession(cache={},valid=Array.isArray) {
  const capacity={...defaults};
  for(const name of Object.keys(defaults)) {
    const n=cache.limits?.[name];
    if(Number.isInteger(n) && n>=1 && n<=limits[name]) capacity[name]=n;
  }
  const history=Array.isArray(cache.history)?cache.history.filter(item=>
    item && typeof item.source==='string' && valid(item.tree) && Array.isArray(item.notes) &&
    typeof item.exact?.text==='string' && typeof item.approx?.text==='string'
  ).slice(-capacity.calculations).map(item=>({
    ...item,notes:item.notes.filter(note=>note!=='CODATA 2022 推荐值，未传播不确定度')
  })):[];
  const drawings=Array.isArray(cache.drawings)?cache.drawings.filter(d=>
    Array.isArray(d?.sources) && d.sources.every(s=>typeof s==='string') && Array.isArray(d.graph?.fields) &&
    ['rad','deg'].includes(d.angle) && ['real','complex'].includes(d.domain)
  ).slice(0,capacity.drawings):[];
  return {history,drawings,limits:capacity,clipboard:null};
}

export function recordDrawing(session,entry) {
  const list=session.drawings;
  const old=list.findIndex(item=>item.id===entry.id);
  if(old>=0) list.splice(old,1);
  list.unshift(entry);
  list.splice(session.limits.drawings);
}

function archive(ui) {
  const {drawings,limits}=ui.session;
  if(!drawings.length) return ui.message('绘图记录','绘制曲线后，这里会保留最近的 '+limits.drawings+' 组函数和视窗。');
  ui.list('绘图记录',drawings.map(entry=>({
    label:entry.sources.join(' · '),
    hint:entry.angle.toUpperCase()+' · '+(entry.domain==='real'?'实数':'复数')+' · '+entry.sources.length+' 条曲线',
    run:()=>ui.pages.graph.restore(entry)
  })),{action:'打开',keys:()=>[soft('清空',()=>ui.message('清空绘图记录','清空列表，保留当前函数和视窗。',{
    label:'清空',run(){drawings.length=0;ui.back();ui.persist?.flush();}
  }))]});
}

function capacityPage(ui) {
  const session=ui.session;
  const draft={...session.limits};
  const names=Object.keys(defaults);
  let index=0,typed='';
  function select(i) {index=i;typed='';ui.draw();}
  function change(i,delta) {
    index=i;
    const name=names[i];
    const next=draft[name]+delta*steps[name];
    if(next>=1 && next<=limits[name]) draft[name]=next;
    select(i);
  }
  function save() {
    if(ui.client.job) throw Error('请先等待当前计算结束');
    const a=Math.max(0,session.history.length-draft.calculations);
    const b=Math.max(0,session.drawings.length-draft.drawings);
    async function apply() {
      if(ui.client.job) throw Error('请先等待当前计算结束');
      session.history.splice(0,a);
      session.drawings.splice(draft.drawings);
      Object.assign(session.limits,draft);
      ui.back();
      ui.persist.schedule();
      if(await ui.persist.flush()) ui.toast('已保存数据存储容量');
      else ui.toast('当前容量仅在本次生效，请检查存储空间',true);
    }
    if(a||b) return ui.message('缩小存储容量','将移除最早的 '+a+' 条计算记录和 '+b+' 组绘图记录。此操作无法撤销。',
      {label:'确定',run:apply});
    return apply();
  }
  ui.open({
    shortcutKeys:'1234567890',
    render(){
      const body=el('div','matrix-size capacity');
      names.forEach((name,i)=>{
        const title=labels[name];
        const value=button(String(draft[name]),()=>select(i),'capacity-value',title+'上限');
        value.dataset.limit=name;
        const minus=button(icon('minus'),()=>change(i,-1),'','减少'+title);
        const plus=button(icon('add'),()=>change(i,1),'','增加'+title);
        minus.disabled=draft[name]<=steps[name];
        plus.disabled=draft[name]+steps[name]>limits[name];
        body.append(el('div','dimension'+(i===index?' current':''),span('',title),minus,value,plus));
      });
      return {title:'数据存储容量',body,caption:span('template-caption',index?'每次 1 组':'每次 10 条'),
        keys:[soft('保存',save,true),soft('取消',()=>ui.back())]};
    },
    press(key) {
      if(key==='exec') {ui.guard(save);return true;}
      if(key==='up'||key==='down'||key==='next'||key==='prev') select(1-index);
      else if(key==='left'||key==='txt:-') change(index,-1);
      else if(key==='right'||key==='txt:+') change(index,1);
      else if(/^txt:\d$/.test(key)||key==='delete'||key==='clear') {
        const name=names[index];
        if(key==='clear') typed='';
        else if(key==='delete') typed=(typed||String(draft[name])).slice(0,-1);
        else if(!typed && key==='txt:0') {ui.toast('最少保留 1 条记录');return true;}
        else typed+=key.at(-1);
        if(Number(typed)>limits[name]) {typed='';ui.toast('最大为 '+limits[name]);return true;}
        draft[name]=typed?Number(typed):defaults[name];
        ui.draw();
      } else return false;
      return true;
    }
  });
}

export const records={id:'history',api:1,needs:['graph'],setup(r){
  r.add('history','session',historySession);
  r.add('command','drawings',archive);
  r.add('history','record',recordDrawing);
  if(r.get('storage','persistent')) r.add('command','capacity',capacityPage);
}};
