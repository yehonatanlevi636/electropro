import test from 'node:test';
import assert from 'node:assert/strict';
import { ampacity, evaluate, evaluateProject, loadCurrent, shortCircuit, voltageDrop } from './engine.mjs';
import { ampacityRows } from './reference.mjs';
import { cleanProject, csvCell } from './projects.mjs';

const base = {
  id:'main', name:'מעגל', phase:'1', material:'Cu', insulation:'90', method:'4',
  power:'3', pf:'0.92', length:'32'
};
const near = (a,b) => assert.ok(Math.abs(a-b) < 1e-10, String(a)+' differs from '+String(b));

test('זרם חד ותלת פאזי, מתח נומינלי וקלט לא תקין',()=>{
  near(loadCurrent({phase:'1',power:5,pf:0.9}).current, 24.154589371980677);
  near(loadCurrent({phase:'3',power:10,pf:0.9}).current, 16.037507477489605);
  assert.equal(loadCurrent({phase:'1',power:1,pf:1,volts:200}).current,5);
  assert.equal(evaluate({...base,volts:200}).ib,loadCurrent(base).current);
  for (const override of [{power:-1},{power:0},{pf:0},{pf:1.01},{volts:0},{power:''},{phase:'2'},{power:Infinity}]) {
    assert.equal(loadCurrent({phase:'1',power:1,pf:1,...override}),null);
  }
});

test('מיפוי 1,216 מיקומים בטבלאות ההעמסה',()=>{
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
  assert.equal(evaluate({...base,method:'8',insulation:'70',material:'Al',phase:'3'}).unverifiedSection,true);
});

test('מקדמי אוויר לפי שיטה וספירה, כולל ההנחה השמרנית',()=>{
  near(evaluate({...base,ambient:45,groupCount:'3'}).coeff.factor,0.91*0.7);
  near(evaluate({...base,method:'5',groupCount:'2'}).coeff.factor,0.81);
  near(evaluate({...base,method:'7',groupCount:'2'}).coeff.factor,0.87);
  for (const fields of [{method:'7',groupCount:'12'},{groupCount:'7'},{ambient:'65',insulation:'70'}]) {
    const r = evaluate({...base,...fields});
    assert.equal(r.coeff.factor,null);
    assert.equal(r.requiredChecks[0][0],null);
  }
});

test('ברירות מחדל לקרקע, קיבוץ מאומת ותחולת טבלת הקרקע',()=>{
  const ground = {...base,method:'6'};
  assert.equal(evaluate(ground).inputs.ambient,40);
  assert.equal(evaluate(ground).coeff.factor,0.91);
  near(evaluate({...ground,ambient:35,soil:1.5,groupCount:3,groundFactor:0.75,groundType:'direct'}).coeff.factor,0.96*1.1*0.75);
  for (const change of [{groupCount:2},{groupCount:2,groundFactor:1.2},{groupCount:2.5,groundFactor:.8},{soil:1.5},{soil:1.5,groundType:'duct'}]) {
    assert.equal(evaluate({...ground,...change}).coeff.factor,null);
  }
});

test('מבטח חייב להיות גדול ממש מזרם העבודה ומותר לסוג המבוקש',()=>{
  const equal = {...base,power:3.68,pf:1,rating:16};
  const r = evaluate(equal);
  assert.equal(r.ib,16);
  assert.equal(r.rating,20);
  assert.equal(r.breakerOptions.includes(16),false);
  assert.deepEqual(evaluate({...equal,breaker:'fuseSmall',rating:32}).breakerOptions,[20,25]);
  assert.equal(evaluate({...equal,breaker:'fuseLarge',rating:25}).rating,32);
  assert.equal(evaluate({...equal,breaker:'invalid'}).rating,null);
  assert.equal(evaluate({...base,power:1000}).requiredChecks[0][0],false);
});

test('חתכים לפי העמסה, בדיקת שימוט ומגבלות PVC',()=>{
  const pvc = {...base,insulation:'70',power:4,pf:1,section:2.5,rating:20};
  assert.equal(evaluate(pvc).size,4);
  assert.equal(evaluate(pvc).sectionOptions.includes(2.5),false);
  const r = evaluate({...base,phase:'3',method:'4',power:35,pf:0.95,rating:63});
  assert.equal(r.sectionOptions[0],16);
  assert.ok(r.sectionOptions.every(size=>size>=16));
  assert.equal(evaluate({...base,breaker:'fuseLarge',rating:1250}).requiredChecks[0][0],false);
});

test('מפל מקומי נבדק עצמאית ונשאר פתוח כשאורך הקו חסר',()=>{
  const r = evaluate(base);
  const long = evaluate({...base,length:100000,parent:'anything',previous:100});
  assert.equal(long.size,r.size);
  assert.deepEqual(long.sectionOptions,r.sectionOptions);
  assert.equal(long.requiredChecks[0][0],true);
  assert.equal(long.requiredChecks[1][0],false);
  assert.equal(evaluate({...base,length:''}).requiredChecks[1][0],null);
  assert.equal(evaluate({...base,phase:''}).requiredChecks[0][0],null);
  assert.equal(voltageDrop({...base,length:0},6,14).percent,0);
  assert.equal(voltageDrop({...base,pf:1},6,14).reactive,0);
  assert.equal(voltageDrop({...base,length:-1},6,14),null);
  assert.equal(evaluateProject([base,{...base,id:'child',parent:'main'}]).get('child').voltage.percent,r.voltage.percent);
});

test('קצר לפי נתוני יצרן נשאר אופציונלי ומחוץ לבדיקות הדוח',()=>{
  const input = {...base,ikMin:'500',tripTime:'0.4',limiting:'no',ikMax:'3',breaking:'6'};
  const r = shortCircuit(input,6);
  near(r.maxTime,(143*6/500)**2);
  assert.equal(r.thermal,true);
  assert.equal(shortCircuit({...input,ikMin:'5'},6).maxTime,5);
  assert.equal(shortCircuit({...input,tripTime:'0.05'},6).thermal,null);
  assert.equal(shortCircuit({...input,tripTime:'0.05',energy:r.kEnergy},6).thermal,true);
  assert.equal(shortCircuit({...input,limiting:'yes',energy:r.kEnergy+1},6).thermal,false);
  assert.equal(shortCircuit({...input,tripTime:'5.1'},6).thermal,false);
  assert.equal(shortCircuit({...input,breaking:'3'},6).capacity,false);
  assert.equal(shortCircuit({...input,ikMin:'4000'},6).capacity,null);
  assert.equal(evaluate(base).shortRequested,false);
  assert.deepEqual(evaluate(input).requiredChecks,evaluate(base).requiredChecks);
});

test('גיבוי ישן שומר את שם המעגל, משמר Ib כשהנתונים מאפשרים וחוסם מזהה כפול',()=>{
  const legacy = {...base,power:'',input:'current',ib:'14'};
  const restored = cleanProject({name:'בדיקה',circuits:[legacy,{...legacy,id:'next',parent:legacy.id}]});
  assert.equal(restored.name,'בדיקה');
  assert.equal(restored.circuits[0].name,base.name);
  assert.notEqual(restored.circuits[0].id,legacy.id);
  assert.equal(restored.circuits[1].parent,restored.circuits[0].id);
  near(evaluate(restored.circuits[0]).ib,14);
  assert.throws(()=>cleanProject({name:'בדיקה',circuits:[legacy,legacy]}));
  assert.equal(csvCell('=1+2'),"\"'=1+2\"");
  assert.equal(csvCell('A"B'),'"A""B"');
});
