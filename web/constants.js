import {button,el,span,ensureInView} from './ui.js';
import {soft,wrap} from './core.js';
import {atom} from './math/convert.js';

// Stable, case-sensitive keys match arc/constants.py. SI values live only in Python.
export const categories=[
  ['普适常数',[
    ['h','h','普朗克常数'],['hbar','ℏ','约化普朗克常数'],['c','c','真空光速'],
    ['eps0','ε0','真空介电常数'],['mu0','μ0','真空磁导率'],['Z0','Z0','真空特性阻抗'],
    ['G','G','万有引力常数'],['lP','lP','普朗克长度'],['tP','tP','普朗克时间']
  ]],
  ['电磁常数',[
    ['muN','μN','核磁子'],['muB','μB','玻尔磁子'],['e','e','元电荷'],
    ['phi0','Φ0','磁通量子'],['G0','G0','电导量子'],['KJ','KJ','约瑟夫森常数'],['RK','RK','冯·克利青常数']
  ]],
  ['原子与原子核常数',[
    ['mp','mp','质子质量'],['mn','mn','中子质量'],['me','me','电子质量'],['mmu','mμ','μ 子质量'],
    ['a0','a0','玻尔半径'],['alpha','α','精细结构常数'],['re','re','经典电子半径'],
    ['lambdaC','λC','电子康普顿波长'],['gammaP','γp','质子旋磁比'],
    ['lambdaCp','λCp','质子康普顿波长'],['lambdaCn','λCn','中子康普顿波长'],
    ['Rinf','R∞','里德伯常数'],['mup','μp','质子磁矩'],['mue','μe','电子磁矩'],
    ['mun','μn','中子磁矩'],['mumu','μμ','μ 子磁矩'],['mtau','mτ','τ 子质量']
  ]],
  ['物理与化学常数',[
    ['mu','mu','原子质量常数'],['F','F','法拉第常数'],['NA','NA','阿伏伽德罗常数'],
    ['k','k','玻尔兹曼常数'],['Vm','Vm','理想气体摩尔体积'],['R','R','摩尔气体常数'],
    ['c1','c1','第一辐射常数'],['c2','c2','第二辐射常数'],['sigma','σ','斯特藩–玻尔兹曼常数']
  ]],
  ['采用值',[
    ['gn','gn','标准重力加速度'],['atm','atm','标准大气压'],
    ['RK90','RK−90','冯·克利青常数约定值'],['KJ90','KJ−90','约瑟夫森常数约定值']
  ]]
];
const table=new Map(categories.flatMap(([,rows])=>rows.map(row=>[row[0],row])));
const shortcuts='1234567890ABCDEFGHIJKLMNOPQRSTUVWXYZ';
function physical(id) {
  const item=table.get(id);
  if(!item) return null;
  return {...atom('phys('+id+')',item[1]),scientific:true,title:item[2]};
}
function picker(ui,dest) {
  let category=0,index=0,right=false,leftList,rightList;
  const rows=()=>categories[category][1];
  function choose(i) {
    const id=rows()[i][0];
    ui.clearLayer();
    dest.apply(field=>field.insert(physical(id),{wrap:false}));
  }
  function focus(side) {
    right=side;
    for(const [list,at,active] of [[leftList,category,!right],[rightList,index,right]]) {
      list.classList.toggle('focused',active);
      for(const [i,b] of [...list.children].entries()) {
        b.classList.toggle('current',i===at);
        b.setAttribute('aria-current',String(i===at));
      }
      ensureInView(list,list.children[at],0,1);
    }
    ui.scrolling?.schedule();
  }
  function select(i,enter) {
    if(category!==i) {
      category=i;
      index=0;
      populate();
      rightList.scrollTop=0;
    }
    focus(enter);
  }
  function populate() {
    rightList.replaceChildren(...rows().map(([id,symbol,name],i)=>{
      const sign=span('constant-sign',symbol[0]);
      if(symbol.length>1) sign.append(id==='atm'?symbol.slice(1):el('sub','',symbol.slice(1)));
      const b=button([span('shortcut-id',shortcuts[i]),sign,span('constant-name',name)],()=>choose(i),'constant-row',name);
      b.dataset.constant=id;
      return b;
    }));
  }
  const confirm=()=>right?choose(index):focus(true);
  const back=()=>right?focus(false):ui.back();
  ui.open({
    render(){
      leftList=el('div','constant-list categories');
      rightList=el('div','constant-list constants');
      leftList.setAttribute('aria-label','常数类别');
      rightList.setAttribute('aria-label','常数符号与名称');
      categories.forEach(([label],i)=>{
        leftList.append(button([span('shortcut-id',shortcuts[i]),span('constant-name',label)],()=>select(i,true),'constant-row',label));
      });
      populate();
      const body=el('div','constant-picker',leftList,rightList);
      return {title:'科学常数',body,ready:()=>focus(right),keys:[
        soft('选择',confirm,true),soft('返回',back)
      ],caption:span('template-caption','CODATA 2022 · SI')};
    },
    shortcutKeys:'1234567890ABCDEFG',
    shortcutLetter(letter) {
      return !!letter && right && /^[a-z]$/i.test(letter) && shortcuts.indexOf(letter.toUpperCase())<rows().length;
    },
    press(key) {
      if(key==='exit'||key==='left') back();
      else if(key==='right'||key==='exec') confirm();
      else if(['up','down','next','prev'].includes(key)) {
        const step=key==='up'||key==='prev'?-1:1;
        if(right) {index=wrap(index+step,rows().length);focus(true);}
        else select(wrap(category+step,categories.length),false);
      } else if(/^txt:[0-9a-z]$/i.test(key)) {
        const i=shortcuts.indexOf(key.slice(4).toUpperCase());
        if(right && i<rows().length) choose(i);
        else if(!right && i<categories.length) select(i,true);
        else ui.toast('请选择列表中的编号');
      } else return false;
      return true;
    }
  });
}

export const constants={id:'scientific-constants',api:1,needs:['editing','scroll'],setup(r){
  r.add('variable-item','codata',(ui,dest)=>({label:'科学常数',mark:'ℏ',run:()=>picker(ui,dest)}));
  r.add('atom','phys',physical);
}};
