import {soft,isArrow,step,wrap} from './core.js';
import {el,button,span,icon} from './ui.js';
import {call,node,fromText,matrix,convert,resolveSlots} from './math/convert.js';

// Rows hold input examples, never answers. Each operation uses the same
// conversion, validation and computation as a hand-written expression.
const groups=[
  ['代数与化简','x²','拆因式、展开括号、代入数值',[
    ['simplify','化简表达式','把式子写得更简洁','表达式','(x^2-1)/(x-1)'],
    ['factor','因式分解','把多项式写成几个因式的乘积','多项式','x^2-5*x+6'],
    ['expand','展开括号','展开乘积或幂','表达式','(x+2)^3'],
    ['subs','代入求值','把变量换成给定的数或式子','表达式 变量 代入值','x^2+1|x|3'],
    ['collect','合并同类项','按指定变量整理多项式','表达式 变量','a*x+b*x+3|x'],
    ['together','通分','把几个分数合成一个','表达式','1/x+1/(x+1)'],
    ['cancel','约分','消去分子、分母的公因式','表达式','(x^2-4)/(x+2)'],
    ['apart','部分分式','拆为多个简单分式','有理式 变量','1/(x^2-1)|x'],
    ['trigsimp','三角化简','利用三角恒等式化简','表达式','sin(x)^2+cos(x)^2'],
    ['expand_trig','三角展开','拆开和角或倍角','表达式','sin(2*x)'],
    ['radsimp','根式化简','将分母有理化','表达式','1/(2+sqrt(2))']
  ]],
  ['解方程','x=','方程、方程组、不等式、微分方程',[
    ['solve','解方程','输入等式，省略等号时按等于零求解','方程 未知数','x^2-5*x+6=0|x'],
    ['system','二元方程组','填写两个方程和两个未知数','方程一 方程二 变量一 变量二','x+y=5|x-y=1|x|y'],
    ['solve','解不等式','用 <、>、≤ 或 ≥ 比较大小','不等式 未知数','x^2<9|x'],
    ['nsolve','数值求根','从初值附近寻找一个数值解','方程 未知数 初值','cos(x)=x|x|1'],
    ['ode','微分方程','用 y′、y″ 表示一阶、二阶导数','微分方程 因变量 自变量',"y''+y=0|y|x"],
    ['ode','一阶初值问题','给出 x 为零时的函数值','微分方程 因变量 自变量 y(0)',"y'=2*y|y|x|3"],
    ['ode','二阶初值问题','给出 x 为零时的函数值和导数值','微分方程 因变量 自变量 y(0) y′(0)',"y''+y=0|y|x|0|1"],
    ['pde','偏微分方程','用偏导模板输入一阶线性偏微分方程','方程 未知函数 变量一 变量二','partial(u,x)+partial(u,y)=0|u|x|y']
  ]],
  ['微积分','∫','求导、积分、极限、求和与级数',[
    ['diff','求导','求函数对某个变量的变化率','函数 变量','x^3+2*x|x'],
    ['diff','高阶导数','对同一变量连续求导','函数 变量 阶数','sin(x)|x|2'],
    ['partial','偏导数','把其他变量视作常数','多元函数 变量','x^2*y+y^3|x'],
    ['integrate','不定积分','求一个原函数，结果可加常数 C','被积函数 变量','sin(x)|x'],
    ['integrate','定积分','求两个界限之间的有向面积','被积函数 变量 下限 上限','sin(x)|x|0|π'],
    ['limit','求极限','从两侧考察函数在某点附近的值','函数 变量 趋近值','sin(x)/x|x|0'],
    ['leftlimit','左极限','从较小的数趋向目标','函数 变量 趋近值','1/x|x|0'],
    ['rightlimit','右极限','从较大的数趋向目标','函数 变量 趋近值','1/x|x|0'],
    ['sum','求和','对一列数逐项相加','通项 变量 下限 上限','k^2|k|1|10'],
    ['prod','连乘','对一列数逐项相乘','通项 变量 下限 上限','k|k|1|6'],
    ['series','泰勒展开','用局部多项式近似函数','函数 变量 展开点 次数','exp(x)|x|0|5'],
    ['grad','梯度','计算各个方向的偏导数','多元函数 变量列表','x^2+y^2|[x,y]'],
    ['jacobian','雅可比矩阵','对函数向量的每个分量求偏导','函数向量 变量列表','[x*y,sin(x)]|[x,y]'],
    ['hessian','海森矩阵','计算二阶偏导数组成的矩阵','多元函数 变量列表','x^2+x*y+3*y^2|[x,y]'],
    ['laplace','拉普拉斯变换','将时间函数变换到复频域','函数 原变量 新变量','sin(t)|t|s'],
    ['ilaplace','拉普拉斯逆变换','将复频域表达式变换回时域','函数 原变量 新变量','1/(s^2+1)|s|t']
  ]],
  ['矩阵与向量','[ ]','行列式、逆矩阵、特征值、向量积',[
    ['det','行列式','需要行数与列数相同','方阵','[1,2;3,4]'],
    ['inv','逆矩阵','求可逆方阵的逆','方阵','[1,2;3,4]'],
    ['transpose','转置','交换行与列','矩阵','[1,2;3,4]'],
    ['rank','矩阵的秩','求线性无关行的个数','矩阵','[1,2;2,4]'],
    ['eig','特征值','求方阵的所有特征值','方阵','[1,2;2,1]'],
    ['rref','最简行阶梯形','通过行变换化简矩阵','矩阵','[1,2,3;2,5,8]'],
    ['trace','矩阵的迹','求主对角线之和','方阵','[1,2;3,4]'],
    ['norm','模长与范数','向量长度或矩阵的 F 范数','向量或矩阵','[3,4]'],
    ['eye','单位矩阵','主对角线为 1 的方阵','阶数','3'],
    ['dot','向量点积','输入两个同维向量','向量一 向量二','[1,2,3]|[4,5,6]'],
    ['cross','向量叉积','输入两个三维向量','向量一 向量二','[1,0,0]|[0,1,0]']
  ]],
  ['基本函数','ƒ','根式、对数、三角与分段函数',[
    ['sqrt','平方根','开二次方','被开方数','8'],
    ['root','任意次根','求指定次数的实根或主值','被开方数 根指数','27|3'],
    ['abs','绝对值','求到原点的距离','表达式','-3'],
    ['log','任意底对数','先填真数，再填底数','真数 底数','8|2'],
    ['ln','自然对数','以 e 为底的对数','真数','e^3'],
    ['exp','指数函数','以 e 为底的幂','指数','2'],
    ['piecewise','分段函数','条件成立时取第一式，否则取第二式','第一式 条件 第二式','-x|x<0|x'],
    ...['正弦','余弦','正切','反正弦','反余弦','反正切','双曲正弦','双曲余弦','双曲正切','反双曲正弦','反双曲余弦','反双曲正切'].map((label,i)=>[
      ['sin','cos','tan','asin','acos','atan','sinh','cosh','tanh','asinh','acosh','atanh'][i],
      label,i<6?'角度遵循 RAD 或 DEG 设置':'双曲函数不转换角度','参数',i<3?'π/3':i===10?'2':'1/2'
    ])
  ]],
  ['数论与统计','Σ','阶乘、排列组合、数据统计',[
    ['factorial','阶乘','从 1 连乘到指定的非负整数','整数','5'],
    ['gcd','最大公因数','求能同时整除两个数的最大整数','整数一 整数二','24|18'],
    ['lcm','最小公倍数','求两个正整数最小的公共倍数','整数一 整数二','12|18'],
    ['mod','取余数','求相除后的余数','被除数 除数','17|5'],
    ['nCr','组合数','从 n 个元素里选 k 个，不计顺序','总数 选取数','10|3'],
    ['nPr','排列数','从 n 个元素里按顺序选 k 个','总数 选取数','10|3'],
    ...['平均数','中位数','总体方差','总体标准差'].map((name,i)=>[
      ['mean','median','variance','std'][i],name,'数据用逗号分隔，放在方括号里','数据','[1,2,3,4,5]'])
  ]],
  ['数值与复数','i','近似值、取整、实部与虚部',[
    ['approx','数值近似','按设置中的数值精度求近似值','表达式','π'],
    ['floor','向下取整','不大于原值的最大整数','数值','π'],
    ['ceil','向上取整','不小于原值的最小整数','数值','π'],
    ['re','实部','提取复数的实部','复数','2+3*i'],
    ['im','虚部','提取复数的虚部','复数','2+3*i'],
    ['conjugate','共轭','虚部变号，需切换为复数域','复数','2+3*i'],
    ['arg','辐角','求复数的主辐角，单位为弧度','复数','1+i']
  ]]
];

export function entries(registry) {
  return registry.all('catalog').map(([label,mark,hint,rows])=>({
    label,mark,hint,items:rows.map(([name,label,hint,args,example])=>({
      name,label,hint,labels:args.split(' '),samples:example.split('|')
    }))
  }));
}
export function block(entry,slots=entry.labels.map(()=>[])) {
  if(entry.name==='system') return node('system',slots,{labels:entry.labels});
  return call(entry.name,slots,entry.labels);
}

export function destination(ui) {
  const at=ui.stack.length,field=ui.field;
  return {field,at,apply(fn) {
    ui.stack.length=at;
    ui.draw();
    return ui.guard(()=>{
      fn(field);
      ui.view.edited?.();
      ui.draw();
      return true;
    });
  }};
}
function example(dest,entry) {
  dest.apply(field=>field.insert(block(entry,entry.samples.map(fromText)),{wrap:false}));
}

function guide(ui,dest,entry) {
  const canRun=dest.at===0 && ui.route==='cas' && !dest.field.selected().length;
  const fields=entry.labels.map((name,i)=>{
    const field=ui.editor();
    let initial='';
    if(i===0) initial=dest.field.selected().length?dest.field.selected():dest.field.root;
    else if (/变量|未知数/.test(name)) initial=entry.samples[i];
    if (initial.length) { field.load(initial); field.selectAll(); }
    return field;
  });
  let index=0;
  const pick=i=>{index=wrap(i,fields.length);ui.draw();};
  function fill() {
    fields.forEach((f,i)=>{f.load(entry.samples[i]);f.selectAll();});
    pick(0);
  }
  function finish(execute=false) {
    const template=block(entry,fields.map(f=>f.root));
    const effective=ui.options.mode==='natural'?resolveSlots(template):template;
    for(let i=0; i<fields.length; i++) {
      if(!effective.slots.includes(fields[i].root)) continue;
      try {
        if(!fields[i].text().trim()) throw Error('请填写'+entry.labels[i]);
      } catch(e) {pick(i);ui.error(e);return;}
    }
    const selection=dest.field.selected().length;
    const accepted=dest.apply(field=>{
      if(!selection) field.selectAll(true);
      field.insert(effective,{wrap:false});
    });
    if(execute && canRun && accepted) ui.press('exec');
  }
  function next() {
    if(index===fields.length-1) finish(true);
    else pick(index+1);
  }
  ui.open({
    render() {
      const field=fields[index];
      const progress=span('step-count',(index+1)+' / '+fields.length);
      const area=ui.render('input',field,null,'例如  '+entry.samples[index]);
      const head=el('div','guide-head',span('',entry.labels[index]),progress);
      const info=el('div','guide-info',icon('tips'),entry.hint);
      const steps=el('div','guide-steps',...entry.labels.map((name,i)=>{
        const filled=fields[i].root.length>0;
        return button([filled?icon('check'):span('empty-point'),name],()=>pick(i),
          (index===i?'active ':'')+(filled?'filled':''),name);
      }));
      const body=el('div','guide-view',info,head,area,steps);
      if(fields.length===1) steps.hidden=true;
      const keys=[
        soft(index===fields.length-1?(canRun?'计算':'完成'):'下一项',next,true),
        soft(index?'上一步':'取消',()=>index?pick(index-1):ui.back()),
        soft('示例',fill),soft('模板',()=>ui.invoke('templates')),
        soft('变量',()=>ui.invoke('vars')),soft('插入',()=>finish())
      ];
      return {title:entry.label,field,area,body,keys};
    },
    press(key) {
      if(key==='exec') {next();return true;}
      if(['next','prev','up','down'].includes(key)&&!fields[index].path.length) {pick(index+step(key));return true;}
      return false;
    },
    edited() {
      const target=ui.body.querySelector('.guide-steps button.active');
      if(!target) return;
      const filled=fields[index].root.length>0;
      target.classList.toggle('filled',filled);
      target.replaceChildren(filled?icon('check'):span('empty-point'),entry.labels[index]);
    }
  });
}

function catalogMenu(ui,flat=false) {
  const dest=destination(ui);
  const groups=entries(ui.registry);
  function show(title,items) {
    const menu=items.map(entry=>({
      label:entry.label,hint:flat||ui.options.expert?entry.name+'('+entry.labels.join(', ')+')':entry.hint,
      run:()=>{
        if(flat||ui.options.expert) dest.apply(f=>f.insert(block(entry),{whole:!!f.root.length && !f.path.length}));
        else guide(ui,dest,entry);
      }
    }));
    ui.list(title,menu,{action:flat||ui.options.expert?'插入':'填写',keys:idx=>[
      soft('示例',()=>example(dest,items[idx()])),
      soft('模板',()=>dest.apply(f=>f.insert(block(items[idx()])))),
      soft('说明',()=>ui.message(items[idx()].label,[items[idx()].hint,'示例输入  '+convert([block(items[idx()],items[idx()].samples.map(fromText))])]))
    ]});
  }
  if (flat) show('函数目录',groups.flatMap(g=>g.items).sort((a,b)=>a.name.localeCompare(b.name)));
  else ui.list('选择运算',groups.map(g=>({label:g.label,hint:g.hint,mark:g.mark,run:()=>show(g.label,g.items)})));
}

function matrixBuilder(ui,dest,rows=2,cols=2) {
  let index=0;
  function set(n) {
    n=Math.max(1,Math.min(12,n));
    if(index) cols=n;else rows=n;
    ui.draw();
  }
  const put=()=>dest.apply(f=>f.insert(matrix(rows,cols)));
  ui.open({
    render(){
      const view=el('div','matrix-size');
      for(const [i,name] of ['行数','列数'].entries()) {
        const n=i?cols:rows;
        view.append(el('div','dimension'+(i===index?' current':''),
          span('',name),button(icon('minus'),()=>{index=i;set(n-1);},'','减小'+name),
          button(String(n),()=>{index=i;ui.draw();}),button(icon('add'),()=>{index=i;set(n+1);},'','增加'+name)));
      }
      return {title:'矩阵大小',body:view,keys:[soft('插入',put,true),soft('取消',()=>ui.back()),soft('行列',()=>{index=1-index;ui.draw();})]};
    },
    press(key) {
      if (['up','down','next','prev'].includes(key)) {index=1-index;ui.draw();}
      else if (['left','right','txt:+','txt:-'].includes(key)) set((index?cols:rows)+(['left','txt:-'].includes(key)?-1:1));
      else if (/^txt:[1-9]$/.test(key)) set(Number(key.at(-1)));
      else if(key==='exec') put();
      else return false;
      return true;
    }
  });
}

export function templateItems(ui) {
  const dest=destination(ui);
  const items=[
    ['分数','frac'],['平方根','sqrt'],['任意次幂','power'],['定积分','definite',node('integrate',[[],[],[],[]])],
    ['求导','diff',node('diff',[[],[]])],['极限','limit',node('limit',[[],[],[]])],['矩阵','matrix'],
    ['不定积分','indefinite',node('integrate',[[],[]])],['高阶导数','higher',node('diff',[[],[],[]])],
    ['偏导数','partial',node('partial',[[],[]])],['求和','sum',node('sum',[[],[],[],[]])],['连乘','prod',node('prod',[[],[],[],[]])],
    ['带分数','mixed'],['立方','cube'],['立方根','cbrt'],['任意次根','root'],
    ['绝对值','abs'],['倒数','inverse'],['阶乘','factorial'],['下标','index'],
    ['任意底对数','log'],['分段函数','piecewise',node('piecewise',[[],[],[]])],
    ['向量','vector'],['二元方程组','system',node('system',[[],[],[],[]])]
  ].map(([label,key,value=key])=>({label,key,run(){
    if(value==='matrix'||value==='vector') matrixBuilder(ui,dest,value==='matrix'?2:1,value==='matrix'?2:3);
    else dest.apply(f=>typeof value==='string'?f.template(value):f.insert(value));
  }}));
  if(dest.field?.matrixInfo()) items.unshift(...[['添加末行',1,0],['添加末列',0,1],['删除末行',-1,0],['删除末列',0,-1]].map(([label,r,c])=>({
    label,key:(r+c>0?'add':'remove')+(r?'Row':'Column'),run:()=>dest.apply(f=>f.resizeMatrix(r,c))
  })));
  return items;
}

function templates(ui) {
  ui.render('templates',ui,templateItems(ui));
}

export const catalog={id:'catalog',api:1,setup(r){
  for (const g of groups) r.add('catalog',g[0],g);
  r.add('command','catalog',catalogMenu);
  r.add('command','templates',templates);
  r.add('command','guide',(ui,label)=>{
    const entry=entries(r).flatMap(group=>group.items).find(item=>item.label===label);
    if(entry) guide(ui,destination(ui),entry);
  });
  r.add('command','matrix',ui=>matrixBuilder(ui,destination(ui)));
}};
