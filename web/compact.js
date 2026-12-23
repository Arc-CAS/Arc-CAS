import {el,button} from './ui.js';
import {soft} from './core.js';

// An in-display keypad for touch-only devices. It edits the original model
// in place, including the current wizard step or matrix cell.
const pages=[
  [
    '7','8','9',['÷','txt:/'],['x²','tpl:square'],['DEL','delete'],['AC','clear'],
    '4','5','6',['×','txt:*'],['√','tpl:sqrt'],['(','txt:('],[')','txt:)'],
    '1','2','3','+',['a/b','tpl:frac'],['↑','up'],['xⁿ','tpl:power'],
    '0','.', 'x',['−','txt:-'],['←','left'],['↓','down'],['→','right']
  ],
  [
    ['sin','tpl:sin'],['cos','tpl:cos'],['tan','tpl:tan'],['π','tpl:pi'],'e',['DEL','delete'],['AC','clear'],
    ['ln','tpl:ln'],['log','tpl:log10'],['∫','tpl:integrate'],['d/dx','tpl:diff'],['lim','tpl:limit'],['Σ','tpl:sum'],['M','tpl:M'],
    'x','y','z','t', ['′',"txt:'"],['↑','up'],['Ans','tpl:Ans'],
    '=',',','<','>',['←','left'],['↓','down'],['→','right']
  ],
  [...'abcdefghijklmnopqrstuvwxyz',['DEL','delete'],['↦','next']]
];
function compact(ui) {
  if (!ui.field) return;
  const field=ui.field, owner=ui.view;
  let index=0;
  const done=()=>{ui.back();owner.edited?.();};
  const change=i=>{index=i;ui.draw();};
  ui.open({
    compact:true,
    render(){
      const area=ui.render('input',field,null,'输入算式','compact-field');
      const pad=el('div','mini-pad');
      for(const spec of pages[index]) {
        const [label,key]=typeof spec==='string'?[spec,'txt:'+spec]:spec;
        const cap=button(label,()=>ui.press(key),'mini-key');
        cap.dataset.key=key;
        pad.append(cap);
      }
      const body=el('div','compact-view',area,pad);
      return {body,title:'屏内键盘',field,area,keys:[
        soft('完成',done,true),soft(index===0?'函数':'数字',()=>change(index===0?1:0)),
        soft('字母',()=>change(2)),soft('模板',()=>ui.invoke('templates')),
        soft('符号',()=>ui.invoke('symbols')),soft('编辑',()=>ui.invoke('edit'))]};
    },
    press(key) {
      if(key==='exec'||key==='exit') {done();return true;}
      return false;
    }
  });
}

export const touch={id:'compact',api:1,needs:['editing'],setup(r){
  r.add('command','compact',compact);
}};
