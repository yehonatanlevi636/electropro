import { quotationPdf } from './quotation-pdf.mjs';
import {quoteTab,tabRoutes,goRoute} from './app-routes.mjs?v=252';
// Quotation workspace; only mounted after authenticated calculator startup.
const currencyFormatter=new Intl.NumberFormat('he-IL',{style:'currency',currency:'ILS'});
const money=n=>currencyFormatter.format(Number(n));
const number=v=>Number.isFinite(Number(v))?Math.max(0,Number(v)):0;
const round=n=>Math.round((n+Number.EPSILON)*100)/100;
export function totals(q,p){
 const rows=q.rows||[], subtotal=round(rows.reduce((a,r)=>a+round(number(r.qty)*number(r.price)),0));
 const net=round(subtotal*(1-Math.min(100,number(q.discount))/100));
 const vat=round(net*(p.type==='עוסק פטור'||q.vatMode==='exclude'?0:number(p.vat)/100));
 const complete=rows.length>0&&rows.every(r=>r.cost!==''&&r.cost!=null);
 const profit=complete?round(net-rows.reduce((a,r)=>a+number(r.qty)*number(r.cost),0)-number(q.expenses)):null;
 return {subtotal,net,vat,total:round(net+vat),profit};
}
// The UUID remains the primary key; the visible number is allocated only on successful workspace save.
const MAX_QUOTE_NUMBER=999999999;
const serial=v=>/^\d{1,9}$/.test(String(v??''))&&Number(v)>0?Number(v):0;
export function nextQuotationNumber(workspace){
 const highest=[...(workspace.quotes||[]),...(workspace.deletedQuotes||[]).map(x=>x.quote)].reduce((max,quote)=>Math.max(max,serial(quote.number)),0);
 return Math.max(1,serial(workspace.nextQuoteNumber),highest+1);
}
export function allocateQuotationNumber(workspace,source){
 const copy=structuredClone(source);
 const saved=(workspace.quotes||[]).find(item=>item.id===copy.id);
 if(saved&&serial(saved.number)){copy.number=saved.number;return {copy,nextQuoteNumber:nextQuotationNumber(workspace)};}
 const n=nextQuotationNumber(workspace);
 if(n>MAX_QUOTE_NUMBER)throw new RangeError('Quotation sequence exhausted');
 const legacy=saved?.number||copy.number;
 if(legacy&&!serial(legacy))copy.legacyNumber=copy.legacyNumber||legacy;
 copy.number=String(n).padStart(4,'0');
 return {copy,nextQuoteNumber:n+1};
}
export function archiveQuotation(workspace,id){
 const quote=workspace.quotes.find(x=>x.id===id);if(!quote)return workspace;
 return {...workspace,quotes:workspace.quotes.filter(x=>x.id!==id),deletedQuotes:[{quote,deletedAt:new Date().toISOString()},...(workspace.deletedQuotes||[])],nextQuoteNumber:nextQuotationNumber(workspace)};
}
export function restoreQuotation(workspace,id){
 const record=(workspace.deletedQuotes||[]).find(x=>x.quote.id===id);if(!record||workspace.quotes.some(x=>x.id===id))return workspace;
 return {...workspace,quotes:[record.quote,...workspace.quotes],deletedQuotes:workspace.deletedQuotes.filter(x=>x.quote.id!==id),nextQuoteNumber:nextQuotationNumber(workspace)};
}
const dateFormatter=new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Jerusalem'});
const today=()=>dateFormatter.format(new Date());
const fresh=()=>({id:crypto.randomUUID(),number:'',date:today(),customer:'',phone:'',email:'',address:'',project:'',description:'',validity:'30',discount:0,vatMode:'include',expenses:0,terms:'',warranty:'',notes:'',exclusions:'',status:'טיוטה',rows:[]});
const blank=()=>({profile:{name:'',person:'',licenseType:'',license:'',phone:'',email:'',address:'',taxId:'',type:'',vat:18,logo:''},quotes:[],deletedQuotes:[],catalog:[],nextQuoteNumber:1});
const catalogOrder=new Intl.Collator('he',{numeric:true,ignorePunctuation:true});
const catalogItems=items=>[...items].sort((a,b)=>catalogOrder.compare(a.name?.trim()||'\uffff',b.name?.trim()||'\uffff'));
const matchesSearch=(value,query)=>query.trim().toLocaleLowerCase('he').split(/\s+/).every(word=>String(value??'').toLocaleLowerCase('he').includes(word));
const catalogHeaders=['תיאור','קטגוריה','יחידה','מחיר מכירה','עלות פנימית'];
const units=['יחידה','מטר','שעה','יום','קומפלט'];
const plain=(v,limit=500)=>typeof v==='string'?v.slice(0,limit):'';
const csvCell=v=>{let s=String(v??'');if(/^[\s]*[=+\-@]/.test(s)||/^[\t\r]/.test(s))s="'"+s;return '"'+s.replace(/"/g,'""')+'"';};
export function catalogCsv(items){return '\uFEFF'+[catalogHeaders,...items.map(r=>[r.name,r.category,r.unit,r.price,r.cost])].map(row=>row.map(csvCell).join(',')).join('\r\n');}
function parseCsv(text){
 const rows=[];let row=[],cell='',quoted=false,closed=false;
 for(let i=0;i<text.length;i++){const c=text[i];
  if(quoted){if(c==='"'){if(text[i+1]==='"'){cell+='"';i++;}else{quoted=false;closed=true;}}else cell+=c;continue;}
  if(c==='"'&&!cell&&!closed){quoted=true;continue;}
  if(c===','||c==='\r'||c==='\n'){row.push(cell);cell='';closed=false;if(c!==','){rows.push(row);row=[];if(c==='\r'&&text[i+1]==='\n')i++;}continue;}
  if(closed||c==='"')throw Error('CSV invalid');cell+=c;
 }
 if(quoted)throw Error('CSV invalid');if(cell||row.length||closed){row.push(cell);rows.push(row);}return rows;
}
const decimal=v=>{if(v===''||v==null)return '';if(typeof v==='string'&&!/^\d+(?:\.\d+)?$/.test(v.trim()))throw Error('number');if(typeof v!=='number'&&typeof v!=='string')throw Error('number');const n=Number(v);if(!Number.isFinite(n)||n<0||n>1e12)throw Error('number');return n;};
export function importCatalogCsv(text){
 if(typeof text!=='string'||text.length>1000000)throw Error('size');
 const rows=parseCsv(text.replace(/^\uFEFF/,''));const header=rows.shift();if(!header||header.length!==5||header.some((v,i)=>v.trim()!==catalogHeaders[i]))throw Error('header');
 const content=rows.filter(r=>r.some(v=>v.trim()));if(content.length>2000)throw Error('size');
 return content.map(r=>{if(r.length!==5||!r[0].trim()||!units.includes(r[2])||r[0].length>500||r[1].length>100)throw Error('row');return {name:r[0],category:r[1],unit:r[2],price:decimal(r[3]),cost:decimal(r[4])};});
}
export function mergeCatalog(existing,incoming){
 const key=r=>JSON.stringify([String(r.name??'').trim(),String(r.category??'').trim(),r.unit,String(r.price??''),String(r.cost??'')]);const seen=new Set(existing.map(key));const next=[...existing];
 for(const item of incoming){const k=key(item);if(!seen.has(k)){seen.add(k);next.push(item);}}return next;
}
export function restoreDraft(text){
 if(typeof text!=='string'||text.length>5000000)throw Error('size');
 const model=JSON.parse(text);if(model.schema!=='electropro-quote-draft-v1'||!model.quote||!Array.isArray(model.quote.rows)||model.quote.rows.length>2000)throw Error('schema');
 const source=model.quote,copy=fresh();
 for(const key of ['customer','phone','email','address','project','description','validity','terms','warranty','notes','exclusions'])if(typeof source[key]==='string')copy[key]=plain(source[key],10000);
 if(/^\d{4}-\d{2}-\d{2}$/.test(source.date||''))copy.date=source.date;
 copy.discount=decimal(source.discount??0);copy.expenses=decimal(source.expenses??0);copy.vatMode=source.vatMode==='exclude'?'exclude':'include';
 copy.rows=source.rows.map(r=>{if(!r||typeof r!=='object'||!units.includes(r.unit))throw Error('row');return {name:plain(r.name,10000),unit:r.unit,qty:decimal(r.qty),price:decimal(r.price),cost:decimal(r.cost)};});
 return copy;
}
const make=(tag,txt,cls)=>{const e=document.createElement(tag);if(txt!=null)e.textContent=txt;if(cls)e.className=cls;return e};
const escape=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
export function mountQuotes(access,track=()=>{}){
 const nav=document.getElementById('nav'), main=document.getElementById('main');
 if(!nav||!main||document.getElementById('ep-quote-entry'))return;
 const brand=nav.parentElement.querySelector('.brand');
 const entry=make('button','הצעות מחיר','button secondary');
 entry.id='ep-quote-entry';entry.type='button';
 const actions=document.querySelector('.access-admin-bar');
 if(actions)actions.prepend(entry);
 else nav.before(entry);
 const panel=make('section',null,'eq-panel');panel.hidden=true;main.before(panel);
 let data=blank(),q=fresh(),loaded=false,busy=false,quoteDirty=false,revision=null;
 let activeTab='quote', loading;
 const top=make('div',null,'eq-top'), title=make('h1','הצעות מחיר'), back=make('button','חזרה לניהול העסק','button secondary');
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
  el.value=obj[key]??'';el.oninput=()=>{obj[key]=kind==='number'?(el.value===''?'':number(el.value)):el.value;
   if(obj===q||q.rows.includes(obj))quoteDirty=true;
   refreshTotals()};l.append(el);parent.append(l);return el;
 }
 function downloadLocal(filename,content,type){
  const url=URL.createObjectURL(new Blob([content],{type})),a=make('a');a.href=url;a.download=filename;document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),30000);
 }
 function chooseFile(parent,label,accept,onFile){
  const input=make('input');input.type='file';input.accept=accept;input.hidden=true;input.onchange=async()=>{const file=input.files?.[0];input.value='';if(file)await onFile(file);};
  parent.append(button(label,()=>input.click()),input);return input;
 }
 function searchField(parent,placeholder,filter){
  const input=make('input');input.type='search';input.className='eq-search';input.placeholder=placeholder;input.setAttribute('aria-label',placeholder);input.oninput=filter;parent.append(input);return input;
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
   p.logo=canvas.toDataURL('image/webp',.85);render(tab);
   message('הלוגו מוכן. שמור את פרטי העסק כדי לעדכן אותו בענן.');
  }catch{message('יש לבחור תמונת PNG, JPEG או WebP בגודל עד 8MB.')}
 }
 function grid(parent){const g=make('div',null,'eq-grid');parent.append(g);return g}
 function message(t){notice.textContent=t}
 async function save(candidate=data){
  if(!loaded||busy)return false;
  busy=true;body.inert=true;tabs.inert=true;message('שומר בענן…');
  try{revision=(await access.quotationData(candidate,revision)).updated_at;data=candidate;message('נשמר בחשבון שלך');return true}
  catch(error){if(navigator.onLine)track('errors_sync');message(error.status===409?'מרחב העבודה עודכן במכשיר אחר. שמור את תוכן הטיוטה בצד, טען מחדש ונסה שוב כדי למנוע כפילות במספור.':'השמירה לא הצליחה. הנתונים עדיין במסך; נסה שוב עם חיבור לאינטרנט.');return false}
  finally{busy=false;body.inert=false;tabs.inert=false}
 }
 function hasPrice(r){return r.price!==''&&r.price!=null}
 function valid(p){
  return p.name?.trim()&&p.type&&q.customer?.trim()&&q.rows.length&&
   q.rows.every(r=>r.name?.trim()&&number(r.qty)>0&&hasPrice(r));
 }
 function hasQuoteContent(){
  return Boolean(q.number||q.customer?.trim()||q.project?.trim()||q.description?.trim()||
   q.rows.some(r=>r.name?.trim()||hasPrice(r)));
 }
 async function saveQuote(status){
  if(!hasQuoteContent()){
   if(status)status.textContent='הוסף שם לקוח, פרטי פרויקט או פריט כדי לשמור הצעה.';
   return false;
  }
  if(busy){
   if(status)status.textContent='שמירה אחרת מתבצעת. אפשר לנסות שוב בעוד רגע.';
   return false;
  }
  const source=q, p=source.business||data.profile, complete=valid(p);
  let copy,nextQuoteNumber;
  try{({copy,nextQuoteNumber}=allocateQuotationNumber(data,source));}
  catch{if(status)status.textContent='לא ניתן להקצות מספר הצעה נוסף. פנה למנהל.';return false;}
  if(complete)copy.business=structuredClone(p);
  else copy.status='טיוטה';
  const quotes=[...data.quotes], index=quotes.findIndex(v=>v.id===copy.id);
  if(status)status.textContent='שומר בהיסטוריה…';
  if(index<0)quotes.unshift(copy);else quotes[index]=copy;
  if(await save({...data,quotes,nextQuoteNumber})){
   if(index<0)track('quotes');
   if(source===q){
    if(copy.business)q.business=copy.business;
    q.number=copy.number;
    if(copy.legacyNumber)q.legacyNumber=copy.legacyNumber;
    const ref=panel.querySelector('[data-quote-number]');
    if(ref)ref.textContent='מספר הצעה: '+q.number;
    q.status=copy.status;
    quoteDirty=false;
   }
   if(status)status.textContent=(complete?'ההצעה נשמרה בהיסטוריה.':'הטיוטה נשמרה בהיסטוריה.')+' מספר '+copy.number;
   return true;
  }
  if(status)status.textContent='ההצעה עדיין במסך. '+notice.textContent;
  return false;
 }
 function refreshTotals(){const e=panel.querySelector('.eq-totals');if(!e)return;const t=totals(q,q.business||data.profile);e.textContent='לפני הנחה: '+money(t.subtotal)+' | לפני מע״מ: '+money(t.net)+(q.vatMode==='exclude'&&(q.business||data.profile).type!=='עוסק פטור'?' | סה״כ לא כולל מע״מ: '+money(t.total):' | מע״מ: '+money(t.vat)+' | לתשלום: '+money(t.total))+(t.profit===null?' | רווח: טרם הושלמו עלויות':' | רווח פנימי: '+money(t.profit))}
 function customerDocument(){
  const p=q.business||data.profile, complete=valid(p);
  const t=totals(q,p), discount=Math.min(100,number(q.discount)), excludeVat=q.vatMode==='exclude'&&p.type!=='עוסק פטור';
  const date=value=>/^\d{4}-\d{2}-\d{2}$/.test(value)?value.split('-').reverse().join('.'):value;
  return {
   title:'הצעת מחיר', reference:serial(q.number)?q.number:'', draft:!complete,
   company:p.name||'פרטי עסק טרם הושלמו', logo:safeLogo(p),
   contact:[['בעל העסק',p.person],['סוג רישיון',p.licenseType],['מספר רישיון',p.license],['מספר עוסק / ח.פ.',p.taxId],['סוג עוסק',p.type],['טלפון',p.phone],['דוא״ל',p.email],['כתובת',p.address]].filter(([,v])=>String(v??'').trim()).map(([k,v])=>k+': '+v).join('\n'),
   dates:'תאריך '+date(q.date)+'  ·  תוקף '+q.validity+' ימים',
   recipient:[q.customer,q.phone&&'טלפון: '+q.phone,q.email&&'דוא״ל: '+q.email,q.address&&'כתובת: '+q.address].filter(v=>String(v??'').trim()).join('\n'),
   project:[q.project,q.description].filter(v=>String(v??'').trim()).join('\n'),
   rows:q.rows.map((r,i)=>[String(i+1),r.name||'פריט ללא תיאור',r.unit,String(r.qty??''),
    hasPrice(r)?money(number(r.price)):'—',hasPrice(r)?money(round(number(r.qty)*number(r.price))):'—']),
   amounts:[
    ...(discount>0?[['לפני הנחה',money(t.subtotal)],['הנחה ('+discount+'%)',money(round(t.subtotal-t.net))]]:[]),
    ...(!excludeVat&&p.type!=='עוסק פטור'?[['לפני מע״מ',money(t.net)],['מע״מ',money(t.vat)]]:[]),
    ...(p.type==='עוסק פטור'?[['מע״מ','אינו נגבה']]:[])
   ],
   total:money(t.total), totalLabel:excludeVat?'סה״כ לא כולל מע״מ':'סה״כ לתשלום',
   conditions:[['תנאי תשלום',q.terms],['אחריות',q.warranty],['הערות',q.notes],['החרגות',q.exclusions]]
    .filter(([,value])=>value?.trim())
  };
 }
 const draftNotice='טיוטה · פרטי ההצעה טרם הושלמו';
 let activeSaveStatus;
 const previewDialog=make('dialog',null,'eq-print-dialog');
 previewDialog.dir='rtl';previewDialog.setAttribute('aria-label','תצוגה מקדימה של הצעת מחיר');
 const previewPaper=make('article',null,'eq-print-paper');
 const previewActions=make('div',null,'eq-print-actions');
 previewActions.append(button('שמירת PDF עם טקסט / הדפסה',()=>window.print(),'button primary'),
  button('סגירה',()=>previewDialog.close()));
 previewDialog.append(previewActions,previewPaper);
 previewDialog.addEventListener('close',()=>document.body.classList.remove('eq-print-open'));
 document.body.append(previewDialog);

 async function preview(){
  if(!await saveQuote(activeSaveStatus))return;
  const model=customerDocument();
  const rows=model.rows.map(row=>'<tr>'+row.map(value=>'<td>'+escape(value)+'</td>').join('')+'</tr>').join('');
  const conditions=model.conditions.map(([title,value])=>'<section><h3>'+escape(title)+'</h3><p>'+escape(value)+'</p></section>').join('');
  const amounts=model.amounts.map(([label,value])=>'<div><dt>'+label+'</dt><dd>'+escape(value)+'</dd></div>').join('');
  previewPaper.innerHTML='<header><div><h1>'+escape(model.company)+'</h1></div>'+
   (model.logo?'<img alt="לוגו העסק" src="'+model.logo+'">':'')+'</header>'+
   '<div class="eq-print-title"><h2>'+model.title+'</h2><bdi>'+escape(model.reference)+'</bdi><p>'+escape(model.dates)+'</p></div>'+
   (model.draft?'<p class="eq-draft-note">'+draftNotice+'</p>':'')+
   '<div class="eq-print-parties">'+(model.contact?'<div><h3>פרטי העסק</h3><p>'+escape(model.contact)+'</p></div>':'')+(model.recipient?'<div><h3>לכבוד</h3><p>'+escape(model.recipient)+'</p></div>':'')+
   (model.project?'<div><h3>פרויקט</h3><p>'+escape(model.project)+'</p></div>':'')+'</div>'+
   '<div class="eq-print-table"><table><thead><tr><th scope="col">מס׳</th><th scope="col">תיאור העבודה או החומר</th><th scope="col">יחידה</th><th scope="col">כמות</th><th scope="col">מחיר ליחידה</th><th scope="col">סה״כ</th></tr></thead><tbody>'+
   (rows||'<tr><td colspan="6">טרם נוספו פריטים</td></tr>')+'</tbody></table></div>'+
   '<dl class="eq-print-totals">'+amounts+'<div class="eq-print-sum"><dt>'+escape(model.totalLabel)+'</dt><dd>'+escape(model.total)+'</dd></div></dl>'+
   (conditions?'<div class="eq-print-conditions">'+conditions+'</div>':'')+'<footer>הצעת מחיר בלבד • אינה חשבונית מס או קבלה</footer>';
  previewDialog.showModal();
  document.body.classList.add('eq-print-open');
 }

 let prepared;
 let exporting=false;
 async function exportPdf(status,saveStatus,share=false){
  if(exporting)return;
  exporting=true;
  status.replaceChildren('שומר מספר הצעה…');
  try{
   if(!await saveQuote(saveStatus)){status.replaceChildren('לא ניתן להפיק PDF לפני שמירת ההצעה.');return;}
   const model=customerDocument(), snapshot=JSON.stringify(model);
   status.replaceChildren('מכין PDF…');
   if(prepared?.snapshot!==snapshot){
    const clean=v=>String(v??'').normalize('NFC').replace(/[^\p{L}\p{N} _.-]/gu,' ').replace(/\s+/g,' ').trim().replace(/[. ]+$/g,'').slice(0,65);
    const name=['הצעת מחיר',clean(q.customer),clean(q.number),model.draft?'טיוטה':''].filter(Boolean).join(' - ');
    const file=new File([await quotationPdf(model)],name+'.pdf',{type:'application/pdf'});
    if(prepared)URL.revokeObjectURL(prepared.url);
    prepared={snapshot,file,url:URL.createObjectURL(file)};
   }
   const {file,url}=prepared;
   track('pdf');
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
   track('errors_pdf');
   status.replaceChildren('יצירת הקובץ נכשלה. ',button('תצוגה מקדימה ושמירה דרך הדפסה',preview));
  }finally{exporting=false}
 }
 function replaceQuote(next,dirty=false){
  if(quoteDirty&&!confirm('להחליף את ההצעה במסך? שינויים שטרם נשמרו יאבדו.'))return;
  q=next;quoteDirty=dirty;openTab('quote');return true;
 }
 function render(tab){
  if(quoteTab()!==tab)return;
  activeTab=tab;
  body.replaceChildren();tabs.replaceChildren();
  for(const [k,l] of [['quote','הצעה בעריכה'],['history','היסטוריה'],['profile','פרטי העסק'],['catalog','מחירון אישי']]){
   const tabButton=button(l,()=>openTab(k),k===tab?'button primary':'button secondary');
   tabButton.setAttribute('aria-pressed',String(k===tab));tabs.append(tabButton);
  }
  if(!loaded){body.append(make('p','נדרש חיבור לאינטרנט לטעינת הנתונים.'),button('נסה שוב',()=>void sync()));return}
  if(tab==='profile'){
   const s=section('פרטי העסק שלך – נשמרים בענן'),g=grid(s),p=data.profile;
   for(const [l,k] of [['שם העסק','name'],['שם בעל המקצוע','person'],['סוג רישיון','licenseType'],['מספר רישיון','license'],['טלפון','phone'],['דוא״ל','email'],['כתובת','address'],['מספר עוסק / ח.פ.','taxId']])field(g,l,p,k);
   const logos=extra(s,'לוגו ומיתוג');
   if(safeLogo(p)){const img=make('img',null,'eq-logo');img.alt='לוגו העסק';img.src=safeLogo(p);logos.append(img,button('הסרת לוגו',()=>{p.logo='';render(tab)}))}
   const upload=make('input');upload.type='file';upload.accept='image/png,image/jpeg,image/webp';upload.setAttribute('aria-label','בחירת לוגו');upload.onchange=()=>addLogo(upload.files[0],p,tab);logos.append(upload);
   field(g,'סוג עוסק',p,'type','text',['','עוסק פטור','עוסק מורשה','חברה']);field(g,'מע״מ באחוזים',p,'vat','number');
   const numbering=section('מספור הצעות מחיר');
   const next=nextQuotationNumber(data);
   const label=make('label','מספר ההצעה הבאה','eq-field'), input=make('input');
   input.type='number';input.min=String(next);input.max=String(MAX_QUOTE_NUMBER);input.step='1';input.value=String(next);input.inputMode='numeric';
   label.append(input);numbering.append(label,make('p','בחר מספר התחלתי. כל הצעה חדשה שנשמרת תקבל את המספר הבא אוטומטית. ניתן להגדיל את המספר, אך לא לחזור אחורה.'));
   const saveProfile=async()=>{
    const raw=input.value.trim(),n=serial(raw);
    if(!n||n<nextQuotationNumber(data)){message('יש לבחור מספר שלם בין '+nextQuotationNumber(data)+' ל־'+MAX_QUOTE_NUMBER+'.');return;}
    if(await save({...data,nextQuoteNumber:n}))render('profile');
   };
   numbering.append(button('שמירת פרטי העסק והמספור',saveProfile,'button primary'));return;
  }
  if(tab==='catalog'){
   const s=section('מחירון אישי'), list=make('div',null,'eq-catalog-list');
   const entries=new Map();
   const search=searchField(s,'חיפוש במחירון האישי',()=>filter());
   const filters=grid(s);const categoryFilter=make('select');categoryFilter.setAttribute('aria-label','סינון לפי קטגוריה');const sort=make('select');sort.setAttribute('aria-label','מיון מחירון');sort.append(new Option('א–ת לפי תיאור','name'),new Option('מחיר: נמוך לגבוה','priceAsc'),new Option('מחיר: גבוה לנמוך','priceDesc'));const cLabel=make('label','קטגוריה','eq-field'),sLabel=make('label','מיון','eq-field');cLabel.append(categoryFilter);sLabel.append(sort);filters.append(cLabel,sLabel);categoryFilter.onchange=()=>filter();sort.onchange=()=>reorder();
   function categories(){const previous=categoryFilter.value;categoryFilter.replaceChildren(new Option('כל הקטגוריות',''),...Array.from(new Set(data.catalog.map(r=>r.category?.trim()).filter(Boolean))).sort(catalogOrder.compare).map(v=>new Option(v,v)));categoryFilter.value=Array.from(categoryFilter.options).some(o=>o.value===previous)?previous:'';}
   const empty=make('p','לא נמצאו פריטים תואמים');empty.hidden=true;
   function filter(){let count=0;for(const [item,row] of entries){row.hidden=!matchesSearch([item.name,item.category].join(' '),search.value)||!!(categoryFilter.value&&item.category?.trim()!==categoryFilter.value);if(!row.hidden)count++;}empty.hidden=count>0||(!search.value.trim()&&!categoryFilter.value);}
   function reorder(){
    const ordered=catalogItems(data.catalog);if(sort.value!=='name')ordered.sort((a,b)=>{const av=a.price===''||a.price==null?null:Number(a.price),bv=b.price===''||b.price==null?null:Number(b.price);if(av===null)return bv===null?0:1;if(bv===null)return -1;return sort.value==='priceAsc'?av-bv:bv-av;});
    for(const item of ordered)if(entries.has(item))list.append(entries.get(item));
   }
   function addItem(item,open=false){
    const row=extra(list,item.name?.trim()||'פריט ללא תיאור');
    row.classList.add('eq-catalog-item');row.open=open;entries.set(item,row);
    const title=row.querySelector('summary'), g=grid(row), name=field(g,'תיאור',item,'name');
    name.addEventListener('input',()=>{title.textContent=name.value.trim()||'פריט ללא תיאור'});
    row.addEventListener('toggle',()=>{
     if(!row.open){categories();reorder();filter();}
    });
    field(g,'קטגוריה (רשות)',item,'category');
    field(g,'יחידה',item,'unit','text',['יחידה','מטר','שעה','יום','קומפלט']);
    field(g,'מחיר מכירה',item,'price','number');field(g,'עלות פנימית',item,'cost','number');
    g.append(button('הסרה',()=>{
     data.catalog.splice(data.catalog.indexOf(item),1);entries.delete(item);row.remove();categories();filter();
    }));
    if(open){name.focus({preventScroll:true});name.scrollIntoView({block:'nearest'})}
   }
   s.append(list,empty);
   catalogItems(data.catalog).forEach(item=>addItem(item));categories();filter();
   s.append(button('+ פריט',()=>{
    const item={name:'',category:categoryFilter.value,unit:'יחידה',price:'',cost:''};
    search.value='';data.catalog.push(item);addItem(item,true);filter();
   }),button('שמירת מחירון',()=>{
    reorder();void save({...data,catalog:catalogItems(data.catalog)});
   },'button primary'));
   const transfer=extra(s,'ייבוא וייצוא מחירון (Excel / CSV)');
   transfer.append(make('p','ייצוא קובץ CSV ל־Excel. הייבוא מוסיף פריטים בלבד ואינו מחליף את המחירון הקיים. כדי לשמור בענן יש ללחוץ על שמירת מחירון.'));
   transfer.append(button('ייצוא CSV',()=>downloadLocal('ElectroPro-catalog.csv',catalogCsv(catalogItems(data.catalog)),'text/csv;charset=utf-8')));
   chooseFile(transfer,'ייבוא CSV','.csv,text/csv',async file=>{
    try{if(file.size>1000000)throw Error('size');const items=importCatalogCsv(await file.text());if(activeTab!=='catalog'||busy)return;const next=mergeCatalog(data.catalog,items),added=next.length-data.catalog.length;if(!added){message('אין פריטים חדשים לייבוא.');return;}if(!confirm('להוסיף '+added+' פריטים למחירון בלי להחליף פריטים קיימים?'))return;data.catalog=next;render('catalog');message('נוספו '+added+' פריטים. לחץ על שמירת מחירון כדי לשמור בענן.');}catch{message('קובץ CSV לא תקין. השתמש בתבנית שיוצאת מהמחירון ובאותן כותרות.');}
   });return;
  }
  if(tab==='history'){
   const s=section('הצעות שמורות');if(!data.quotes.length)s.append(make('p','אין הצעות שמורות'));
   const search=make('input');search.type='search';search.placeholder='חיפוש לפי לקוח, פרויקט או מספר הצעה';search.setAttribute('aria-label',search.placeholder);s.append(search);
   const results=make('div');s.append(results);
   function filter(){
    results.replaceChildren();
    const term=search.value.trim().toLowerCase();
    const found=data.quotes.filter(r=>[r.customer,r.project,r.number,r.legacyNumber].some(value=>String(value??'').toLowerCase().includes(term)));
    if(!found.length&&term)results.append(make('p','לא נמצאו הצעות תואמות'));
    for(const r of found){
     const item=make('article',null,'eq-history-item'), summary=make('div');
     summary.append(make('strong',r.customer||r.project||'טיוטה'),make('small',[serial(r.number)?r.number:'מספור ישן',r.status,money(totals(r,r.business||data.profile).total)].filter(Boolean).join(' · ')));
     const controls=make('div',null,'eq-controls');
     controls.append(button('פתיחה',()=>replaceQuote(structuredClone(r))),button('שכפול',()=>{
      const copy={...structuredClone(r),id:crypto.randomUUID(),number:'',date:today(),status:'טיוטה'};
      delete copy.business;delete copy.legacyNumber;
      replaceQuote(copy,true);
     }));
     controls.append(button('מחיקה',async()=>{
      if(busy||!confirm('למחוק את הצעה '+(r.number||'ללא מספר')+'? ניתן לשחזר אותה מסל המחזור.'))return;
      if(q.id===r.id&&quoteDirty&&!confirm('ההצעה פתוחה עם שינויים שלא נשמרו. למחוק את הגרסה השמורה ולוותר על השינויים?'))return;
      const next=archiveQuotation(data,r.id);
      if(await save(next)){if(q.id===r.id){q=fresh();quoteDirty=false;}if(quoteTab()==='history')render('history');}
     },'button danger'));
     item.append(summary,controls);results.append(item);
    }
   }
   search.oninput=filter;filter();
   const trash=extra(s,'סל מחזור ('+data.deletedQuotes.length+')');
   if(!data.deletedQuotes.length)trash.append(make('p','אין הצעות שנמחקו'));
   for(const record of data.deletedQuotes){const r=record.quote,item=make('article',null,'eq-history-item');item.append(make('strong',(r.number||'ללא מספר')+' · '+(r.customer||r.project||'טיוטה')),button('שחזור',async()=>{if(busy)return;const next=restoreQuotation(data,r.id);if(await save(next)&&quoteTab()==='history')render('history');}));trash.append(item);}
   return;
  }
  const a=section('פרטי הצעה');a.append(button('+ הצעה חדשה',()=>replaceQuote(fresh())));
  const g=grid(a);
  field(g,'שם לקוח',q,'customer');
  field(g,'שם פרויקט',q,'project');
  field(a,'תיאור העבודה',q,'description','textarea');
  const options=grid(extra(a,'פרטי קשר, תאריך וסטטוס'));
  for(const [label,key,type] of [['טלפון','phone','tel'],['דוא״ל','email','email'],['כתובת ביצוע','address'],['תאריך','date','date'],['תוקף בימים','validity','number']]){
   field(options,label,q,key,type);
  }
  const ref=make('bdi',serial(q.number)?'מספר הצעה: '+q.number:'המספר יוקצה בשמירה');ref.dataset.quoteNumber='1';options.append(ref);
  field(options,'סטטוס',q,'status','text',['טיוטה','נשלחה','אושרה','נדחתה']);
  const s=section('עבודות וחומרים'), list=make('div',null,'eq-items');
  const rows=new Map(), tools=make('div',null,'eq-row-tools');
  const search=searchField(s,'חיפוש פריט בהצעה',()=>filterRows());
  const empty=make('p','לא נמצאו פריטים תואמים');empty.hidden=true;
  function filterRows(){let count=0;for(const [item,row] of rows){row.hidden=!matchesSearch(item.name,search.value);if(!row.hidden)count++;}empty.hidden=count>0||!search.value.trim();}
  tools.append(button('צמצום הכל',()=>{for(const row of rows.values())row.open=false}),button('פתיחת הכל',()=>{for(const row of rows.values())if(!row.hidden)row.open=true}));
  s.append(tools,list,empty);
  function addRow(r,focus=false){
   const row=extra(list,r.name?.trim()||'פריט ללא תיאור');row.classList.add('eq-quote-row');row.open=focus;rows.set(r,row);
   const summary=row.querySelector('summary'), g=grid(row);g.classList.add('eq-item');
   const name=field(g,'תיאור פריט',r,'name');
   name.addEventListener('input',()=>{summary.textContent=name.value.trim()||'פריט ללא תיאור'});
   row.addEventListener('toggle',()=>{if(!row.open)filterRows()});
   field(g,'יחידה',r,'unit','text',['יחידה','מטר','שעה','יום','קומפלט']);
   field(g,'כמות',r,'qty','number');field(g,'מחיר ליחידה ₪',r,'price','number');
   field(extra(g,'עלות פנימית'),'עלות ליחידה ₪',r,'cost','number');
   const remove=button('הסרת פריט',()=>{
    q.rows.splice(q.rows.indexOf(r),1);rows.delete(r);row.remove();quoteDirty=true;filterRows();refreshTotals();
   });
   g.append(remove);
   if(focus){
    name.focus({preventScroll:true});
    name.scrollIntoView({block:'nearest',inline:'nearest'});
   }
  }
  q.rows.forEach(r=>addRow(r));
  function insertRow(r){search.value='';q.rows.push(r);quoteDirty=true;addRow(r,true);filterRows();refreshTotals()}
  s.append(button('+ פריט',()=>insertRow({name:'',unit:'יחידה',qty:1,price:'',cost:''})));
  if(data.catalog.length){
   const c=make('select');c.setAttribute('aria-label','הוספה מהמחירון האישי');c.append(new Option('בחר מהמחירון',''));
   const pickerSearch=searchField(s,'חיפוש להוספה מהמחירון',()=>fillPicker());
   function fillPicker(){c.replaceChildren(new Option('בחר מהמחירון',''));const found=catalogItems(data.catalog.filter(r=>r.name?.trim()&&matchesSearch(r.name,pickerSearch.value)));for(const r of found)c.append(new Option(r.name,String(data.catalog.indexOf(r))));if(!found.length)c.options[0].textContent='לא נמצאו פריטים';}
   fillPicker();
   c.onchange=()=>{if(c.value!==''){const item=data.catalog[Number(c.value)];c.value='';insertRow({...item,qty:1})}};
   s.append(c);
  }
  const f=section('סיכום ותנאים'),fg=grid(f);q.vatMode=q.vatMode==='exclude'?'exclude':'include';const vatSelect=make('select');const vatLabel=make('label','הצגת מע״מ בהצעה וב־PDF','eq-field');vatSelect.append(new Option('כולל מע״מ (ברירת מחדל)','include'),new Option('לא כולל מע״מ','exclude'));vatSelect.value=q.vatMode;vatSelect.disabled=(q.business||data.profile).type==='עוסק פטור';vatSelect.onchange=()=>{q.vatMode=vatSelect.value;quoteDirty=true;refreshTotals()};vatLabel.append(vatSelect);fg.append(vatLabel);if(vatSelect.disabled)fg.append(make('p','עוסק פטור אינו גובה מע״מ.'));field(fg,'הנחה באחוזים',q,'discount','number');field(extra(fg,'הוצאות נוספות'),'הוצאות פנימיות ₪',q,'expenses','number');const terms=extra(f,'תנאים והערות');for(const [label,key] of [['תנאי תשלום','terms'],['אחריות','warranty'],['הערות','notes'],['החרגות','exclusions']])field(terms,label,q,key,'textarea');f.append(make('p','', 'eq-totals'));refreshTotals();
  const documentStatus=make('div',null,'eq-document-status');
  documentStatus.setAttribute('role','status');
  const saveStatus=make('p',null,'eq-document-status');saveStatus.setAttribute('role','status');activeSaveStatus=saveStatus;
  const controls=make('div',null,'eq-controls');
  controls.append(button('שמירת הצעת מחיר',()=>saveQuote(saveStatus),'button primary'),button('PDF עם טקסט / תצוגה מקדימה',preview),
   button('הורדת PDF',()=>exportPdf(documentStatus,saveStatus)),button('שיתוף PDF',()=>exportPdf(documentStatus,saveStatus,true)));
  f.append(controls,saveStatus,documentStatus);
  const recovery=extra(f,'גיבוי ושחזור טיוטה');recovery.append(make('p','קובץ גיבוי כולל פרטי הצעה ועלויות פנימיות. שמור אותו במקום פרטי. שחזור יוצר טיוטה חדשה ללא מספר הצעה ומשתמש בפרטי העסק הנוכחיים; אינו משנה הצעות שכבר נשמרו.'));
  recovery.append(button('הורדת גיבוי טיוטה',()=>{if(!hasQuoteContent()){message('אין נתוני הצעה לגיבוי.');return;}downloadLocal('ElectroPro-quote-draft.json',JSON.stringify({schema:'electropro-quote-draft-v1',quote:q},null,2),'application/json');}));
  chooseFile(recovery,'שחזור כטיוטה חדשה','.json,application/json',async file=>{try{if(file.size>5000000)throw Error('size');const next=restoreDraft(await file.text());if(activeTab!=='quote'||busy)return;if(replaceQuote(next,true))message('הטיוטה שוחזרה כהצעה חדשה. המספר יוקצה בשמירה.');}catch{message('קובץ גיבוי טיוטה לא תקין.');}});
 }
 function openTab(tab){const route=tabRoutes[tab];if(quoteTab()===tab)render(tab);else if(route)goRoute(route);}
 back.onclick=()=>goRoute('business');
 addEventListener('beforeunload',event=>{if(quoteDirty||busy){event.preventDefault();event.returnValue='';}});
 async function load(){
  message('טוען נתונים…');
  try{
   const row=await access.quotationData();
   data={...blank(),...(row?.data||{})};
   data.profile={...blank().profile,...data.profile};
   data.deletedQuotes=Array.isArray(data.deletedQuotes)?data.deletedQuotes.filter(x=>x?.quote?.id):[];
   revision=row?.updated_at??null;loaded=true;message('');
  }catch{if(navigator.onLine)track('errors_sync');message('לא ניתן לטעון נתונים. התחבר לאינטרנט ונסה שוב.')}
 }
 async function sync(){
  const tab=quoteTab();panel.hidden=!tab;if(!tab)return;
  if(!loaded){if(!loading)loading=load().finally(()=>{loading=null});await loading;}
  if(quoteTab()===tab){render(tab);back.focus({preventScroll:true});}
 }
 entry.onclick=()=>{const tab=entry.dataset.openTab||'quote';delete entry.dataset.openTab;openTab(tab);};
 addEventListener('hashchange',()=>void sync());void sync();
}
