// Only values returned by the engine enter this plugin. Editor trees, input
// strings and graph legends go straight to the original expression renderer.
import {convert,fromText} from './math/convert.js';

// Older snapshots have no engine hint. Compare the stored notation only,
// never replay an expression (which could contain assignments).
function echoes(pair) {
  if(pair.autoApprox!=null) return pair.autoApprox;
  if(!pair.source || !pair.exact || !pair.approx || pair.exact.text===pair.approx.text) return false;
  try {
    const normalize=s=>{
      let seq=fromText(s.replace(/\s+/g,''));
      while(seq.length===1 && seq[0].k==='group') seq=seq[0].slots[0];
      return convert(seq,true);
    };
    if(pair.source===pair.exact.text) return true;
    return normalize(pair.source)===normalize(pair.exact.text);
  } catch {return false;}
}
export function selectOutput(pair, decimal, axis='') {
  if(!axis && echoes(pair)) decimal=true;
  const exact=pair['exact'+axis], approx=pair['approx'+axis];
  const value=(decimal && approx) || exact || approx;
  const approximate=!exact || !!pair.numeric || (decimal && approx && approx.text!==exact.text);
  return {value,relation:approximate?'≈':'='};
}

function createMode(ui) {
  let preview=null;
  return {
    select(pair,axis='') {
      return selectOutput(pair,ui.options.decimal || pair===preview,axis);
    },
    // SHIFT+EXE is a one-result preview, never a permanent flag on history.
    preview(pair) {preview=pair;},
    set(decimal) {
      preview=null;
      ui.options.decimal=decimal;
    },
    toggle() {
      this.set(!(ui.options.decimal || preview));
      ui.draw();
    },
    get next() {return ui.options.decimal || preview?'精确':'近似';},
    get label() {return ui.options.decimal || preview?'近似':'精确';},
    summary(exact,approx) {
      return ui.options.decimal && approx!=null ? approx : exact;
    }
  };
}
export const results={id:'result-mode',api:1,setup(r){
  r.add('display','results',createMode);
}};
