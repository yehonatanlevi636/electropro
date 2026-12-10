import {metrics,localMonthDay} from './usage-client.mjs';
const labels={opens:'פתיחות',offline_opens:'פתיחות Offline',voltage:'מפל מתח',section:'שטח חתך',breaker:'מבטח',quotes:'הצעות חדשות',pdf:'בקשות PDF / הדפסה',reference:'כניסות לטבלאות',errors_runtime:'תקלת ממשק',errors_sync:'תקלת סנכרון הצעה',errors_pdf:'תקלת PDF'};
const n=v=>Number.isFinite(Number(v))?Number(v):0;
const format=v=>n(v).toLocaleString('he-IL');
const make=(tag,txt)=>{const e=document.createElement(tag);if(txt!==undefined)e.textContent=txt;return e;};
const csvCell=v=>{let s=String(v??'');if(/^[\s\uFEFF]*[=+\-@]/.test(s)||/^[\t\r\n]/.test(s))s="'"+s;return '"'+s.replaceAll('"','""')+'"';};
export const usageCsv=rows=>'\uFEFF'+[['month','user_id','email','first_name','last_name','active','created_at','last_sign_in_at','last_activity_at','last_synced_at','days_active',...metrics],...rows.map(r=>[r.month,r.user_id,r.email,r.first_name,r.last_name,r.active,r.created_at,r.last_sign_in_at,r.last_activity_at,r.last_synced_at,r.days_active,...metrics.map(k=>n(r[k]))])].map(row=>row.map(csvCell).join(',')).join('\r\n');
export const storageCsv=rows=>'\uFEFF'+[['month','bytes','measured_at','limit_bytes'],...rows.map(r=>[r.month,r.bytes,r.measured_at,500000000])].map(row=>row.map(csvCell).join(',')).join('\r\n');
export function summarize(rows){const result={active:0,days:0};for(const key of metrics)result[key]=0;for(const r of rows){if(n(r.days_active)>0)result.active++;result.days+=n(r.days_active);for(const k of metrics)result[k]+=n(r[k]);}return result;}
const previous=m=>{const d=new Date(m+'-01T00:00:00Z');d.setUTCMonth(d.getUTCMonth()-1);return d.toISOString().slice(0,7)};
const download=(name,csv)=>{const url=URL.createObjectURL(new Blob([csv],{type:'text/csv;charset=utf-8'}));const a=make('a');a.href=url;a.download=name;document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),1000);};
export function mountUsageReport({access,root,isAdmin,dialog,getMembers=()=>[]}){
 let generation=0,last=null,rows=[],storage=[];
 const month=make('input');month.type='month';month.value=localMonthDay().month;month.max=month.value;month.min='2000-01';month.setAttribute('aria-label','חודש סטטיסטיקה');
 const refresh=make('button','רענון סטטיסטיקה');refresh.type='button';refresh.className='button secondary';
 const exportUsage=make('button','ייצוא שימוש לאקסל (CSV)');exportUsage.type='button';exportUsage.className='button secondary';exportUsage.disabled=true;
 const exportStorage=make('button','ייצוא היסטוריית נפח (CSV)');exportStorage.type='button';exportStorage.className='button secondary';exportStorage.disabled=true;
 const status=make('p');status.setAttribute('role','status');const content=make('div');
 const title=make('h3','סטטיסטיקות שימוש ואחסון');const tools=make('div');tools.className='ep-analytics-controls';tools.append(month,refresh,exportUsage,exportStorage);
 root.append(title,tools,status,content);
 function clear(){generation++;refresh.disabled=false;last=null;rows=[];storage=[];content.replaceChildren();status.textContent='';exportUsage.disabled=true;exportStorage.disabled=true;}
 function gridTable(headers,values){const wrap=make('div');wrap.className='ep-analytics-scroll';const table=make('table'),head=make('thead'),tr=make('tr'),body=make('tbody');headers.forEach(t=>tr.append(make('th',t)));head.append(tr);for(const r of values){const line=make('tr');for(const v of r)line.append(make('td',String(v??'')));body.append(line);}table.append(head,body);wrap.append(table);return wrap;}
 function render(data){
   content.replaceChildren();const stats=summarize(rows),prev=summarize(data.previous||[]);
   const cards=make('div');cards.className='ep-analytics-cards';
   const cardsData=[['משתמשים פעילים',stats.active,prev.active],['פתיחות',stats.opens,prev.opens],['ימי שימוש מצטברים',stats.days,prev.days],['חישובים',stats.voltage+stats.section+stats.breaker,prev.voltage+prev.section+prev.breaker],['הצעות חדשות',stats.quotes,prev.quotes],['בקשות PDF / הדפסה',stats.pdf,prev.pdf],['פתיחות ללא אינטרנט',stats.offline_opens,prev.offline_opens],['נרשמו בחודש',data.new_users||0,null],['לא פעילים 30 יום',data.inactive_users||0,null]];
   for(const [name,value,old] of cardsData){const box=make('div');box.className='ep-analytics-card';box.append(make('small',name),make('strong',format(value)));if(old!==null)box.append(make('small','חודש קודם: '+format(old)));cards.append(box);}content.append(cards);
   content.append(make('h4','דירוג שימוש במודולים'));
   for(const key of ['voltage','section','breaker','quotes','pdf','reference'].sort((a,b)=>stats[b]-stats[a])){
     const line=make('div');line.className='ep-analytics-meter';const bar=make('progress');bar.max=Math.max(1,stats.voltage,stats.section,stats.breaker,stats.quotes,stats.pdf,stats.reference);bar.value=stats[key];line.append(make('span',labels[key]+' · '+format(stats[key])),bar);content.append(line);
   }
   content.append(make('h4','תקלות (סוג בלבד)'),gridTable(['סוג','כמות'],['errors_runtime','errors_sync','errors_pdf'].map(k=>[labels[k],format(stats[k])])));
   const limit=500000000,used=n(data.storage?.bytes),ratio=used/limit;
   if(data.storage){
     const card=make('section');card.className='ep-analytics-card';
     const bar=make('progress');bar.max=limit;bar.value=Math.min(limit,used);bar.dataset.level=ratio>=.95?'red':ratio>=.85?'orange':ratio>=.7?'yellow':'green';
     card.append(make('h4','נפח מסד הנתונים · Free'),make('strong',(used/1e6).toFixed(2)+' / 500 MB'),bar,make('p','פנוי משוער: '+(Math.max(0,limit-used)/1e6).toFixed(2)+' MB · '+(ratio*100).toFixed(1)+'%'),make('small','נמדד: '+new Date(data.storage.measured_at).toLocaleString('he-IL',{timeZone:'Asia/Jerusalem'})));
     const sorted=storage.slice().sort((a,b)=>a.month.localeCompare(b.month));
     if(sorted.length>=2){const a=sorted[0],b=sorted.at(-1);const elapsed=(Date.parse(b.measured_at)-Date.parse(a.measured_at))/86400000;const growth=(n(b.bytes)-n(a.bytes))/elapsed;if(elapsed>=20&&growth>0)card.append(make('p','תחזית בקצב ההיסטורי בלבד: כ־'+Math.ceil(Math.max(0,limit-used)/growth/30.44)+' חודשים עד 500MB.'));else card.append(make('p','אין די נתונים לתחזית אמינה.'));}
     else card.append(make('p','אין די מדידות חודשיות לתחזית.'));
     content.append(card);
     if(data.storage.tables?.length)content.append(gridTable(['טבלה','MB'],data.storage.tables.map(r=>[r.name,(n(r.bytes)/1e6).toFixed(3)])));
   }
   content.append(make('h4','פירוט לפי משתמש'),gridTable(['שם','מייל','ימי פעילות',...metrics.map(k=>labels[k])],rows.map(r=>[[r.first_name,r.last_name].filter(Boolean).join(' '),r.email,format(r.days_active),...metrics.map(k=>format(r[k]))])));
 }
 async function load(){
   const g=++generation;last=null;rows=[];storage=[];content.replaceChildren();exportUsage.disabled=true;exportStorage.disabled=true;
   if(!isAdmin()||!dialog.open)return;
   if(!navigator.onLine){status.textContent='נדרש אינטרנט לצפייה בסטטיסטיקות.';return;}
   if(!/^\d{4}-\d{2}$/.test(month.value)){status.textContent='בחר חודש תקין.';return;}
   refresh.disabled=true;status.textContent='טוען סטטיסטיקות…';
   try{
     const data=await access.admin('usage-report',{month:month.value,previous:previous(month.value)});
     if(g!==generation||!isAdmin()||!dialog.open)return;
     if(!Array.isArray(data.rows)||!Array.isArray(data.storage_history))throw Error('invalid');
     last=data;const members=new Map(getMembers().map(m=>[m.id,m]));rows=data.rows.map(r=>({...r,last_sign_in_at:members.get(r.user_id)?.last_sign_in_at??null}));storage=data.storage_history;render(data);exportUsage.disabled=!rows.length;exportStorage.disabled=!storage.length;
     status.textContent='נתונים מדווחים בלבד; מכשירים לא מסונכרנים עשויים לעדכן את הספירה מאוחר יותר. ספירת חישובים היא לפי קבוצות שינוי קלט שהושלמו; PDF כולל בקשות הדפסה. לא נאספים תוכן חישובים או הצעות מחיר.';
   }catch{if(g===generation)status.textContent='לא ניתן לטעון נתוני שימוש. בדוק חיבור והרשאה.';}finally{if(g===generation)refresh.disabled=false;}
 }
 refresh.onclick=()=>void load();month.onchange=()=>void load();
 exportUsage.onclick=()=>{if(isAdmin()&&dialog.open&&navigator.onLine&&last)download('ElectroPro-usage-'+month.value+'.csv',usageCsv(rows));};
 exportStorage.onclick=()=>{if(isAdmin()&&dialog.open&&navigator.onLine&&last)download('ElectroPro-storage.csv',storageCsv(storage));};
 dialog.addEventListener('close',clear);
 return {load,clear};
}
