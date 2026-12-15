// Independent preliminary voltage drop estimates; protected circuit engine unchanged.
export function calculateQuickVoltage({mode,phase,material,amount,section,length,pf,parallel=1,configuration='multi',currents,powerFactors,neutralSection,neutralParallel=parallel}){
 const rho=material==='cu'?1/57:material==='al'?1/35:NaN;
 const count=n=>Number.isInteger(n)&&n>=1&&n<=12;
 const positive=n=>Number.isFinite(n)&&n>0;
 const nonnegative=n=>Number.isFinite(n)&&n>=0;
 const factor=n=>positive(n)&&n<=1;
 if(!['1','3','3u'].includes(phase)||!['multi','single'].includes(configuration)||!Number.isFinite(rho)||!positive(section)||!nonnegative(length)||!count(parallel))throw new RangeError('Invalid cable input');
 const totalSection=section*parallel;
 if(phase==='3u'){
  if(!Array.isArray(currents)||currents.length!==3||!currents.every(nonnegative)||!currents.some(positive)||!Array.isArray(powerFactors)||powerFactors.length!==3||!powerFactors.every(factor)||!positive(neutralSection)||!count(neutralParallel)||(configuration==='multi'&&neutralParallel!==parallel))throw new RangeError('Invalid 3P4W input');
  const polar=(m,a)=>[m*Math.cos(a),m*Math.sin(a)];
  const mul=([a,b],[c,d])=>[a*c-b*d,a*d+b*c];
  const sum=([a,b],[c,d])=>[a+c,b+d];
  const angles=[0,-2*Math.PI/3,2*Math.PI/3];
  const phasors=angles.map((a,i)=>polar(currents[i],a-Math.acos(powerFactors[i])));
  const neutral=phasors.reduce(sum,[0,0]);
  const z=[rho*length/totalSection,.00008*length/parallel];
  const zn=[rho*length/(neutralSection*neutralParallel),.00008*length/neutralParallel];
  const neutralDrop=mul(zn,neutral);
  // First-order change in RMS magnitude: projection of voltage-drop phasor onto source phase.
  const phases=phasors.map((ip,i)=>{
   const [a,b]=sum(mul(z,ip),neutralDrop);
   const drop=a*Math.cos(angles[i])+b*Math.sin(angles[i]);
   return {name:'L'+(i+1),current:currents[i],perConductor:currents[i]/parallel,drop,percent:100*drop/230,voltage:230-drop};
  });
  const neutralCurrent=Math.hypot(...neutral);
  const worst=phases.reduce((a,b)=>Math.abs(a.percent)>=Math.abs(b.percent)?a:b);
  if(![neutralCurrent,neutralCurrent/neutralParallel,totalSection,...phases.flatMap(x=>[x.drop,x.percent,x.voltage])].every(Number.isFinite)||phases.some(x=>x.voltage<=0))throw new RangeError('Outside model');
  return {phase,parallel,totalSection,phases,neutralCurrent,neutralPerConductor:neutralCurrent/neutralParallel,worst};
 }
 if(!['breaker','current','power'].includes(mode)||!positive(amount)||!factor(pf))throw new RangeError('Invalid load');
 const voltage=phase==='3'?400:230;
 const current=mode==='power'?amount*1000/(voltage*pf*(phase==='3'?Math.sqrt(3):1)):amount;
 const perConductor=current/parallel;
 const drop=(phase==='3'?Math.sqrt(3):2)*perConductor*length*(rho/section*pf+0.00008*Math.sqrt(1-pf*pf));
 const percent=100*drop/voltage;
 if(![current,drop,percent,totalSection,perConductor].every(Number.isFinite))throw new RangeError('Overflow');
 return {phase,voltage,current,drop,percent,parallel,totalSection,perConductor};
}
export function mountQuickVoltage(track=()=>{}){
 const main=document.getElementById('main');if(!main)return;
 const el=(tag,t,cls)=>{const n=document.createElement(tag);if(t!=null)n.textContent=t;if(cls)n.className=cls;return n};
 const card=el('section',null,'panel ep-quick-voltage');card.setAttribute('aria-label','מחשבון מפל מתח מהיר');
 const head=el('div',null,'qv-head'),mark=el('span','ϟ','qv-mark'),heading=el('div');
 mark.setAttribute('aria-hidden','true');heading.append(el('h2','מחשבון מפל מתח'));
 const toggle=el('button',null,'qv-toggle');toggle.type='button';toggle.setAttribute('aria-expanded','false');toggle.setAttribute('aria-label','פתיחה וסגירה של מחשבון מפל מתח');toggle.append(mark,heading,el('span','＋','qv-chevron'));head.append(toggle);card.append(head);
 const body=el('div',null,'qv-body'),form=el('form'),grid=el('div',null,'form-grid qv-grid');card.append(body);body.hidden=true;body.append(form);toggle.addEventListener('click',()=>{body.hidden=!body.hidden;toggle.setAttribute('aria-expanded',String(!body.hidden));toggle.lastElementChild.textContent=body.hidden?'＋':'−'});
 const fields={},labels={},captions={};
 function field(key,title,options,initial,min=0,parent=grid){
  const label=el('label',null,'field'),caption=el('span',title),input=el(options?'select':'input');
  if(options){for(const [v,t] of options)input.append(new Option(t,String(v)));}
  else{input.type='number';input.step='any';input.min=String(min);input.inputMode='decimal';input.required=true;input.dir='ltr';}
  input.value=String(initial??'');label.append(caption,input);parent.append(label);fields[key]=input;labels[key]=label;captions[key]=caption;return input;
 }
 const sectionOptions=[1.5,2.5,4,6,10,16,25,35,50,70,95,120,150,185,240,300,400,500,630].map(v=>[v,v]);
 const countOptions=Array.from({length:12},(_,i)=>[i+1,i+1]);
 form.append(el('h3','הזנה ועומס','qv-section-title'),grid);
 field('phase','סוג הזנה',[['1','חד־פאזי · 230 V'],['3','תלת־פאזי · מאוזן'],['3u','תלת־פאזי · לא מאוזן (3P+N)']], '3');
 field('mode','שיטת חישוב',[['breaker','זרם נקוב של מבטח'],['current','זרם עבודה ידוע'],['power','הספק חשמלי פעיל']], 'breaker');
 field('amount','זרם מבטח (A)',null,'',.000001);
 field('pf','מקדם הספק (cos φ)',null,.95,.000001).max='1';
 const assumption=el('p','','qv-hint');form.append(assumption);
 const advanced=el('div',null,'qv-advanced');advanced.hidden=true;form.append(advanced);
 advanced.append(el('h3','זרמים ומקדמי הספק לפי פאזה','qv-section-title'));
 const phaseFields=el('div',null,'qv-phase-fields');advanced.append(phaseFields);
 for(let i=1;i<=3;i++){const row=el('div',null,'qv-phase-row');const name=el('strong','L'+i,'qv-phase-label');name.dir='ltr';row.append(name);field('i'+i,'זרם (A)',null,'',0,row);field('pf'+i,'cos φ',null,.95,.000001,row).max='1';phaseFields.append(row);}
 const cableGrid=el('div',null,'form-grid qv-grid');form.append(el('h3','תצורת הכבל','qv-section-title'),cableGrid);
 field('material','חומר המוליך',[['cu','נחושת'],['al','אלומיניום (אומדן)']], 'cu',0,cableGrid);
 field('configuration','מבנה הכבל',[['multi','כבל רב־גידי'],['single','מוליכים חד־גידיים']], 'multi',0,cableGrid);
 field('section','חתך לכל גיד (ממ״ר)',sectionOptions,6,0,cableGrid);
 field('parallel','מספר כבלים במקביל',countOptions,1,0,cableGrid);
 field('length','אורך בכיוון אחד (מטר)',null,'',0,cableGrid);
 field('neutralSection','חתך גיד האפס (ממ״ר)',sectionOptions,6,0,cableGrid);
 field('neutralParallel','מוליכי אפס במקביל',countOptions,1,0,cableGrid);
 const schematic=el('div',null,'qv-schematic'),visual=el('div',null,'qv-cables'),summary=el('p',null,'qv-hint');schematic.append(visual,summary);form.append(schematic);
 const submit=el('button','חשב מפל מתח','button primary qv-submit');submit.type='submit';form.append(submit);
 const result=el('section',null,'qv-result');result.hidden=true;result.setAttribute('role','status');result.setAttribute('aria-live','polite');form.append(result);
 const details=el('details',null,'qv-notes');details.append(el('summary','הנחות החישוב ומגבלות'),el('p','אומדן למתח נקוב 230/400 V, זרם סינוסואידלי ועומס השראי בלבד. כבלים זהים באורך, בחומר ובחתך לכל מסלול, חלוקת זרם שווה; היגב שקול מקורב לפי 0.08 Ω/km חלקי מספר המסלולים. נחושת 1/57 ואלומיניום 1/35 Ω·ממ״ר/מ׳ (אומדן), ללא תיקון טמפרטורה. לא נבדקים העמסה, הגנות, הרמוניות, צימוד הדדי או מפל מצטבר. בחד־פאזי מניחים אפס זהה לפאזה. במצב לא מאוזן: מערכת 3P+N, אפס רציף, חומר זהה לפאזות, זרמים ביחס למתח המקור; קירוב פאזורי מסדר ראשון עם הסטת האפס, לא חישוב זרימת הספק מלא. במפל גדול יש לבצע בדיקה הנדסית מפורטת. לשמירה ולדוח פרויקט השתמש במעגל הקיים.'));
 body.append(details);
 const format=n=>Math.abs(n)<.0005?'0.000':n.toFixed(3);
 function visibility(key,show){labels[key].hidden=!show;fields[key].disabled=!show;}
 function invalidate(){result.hidden=true;result.replaceChildren();}
 function sync(){
  const u=fields.phase.value==='3u',single=fields.configuration.value==='single',n=Number(fields.parallel.value),s=Number(fields.section.value);
  for(const k of ['mode','amount','pf'])visibility(k,!u);
  advanced.hidden=!u;for(let i=1;i<=3;i++)for(const k of ['i'+i,'pf'+i])visibility(k,u);
  visibility('neutralSection',u);visibility('neutralParallel',u&&single);
  if(!single)fields.neutralParallel.value=fields.parallel.value;
  captions.parallel.textContent=single?'מוליכים במקביל לכל פאזה':'כבלים שלמים במקביל';
  const mode=fields.mode.value;
  captions.amount.textContent=mode==='power'?'הספק פעיל (kW)':mode==='current'?'זרם עבודה (A)':'זרם מבטח (A)';
  assumption.textContent=u?'הזן זרמי פאזה בפועל, כולל אפס אם פאזה אינה עמוסה.':mode==='breaker'?'אומדן בעומס השווה לזרם הנקוב של המבטח.':mode==='power'?'הזן הספק חשמלי הנצרך מהרשת, לא הספק מכני.':'הזן את הזרם הכולל בפאזה, לפני חלוקה בין המוליכים.';
  visual.replaceChildren();
  const shown=Math.min(n,4);
  for(let j=0;j<shown;j++){const group=el('div',null,single?'qv-wire-set':'qv-cable');for(const name of fields.phase.value==='1'?['L','N']:u?['L1','L2','L3','N']:['L1','L2','L3']){const core=el('span',name,'qv-core');core.dataset.core=name;group.append(core);}visual.append(group);}
  if(n>shown)visual.append(el('strong','+'+(n-shown),'qv-extra'));
  summary.textContent=n+' × '+s+' ממ״ר לכל פאזה · חתך כולל '+(n*s)+' ממ״ר לפאזה'+(u?' · תרשים עקרוני בלבד, האפס מחושב בנפרד.':' · תרשים עקרוני, ללא הצגת PE.');
 }
 fields.mode.addEventListener('change',()=>{fields.amount.value='';});
 fields.section.addEventListener('change',()=>{fields.neutralSection.value=fields.section.value;});
 fields.parallel.addEventListener('change',()=>{fields.neutralParallel.value=fields.parallel.value;});
 form.addEventListener('input',()=>{invalidate();sync();});
 form.addEventListener('change',()=>{invalidate();sync();});sync();
 function metric(title,value){const box=el('div',null,'qv-metric');box.append(el('span',title),el('strong',value));return box;}
 function signedDrop(v){return v<-.0005?'עלייה '+format(-v):'ירידה '+format(Math.max(0,v));}
 function meter(percent){const wrap=el('div',null,'qv-meter'),label=el('p',Math.abs(percent)>3?'שינוי מתח מקומי מעל יעד הייחוס 3%':'שינוי מתח מקומי עד יעד הייחוס 3%','qv-hint'),bar=el('div',null,'qv-bar'),fill=el('span');fill.style.width=Math.min(100,Math.abs(percent)/3*100)+'%';if(Math.abs(percent)>3)fill.className='qv-over';bar.append(fill);wrap.append(label,bar);return wrap;}
 form.addEventListener('submit',e=>{
  e.preventDefault();
  try{
   const num=k=>fields[k].value===''?NaN:Number(fields[k].value);
   const input={mode:fields.mode.value,phase:fields.phase.value,material:fields.material.value,configuration:fields.configuration.value,amount:num('amount'),pf:num('pf'),section:num('section'),parallel:num('parallel'),length:num('length')};
   if(input.phase==='3u')Object.assign(input,{currents:[1,2,3].map(i=>num('i'+i)),powerFactors:[1,2,3].map(i=>num('pf'+i)),neutralSection:num('neutralSection'),neutralParallel:num('neutralParallel')});
   const r=calculateQuickVoltage(input);const metrics=el('div',null,'qv-metrics');result.replaceChildren(el('h3','תוצאות החישוב','qv-section-title'));
   if(r.phase==='3u'){
    metrics.append(metric('שינוי מרבי · '+r.worst.name,signedDrop(r.worst.percent)+'%'),metric('זרם כולל באפס',format(r.neutralCurrent)+' A'),metric('זרם לכל מוליך אפס',format(r.neutralPerConductor)+' A'),metric('חתך כולל לפאזה',r.totalSection+' ממ״ר'));result.append(metrics);
    for(const p of r.phases){const row=el('div',null,'qv-result-phase');row.append(el('strong',p.name),el('span',signedDrop(p.drop)+' V · '+signedDrop(p.percent)+'%'),el('span','מתח משוער '+format(p.voltage)+' V'),el('span','לגיד '+format(p.perConductor)+' A'));result.append(row);}
    result.append(meter(r.worst.percent));
   }else{
    metrics.append(metric('מפל מתח',format(r.drop)+' V'),metric('מפל באחוזים',format(r.percent)+'%'),metric('זרם לכל מוליך',format(r.perConductor)+' A'),metric('חתך כולל לפאזה',r.totalSection+' ממ״ר'));result.append(metrics,el('p','זרם כולל לפאזה: '+format(r.current)+' A · מתח הזנה: '+r.voltage+' V','qv-hint'),meter(r.percent));
   }
   result.append(el('p','תוצאת אומדן מקומי בלבד. יש לבדוק את המפל המצטבר ואת התאמת הכבלים וההגנה.','qv-hint'));result.hidden=false;try{track('voltage');}catch{}
  }catch{result.replaceChildren(el('p','קלט לא תקין או מחוץ לתחום המודל. בדוק את הערכים.'));result.hidden=false;}
 });
 const style=el('style');style.textContent=`
 .ep-quick-voltage{margin-block:0 17px;min-width:0}
 .qv-head{background:linear-gradient(115deg,#102636,#17443f);color:#f0fffc;padding:0}.qv-toggle{display:flex;align-items:center;gap:10px;text-align:start;background:transparent;color:inherit;width:100%;padding:12px 14px;border:0}.qv-toggle>div{flex:1}.qv-chevron{font-size:22px}.qv-toggle .qv-mark{width:34px;height:34px;font-size:25px;border-radius:9px}
 .qv-head h2{margin:2px 0;font-size:17px;line-height:1.3;color:inherit}
 .qv-head p{margin:4px 0 0;font-size:13px;color:#c5e0df}
 .qv-kicker{display:block;font-size:10px;font-weight:750;letter-spacing:1px;color:#8eead7;direction:ltr;text-align:right}
 .qv-mark{display:grid;place-items:center;width:48px;height:48px;flex:none;border-radius:14px;background:#6ce4c8;color:#12332e;font-size:34px;font-weight:800}
 .qv-body{padding:clamp(12px,3vw,22px)}.qv-section-title{font-size:15px;margin:14px 0 10px;font-weight:750;color:var(--accent-ink)}
 .qv-grid{gap:12px}.qv-grid .field>span,.qv-phase-fields .field>span{font-size:13px}
 .ep-quick-voltage input,.ep-quick-voltage select{width:100%;min-width:0;min-height:45px;border-radius:10px;font-size:16px}
 .qv-hint{color:var(--muted);font-size:12px;margin:9px 0;line-height:1.6}
 .qv-advanced,.qv-schematic{background:var(--raised);border:1px solid var(--line);border-radius:12px;padding:12px;margin-block:12px}
 .qv-advanced .qv-section-title{margin-top:0}.qv-phase-row{display:grid;grid-template-columns:32px minmax(0,1fr) minmax(0,1fr);gap:8px;align-items:end;margin-bottom:9px}.qv-phase-label{align-self:center;color:var(--accent-ink);font-size:14px}
 .qv-cables{display:flex;gap:8px;align-items:center;flex-wrap:wrap;justify-content:center;direction:ltr}
 .qv-cable,.qv-wire-set{display:flex;align-items:center;gap:3px;padding:5px;border:1px solid var(--line);border-radius:30px;background:var(--panel)}
 .qv-cable{border:2px solid var(--muted)}.qv-wire-set{border-style:dashed}
 .qv-core{display:grid;place-items:center;width:24px;height:24px;border-radius:50%;background:#805938;color:#fff;font-size:9px;font-weight:750}.qv-core[data-core=L2]{background:#475569}.qv-core[data-core=L3]{background:#30363c}.qv-core[data-core=N]{background:#2368aa}.qv-extra{color:var(--muted)}
 .qv-schematic .qv-hint{text-align:center;margin-bottom:0}.qv-submit{width:100%;min-height:48px;margin:3px 0 12px;font-size:16px;border-radius:11px}
 .qv-result{border:1px solid var(--line);background:var(--raised);border-radius:14px;padding:13px}.qv-result .qv-section-title{margin-top:0}
 .qv-metrics{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px}.qv-metric{padding:10px;background:var(--panel);border:1px solid var(--line);border-radius:10px;min-width:0}.qv-metric span{display:block;color:var(--muted);font-size:11px}.qv-metric strong{display:block;color:var(--accent-ink);font-size:clamp(15px,4vw,22px);overflow-wrap:anywhere;font-variant-numeric:tabular-nums}
 .qv-result-phase{display:grid;grid-template-columns:32px minmax(0,1fr);gap:4px 9px;padding:9px 0;border-bottom:1px solid var(--line);font-size:12px}.qv-result-phase strong{color:var(--accent-ink);direction:ltr}.qv-result-phase span:nth-child(3){grid-column:2}.qv-result-phase span:nth-child(4){grid-column:2}
 .qv-bar{height:7px;background:var(--line);border-radius:8px;overflow:hidden}.qv-bar span{display:block;height:100%;background:var(--accent);border-radius:8px}.qv-bar .qv-over{background:var(--bad)}
 .qv-notes{margin-top:9px;color:var(--muted);font-size:12px}.qv-notes summary{cursor:pointer;font-weight:650;padding:8px 0}.qv-notes p{line-height:1.7}
 @media(max-width:350px){.qv-grid{grid-template-columns:1fr}.qv-metric strong{font-size:15px}.qv-head{gap:9px}.qv-mark{width:36px;height:36px}}
 @media print{.ep-quick-voltage{display:none!important}}
 `;document.head.append(style);
 function render(){
  if(location.hash!=='#voltage'){if(card.isConnected)card.remove();return;}
  if(card.parentElement===main)return;
  const panel=Array.from(main.children).find(n=>n.classList.contains('panel'));
  main.append(card);
 }
 new MutationObserver(render).observe(main,{childList:true});addEventListener('hashchange',render);render();
}
