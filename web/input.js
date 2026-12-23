import {destination} from './catalog.js';
import {clone,atom,node,chars,call} from './math/convert.js';
import {isArrow} from './core.js';

function refresh(ui) {
  ui.fieldElement?.redraw();
  ui.view.edited?.();
}
function copy(ui,cut=false) {
  const f=ui.field;
  const selected=f.selected();
  ui.session.clipboard=clone(selected.length?selected:f.root);
  const text=f.converter.write(ui.session.clipboard,true);
  if (cut) {
    if (selected.length) f.delete();
    else f.load('');
    refresh(ui);
  }
  return text;
}

function paste(ui,data) {
  if(!data) throw Error('本次会话还没有复制内容');
  ui.field.paste(data);
  refresh(ui);
}

function editMenu(ui) {
  const dest=destination(ui);
  const items=[
    ['撤销','undo'],['重做','redo'],['选择当前参数','select'],['全选算式','selectAll'],
    ['复制','copy'],['剪切','cut'],['粘贴','paste'],['删除右侧','forward'],
    ['跳到开头','home'],['跳到末尾','end'],['下一项','next'],['上一项','prev'],
    ['清空输入','clear'],['跳到模板前','before'],['跳到模板后','after']
  ].map(([label,key])=>({label,run:()=>dest.apply(()=>ui.press(key))}));
  ui.list('编辑',items);
}

async function memory(ui,action) {
  const source=action==='clear'?undefined:ui.field?.text();
  const response=await ui.client.run(ui,'memory',{source,action});
  const {relation,value}=ui.results.select(response);
  ui.toast('M '+relation+' '+value.text);
}

function vars(ui) {
  const dest=destination(ui), state=ui.client.state;
  const literal=name=>dest.apply(f=>f.paste(name));
  const constant=(name,label)=>dest.apply(f=>f.insert(atom(name,label),{wrap:false}));
  const items=[
    {label:'存储器',mark:'M',value:()=>ui.results.summary(state.memory,state.approx?.memory),run:()=>constant('M','M')},
    ...Object.entries(state.variables).map(([name,value])=>({
      label:name,value:()=>ui.results.summary(value,state.approx?.variables?.[name]),run:()=>literal(name)
    })),
    ...Object.entries(state.functions).map(([name,{params,body}])=>({
      label:name+'('+params.join(',')+')',value:()=>ui.results.summary(body,state.approx?.functions?.[name]),
      run:()=>dest.apply(f=>f.insert(call(name,params.map(()=>[]),params)))
    })),
    {label:'变量与字母',mark:'x y',run:()=>ui.list('插入字母',chars('xyztabcknmpqrsuvwdefghijlo').map(name=>({
      label:name,run:()=>literal(name)
    })))},
    {label:'赋值给变量',mark:':=',run:()=>ui.list('选择变量',chars('abcxyztkpmn').map(name=>({
      label:name+' :=',run:()=>dest.apply(f=>{
        const value=f.selected().length?f.selected():f.root;
        f.load([...chars(name+':='),...value]);
      })
    })))},
    {label:'常量、符号和不等式',mark:'π',run:()=>symbols(ui,dest)},
    ...ui.registry.all('variable-item').map(create=>create(ui,dest)),
    {label:'定义函数',mark:'ƒ',hint:'输入右侧算式，按 EXE 定义',run:()=>ui.list('选择函数名',
      ['f(x)','g(x)','u(t)','v(t)','f(x,y)','g(x,y)'].map(signature=>({
        label:signature+' :=',run:()=>dest.apply(f=>{
          const value=f.selected().length?f.selected():f.root;
          f.load([...f.converter.read(signature),':','=',...value]);
        })
      })))},
    {label:'变量假设',mark:'x>0',run:()=>ui.list('选择假设变量',chars('xyztabckmn').map(name=>({
      label:name,value:state.assumptions[name]||'默认',run:()=>ui.list(name+' 的取值',[
        ['正数','positive'],['负数','negative'],['非负数','nonnegative'],['非零实数','nonzero'],['实数','real'],['整数','integer']
      ].map(([label,kind])=>({label,run:()=>dest.apply(f=>f.load('assume('+name+','+kind+')'))})))
    })))},
    {label:'清除变量、函数或假设',mark:'×',run:()=>{
      const names=[...new Set([...Object.keys(state.assumptions),...Object.keys(state.variables),...Object.keys(state.functions)])];
      if(!names.length) return ui.toast('当前没有已存内容');
      ui.list('清除已存内容',names.map(name=>({label:name,run:()=>dest.apply(f=>f.load('clear('+name+')'))})));
    }},
    {label:'存储器加',mark:'M+',run:()=>{ui.back();ui.guard(()=>memory(ui,'add'));}},
    {label:'存储器减',mark:'M−',run:()=>{ui.back();ui.guard(()=>memory(ui,'subtract'));}},
    {label:'清除存储器',mark:'MC',run:()=>{ui.back();ui.guard(()=>memory(ui,'clear'));}}
  ];
  ui.list('变量与存储',items);
}

export function symbols(ui,dest=destination(ui)) {
  const values=[
    ['π','圆周率','pi'],['e','自然常数','e'],['i','虚数单位','i'],['∞','无穷大','inf'],
    ['′','一阶导数',"'"],['″','二阶导数',"''"],['<','小于'],['>','大于'],['≤','小于等于'],['≥','大于等于'],
    ['≠','不等于'],[':=','赋值'],[';','矩阵换行'],['%','取余'],['.*','逐项乘'],['./','逐项除'],['.^','逐项乘方']
  ];
  ui.list('常量、符号和不等式',values.map(([mark,label,value],i)=>({label,mark,
    run:()=>dest.apply(f=>i<4?f.insert(atom(value,mark),{wrap:false}):f.type(value||mark))
  })));
}

function input(ui,key,mod={}) {
  const f=ui.field;
  if(isArrow(key)||['home','end','next','prev','before','after'].includes(key)) {
    const moved=f.move(key,mod.shift);
    if(!moved && ui.view.edge?.(key)) return;
  } else if(key.startsWith('txt:')) f.type(key.slice(4));
  else if(key.startsWith('tpl:')) {
    const name=key.slice(4);
    if (['diff','limit','integrate','sum','prod'].includes(name)) {
      const count={diff:2,limit:3,integrate:2,sum:4,prod:4}[name];
      f.insert(call(name,Array.from({length:count},()=>[])));
    } else if(name==='log10') f.insert({...call('log',[[],chars('10')]),preset:'10'});
    else f.template(name);
  } else if (key==='power10') f.insert(node('pow',[chars('10'),[]]),{wrap:false});
  else if (key==='delete' || key==='forward') f.delete(key==='forward');
  else if (key==='clear') f.load('');
  else if (key==='selectAll'||key==='select') f.selectAll(key==='selectAll');
  else if (key==='copy'||key==='cut') {copy(ui,key==='cut');ui.toast('已复制到本次会话');}
  else if (key==='paste') return paste(ui,ui.session.clipboard);
  else if (key==='undo'||key==='redo') {
    if(!f.undo(key==='redo')) ui.toast(key==='redo'?'没有可重做的内容':'没有可撤销的内容');
  } else if (key==='optn'||key==='catalog') return ui.invoke('catalog',key==='catalog');
  else if (key.startsWith('memory:')) return memory(ui,key.split(':')[1]);
  else if (['templates','vars','matrix','edit','symbols','reset'].includes(key)) return ui.invoke(key);
  else return;
  refresh(ui);
}

function reset(ui) {
  ui.message('清空本次会话','所有'+ui.recordLabels('算式','历史','图形','变量')+'和存储器将被清除。保留当前设置。',{
    label:'清空',run:async()=>{
      if(ui.client.job) throw Error('请先停止计算');
      const replacement=ui.registry.get('transport','cas')();
      await replacement.send('open');
      await ui.client.send('drop');
      ui.client=replacement;
      ui.session=ui.registry.get('storage','session')();
      ui.notifyPages('reset');
      ui.go('home');
      ui.toast('已清空本次会话');
    }
  });
}
export const editing={id:'editing',api:1,needs:['catalog','editor'],setup(r) {
  for (const [key,fn] of Object.entries({input,copy,paste,vars,symbols,edit:editMenu,reset})) r.add('command',key,fn);
}};
