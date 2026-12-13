import {calculateShortCircuit} from './short-circuit.mjs';
export function mountShortCircuit({access,track,getMember}){
 const main=document.getElementById('main'),nav=document.getElementById('nav');
 const el=(tag,text,cls)=>{const n=document.createElement(tag);if(text)n.textContent=text;if(cls)n.className=cls;return n};
 const panel=el('section',null,'eq-panel ep-sc');panel.hidden=true;main.before(panel);
 const close=()=>{if(!panel.hidden){panel.hidden=true;main.hidden=false}};
 const back=el('button','חזרה לדשבורד','button secondary');back.onclick=close;
 panel.append(back,el('h1','חישוב זרמי קצר והלם'),el('p','מודל ראשוני תלת־פאזי 400V בלבד. אינו אישור הנדסי; אינו כולל עכבת רשת במעלה הזרם, מנועים או תיקוני טמפרטורה.'));
 const form=el('form',null,'eq-card'),grid=el('div',null,'eq-grid');form.append(grid);panel.append(form);
 const fields={};
 const specs=[['name','שם החישוב / לוח','text'],['transformerKVA','הספק שנאי (kVA)','number'],['lossKW','הפסדי עומס (kW)','number'],['ukPercent','מתח קצר (%)','number'],['material','חומר מוליך','select'],['lengthM','אורך כבל (m)','number'],['parallel','מוליכים במקביל','number'],['areaMM2','שטח חתך לכל מוליך (mm²)','select']];
 for(const [key,label,type] of specs){const l=el('label',label,'eq-field'),f=el(type==='select'?'select':'input');if(type==='select'){for(const [v,t] of key==='material'?[['copper','נחושת'],['aluminum','אלומיניום']]:[1.5,2.5,4,6,10,16,25,35,50,70,95,120,150,185,240,300].map(x=>[x,x]))f.append(new Option(t,v));}else{f.type=type;if(type==='number'){f.step=key==='parallel'?'1':'any';f.min=['parallel','transformerKVA','ukPercent'].includes(key)?(key==='parallel'?'1':'0.000001'):'0';f.required=true;}else f.maxLength=120;}if(key==='parallel')f.value='1';fields[key]=f;l.append(f);grid.append(l);}
 const submit=el('button','חשב','button primary');submit.type='submit';form.append(submit);
 const output=el('section',null,'eq-card');output.hidden=true;panel.append(output);
 const status=el('p');status.setAttribute('role','status');panel.append(status);
 const history=el('section',null,'eq-card');panel.append(history);
 let latest=null;const fmt=x=>x.toFixed(3);const input=()=>Object.fromEntries(Object.entries(fields).filter(([k])=>k!=='name').map(([k,f])=>[k,k==='material'?f.value:Number(f.value)]));
 function show(values,result){latest={inputs:values,result};output.replaceChildren(el('h2','תוצאות'),el('h3','Ik: '+fmt(result.ik)+' kA'),el('h3','זרם הלם: '+fmt(result.peak)+' kA'));const details=el('details');details.append(el('summary','חישובי ביניים'));for(const [k,v] of Object.entries(result))details.append(el('p',k+': '+fmt(v)));output.append(details);output.hidden=false;}
 form.oninput=()=>{latest=null;output.hidden=true};
 form.onsubmit=e=>{e.preventDefault();try{const values={voltage:400,...input()};show(values,calculateShortCircuit(values));track('short_circuit');status.textContent='';}catch{latest=null;output.hidden=true;status.textContent='נתונים לא תקינים. בדוק את ערכי השנאי, המוליכים והעכבה.'}};
 const save=el('button','שמירת חישוב','button secondary');save.onclick=async()=>{if(!latest||!fields.name.value.trim()){status.textContent='חשב והזן שם לפני שמירה.';return;}const member=getMember();if(!member?.id||access.session()?.id!==member.id)return;save.disabled=true;try{await access.shortCircuitData({id:crypto.randomUUID(),name:fields.name.value.trim(),inputs:latest.inputs});status.textContent='נשמר בחשבון';await load();}catch{status.textContent='השמירה לא הצליחה. נדרש חיבור לאינטרנט.';}finally{save.disabled=false;}};
 const pdf=el('button','הדפסה / שמירה כ-PDF','button secondary');pdf.onclick=()=>{if(!latest){status.textContent='יש לבצע חישוב תחילה';return;}const win=window.open('','_blank');if(!win){status.textContent='אפשר חלונות קופצים';return;}win.opener=null;const d=win.document;d.title='ElectroPro — חישוב קצר';d.documentElement.dir='rtl';const add=(tag,t)=>{const n=d.createElement(tag);n.textContent=t;d.body.append(n)};add('h1','ElectroPro | חישוב זרמי קצר והלם');add('p',fields.name.value);add('p','מודל ראשוני 400V תלת־פאזי; נדרש אימות הנדסי');for(const [k,v] of Object.entries(latest.inputs))add('p',k+': '+v);add('h2','Ik: '+fmt(latest.result.ik)+' kA');add('h2','זרם הלם: '+fmt(latest.result.peak)+' kA');track('pdf');win.print();};
 panel.insertBefore(save,status);panel.insertBefore(pdf,status);
 async function load(){history.replaceChildren(el('h2','חישובי קצר שמורים'));try{const rows=await access.shortCircuitData();for(const row of rows){const b=el('button',row.name,'button secondary');b.onclick=()=>{try{for(const [k,f] of Object.entries(fields))f.value=k==='name'?row.name:row.inputs[k];show(row.inputs,calculateShortCircuit(row.inputs));}catch{status.textContent='חישוב שמור לא תקין';}};history.append(b);}}catch{history.append(el('p','טעינת שמורים דורשת חיבור לאינטרנט'));}}
 nav.addEventListener('click',close);window.addEventListener('hashchange',close);
 return ()=>{if(!getMember()?.id||access.session()?.id!==getMember().id)return;main.hidden=true;panel.hidden=false;void load();back.focus();};
}
