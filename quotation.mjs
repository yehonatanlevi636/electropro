// Quotation workspace; only mounted after authenticated calculator startup.
const money=n=>Number(n).toLocaleString('he-IL',{style:'currency',currency:'ILS'});
const number=v=>Math.max(0,Number(v)||0);
const round=n=>Math.round((n+Number.EPSILON)*100)/100;
export function totals(q,p){
 const rows=q.rows||[], subtotal=round(rows.reduce((a,r)=>a+round(number(r.qty)*number(r.price)),0));
 const net=round(subtotal*(1-Math.min(100,number(q.discount))/100));
 const vat=round(net*(p.type==='עוסק פטור'?0:number(p.vat)/100));
 const complete=rows.length>0&&rows.every(r=>r.cost!==''&&r.cost!=null);
 const profit=complete?round(net-rows.reduce((a,r)=>a+number(r.qty)*number(r.cost),0)-number(q.expenses)):null;
 return {subtotal,net,vat,total:round(net+vat),profit};
}
const today=()=>new Date().toISOString().slice(0,10);
const fresh=()=>({id:crypto.randomUUID(),number:'',date:today(),customer:'',phone:'',email:'',address:'',project:'',description:'',validity:'30',discount:0,expenses:0,terms:'',warranty:'',status:'טיוטה',rows:[]});
const blank=()=>({profile:{name:'',person:'',licenseType:'',license:'',phone:'',email:'',address:'',taxId:'',type:'',vat:18},quotes:[],catalog:[]});
const make=(tag,txt,cls)=>{const e=document.createElement(tag);if(txt!=null)e.textContent=txt;if(cls)e.className=cls;return e};
const escape=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
export function mountQuotes(access){
 const nav=document.getElementById('nav'), main=document.getElementById('main');
 if(!nav||!main||document.getElementById('ep-quote-entry'))return;
 const entry=make('button','▤  הצעות מחיר','button secondary');entry.id='ep-quote-entry';entry.type='button';nav.after(entry);
 const panel=make('section',null,'eq-panel');panel.hidden=true;main.before(panel);
 let data=blank(),q=fresh(),loaded=false,busy=false,dirty=false;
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
 function grid(parent){const g=make('div',null,'eq-grid');parent.append(g);return g}
 function message(t){notice.textContent=t}
 async function save(){
  if(!loaded||busy)return false;
  busy=true;message('שומר בענן…');
  try{await access.quotationData(data);dirty=false;message('נשמר בחשבון שלך');return true}
  catch{message('השמירה לא הצליחה. הנתונים עדיין במסך; נסה שוב עם חיבור לאינטרנט.');return false}
  finally{busy=false}
 }
 async function saveQuote(){
  if(!q.customer.trim()||!q.rows.length||!data.profile.name.trim()||!data.profile.type){message('יש למלא שם עסק, סוג עוסק, שם לקוח ולפחות פריט אחד.');return}
  if(q.rows.some(r=>!r.name.trim()||number(r.qty)<=0||r.price==='')){message('יש להשלים תיאור, כמות ומחיר בכל פריט.');return}
  if(!q.number)q.number='EP-'+new Date().getFullYear()+'-'+q.id.slice(0,8).toUpperCase();
  const copy=JSON.parse(JSON.stringify(q));copy.business=JSON.parse(JSON.stringify(q.business||data.profile));
  const i=data.quotes.findIndex(v=>v.id===q.id);if(i<0)data.quotes.unshift(copy);else data.quotes[i]=copy;
  if(await save()){q=JSON.parse(JSON.stringify(copy));render('quote')}
 }
 function refreshTotals(){const e=panel.querySelector('.eq-totals');if(!e)return;const t=totals(q,q.business||data.profile);e.textContent='לפני הנחה: '+money(t.subtotal)+' | לפני מע״מ: '+money(t.net)+' | מע״מ: '+money(t.vat)+' | לתשלום: '+money(t.total)+(t.profit===null?' | רווח: טרם הושלמו עלויות':' | רווח פנימי: '+money(t.profit))}
 function preview(){
  const p=q.business||data.profile;
  if(!p.name.trim()||!p.type||!q.customer.trim()||!q.rows.length||q.rows.some(r=>!r.name.trim()||number(r.qty)<=0||r.price==='')){message('יש להשלים את פרטי העסק, הלקוח והפריטים לפני הפקת מסמך.');return}
  const t=totals(q,p), win=window.open('','_blank');
  if(!win){message('יש לאפשר פתיחת חלון לצורך הדפסה.');return}
  const rows=q.rows.map((r,i)=>'<tr><td>'+ (i+1)+'</td><td>'+escape(r.name)+'</td><td>'+escape(r.unit)+'</td><td>'+escape(r.qty)+'</td><td>'+money(number(r.price))+'</td><td>'+money(round(number(r.qty)*number(r.price)))+'</td></tr>').join('');
  win.document.write('<!doctype html><html lang="he" dir="rtl"><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>הצעת מחיר</title><style>body{font:14px Arial;color:#183344;max-width:760px;margin:24px auto;padding:20px}header{background:#132c41;color:white;padding:24px;border-radius:8px}h1{margin:8px 0}table{border-collapse:collapse;width:100%;margin:20px 0}th,td{padding:10px;text-align:right;border-bottom:1px solid #ddd}th{background:#e0f0f2}tr{break-inside:avoid}.sum{font-size:22px;background:#132c41;color:white;padding:16px}p{white-space:pre-wrap}button{padding:12px;margin:8px}@page{size:A4;margin:12mm}@media print{button{display:none}body{margin:0;padding:0;max-width:none}header,.sum{-webkit-print-color-adjust:exact;print-color-adjust:exact}}</style><body><button onclick="print()">הדפסה / שמירה כ-PDF</button><header><h1>'+escape(p.name)+'</h1><p>'+escape([p.person,p.licenseType,p.license&&'רישיון '+p.license,p.phone,p.email,p.address,p.taxId&&'עוסק '+p.taxId].filter(Boolean).join(' | '))+'</p></header><h1>הצעת מחיר '+escape(q.number||'טיוטה')+'</h1><p>תאריך: '+escape(q.date)+' | תוקף: '+escape(q.validity)+' ימים</p><p>לכבוד: '+escape(q.customer)+'\n'+escape([q.phone,q.email,q.address].filter(Boolean).join(' | '))+'</p><h2>'+escape(q.project)+'</h2><p>'+escape(q.description)+'</p><table><thead><tr><th>מס׳</th><th>תיאור</th><th>יחידה</th><th>כמות</th><th>מחיר</th><th>סה״כ</th></tr></thead><tbody>'+rows+'</tbody></table><p>לפני הנחה: '+money(t.subtotal)+'\nהנחה: '+money(t.subtotal-t.net)+'\nלפני מע״מ: '+money(t.net)+'\n'+(p.type==='עוסק פטור'?'מע״מ לא נגבה':'מע״מ: '+money(t.vat))+'</p><div class="sum">סה״כ לתשלום '+money(t.total)+'</div><h3>תנאי תשלום</h3><p>'+escape(q.terms)+'</p><h3>אחריות והחרגות</h3><p>'+escape(q.warranty)+'</p><p>חתימת בעל המקצוע: _____________   אישור הלקוח: _____________</p><small>הצעת מחיר בלבד • אינה חשבונית מס או קבלה</small></body></html>');win.document.close();
 }
 function render(tab){
  body.replaceChildren();tabs.replaceChildren();
  for(const [k,l] of [['quote','הצעה חדשה / עריכה'],['history','היסטוריה'],['profile','פרטי העסק'],['catalog','מחירון אישי']])tabs.append(button(l,()=>render(k),k===tab?'button primary':'button secondary'));
  if(!loaded){body.append(make('p','נדרש חיבור לאינטרנט לטעינת הנתונים.'));return}
  if(tab==='profile'){
   const s=section('פרטי העסק שלך – נשמרים בענן'),g=grid(s),p=data.profile;
   for(const [l,k] of [['שם העסק','name'],['שם בעל המקצוע','person'],['סוג רישיון','licenseType'],['מספר רישיון','license'],['טלפון','phone'],['דוא״ל','email'],['כתובת','address'],['מספר עוסק / ח.פ.','taxId']])field(g,l,p,k);
   field(g,'סוג עוסק',p,'type','text',['','עוסק פטור','עוסק מורשה','חברה']);field(g,'מע״מ באחוזים',p,'vat','number');s.append(button('שמירת פרטי העסק',save,'button primary'));return;
  }
  if(tab==='catalog'){
   const s=section('מחירון אישי');
   data.catalog.forEach((r,i)=>{const g=grid(s);field(g,'תיאור',r,'name');field(g,'יחידה',r,'unit','text',['יחידה','מטר','שעה','יום','קומפלט']);field(g,'מחיר מכירה',r,'price','number');field(g,'עלות פנימית',r,'cost','number');g.append(button('הסרה',()=>{data.catalog.splice(i,1);dirty=true;render(tab)}))});
   s.append(button('+ פריט',()=>{data.catalog.push({name:'',unit:'יחידה',price:0,cost:''});dirty=true;render(tab)}),button('שמירת מחירון',save,'button primary'));return;
  }
  if(tab==='history'){
   const s=section('הצעות שמורות');if(!data.quotes.length)s.append(make('p','אין הצעות שמורות'));
   data.quotes.forEach(r=>{const g=grid(s);g.append(make('p',r.number+' | '+r.customer+' | '+r.status+' | '+money(totals(r,r.business||data.profile).total)),button('פתיחה',()=>{q=JSON.parse(JSON.stringify(r));render('quote')}),button('שכפול',()=>{q={...JSON.parse(JSON.stringify(r)),id:crypto.randomUUID(),number:'',date:today(),status:'טיוטה'};delete q.business;dirty=true;render('quote')}))});return;
  }
  const a=section('פרטי הצעה');a.append(button('+ הצעה חדשה',()=>{if(dirty&&!confirm('לפתוח הצעה חדשה? שינויים שלא נשמרו עלולים להימחק.'))return;q=fresh();render('quote')}));
  const g=grid(a);for(const [l,k,ty] of [['שם לקוח','customer'],['טלפון','phone'],['דוא״ל','email'],['כתובת ביצוע','address'],['שם פרויקט','project'],['מספר הצעה','number'],['תאריך','date','date'],['תוקף בימים','validity','number']])field(g,l,q,k,ty);
  field(g,'סטטוס',q,'status','text',['טיוטה','נשלחה','אושרה','נדחתה']);field(a,'תיאור העבודה',q,'description','textarea');
  const s=section('עבודות וחומרים');
  q.rows.forEach((r,i)=>{const g=grid(s);field(g,'תיאור פריט',r,'name');field(g,'יחידה',r,'unit','text',['יחידה','מטר','שעה','יום','קומפלט']);field(g,'כמות',r,'qty','number');field(g,'מחיר ליחידה ₪',r,'price','number');field(g,'עלות פנימית ₪',r,'cost','number');g.append(button('הסרת פריט',()=>{q.rows.splice(i,1);dirty=true;render('quote')}))});
  s.append(button('+ פריט',()=>{q.rows.push({name:'',unit:'יחידה',qty:1,price:'',cost:''});dirty=true;render('quote')}));
  if(data.catalog.length){const c=make('select');c.append(new Option('בחר מהמחירון',''));data.catalog.forEach((r,i)=>c.append(new Option(r.name,String(i))));c.onchange=()=>{if(c.value==='')return;q.rows.push({...data.catalog[Number(c.value)],qty:1});dirty=true;render('quote')};s.append(c)}
  const f=section('סיכום ותנאים'),fg=grid(f);field(fg,'הנחה באחוזים',q,'discount','number');field(fg,'הוצאות פנימיות נוספות',q,'expenses','number');field(f,'תנאי תשלום',q,'terms','textarea');field(f,'אחריות והחרגות',q,'warranty','textarea');f.append(make('p','', 'eq-totals'));refreshTotals();
  f.append(button('שמירת הצעת מחיר',saveQuote,'button primary'),button('תצוגה / הדפסה / PDF',preview));
 }
 function close(){panel.hidden=true;main.hidden=false}
 back.onclick=close;nav.addEventListener('click',close);
 entry.onclick=async()=>{main.hidden=true;panel.hidden=false;if(!loaded){message('טוען נתונים…');try{const row=await access.quotationData();data={...blank(),...(row?.data||{})};data.profile={...blank().profile,...data.profile};loaded=true;message('נתונים אישיים נטענו')}catch{message('לא ניתן לטעון נתונים. התחבר לאינטרנט ונסה שוב.')}}render('quote')};
}
