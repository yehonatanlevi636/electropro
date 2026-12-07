import test from 'node:test';
import assert from 'node:assert/strict';
import { ampacity, correction, evaluate, evaluateProject, loadCurrent, shortCircuit, voltageDrop } from './engine.mjs';
import { ampacityRows } from './reference.mjs';
import { cleanProject, csvCell } from './projects.mjs';

const base = {
  id:'main', name:'מעגל', phase:'1', material:'Cu', insulation:'90', method:'4',
  section:'6', input:'current', ib:'14', rating:'16', breaker:'mcb', length:'32',
  pf:'0.92', reactance:'0.08', correctionMode:'manual', factor:'1', previous:'0',
  ikMin:'500', tripTime:'0.4', limiting:'no', ikMax:'3', breaking:'6'
};
const near = (a,b) => assert.ok(Math.abs(a-b) < 1e-10, String(a)+' differs from '+String(b));

test('חישוב זרם בחד ובתלת פאזי ובמתח מותאם',()=>{
  near(loadCurrent({phase:'1',power:5,pf:0.9}).current, 24.154589371980677);
  near(loadCurrent({phase:'3',power:10,pf:0.9}).current, 16.037507477489605);
  assert.equal(loadCurrent({phase:'1',power:1,pf:1,volts:200}).current,5);
  assert.equal(loadCurrent({phase:'1',power:0,pf:1}).current,0);
  for (const override of [{power:-1},{pf:0},{pf:1.01},{volts:0},{power:''},{phase:'2'},{power:Infinity}]) {
    assert.equal(loadCurrent({phase:'1',power:1,pf:1,...override}),null);
  }
});

test('מיפוי מלא של טבלאות ההעמסה',()=>{
  let cells = 0;
  for (const row of ampacityRows) {
    for (const insulation of ['70','90']) for (let method=1;method<=8;method++) {
      for (const material of ['Cu','Al']) for (const phase of ['1','3']) {
        const col = 1 + (insulation==='90'?32:0) + (method-1)*4 + (material==='Al'?2:0) + (phase==='3'?1:0);
        const expected = row[0]===185 && col===32 ? null : row[col];
        assert.equal(ampacity({insulation,method,material,phase},row[0]),expected);
        cells += 1;
      }
    }
  }
  assert.equal(cells,1216);
  assert.equal(ampacity({...base, method:'invalid'},6),null);
});

test('מכפלת מקדמי אוויר, קרקע וקיבוץ מורחב',()=>{
  const air = {...base,correctionMode:'table',ambient:'45',group:'0',groupCount:'7'};
  near(correction(air).factor, 0.91*0.54);
  assert.equal(correction({...air, groupCount:'11'}),null);
  assert.equal(correction({...air,ambient:'65',insulation:'70'}),null);
  const ground = {...air, method:'6',ground:'direct',ambient:'35',soil:'2',group:'5',groupCount:'3',gap:'De'};
  near(correction(ground).factor, 0.96*1.05*0.70);
  const ducts = {...ground, ground:'duct',group:'6',gap:'50'};
  near(correction(ducts).factor,0.96*0.85);
  assert.equal(correction({...ground, group:'0'}),null);
  assert.equal(correction({...ground, gap:'invalid'}),null);
  assert.equal(correction({...base, factor:'0'}),null);
});

test('מפל אפס, מקדם אפס, רכיב תגובתי ומגבלה מצטברת',()=>{
  assert.equal(voltageDrop({...base,length:0},6,14).percent,0);
  assert.equal(voltageDrop({...base,pf:1},6,14).reactive,0);
  assert.equal(voltageDrop({...base,pf:0},6,14).active,0);
  assert.equal(voltageDrop({...base,length:-1},6,14),null);
  const ref = evaluate(base);
  assert.equal(evaluate({...base,previous:3-ref.voltage.percent}).checks[4][0],true);
  assert.equal(evaluate({...base,previous:3.001-ref.voltage.percent}).checks[4][0],false);
  assert.equal(evaluate({...base,previous:''}).accumulated,null);
  assert.equal(evaluate({...base,previous:'-1'}).candidate,null);
});

test('בדיקת סוג מבטח, מגבלות PVC ומצב ללא חתך מתאים',()=>{
  assert.equal(evaluate({...base, breaker:'fuseSmall',rating:'10'}).protection.i2,null);
  assert.equal(evaluate({...base, breaker:'fuseSmall',rating:'25'}).protection.i2,43.75);
  assert.equal(evaluate({...base, breaker:'fuseLarge',rating:'25'}).protection.i2,null);
  assert.equal(evaluate({...base, breaker:'fuseLarge',rating:'32'}).protection.i2,51.2);
  assert.equal(evaluate({...base, insulation:'70', section:'2.5',rating:'20'}).protection.pvc,false);
  assert.equal(evaluate({...base, ib:'17',rating:'16'}).candidate,null);
  assert.equal(evaluate({...base, length:'9000000'}).candidate.size,null);
});

test('קצר: תקרת 5 שניות, I²t בקצר מהיר וכושר הפסקה strict',()=>{
  const r = shortCircuit(base,6);
  near(r.maxTime,(143*6/500)**2);
  assert.equal(r.thermal,true);
  assert.equal(shortCircuit({...base,ikMin:'5'},6).maxTime,5);
  assert.equal(shortCircuit({...base,tripTime:'0.05'},6).thermal,null);
  assert.equal(shortCircuit({...base,tripTime:'0.05',energy:r.kEnergy},6).thermal,true);
  assert.equal(shortCircuit({...base,limiting:'yes',energy:r.kEnergy+1},6).thermal,false);
  assert.equal(shortCircuit({...base,tripTime:'5.1'},6).thermal,false);
  assert.equal(shortCircuit({...base,breaking:'3'},6).capacity,false);
  assert.equal(shortCircuit({...base,ikMin:'4000'},6).capacity,null);
});

test('נתוני קצר ריקים אינם נספרים, וחיווי הדוח מבוסס על בדיקות החובה',()=>{
  const noShort = evaluate({...base,ikMin:'',tripTime:'',limiting:'',ikMax:'',breaking:''});
  assert.equal(noShort.shortRequested,false);
  assert.equal(noShort.pending,0);
  assert.equal(noShort.status,'pass');
  assert.deepEqual(noShort.checks,noShort.requiredChecks);

  const partial = evaluate({...base,breaking:''});
  assert.equal(partial.shortRequested,true);
  assert.equal(partial.pending,1);
  assert.equal(partial.status,'pending');
  assert.equal(partial.requiredStatus,'pass');

  const failed = evaluate({...base,breaking:'2'});
  assert.equal(failed.short.capacity,false);
  assert.equal(failed.status,'fail');
  assert.equal(failed.requiredStatus,'pass');
});

test('נתיבי הזנה, ענפים, מעגל מזין חסר ומעגליות',()=>{
  const child = {...base,id:'child',parent:'main'};
  const leaf = {...base,id:'leaf',parent:'child'};
  const values = evaluateProject([leaf,child,base]);
  near(values.get('leaf').accumulated,3*evaluate(base).voltage.percent);
  assert.equal(evaluateProject([leaf]).get('leaf').accumulated,null);
  assert.equal(evaluateProject([leaf,{...child,parent:'leaf'}]).get('child').accumulated,null);
});

test('ייבוא גיבוי שומר קישורי הזנה ומונע מזהה כפול',()=>{
  const restored = cleanProject({name:'בדיקה',circuits:[base,{...base,id:'next',parent:base.id}]});
  assert.notEqual(restored.circuits[0].id,base.id);
  assert.equal(restored.circuits[1].parent,restored.circuits[0].id);
  assert.throws(()=>cleanProject({name:'בדיקה',circuits:[base,base]}));
  assert.equal(csvCell('=1+2'),"\"'=1+2\"");
  assert.equal(csvCell('A"B'),'"A""B"');
});
