// Independent, preliminary local voltage-drop estimate; does not change the protected circuit engine.
export function calculateQuickVoltage({mode,phase,material,amount,section,length,pf}){
 const rho=material==='cu'?1/57:material==='al'?1/35:NaN;
 if(!['breaker','current','power'].includes(mode)||!['1','3'].includes(phase)||!Number.isFinite(rho)||![amount,section,length,pf].every(Number.isFinite)||amount<=0||section<=0||length<0||pf<=0||pf>1)throw new RangeError('Invalid voltage drop input');
 const voltage=phase==='3'?400:230;
 const current=mode==='power'?amount*1000/(voltage*pf*(phase==='3'?Math.sqrt(3):1)):amount;
 const drop=(phase==='3'?Math.sqrt(3):2)*current*length*(rho/section*pf+0.00008*Math.sqrt(1-pf*pf));
 const percent=100*drop/voltage;
 if(![current,drop,percent].every(Number.isFinite))throw new RangeError('Overflow');
 return {voltage,current,drop,percent};
}
export function mountQuickVoltage(track=()=>{}){
 const main=document.getElementById('main');
 if(!main)return;
 const el=(tag,t,cls)=>{const node=document.createElement(tag);if(t)node.textContent=t;if(cls)node.className=cls;return node;};
 const card=el('section',null,'panel ep-quick-voltage');
 card.style.marginBlockEnd='17px';
 card.setAttribute('aria-label','מחשבון מפל מתח מהיר');
 const head=el('div',null,'panel-head'), heading=el('div');
 heading.append(el('h2','מחשבון מפל מתח מהיר'),el('p','חישוב מקומי בכבל, ללא צורך ביצירת מעגל.','subtle'));
 head.append(heading);card.append(head);
 const body=el('div',null,'panel-body'),form=el('form'),grid=el('div',null,'form-grid');
 card.append(body);body.append(form);form.append(grid);
 const fields={};
 function field(key,title,options,initial,min){
   const label=el('label',null,'field'),caption=el('span',title),input=el(options?'select':'input');
   if(options){for(const [v,t] of options)input.append(new Option(t,String(v)));}
   else{input.type='number';input.step='any';input.min=String(min??0);input.inputMode='decimal';input.required=true;input.dir='ltr';}
   input.value=String(initial??'');label.append(caption,input);grid.append(label);fields[key]=input;return caption;
 }
 field('mode','שיטת חישוב',[['breaker','לפי זרם נקוב של מבטח'],['current','לפי זרם עבודה ידוע'],['power','לפי הספק חשמלי']], 'breaker');
 field('phase','סוג הזנה',[['1','חד־פאזי · 230 V'],['3','תלת־פאזי · 400 V']], '3');
 const amountLabel=field('amount','זרם מבטח (A)',null,'',0.000001);
 field('material','חומר המוליך',[['cu','נחושת'],['al','אלומיניום (אומדן)']], 'cu');
 field('section','שטח חתך (ממ״ר)',[1.5,2.5,4,6,10,16,25,35,50,70,95,120,150,185,240,300,400,500,630].map(v=>[v,v]),6);
 field('length','אורך הכבל בכיוון אחד (מטר)',null,'',0);
 field('pf','מקדם הספק (cos φ)',null,.95,.000001);fields.pf.max='1';
 const assumption=el('p','החישוב מניח שזרם העבודה שווה לזרם הנקוב של המבטח.','subtle');form.append(assumption);
 const submit=el('button','חשב מפל מתח','button primary');submit.type='submit';submit.style.marginBlock='12px';form.append(submit);
 const result=el('div',null,'result-summary');result.hidden=true;result.setAttribute('role','status');form.append(result);
 const note=el('p','אומדן בלבד: עומס השראי, תלת־פאזי מאוזן, מוליך יחיד לכל פאזה, ללא תיקון טמפרטורה. נחושת 1/57, אלומיניום 1/35 Ω·ממ״ר/מ׳; היגב 0.08 Ω/km. לא נבדקים העמסה, הגנה או מפל מצטבר. לשמירה ולדוח פרויקט יש להשתמש במעגל הקיים.','subtle');body.append(note);
 function invalidate(){result.hidden=true;result.replaceChildren();}
 fields.mode.addEventListener('change',()=>{
   const mode=fields.mode.value;
   amountLabel.textContent=mode==='power'?'הספק חשמלי פעיל (kW)':mode==='current'?'זרם עבודה (A)':'זרם מבטח (A)';
   fields.amount.value='';
   assumption.textContent=mode==='breaker'?'החישוב מניח שזרם העבודה שווה לזרם הנקוב של המבטח.':mode==='power'?'הזן הספק חשמלי פעיל שנצרך מהרשת, לא הספק מכני.':'הזן זרם עבודה בפועל או זרם מתוכנן.';
   invalidate();
 });
 form.addEventListener('input',invalidate);
 form.addEventListener('change',invalidate);
 form.addEventListener('submit',e=>{
   e.preventDefault();
   try{
     const input=Object.fromEntries(Object.entries(fields).map(([key,f])=>[key,['mode','phase','material'].includes(key)?f.value:f.value===''?NaN:Number(f.value)]));
     const r=calculateQuickVoltage(input);
     const fmt=n=>n.toFixed(3);
     result.replaceChildren(el('h3','מפל מתח: '+fmt(r.drop)+' V · '+fmt(r.percent)+'%'),el('p','זרם לחישוב: '+fmt(r.current)+' A · מתח הזנה: '+r.voltage+' V'),el('p',r.percent>3?'מפל מקומי מעל יעד הייחוס של 3%.':'מפל מקומי עד יעד הייחוס של 3%. יש לבדוק גם את המפל המצטבר במתקן.','subtle'));
     result.hidden=false;
     try{track('voltage');}catch{}
   }catch{result.replaceChildren(el('p','הנתונים אינם תקינים. בדוק את כל השדות.'));result.hidden=false;}
 });
 const style=el('style');style.textContent='@media print{.ep-quick-voltage{display:none!important}}';document.head.append(style);
 function render(){
   if(location.hash!=='#voltage'){if(card.isConnected)card.remove();return;}
   if(card.parentElement===main)return;
   const panel=Array.from(main.children).find(node=>node.classList.contains('panel'));
   if(panel)main.insertBefore(card,panel);else{const first=main.firstElementChild;if(first)first.after(card);else main.append(card);}
 }
 new MutationObserver(render).observe(main,{childList:true});
 addEventListener('hashchange',render);render();
}
