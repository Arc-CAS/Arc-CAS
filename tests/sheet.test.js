import test from 'node:test';
import assert from 'node:assert/strict';
import {Sheet} from '../web/statistics/sheet.js';

test('spreadsheet paste preserves functions, trims trailing rows and restores hidden frequency',()=>{
  const s=new Sheet();
  s.paste('2\t=sin(X1)\t3\r\n4\t=sin(X2)\t1\r\n');
  assert.equal(s.frequency,true);
  assert.deepEqual(s.rows,[['2','=sin(X1)','3'],['4','=sin(X2)','1']]);
  s.focus(1,2);
  s.change(s.rows.slice(),false);
  const saved=new Sheet(JSON.parse(JSON.stringify(s.snapshot())));
  assert.equal(saved.name,'Y2');
  assert.equal(saved.current,'=sin(X2)');
  assert.equal(saved.rows[0][2],'3');
  saved.change(saved.rows.slice(),true);
  saved.focus(0,2);
  assert.equal(saved.current,'3');
  s.undo();assert.equal(s.current,'1');assert.equal(s.name,'F2');
  s.undo(true);assert.equal(s.name,'Y2');
});

test('fill, sorting, insertion and deletion follow references without changing other identifiers',()=>{
  const s=new Sheet();
  s.paste('3\t=1e3X1+X1+2x1+myX1+y2z+X_1+F1\n2\n1');
  s.focus(0,1);s.fill();
  assert.equal(s.rows[2][1],'=1e3X3+X3+2x3+myX1+y2z+X_1+F3');
  s.sort([2,0,1]);
  assert.equal(s.name,'Y2');
  assert.deepEqual(s.rows.map(line=>line[0]),['1','3','2']);
  assert.equal(s.current,'=1e3X2+X2+2x2+myX1+y2z+X_1+F2');
  s.insert();assert.equal(s.current,'');assert.match(s.rows[2][1],/X3/);
  s.remove();assert.match(s.rows[1][1],/X2/);
  s.write([['x1+1']]);s.focus(0,0);
  const state=s.snapshot();
  assert.throws(()=>s.remove(),/引用/);assert.deepEqual(s.snapshot(),state);
  s.undo();assert.match(s.rows[1][1],/X2/);
});

test('a failed paste, resize or fill is atomic and repeated changes bound undo',()=>{
  const s=new Sheet();
  s.paste('3\tX160\n4');s.focus(0,1);
  const state=s.snapshot();
  assert.throws(()=>s.fill(),/超出/);
  assert.throws(()=>s.paste('1\t2\t3'),/三列/);
  assert.throws(()=>s.write([['1'.repeat(513)]]),/512/);
  assert.throws(()=>s.paste('3\n'.repeat(161)),/160/);
  assert.throws(()=>s.paste(('3'.repeat(400)+'\n').repeat(160)),/过大/);
  assert.deepEqual(s.snapshot(),state);
  s.focus(1,0);s.write([['']]);assert.equal(s.rows.length,1);
  for(let i=0;i<80;i++) s.write([[String(i)]]);
  assert.equal(s.undoStack.length,30);
  assert.equal(new Sheet({rows:[[5,6]],row:-3,col:'1'}).name,'X1');
  assert.equal(new Sheet({rows:[[5,6]]}).rows.length,0);
});
