import { quotationPdf } from './quotation-pdf.mjs';
// Quotation workspace; only mounted after authenticated calculator startup.
const money=n=>Number(n).toLocaleString('he-IL',{style:'currency',currency:'ILS'});
const number=v=>Number.isFinite(Number(v))?Math.max(0,Number(v)):0;
const round=n=>Math.round((n+Number.EPSILON)*100)/100;
export function totals(q,p){
 const rows=q.rows||[], subtotal=round(rows.reduce((a,r)=>a+round(number(r.qty)*number(r.price)),0));
 const net=round(subtotal*(1-Math.min(100,number(q.discount))/100));
 const vat=round(net*(p.type==='עוסק פטור'?0:number(p.vat)/100));
 const complete=rows.length>0&&rows.every(r=>r.cost!==''&&r.cost!=null);
 const profit=complete?round(net-rows.reduce((a,r)=>a+number(r.qty)*number(r.cost),0)-number(q.expenses)):null;
 return {subtotal,net,vat,total:round(net+vat),profit};
}
const today=()=>new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Jerusalem'}).format(new Date());
const fresh=()=>({id:crypto.randomUUID(),number:'',date:today(),customer:'',phone:'',email:'',address:'',project:'',description:'',validity:'30',discount:0,expenses:0,terms:'',warranty:'',notes:'',exclusions:'',status:'טיוטה',rows:[]});
const blank=()=>({profile:{name:'',person:'',licenseType:'',license:'',phone:'',email:'',address:'',taxId:'',type:'',vat:18,logo:''},quotes:[],catalog:[]});
const make=(tag,txt,cls)=>{const e=document.createElement(tag);if(txt!=null)e.textContent=txt;if(cls)e.className=cls;return e};
const escape=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
export function mountQuotes(access){
 const nav=document.getElementById('nav'), main=document.getElementById('main');
 if(!nav||!main||document.getElementById('ep-quote-entry'))return;
 const brand=nav.parentElement.querySelector('.brand');
 if(!brand)return;
 const railHeading=make('div',null,'eq-rail-heading');
 const menu=make('details',null,'eq-menu');
 const summary=make('summary','תפריט','eq-menu-toggle');
 const entry=make('button','הצעות מחיר','eq-menu-entry');
 entry.id='ep-quote-entry';entry.type='button';
 menu.append(summary,entry);brand.before(railHeading);railHeading.append(brand,menu);
 menu.addEventListener('focusout',event=>{if(!menu.contains(event.relatedTarget))menu.open=false});
 menu.addEventListener('keydown',event=>{
  if(event.key==='Escape'&&menu.open){event.stopPropagation();menu.open=false;summary.focus()}
 });
 const panel=make('section',null,'eq-panel');panel.hidden=true;main.before(panel);
 let data=blank(),q=fresh(),loaded=false,busy=false,dirty=false,revision=null;
 const top=make('div',null,'eq-top'), title=make('h1','הצעות מחיר'), back=make('button','חזרה לחישובים','button secondary');
 top.append(title,back);panel.append(top);
 const notice=make('p','', 'eq-notice');notice.setAttribute('role','status');panel.append(notice);
 const body=make('div');panel.append(body);
 const tabs=make('div',null,'eq-tabs');panel.insertBefore(tabs,body);
 function button(label,fn,cls='button secondary'){const b=make('button',label,cls);b.type='button';b.onclick=fn;return b}
 function section(title){const s=make('section',null,'eq-card');s.append(make('h2',title));body.append(s);return s}
 function field(parent,label,obj,key,kind='text',choices){
  const l=make('label',label,'eq-field');let el;
  if(choices){el=make('select');for(const v of choices){const o=make('option',v||'בחר');o.value=v;el.append(o)}}
  else if(kind==='textarea')el=make('textarea');else{el=make('input');el.type=kind;if(kind==='number'){el.min='0';el.step='any'}}
  el.value=obj[key]??'';el.oninput=()=>{obj[key]=kind==='number'?(el.value===''?'':number(el.value)):el.value;dirty=true;refreshTotals()};l.append(el);parent.append(l);return el;
 }
 function extra(parent,label){
  const details=make('details',null,'eq-extra');
  details.append(make('summary',label));parent.append(details);return details;
 }
 const safeLogo=p=>/^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/=]+$/.test(p.logo||'')?p.logo:'';
 async function addLogo(file,p,tab){
  if(!file)return;
  try{
   if(!['image/png','image/jpeg','image/webp'].includes(file.type)||file.size>8*1024*1024)throw Error();
   const image=await createImageBitmap(file);
   const canvas=make('canvas'), scale=Math.min(1,480/Math.max(image.width,image.height));
   canvas.width=Math.max(1,Math.round(image.width*scale));canvas.height=Math.max(1,Math.round(image.height*scale));
   canvas.getContext('2d').drawImage(image,0,0,canvas.width,canvas.height);image.close();
   p.logo=canvas.toDataURL('image/webp',.85);dirty=true;render(tab);
   message('הלוגו מוכן. שמור את פרטי העסק כדי לעדכן אותו בענן.');
  }catch{message('יש לבחור תמונת PNG, JPEG או WebP בגודל עד 8MB.')}
 }
 function grid(parent){const g=make('div',null,'eq-grid');parent.append(g);return g}
 function message(t){notice.textContent=t}
 async function save(candidate=data){
  if(!loaded||busy)return false;
  busy=true;body.inert=true;tabs.inert=true;message('שומר בענן…');
  try{revision=(await access.quotationData(candidate,revision)).updated_at;data=candidate;dirty=false;message('נשמר בחשבון שלך');return true}
  catch(error){message(error.status===409?'מרחב העבודה עודכן במכשיר אחר. אפשר להפיק PDF מהטיוטה לפני טעינה מחדש של האפליקציה.':'השמירה לא הצליחה. הנתונים עדיין במסך; נסה שוב עם חיבור לאינטרנט.');return false}
  finally{busy=false;body.inert=false;tabs.inert=false}
 }
 function hasPrice(r){return r.price!==''&&r.price!=null}
 function valid(p){
  return p.name?.trim()&&p.type&&q.customer?.trim()&&q.rows.length&&
   q.rows.every(r=>r.name?.trim()&&number(r.qty)>0&&hasPrice(r));
 }
 function assignNumber(){
  if(!q.number)q.number='EP-'+today().slice(0,4)+'-'+q.id.replaceAll('-','').slice(0,16).toUpperCase();
 }
 async function saveQuote(){
  if(busy)return;
  if(!q.customer.trim()||!q.rows.length||!data.profile.name.trim()||!data.profile.type){message('יש למלא שם עסק, סוג עוסק, שם לקוח ולפחות פריט אחד.');return}
  if(!valid(q.business||data.profile)){message('יש להשלים תיאור, כמות ומחיר בכל פריט.');return}
  assignNumber();
  const copy=JSON.parse(JSON.stringify(q));copy.business=JSON.parse(JSON.stringify(q.business||data.profile));
  const quotes=[...data.quotes];const i=quotes.findIndex(v=>v.id===q.id);if(i<0)quotes.unshift(copy);else quotes[i]=copy;
  if(await save({...data,quotes})){q=JSON.parse(JSON.stringify(copy));render('quote')}
 }
 function refreshTotals(){const e=panel.querySelector('.eq-totals');if(!e)return;const t=totals(q,q.business||data.profile);e.textContent='לפני הנחה: '+money(t.subtotal)+' | לפני מע״מ: '+money(t.net)+' | מע״מ: '+money(t.vat)+' | לתשלום: '+money(t.total)+(t.profit===null?' | רווח: טרם הושלמו עלויות':' | רווח פנימי: '+money(t.profit))}
 function customerDocument(){
  const p=q.business||data.profile;
  const complete=valid(p);
  if(complete)assignNumber();
  const t=totals(q,p);
  const contact=[p.person,p.licenseType,p.license,p.phone,p.email,p.address,p.taxId,p.type].filter(Boolean).join(' • ');
  const customer=[q.customer,q.phone,q.email,q.address].filter(Boolean).join(' • ');
  const title=complete?'הצעת מחיר '+q.number:'טיוטת הצעת מחיר';
  return {title,company:p.name||'פרטי עסק טרם הושלמו',contact,logo:safeLogo(p),blocks:[
   ['טיוטה',complete?'':'פרטי ההצעה טרם הושלמו. הסכומים להמחשה בלבד.'],
   ['פרטי ההצעה','תאריך '+q.date+'  |  תוקף '+q.validity+' ימים'],
   ['לכבוד',customer||'פרטי הלקוח טרם הושלמו'],['פרויקט',[q.project,q.description].filter(Boolean).join('\n')],
   ...q.rows.map((r,i)=>[(i+1)+'. '+(r.name||'פריט ללא תיאור'),hasPrice(r)?r.qty+' '+r.unit+' × '+money(number(r.price))+'  |  '+money(round(number(r.qty)*number(r.price))):'מחיר טרם הוזן']),
   ['סיכום לתשלום',[
    'לפני הנחה '+money(t.subtotal),'הנחה '+money(round(t.subtotal-t.net)),
    'לפני מע״מ '+money(t.net),p.type==='עוסק פטור'?'מע״מ לא נגבה':'מע״מ '+money(t.vat),
    'סה״כ לתשלום '+money(t.total)
   ].join('\n')],['תנאי תשלום',q.terms],['אחריות',q.warranty],['הערות',q.notes],['החרגות',q.exclusions]
  ]};
 }
 const previewDialog=make('dialog',null,'eq-print-dialog');
 previewDialog.dir='rtl';previewDialog.setAttribute('aria-label','תצוגה מקדימה של הצעת מחיר');
 const previewPaper=make('article',null,'eq-print-paper');
 const previewActions=make('div',null,'eq-print-actions');
 previewActions.append(button('הדפסה / שמירה כ־PDF',()=>window.print(),'button primary'),
  button('סגירה',()=>previewDialog.close()));
 previewDialog.append(previewActions,previewPaper);
 previewDialog.addEventListener('close',()=>document.body.classList.remove('eq-print-open'));
 document.body.append(previewDialog);

 function preview(){
  const model=customerDocument();
  const p=q.business||data.profile, t=totals(q,p);
  const rows=q.rows.map((r,i)=>{
   const price=hasPrice(r)?money(number(r.price)):'—';
   const total=hasPrice(r)?money(round(number(r.qty)*number(r.price))):'—';
   return '<tr><td>'+(i+1)+'</td><td>'+escape(r.name||'פריט ללא תיאור')+'</td><td>'+escape(r.unit)+'</td><td>'+
    escape(r.qty)+'</td><td>'+price+'</td><td>'+total+'</td></tr>';
  }).join('');
  const conditions=[['תנאי תשלום',q.terms],['אחריות',q.warranty],['הערות',q.notes],['החרגות',q.exclusions]]
   .filter(([,value])=>value).map(([title,value])=>'<h3>'+title+'</h3><p>'+escape(value)+'</p>').join('');
  previewPaper.innerHTML='<header>'+(model.logo?'<img alt="לוגו העסק" src="'+model.logo+'">':'')+
   '<h1>'+escape(model.company)+'</h1><p>'+escape(model.contact)+'</p></header><h2>'+escape(model.title)+'</h2>'+
   (!valid(p)?'<p class="eq-draft-note">פרטי ההצעה טרם הושלמו. הסכומים להמחשה בלבד.</p>':'')+
   '<p>'+escape(model.blocks[1][1])+'</p><p>לכבוד '+escape(model.blocks[2][1])+'</p>'+
   '<h3>'+escape(q.project)+'</h3><p>'+escape(q.description)+'</p>'+
   '<table><thead><tr><th>מס׳</th><th>תיאור</th><th>יחידה</th><th>כמות</th><th>מחיר</th><th>סה״כ</th></tr></thead><tbody>'+
   (rows||'<tr><td colspan="6">טרם נוספו פריטים</td></tr>')+'</tbody></table>'+
   '<p>לפני הנחה '+money(t.subtotal)+'<br>הנחה '+money(round(t.subtotal-t.net))+'<br>לפני מע״מ '+money(t.net)+
   '<br>'+(p.type==='עוסק פטור'?'מע״מ לא נגבה':'מע״מ '+money(t.vat))+'</p>'+
   '<p class="eq-print-sum">סה״כ לתשלום '+money(t.total)+'</p>'+conditions+
   '<small>הצעת מחיר בלבד • אינה חשבונית מס או קבלה</small>';
  previewDialog.showModal();
  document.body.classList.add('eq-print-open');
 }

 let prepared;
 let exporting=false;
 async function exportPdf(status,share=false){
  if(exporting)return;
  const model=customerDocument(), snapshot=JSON.stringify(model);
  exporting=true;
  status.replaceChildren('מכין PDF…');
  try{
   if(prepared?.snapshot!==snapshot){
    const name=q.number&&valid(q.business||data.profile)?q.number:'quotation-draft';
    const file=new File([await quotationPdf(model)],name.replace(/[^A-Za-z0-9_-]/g,'-')+'.pdf',{type:'application/pdf'});
    if(prepared)URL.revokeObjectURL(prepared.url);
    prepared={snapshot,file,url:URL.createObjectURL(file)};
   }
   const {file,url}=prepared;
   const link=make('a','פתיחה או הורדה של ה־PDF');
   link.href=url;link.download=file.name;
   status.replaceChildren(link);
   if(share&&navigator.canShare?.({files:[file]})){
    const send=async()=>navigator.share({files:[file],title:model.title});
    try{await send()}
    catch(error){
     if(error.name==='AbortError')return;
     status.prepend(button('פתיחת תפריט שיתוף',async()=>{
      try{await send()}catch(retry){if(retry.name!=='AbortError')link.click()}
     }));
    }
   }else{
    link.click();
    if(share)status.prepend('אפשר לצרף את הקובץ ב־WhatsApp או בדוא״ל. ');
   }
  }catch{
   status.replaceChildren('יצירת הקובץ נכשלה. ',button('תצוגה מקדימה ושמירה דרך הדפסה',preview));
  }finally{exporting=false}
 }
 function render(tab){
  body.replaceChildren();tabs.replaceChildren();
  for(const [k,l] of [['quote','הצעה חדשה / עריכה'],['history','היסטוריה'],['profile','פרטי העסק'],['catalog','מחירון אישי']])tabs.append(button(l,()=>render(k),k===tab?'button primary':'button secondary'));
  if(!loaded){body.append(make('p','נדרש חיבור לאינטרנט לטעינת הנתונים.'));return}
  if(tab==='profile'){
   const s=section('פרטי העסק שלך – נשמרים בענן'),g=grid(s),p=data.profile;
   for(const [l,k] of [['שם העסק','name'],['שם בעל המקצוע','person'],['סוג רישיון','licenseType'],['מספר רישיון','license'],['טלפון','phone'],['דוא״ל','email'],['כתובת','address'],['מספר עוסק / ח.פ.','taxId']])field(g,l,p,k);
   const logos=extra(s,'לוגו ומיתוג');
   if(safeLogo(p)){const img=make('img',null,'eq-logo');img.alt='לוגו העסק';img.src=safeLogo(p);logos.append(img,button('הסרת לוגו',()=>{p.logo='';dirty=true;render(tab)}))}
   const upload=make('input');upload.type='file';upload.accept='image/png,image/jpeg,image/webp';upload.setAttribute('aria-label','בחירת לוגו');upload.onchange=()=>addLogo(upload.files[0],p,tab);logos.append(upload);
   field(g,'סוג עוסק',p,'type','text',['','עוסק פטור','עוסק מורשה','חברה']);field(g,'מע״מ באחוזים',p,'vat','number');s.append(button('שמירת פרטי העסק',()=>save(),'button primary'));return;
  }
  if(tab==='catalog'){
   const s=section('מחירון אישי');
   data.catalog.forEach((r,i)=>{const g=grid(s);field(g,'תיאור',r,'name');field(g,'יחידה',r,'unit','text',['יחידה','מטר','שעה','יום','קומפלט']);field(g,'מחיר מכירה',r,'price','number');field(g,'עלות פנימית',r,'cost','number');g.append(button('הסרה',()=>{data.catalog.splice(i,1);dirty=true;render(tab)}))});
   s.append(button('+ פריט',()=>{data.catalog.push({name:'',unit:'יחידה',price:0,cost:''});dirty=true;render(tab)}),button('שמירת מחירון',()=>save(),'button primary'));return;
  }
  if(tab==='history'){
   const s=section('הצעות שמורות');if(!data.quotes.length)s.append(make('p','אין הצעות שמורות'));
   const search=make('input');search.type='search';search.placeholder='חיפוש לפי שם לקוח';search.setAttribute('aria-label',search.placeholder);s.append(search);
   const results=make('div');s.append(results);
   function filter(){results.replaceChildren();const found=data.quotes.filter(r=>r.customer.toLowerCase().includes(search.value.trim().toLowerCase()));
   if(!found.length&&search.value)results.append(make('p','לא נמצאו הצעות ללקוח זה'));
   found.forEach(r=>{const g=grid(results);g.append(make('p',r.number+' | '+r.customer+' | '+r.status+' | '+money(totals(r,r.business||data.profile).total)),button('פתיחה',()=>{q=JSON.parse(JSON.stringify(r));render('quote')}),button('שכפול',()=>{q={...JSON.parse(JSON.stringify(r)),id:crypto.randomUUID(),number:'',date:today(),status:'טיוטה'};delete q.business;dirty=true;render('quote')}))})}search.oninput=filter;filter();return;
  }
  const a=section('פרטי הצעה');a.append(button('+ הצעה חדשה',()=>{if(dirty&&!confirm('לפתוח הצעה חדשה? שינויים שלא נשמרו עלולים להימחק.'))return;q=fresh();render('quote')}));
  const g=grid(a);for(const [l,k,ty] of [['שם לקוח','customer'],['טלפון','phone'],['דוא״ל','email'],['כתובת ביצוע','address'],['שם פרויקט','project'],['תאריך','date','date'],['תוקף בימים','validity','number']])field(g,l,q,k,ty);
  if(q.number)g.append(make('p',q.number));
  field(g,'סטטוס',q,'status','text',['טיוטה','נשלחה','אושרה','נדחתה']);field(a,'תיאור העבודה',q,'description','textarea');
  const s=section('עבודות וחומרים'), list=make('div',null,'eq-items');
  s.append(list);
  function addRow(r,focus=false){
   const g=grid(list), name=field(g,'תיאור פריט',r,'name');
   field(g,'יחידה',r,'unit','text',['יחידה','מטר','שעה','יום','קומפלט']);
   field(g,'כמות',r,'qty','number');field(g,'מחיר ליחידה ₪',r,'price','number');
   field(extra(g,'עלות פנימית'),'עלות ליחידה ₪',r,'cost','number');
   const remove=button('הסרת פריט',()=>{
    q.rows.splice(q.rows.indexOf(r),1);g.remove();dirty=true;refreshTotals();
   });
   g.append(remove);
   if(focus){
    name.focus({preventScroll:true});
    name.scrollIntoView({block:'nearest',inline:'nearest'});
   }
  }
  q.rows.forEach(r=>addRow(r));
  function insertRow(r){q.rows.push(r);dirty=true;addRow(r,true);refreshTotals()}
  s.append(button('+ פריט',()=>insertRow({name:'',unit:'יחידה',qty:1,price:'',cost:''})));
  if(data.catalog.length){
   const c=make('select');c.append(new Option('בחר מהמחירון',''));
   data.catalog.forEach((r,i)=>c.append(new Option(r.name,String(i))));
   c.onchange=()=>{if(c.value!==''){const item=data.catalog[Number(c.value)];c.value='';insertRow({...item,qty:1})}};
   s.append(c);
  }
  const f=section('סיכום ותנאים'),fg=grid(f);field(fg,'הנחה באחוזים',q,'discount','number');field(extra(fg,'הוצאות נוספות'),'הוצאות פנימיות ₪',q,'expenses','number');const terms=extra(f,'תנאים והערות');for(const [label,key] of [['תנאי תשלום','terms'],['אחריות','warranty'],['הערות','notes'],['החרגות','exclusions']])field(terms,label,q,key,'textarea');f.append(make('p','', 'eq-totals'));refreshTotals();
  const documentStatus=make('div',null,'eq-document-status');
  documentStatus.setAttribute('role','status');
  f.append(button('שמירת הצעת מחיר',saveQuote,'button primary'),button('תצוגה מקדימה והדפסה',preview),
   button('הורדת PDF',()=>exportPdf(documentStatus)),button('שיתוף PDF',()=>exportPdf(documentStatus,true)),documentStatus);
 }
 function close(){panel.hidden=true;main.hidden=false}
 back.onclick=()=>{close();summary.focus()};nav.addEventListener('click',close);brand.addEventListener('click',close);
 entry.onclick=async()=>{menu.open=false;main.hidden=true;panel.hidden=false;back.focus();if(!loaded){message('טוען נתונים…');try{const row=await access.quotationData();data={...blank(),...(row?.data||{})};data.profile={...blank().profile,...data.profile};revision=row?.updated_at??null;loaded=true;message('נתונים אישיים נטענו')}catch{message('לא ניתן לטעון נתונים. התחבר לאינטרנט ונסה שוב.')}}render('quote')};
}
