import {Editor} from './editor.js';
import {convert,fromText,emptySlot,resolveTree,linearItems} from './convert.js';
import {mountEditor,renderSequence,output} from './view.js';
import {el,span,button,icon} from '../ui.js';

export const notation={id:'notation',api:1,setup(r){
  const readAtom=id=>r.get('atom','phys')?.(id);
  r.add('converter','calculator',{write:convert,read:text=>fromText(text,readAtom),readAtom,
    linear:text=>linearItems(text,readAtom),missing:emptySlot,resolve:resolveTree});
}};

export const editor={id:'editor',api:1,needs:['notation'],setup(r){
  r.add('editor','default',mode=>new Editor(mode,r.get('converter','calculator')));
  r.add('renderer','input',mountEditor);
  r.add('renderer','expression',renderSequence);
  r.add('renderer','result',output);
  r.add('renderer','panel',(field,changed,execute,hint)=>{
    const label=span('slot-label');
    const update=()=>{label.textContent=field.label();};
    const area=r.get('renderer','input')(field,()=>{update();changed?.();},hint);
    const go=button(icon('enter'),execute,'submit','执行');
    const body=el('div','input-panel',area,go,label);
    return {body,area,update};
  });
}};
