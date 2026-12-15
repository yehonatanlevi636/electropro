// ElectroPro 2.4.24: presentation only; keep the protected engine and its live controls.
// Resolve the native circuit table using labels, status markup and its dedicated list anchor.
export function resolveVoltageColumns(headers,{anchored=false,statusIndex=-1,actionIndex=-1}={}){
 const h=headers.map(t=>String(t??'').replace(/[\u200e\u200f\u202a-\u202e\u2066-\u2069]/g,'').replace(/\s+/g,' ').trim());
 const name=h.findIndex(t=>/^(?:שם\s+(?:ה)?)?מעגל(?:ים)?$/.test(t));
 const local=h.findIndex(t=>/מפל|נפילת\s*מתח/.test(t)&&!/מצטבר|כולל|קודם/.test(t));
 const state=h.findIndex(t=>/סטטוס|תקינות|מצב|בדיק(?:ה|ות)/.test(t)&&!/חתך/.test(t));
 const action=h.findIndex(t=>/פעול|עריכ|ניהול/.test(t));
 let idx=[name,local,state<0?statusIndex:state,action<0?actionIndex:action];
 // The native list historically has [name, current, section, local, accumulated, status, action].
 // Use the verified structural layout only inside the dedicated circuit list.
 if(anchored&&h.length===7&&name===0&&/זרם/.test(h[1])&&/חתך/.test(h[2])){
  idx=[0,local<0?3:local,idx[2]<0?5:idx[2],idx[3]<0?6:idx[3]];
 }
 return idx.every(i=>i>=0&&i<h.length)&&new Set(idx).size===4?idx:null;
}
export function mountCompactVoltage(){
 const main=document.getElementById('main');if(!main)return;
 const el=(tag,cls,text)=>{const n=document.createElement(tag);if(cls)n.className=cls;if(text!=null)n.textContent=text;return n};
 const normalize=t=>String(t??'').replace(/\s+/g,' ').trim();
 const key='ep-voltage-page-size:'+String(globalThis.electroProWorkspace?.id??'device');
 let size=5;try{const n=Number(localStorage.getItem(key));if([5,10,20].includes(n))size=n}catch{}
 let page=0,filter='all',table=null,rows=[],columns=[],ui=null,project=null,scheduled=false;
 function status(row){
  const cell=row.cells[columns[2]],mark=cell?.querySelector('.status');
  if(mark?.classList.contains('fail'))return 'fail';
  if(mark?.classList.contains('pending'))return 'pending';
  if(mark?.classList.contains('pass'))return 'pass';
  const t=normalize(cell?.textContent);
  if(/^(?:✓\s*)?(?:תקין|תקינה|עבר|עברו|כל הבדיקות תקינות|תקין בכל הבדיקות|עומד בבדיקות שבוצעו|עומד בבדיקות)$/.test(t))return 'pass';
  if(/חריגה|נכשל|לא תקין|לא עומד|כשל/.test(t))return 'fail';
  if(mark&&/^(?:✓\s*)?(?:תקין|תקינה|עבר|עובר|עברו|בוצע בהצלחה|כל הבדיקות תקינות|תקין בכל הבדיקות)$/.test(t))return 'pass';
  return 'pending';
 }
 function button(t,cls,action){const b=el('button',cls,t);b.type='button';b.addEventListener('click',action);return b}
 function paint(){
  if(!ui||!table?.isConnected)return;
  const eligible=rows.filter(r=>filter==='all'||status(r)===filter);
  const total=eligible.length,pages=Math.max(1,Math.ceil(total/size));page=Math.max(0,Math.min(page,pages-1));
  const visible=new Set(eligible.slice(page*size,(page+1)*size));
  for(const r of rows){r.classList.toggle('ep-v-hidden',!visible.has(r));r.dataset.epStatus=status(r);if(!visible.has(r))for(const d of r.querySelectorAll('.ep-v-actions[open]'))d.open=false;}
  for(const [type,b] of Object.entries(ui.metrics)){
   const count=type==='all'?rows.length:rows.filter(r=>status(r)===type).length;
   b.firstElementChild.textContent=String(count);
   b.classList.toggle('selected',filter===type);b.setAttribute('aria-pressed',String(filter===type));
   if(type==='pending')b.hidden=count===0&&filter!=='pending';
  }
  ui.range.textContent=total?(page*size+1)+'–'+Math.min((page+1)*size,total)+' מתוך '+total:'0 מעגלים';
  ui.page.textContent=(page+1)+' / '+pages;ui.prev.disabled=page===0;ui.next.disabled=page>=pages-1;
  ui.jump.max=String(pages);ui.jump.value=String(page+1);ui.empty.hidden=total!==0||rows.length===0;
 }
 function build(t,idx){
  const panel=t.closest('.panel');if(!panel)return;
  table=t;columns=idx;rows=[];
  t.classList.add('ep-voltage-table');t.closest('.table-scroll')?.classList.add('ep-voltage-scroll');
  const wrap=el('div','ep-v-metrics'),metrics={};
  for(const [type,label] of [['all','מעגלים'],['pass','תקינים'],['fail','חריגות'],['pending','ממתינים / חלקי']]){
   const b=button('', 'ep-v-metric '+type,()=>{filter=type;page=0;paint()});b.append(el('strong',null,'0'),el('span',null,label));wrap.append(b);metrics[type]=b;
  }
  const bar=el('div','ep-v-paging'),range=el('span','ep-v-range'),nav=el('div','ep-v-nav');
  const prev=button('›','button secondary',()=>{page--;paint()}),next=button('‹','button secondary',()=>{page++;paint()});
  prev.setAttribute('aria-label','עמוד קודם');next.setAttribute('aria-label','עמוד הבא');
  const pageLabel=el('span','ep-v-page'),jump=el('input','ep-v-jump');jump.type='number';jump.min='1';jump.step='1';jump.setAttribute('aria-label','מעבר לעמוד');jump.addEventListener('change',()=>{page=Math.max(0,Math.trunc(Number(jump.value)||1)-1);paint()});
  nav.append(prev,pageLabel,next,jump);
  const sel=el('select','ep-v-size');sel.setAttribute('aria-label','מעגלים בעמוד');for(const n of [5,10,20])sel.append(new Option(n+' בעמוד',String(n)));sel.value=String(size);sel.addEventListener('change',()=>{size=Number(sel.value);page=0;try{localStorage.setItem(key,String(size))}catch{}paint()});
  bar.append(range,nav,sel);
  const empty=el('p','ep-v-empty','לא נמצאו מעגלים בסינון זה');empty.hidden=true;
  panel.before(wrap);(t.closest('.table-scroll')||t).after(empty,bar);
  ui={metrics,range,page:pageLabel,prev,next,jump,empty,wrap,bar};
 }
 function reset(){ui?.wrap.remove();ui?.bar.remove();ui?.empty.remove();table=null;ui=null;rows=[];page=0;filter='all'}
 function tidyHeadings(){
  for(const header of main.querySelectorAll('.section-title')){
   const title=header.querySelector('h1');if(!title)continue;
   for(const p of header.querySelectorAll('p')){
    if(p.closest('details')||p.querySelector('a,button,input,select')||!normalize(p.textContent))continue;
    const t=normalize(p.textContent);
    if(/אזהרה|אומדן|מגבל|תקן|חובה|יש לאמת|לא ניתן|לא מחליף|לא כולל|אינו/.test(t))continue;
    if(/^(בחר מעגל קיים|עריכה, חיפוש|כל המעגלים השמורים|ערכים נשמרים מקומית)/.test(t)){p.classList.add('ep-redundant-heading');continue}
    const d=el('details','ep-heading-info'),summary=el('summary',null,'מידע נוסף');p.before(d);d.append(summary,p);
   }
  }
 }
 function refresh(){
  scheduled=false;tidyHeadings();
  if(!['#voltage','#circuits','#breaker','#saved'].includes(location.hash)){if(table)reset();return}
  const activeProject=document.getElementById('projects')?.value;
  if(project!==activeProject){project=activeProject;page=0;filter='all'}
  // Identify only the actual circuit table, never a report or the quick calculator.
  let found=null,idx=null;
  const dedicated=main.querySelector('#circuit-list');
  const candidates=dedicated?[...dedicated.querySelectorAll('table')]:[...main.querySelectorAll('table')].filter(t=>/רשימת\s+(?:ה)?מעגלים/.test(t.closest('.panel')?.querySelector('.panel-head')?.textContent||''));
  for(const t of candidates){
   const head=t.tHead?.rows[0]||t.rows[0];if(!head)continue;
   const headers=[...head.cells].map(c=>normalize(c.textContent));
   const first=t.tBodies[0]?.rows[0];
   const cells=[...(first?.cells||[])];
   const statusIndex=cells.findIndex(c=>c.querySelector('.status'));
   const actionIndex=cells.findIndex(c=>c.querySelector('[data-action="edit"],a[href*="/"],button[data-id]'));
   const resolved=resolveVoltageColumns(headers,{anchored:!!dedicated?.contains(t),statusIndex,actionIndex});
   if(resolved){found=t;idx=resolved;break}
  }
  if(!found){if(table)reset();return}
  if(table!==found){const oldPage=page,oldFilter=filter;reset();page=oldPage;filter=oldFilter;build(found,idx);delete found.dataset.epReady}
  if(!ui)return;
  const nextRows=[...found.tBodies].flatMap(b=>[...b.rows]).filter(r=>r!==found.tHead?.rows[0]&&r!==found.rows[0]&&r.cells.length>Math.max(...idx));
  const signature=nextRows.map(r=>r.cells[idx[2]]?.textContent+'|'+r.cells[idx[2]]?.querySelector('.status')?.className).join('\u0001');
  if(nextRows.length===rows.length&&nextRows.every((r,i)=>r===rows[i])&&found.dataset.epReady==='1'&&found.dataset.epStatusSignature===signature)return;
  found.dataset.epStatusSignature=signature;
  found.dataset.epReady='1';
  rows=nextRows;columns=idx;
  const header=found.tHead?.rows[0]||found.rows[0];if(header)for(const [i,c] of [...header.cells].entries()){
   c.classList.toggle('ep-v-extra',!idx.includes(i));
   if(idx.includes(i)){c.dataset.epCol=['name','voltage','state','action'][idx.indexOf(i)];if(i===idx[1]){c.textContent='מפל מתח';c.title='מפל מתח מקומי';}if(i===idx[2])c.textContent='מצב בדיקות';if(i===idx[3])c.textContent='פעולה';}
  }
  for(const row of rows){
   for(const [i,c] of [...row.cells].entries()){c.classList.toggle('ep-v-extra',!idx.includes(i));if(idx.includes(i))c.dataset.epCol=['name','voltage','state','action'][idx.indexOf(i)]}
   const action=row.cells[idx[3]];
   if(!action.querySelector('.ep-v-actions')&&action.querySelector('a,button')){
    const details=el('details','ep-v-actions'),summary=el('summary',null,'⋮');summary.setAttribute('aria-label','פעולות למעגל');
    const content=el('div','ep-v-action-content');content.append(...action.childNodes);details.append(summary,content);action.append(details);
    summary.addEventListener('click',()=>{for(const d of found.querySelectorAll('.ep-v-actions[open]'))if(d!==details)d.open=false});
   }
  }
  paint();
 }
 function schedule(){if(!scheduled){scheduled=true;queueMicrotask(refresh)}}
 new MutationObserver(schedule).observe(main,{childList:true,subtree:true});
 main.addEventListener('input',e=>{if(e.target.matches('.filters input,.filters select')){page=0;filter='all';paint();schedule()}});
 main.addEventListener('change',e=>{if(e.target.matches('.filters input,.filters select')){page=0;filter='all';paint();schedule()}});
 document.getElementById('projects')?.addEventListener('change',()=>{page=0;filter='all';schedule()});
 addEventListener('hashchange',()=>{page=0;filter='all';schedule()});refresh();
}
