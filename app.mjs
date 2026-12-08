import { evaluate, evaluateProject, loadCurrent, limit, tripNames, sections, ampacity, parallelSuggestions } from './engine.mjs';
import { groupCounts, ratings } from './reference.mjs';
import { h, fmt, icon, btn, notice, panel, table, badge, line, checkBadge, fields, field, group, referenceView } from './ui.mjs';
import { fresh, newProject, cleanProject, restore, persist, download, csvCell } from './projects.mjs';

const main = document.querySelector('#main');
const nav = document.querySelector('#nav');
const dialog = document.querySelector('#dialog');
const select = document.querySelector('#projects');
const importControl = document.querySelector('#import');
const toast = document.querySelector('#toast');
const state = restore();
const pages = {dashboard:'מרכז בקרה',circuits:'מעגלים',current:'מחשבון זרם',reference:'טבלאות ונוסחאות',report:'דוח פרויקט'};
const filters = {query:'', status:''};
let tableId = 1;
let installEvent;
let toastTimer;
let offlineReady = false;
let currentInput = { phase:'1', power:'', pf:'', volts:'' };

const project = () => state.projects.find(p=>p.id===state.active);
const circuitName = c => c.name.trim() || 'מעגל ללא שם';
const route = () => {
  const [page,id] = location.hash.slice(1).split('/');
  return { page:Object.hasOwn(pages,page) ? page : 'dashboard', id };
};
const move = path => {
  if (location.hash === '#' + path) render();
  else location.hash = path;
};
const tell = message => {
  toast.textContent = message;
  toast.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(()=>{toast.hidden = true;},4200);
};
const save = () => {
  if (!persist(state)) tell('הדפדפן לא הצליח לשמור. הורידו גיבוי JSON מדוח הפרויקט.');
};

function heading(title, description, action = '') {
  return `<div class="section-title"><div><h1>${title}</h1><p class="subtle">${description}</p></div>${action}</div>`;
}

const newButton = () => btn('add','מעגל חדש','primary','plus');
const editButton = c => btn('edit','פתיחה','small secondary','',`data-id="${h(c.id)}" aria-label="פתיחת ${h(circuitName(c))}"`);
const drop = value => fmt(value,'%');
const terms = result => [
  ['זרם עבודה Ib',fmt(result.ib,'A')],
  ['מקדם תיקון משוקלל',fmt(result.coeff?.factor)],
  ['זרם מתמיד בסיסי Iz',fmt(result.protection.iz,'A')],
  ['זרם מתמיד מתוקן I′z',fmt(result.protection.corrected,'A')],
  ['טבלת העמסה',h(result.table ?? '—')],
  ['מפל מתח מקומי',`${drop(result.voltage?.percent)} · ${fmt(result.voltage?.volts,'V')}`]
];

function resultCheck([ok, label, reason]) {
  const state = ok === null ? 'pending' : ok ? 'pass' : 'fail';
  const value = ok === null ? 'נדרשים נתונים' : ok ? 'תקין' : 'לא תקין';
  return `<div class="scoped-check"><div class="result-line"><span>${label}</span>${badge(state,value)}</div>
    ${reason ? `<p class="subtle check-reason">${h(reason)}</p>` : ''}</div>`;
}

function designSize(r) {
  return r.parallelSelected ? (r.parallel.status ? `${fmt(r.parallel.count)} × ${fmt(r.parallel.size,'mm²')}` : 'חלופה בהמתנה') : fmt(r.size,'mm²');
}

function parallelLines(p) {
  return [['זרם עבודה כולל',p.ib,'A'],['זרם לכל כבל',p.branchCurrent,'A'],['חתך לכל כבל',p.size,'mm²'],
    ['חתך מצטבר',p.totalSection,'mm²'],['Iz בסיסי לכל כבל',p.iz,'A'],
    ['מקדם טמפרטורה',p.coeff?.temp],['מקדם קיבוץ',p.coeff?.grouping],['מקדם קרקע',p.coeff?.ground],
    ['מקדם תיקון משוקלל',p.coeff?.factor],['I′z לכל כבל',p.correctedEach,'A'],['I′z למערך',p.corrected,'A'],
    [p.perCable ? 'מבטח לכל כבל' : 'מבטח משותף',p.rating,'A'],['זרם שימוט I₂',p.i2,'A'],
    ['מפל מתח מקומי',p.voltage?.volts,'V'],['מפל מתח מקומי',p.voltage?.percent,'%'],
    ['שינוי המפל מול הכבל היחיד',p.change,'%']
  ].filter(([,value])=>Number.isFinite(value)).map(([label,value,unit])=>line(label,fmt(value,unit))).join('');
}

function parallelView(c, r) {
  const required = r.parallelRequired && !(r.parallelSelected && r.parallel.status);
  const open = required || c.parallelOpen === 'yes';
  const title = `${open ? '−' : '+'} בדיקת חלופת כבלים במקביל`;
  const toggle = btn('parallel-toggle',title,'secondary','',`aria-expanded="${open}" aria-controls="parallel-fields"${required ? ' disabled' : ''}`);
  if (!open) return toggle + (r.parallelSelected ? `<p class="subtle">פתרון נבחר · ${designSize(r)}</p>` : '');
  const p = r.parallel;
  const mode = c.parallelMode || (required ? 'auto' : 'manual');
  const entered = Boolean(c.parallelCount || c.parallelSection);
  const available = sections.filter(size=>ampacity(r.inputs,size) !== null);
  const optionalSections = available.length ? available : sections;
  const selectedSection = [[c.parallelSection,`${c.parallelSection} ממ״ר · בדיקה נדרשת`]];
  const sectionOptions = [['','בחרו חתך'],...optionalSections.map(size=>[size,`${size} ממ״ר`]),
    ...(c.parallelSection && !optionalSections.includes(Number(c.parallelSection)) ? selectedSection : [])];
  const buried = c.method === '6';
  const expandedInputs = required || entered || mode === 'auto';
  const ratingsForBranch = ratings.filter(value=>c.parallelBreaker !== 'mcb' || value !== 13);
  const configuration = expandedInputs ? group('נתוני התקנה והגנה',
    field('parallelGrouped',c) + (buried ? field('parallelGround',c) + field('parallelFactor',c) : '')
    + field('parallelProtection',c) + (c.parallelProtection === 'individual' ? field('parallelBreaker',c)
     + field('parallelRating',c,selectionOptions(ratingsForBranch,'בחרו זרם נקוב','A')) : '') + field('parallelVerified',c)) : '';
  const choices = mode === 'auto' ? parallelSuggestions(r) : [];
  const protectionEntered = c.parallelProtection === 'common' ? r.single.rating !== null :
    c.parallelProtection === 'individual' && Boolean(c.parallelBreaker && c.parallelRating);
  const auto = mode !== 'auto' ? '' : choices.length ? `<h3>חלופות שעומדות בבדיקות המקומיות</h3>${table(
    ['כמות × חתך','חתך מצטבר','I′z למערך','מפל מקומי','בחירה'],choices.slice(0,10).map(a=>[
      `${fmt(a.count)} × ${fmt(a.size,'mm²')}`,fmt(a.totalSection,'mm²'),fmt(a.corrected,'A'),drop(a.voltage.percent),
      btn('parallel-preview','בדיקה','small secondary','',`data-count="${a.count}" data-size="${a.size}" aria-label="בדיקת ${a.count} כבלים של ${a.size} ממ״ר"`)
    ]))}` : `<p class="subtle">${protectionEntered && r.inputs.parallelVerified === 'yes' && r.parallelLayout.coeff?.factor && r.ib !== null && Number.isFinite(r.parallelLayout.grouped) && String(c.length ?? '').trim() && Number(c.length) >= 0
      ? 'לא נמצאה חלופה מתאימה לפי הנתונים ומספר הכבלים בסידור שהוזן.' : 'להצעות אוטומטיות, השלימו את נתוני ההתקנה וההגנה.'}</p>`;
  const comparison = entered ? `<section aria-live="polite">${resultCheck([p.status,'העמסה, הגנה מעומס ומפל מקומי',p.reason])}${parallelLines(p)}</section>` : '';
  const selectAction = p.status && !r.parallelSelected ? btn('parallel-apply','בחירה כפתרון המעגל','primary') : '';
  const singleAction = r.parallelSelected && !r.parallelRequired ? btn('parallel-revert','בחירת כבל יחיד') : '';
  return `${toggle}<div id="parallel-fields" class="parallel-fields">${required ? notice('אין חתך יחיד שעומד בבדיקות המקומיות. יש לבדוק ולבחור חלופה מתאימה כדי להשלים את המעגל.') : ''}
    ${group('חלופת כבלים',field('parallelMode',{...c,parallelMode:mode}) + field('parallelCount',c) + field('parallelSection',c,sectionOptions))}
    ${configuration}${auto}${comparison}<div class="actions">${selectAction}${singleAction}</div></div>`;
}

function circuitTable(circuits, results) {
  if (!circuits.length) return '<p class="empty">אין מעגלים להצגה.</p>';
  return table(['מעגל','זרם עבודה','חתך לבדיקה','מפל מקומי','מצב הבדיקות','פעולה'],
    circuits.map(c=>{
      const r = results.get(c.id);
      return [`<strong>${h(circuitName(c))}</strong>`,fmt(r.ib,'A'),designSize(r),drop(r.voltage?.percent),
        badge(r.status),editButton(c)];
    }));
}

function dashboard(p, results) {
  const entries = p.circuits.map(c=>[c,results.get(c.id)]);
  const sorted = entries.filter(([,r])=>r.voltage).sort(([,a],[,b])=>b.voltage.percent-a.voltage.percent).slice(0,5);
  const failures = entries.filter(([,r])=>r.failures);
  const pending = entries.filter(([,r])=>r.pending);
  const metrics = [
    ['מעגלים בפרויקט',fmt(entries.length),'circuits','כל המעגלים הפעילים'],
    ['מעגלים עם חריגה',fmt(failures.length),'alert','לפי תנאי הבדיקה שהוגדרו'],
    ['בדיקות פתוחות',fmt(pending.reduce((sum,[,r])=>sum+r.pending,0)),'clock',`ב־${pending.length} מעגלים`],
    ['מפל מקומי מרבי',drop(sorted[0]?.[1].voltage.percent),'activity','על קטע המעגל הנבחר']
  ];
  const chart = sorted.length ? sorted.map(([c,r])=>`<div class="chart-row"><div class="chart-label"><span>${h(circuitName(c))}</span><b>${drop(r.voltage.percent)}</b></div><div class="track ${r.voltage.percent>limit?'over':''}"><span style="--w:${Math.min(100,r.voltage.percent/limit*100)}%"></span></div></div>`).join('') : '<p class="subtle">מפל מתח יופיע לאחר הזנת נתונים למעגל.</p>';
  const alerts = [...failures,...pending.filter(([,r])=>!r.failures)].slice(0,6).map(([c,r])=>{
    const why = r.checks.filter(([ok])=>r.failures ? ok === false : ok === null).map(([,label])=>label).join(' · ');
    return `<button type="button" class="alert" data-action="edit" data-id="${h(c.id)}"><strong>${h(circuitName(c))}</strong> ${badge(r.status)}<small>${h(why)}</small></button>`;
  }).join('') || '<p class="subtle">אין חריגות או בדיקות פתוחות להצגה.</p>';
  return `<section class="hero"><div><h1>מרכז בקרה</h1><p>${h(p.name)} · מעקב העמסה, מפלי מתח והגנות קצר</p></div>${newButton()}</section>
    <div class="metrics">${metrics.map(([label,value,glyph,note])=>`<div class="metric"><div class="metric-head"><span>${label}</span>${icon(glyph)}</div><strong class="value">${value}</strong><small>${note}</small></div>`).join('')}</div>
    <div class="grid-main">
      <div class="stack">
        ${panel('מעגלים בפרויקט',circuitTable(p.circuits.slice(0,7),results) + (p.circuits.length>7 ? '<div class="panel-body"><a href="#circuits">לכל המעגלים</a></div>' : ''),'תוצאות לפי חתך הבדיקה שהוגדר לכל מעגל')}
      </div>
      <div class="stack">
        ${panel('חריגות ונתונים להשלמה',`<div class="panel-body">${alerts}</div>`)}
        ${panel('מפלי המתח הגבוהים ביותר',`<div class="panel-body">${chart}</div>`,'עד חמישה מעגלים, לפי מפל מקומי')}
      </div>
    </div>`;
}

function listRows(p, results) {
  const query = filters.query.trim().toLowerCase();
  return circuitTable(p.circuits.filter(c => circuitName(c).toLowerCase().includes(query) &&
    (!filters.status || (filters.status === 'pending' ? results.get(c.id).pending : results.get(c.id).status === filters.status))),results);
}

function circuitList(p, results) {
  return heading('מעגלים','עריכה, חיפוש ותוצאות חישוב לכל מעגל בפרויקט',newButton()) +
    panel('רשימת המעגלים',`<div class="panel-body filters"><input id="filter-query" type="search" aria-label="חיפוש לפי שם מעגל" placeholder="חיפוש מעגל" value="${h(filters.query)}"><select id="filter-status" aria-label="סינון לפי מצב">
    ${[['','כל המצבים'],['fail','עם חריגה'],['pending','בדיקות פתוחות'],['pass','בדיקות חושבו']].map(([value,label])=>`<option value="${value}" ${value===filters.status?'selected':''}>${label}</option>`).join('')}</select></div><div id="circuit-list">${listRows(p,results)}</div>`);
}

function circuitDetails(key, title, content, opened = false) {
  return `<details class="circuit-details" data-details="${key}"${opened ? ' open' : ''}><summary>${title}</summary><div class="circuit-details-body">${content}</div></details>`;
}

function resultsView(r) {
  const short = r.short;
  const shortResults = r.shortRequested && r.parallelSelected ? `<section class="result-summary"><h3>בדיקות קצר</h3>${r.checks.slice(r.requiredChecks.length).map(resultCheck).join('')}</section>` : r.shortRequested ? `<section class="result-summary"><h3>בדיקות קצר לפי נתוני היצרן</h3>
    ${r.checks.slice(r.requiredChecks.length).map(resultCheck).join('')}
    ${line('זמן קצר מרבי',fmt(short.maxTime,'s'))}
    ${line('אנרגיה תרמית מותרת',fmt(short.kEnergy,'A²s'))}
    ${short.relation ? notice('זרם הקצר המזערי גדול מהמרבי לאחר המרת יחידות.') : ''}
    ${short.timeRaw > 5 ? notice('הזמן המחושב עולה על 5 שניות. בדקו אם נדרש מפסק מגן לפי תקנה 10(ג).') : ''}
    </section>` : '';
  return `<div class="circuit-results">
    <section class="result-summary"><h3>מבטח למעגל</h3>
      ${line('זרם עבודה Ib',fmt(r.ib,'A'))}
      ${line('מקדם תיקון משוקלל',fmt(r.coeff?.factor))}
      ${resultCheck(r.requiredChecks[0])}
      ${r.parallelSelected && r.parallel.status ? line('פתרון כבלים נבחר', designSize(r)) : ''}
      ${r.unverifiedSection ? notice('185 ממ״ר הושמט מרשימת החתכים בעקבות פער בין מקורות עבור צירוף זה.') : ''}
    </section>
    <section class="result-summary"><h3>מפל מתח</h3>
      ${line('מפל מתח מקומי',drop(r.voltage?.percent))}
      ${resultCheck(r.requiredChecks[1])}
    </section>${shortResults}
  </div>`;
}

function selectionOptions(values, label, unit) {
  return [['', label], ...values.map(x => [x, `${x} ${unit}`])];
}

function automaticField(key, c, options, recommended, unit) {
  const preferred = Number(c[key]);
  const control = { ...c, [key]: options.includes(preferred) ? preferred : '' };
  const label = recommended === undefined ? 'ממתין לנתונים מתאימים' : `אוטומטי · ${recommended} ${unit}`;
  return field(key,control,selectionOptions(options,label,unit));
}

function circuitChoices(c,r) {
  return automaticField('rating',c,r.breakerOptions,r.breakerOptions[0],'A')
    + automaticField('section',c,r.sectionOptions,r.recommendedSection,'ממ״ר');
}

function advancedResults(r) {
  return [
    ['זרם מתמיד בסיסי Iz',fmt(r.protection.iz,'A')],
    ['זרם מתמיד מתוקן I′z',fmt(r.protection.corrected,'A')],
    ['מספר טבלה בתקנות',h(r.table ?? '—')],
    ['מפל מתח מקומי בוולט',fmt(r.voltage?.volts,'V')]
  ].map(([label,value]) => line(label,value)).join('');
}

function refreshCircuitResults(c) {
  const r = evaluate(c);
  document.querySelector('#computed').innerHTML = resultsView(r);
  document.querySelector('#advanced-results').innerHTML = advancedResults(r);
  const choices = document.querySelector('#circuit-choices');
  const focusName = document.activeElement?.name;
  choices.innerHTML = circuitChoices(c,r);
  document.querySelector('#parallel-editor').innerHTML = parallelView(c,r);
  if (focusName) Array.from(document.querySelectorAll('#editor [name]')).find(el=>el.name===focusName)?.focus({preventScroll:true});
}

function circuitEdit(c,r,expanded) {
  const shown = (keys,required=false) => keys.map(key=>field(key,c,undefined,required)).join('');
  const buried = c.method === '6';
  const withDefault = (key, value, label, options = fields[key][2]) =>
    field(key,{...c,[key]:c[key] || ''},[['',`ברירת מחדל · ${value} ${label}`.trim()],...options]);
  const groups = buried ? field('groupCount',{...c,groupCount:c.groupCount || '1'}) :
    withDefault('groupCount',1,'',groupCounts.map(count => [count,count]));
  const groundFactors = buried ? withDefault('soil',2.5,'K·m/W') + (r.inputs.soil !== 2.5 ? field('groundType',c,undefined,true) : '')
     + (r.inputs.groupCount > 1 ? field('groundFactor',c,undefined,true) : '') : '';
  const advanced = (key,title,content) => circuitDetails(key,title,content,expanded.has(key));
  return heading(h(circuitName(c)),'ערכים נשמרים מקומית לאחר עריכה',`<div class="actions"><a class="button secondary" href="#circuits">לרשימת המעגלים</a>${btn('jump-results','לתוצאות החישוב','mobile-result-link primary')}${btn('copy','שכפול')}${btn('remove','מחיקה','danger')}</div>`) +
    `<div class="grid-main">
    ${panel('נתוני המעגל',`<form id="editor" class="panel-body" data-circuit="${h(c.id)}">
      ${group('שדות חובה',shown(['phase','material','insulation','method','power','pf','length'],true))}
      ${group('ברירות מחדל לשינוי',shown(['breaker']) + withDefault('ambient',buried ? 40 : 35,'°C') + groups
         + '<div class="wide form-grid" id="circuit-choices">' + circuitChoices(c,r) + '</div>')}
      <div class="form-section" id="parallel-editor">${parallelView(c,r)}</div>
      ${advanced('installation','נתונים מתקדמים',`${groundFactors ? '<div class="form-grid">' + groundFactors + '</div>' : ''}
        <div id="advanced-results">${advancedResults(r)}</div>`)}
      ${advanced('notes','שם ופרטי מעגל',`<div class="form-grid">${shown(['name','use','notes'])}</div>`)}
      ${advanced('short','קצר ונתוני יצרן (רשות)',`<div class="form-grid">${shown(['ikMin','tripTime','limiting','energy','ikMax','breaking'])}</div>`)}
    </form>`)}
    ${panel('תוצאות החישוב',`<div id="computed" class="panel-body" aria-live="polite" tabindex="-1">${resultsView(r)}</div>`,'','result-panel')}</div>`;
}

function currentResults() {
  const calculated = loadCurrent(currentInput);
  const comparison = ['1','3'].map(phase=>{
    const r = loadCurrent({...currentInput,phase,volts:''});
    return [phase==='1'?'חד־פאזי · 230 V':'תלת־פאזי · 400 V',fmt(r?.current,'A')];
  });
  return `${line('זרם מחושב',fmt(calculated?.current,'A'))}${line('הספק מדומה',fmt(calculated?.kva,'kVA'))}
    ${line('מתח ששימש בחישוב',fmt(calculated?.u,'V'))}<h3 style="margin-top:20px">השוואה במתח נומינלי</h3>${table(['הזנה','זרם'],comparison)}`;
}

function currentView() {
  return heading('מחשבון זרם','חישוב לפי הספק פעיל, מתח ומקדם הספק') +
    `<div class="grid-main">${panel('נתוני העומס',`<form id="current-form" class="panel-body form-grid">${['phase','power','volts','pf'].map(key=>field(key,currentInput)).join('')}</form>`)}
    ${panel('תוצאה',`<div id="current-results" class="panel-body">${currentResults()}</div>`)}</div>
    ${panel('נוסחת החישוב',`<div class="panel-body"><code class="formula">I = 1,000 × P / (U × cosφ × F)</code><p class="subtle">F שווה 1 בחד־פאזי ולשורש 3 בתלת־פאזי מאוזן. מתח תלת־פאזי נמדד בין פאזות.</p></div>`)}`;
}

function reportView(p,results) {
  const today = new Intl.DateTimeFormat('he-IL',{dateStyle:'long',timeZone:'Asia/Jerusalem'}).format(new Date());
  const rows = p.circuits.map(c=>{
    const r = results.get(c.id);
    return [h(circuitName(c)),fmt(r.ib,'A'),designSize(r),fmt(r.parallelSelected && !r.parallel.status ? null : r.protection.corrected,'A'),drop(r.parallelSelected && !r.parallel.status ? null : r.voltage?.percent),...r.requiredChecks.map(([ok]) => checkBadge(ok))];
  });
  return heading(`דוח · ${h(p.name)}`,`${today} · ${p.circuits.length} מעגלים`) +
    `<div class="actions report-actions" style="margin-bottom:17px">${btn('print','הדפסה / שמירה כ־PDF','primary','report')}${btn('csv','ייצוא CSV')}${btn('backup','גיבוי JSON')}${btn('import','ייבוא פרויקט')}${btn('rename','שינוי שם פרויקט')}</div>
    ${notice('הדוח מציג בדיקות העמסה ומפל מקומי לפי נתוני המעגל. אישור המתקן דורש גם בדיקת תנאי ההתקנה, מסלול ההזנה ואמצעי ההגנה.')}
    ${panel('סיכום מעגלים',table(['מעגל','Ib','חתך','I′z','מפל מקומי','העמסה','מפל מתח'],rows))}
    ${p.circuits.map(c=>{
      const r = results.get(c.id);
      const shown = r.parallelSelected && r.parallel.status ? '<h3>פתרון נבחר · כבלים במקביל</h3>' + parallelLines(r.parallel) :
        !r.parallelSelected && c.parallelOpen === 'yes' && r.parallel.status ? '<h3>השוואה · כבלים במקביל</h3>' + parallelLines(r.parallel) : '';
      const design = r.parallelSelected ? (r.parallel.status ? line('תצורת כבלים',designSize(r)) :
        notice('חלופת הכבלים שנבחרה ממתינה לאימות.')) :
        line('מבטח', `${h(tripNames[r.inputs.breaker])} · ${fmt(r.rating,'A')}`) + terms(r).map(([title,value])=>line(title,value)).join('');
      return panel(h(circuitName(c)),`<div class="panel-body"><div class="form-grid">
       <div>${design}</div>
       <div>${r.requiredChecks.map(resultCheck).join('')}</div>
       ${shown ? `<section class="wide">${shown}</section>` : ''}
       ${c.notes ? `<p class="wide" style="white-space:pre-wrap">${h(c.notes)}</p>` : ''}</div></div>`);
    }).join('')}`;
}

function render() {
  const {page,id} = route(), p = project(), values = evaluateProject(p.circuits);
  select.innerHTML = state.projects.map(item=>`<option value="${h(item.id)}" ${p.id===item.id?'selected':''}>${h(item.name)}</option>`).join('');
  nav.innerHTML = Object.entries(pages).map(([key,label])=>`<a class="nav-link" href="#${key}" ${key===page?'aria-current="page"':''}>${icon(key)}<span>${label}</span></a>`).join('');
  const circuit = p.circuits.find(c=>c.id===id);
  const expanded = new Set();
  if (circuit && main.querySelector('#editor')?.dataset.circuit === circuit.id) {
    for (const details of main.querySelectorAll('details[open][data-details]')) expanded.add(details.dataset.details);
  }
  const views = { dashboard:()=>dashboard(p,values), circuits:()=>circuit ? circuitEdit(circuit,values.get(id),expanded) : circuitList(p,values),
    current:currentView, reference:()=>referenceView(tableId), report:()=>reportView(p,values) };
  main.innerHTML = `<div class="view">${views[page]()}</div>`;
}

function ask(title, label, initial, execute) {
  dialog.innerHTML = `<form id="name-form"><h2>${title}</h2><label class="field"><span>${label}</span><input name="title" value="${h(initial)}" maxlength="150" required autofocus></label><div class="actions" style="margin-top:14px"><button class="button primary" type="submit">שמירה</button>${btn('close','ביטול')}</div></form>`;
  dialog.querySelector('form').onsubmit = event => {
    event.preventDefault();
    const text = new FormData(event.currentTarget).get('title').trim();
    if (text) { dialog.close(); execute(text); }
  };
  dialog.showModal();
}

function showInstall() {
  if (installEvent) {
    const prompt = installEvent;
    installEvent = undefined;
    prompt.prompt().catch(()=>showInstall());
    return;
  }
  dialog.innerHTML = `<h2>התקנת ElectroPro</h2><p><strong>אייפון</strong> · פתחו ב־Safari, לחצו על שיתוף, בחרו ״הוספה למסך הבית״ והפעילו ״פתיחה כיישום אינטרנט״ אם האפשרות מופיעה.</p>
    <p><strong>גלקסי</strong> · פתחו ב־Chrome, לחצו על ⋮, בחרו ״הוספה למסך הבית״ ואז ״התקנה״.</p>
    <p>פתחו פעם אחת עם חיבור לרשת והמתינו לחיווי ״זמין ללא אינטרנט״.</p>${btn('close','סגירה','primary')}`;
  dialog.showModal();
}

function exportCsv(p) {
  const computed = evaluateProject(p.circuits);
  const rows = [['מעגל','זרם עבודה (A)','חתך (ממ״ר)','מבטח (A)','Iz (A)','Iz מתוקן (A)','I2 (A)','מפל מקומי (%)','חריגות','בדיקות פתוחות','הערות']];
  for (const c of p.circuits) {
    const r = computed.get(c.id);
    rows.push([circuitName(c),r.ib,r.size,r.rating,r.protection.iz,r.protection.corrected,r.protection.i2,r.voltage?.percent,
      r.requiredChecks.filter(([ok])=>ok===false).map(([,title])=>title).join(' / '),
      r.requiredChecks.filter(([ok])=>ok===null).map(([,title])=>title).join(' / '),c.notes]);
  }
  download('ElectroPro-report.csv','\ufeff'+rows.map(row=>row.map(csvCell).join(',')).join('\r\n'),'text/csv;charset=utf-8');
}

function saveEdited(c, key, value, committed = false) {
  if (key === 'method' && (c.method === '6') !== (value === '6')) {
    c.ambient = '';
    c.groundFactor = '';
  }
  c[key] = value;
  if (committed && !['name','notes','use'].includes(key)) {
    const r = evaluate(c);
    if (c.rating && !r.breakerOptions.includes(Number(c.rating))) c.rating = '';
    if (c.section && r.sectionOptions.length && !r.sectionOptions.includes(Number(c.section))) c.section = '';
  }
  save();
}

const redrawOn = new Set(['method','groupCount','soil']);
document.addEventListener('change',event=>{
  const el = event.target;
  if (el === select) {
    state.active = select.value;
    save(); move('dashboard'); return;
  }
  if (el.id === 'table-select') { tableId = Number(el.value); render(); document.querySelector('#table-select').focus(); return; }
  if (el.id === 'filter-status') {
    filters.status = el.value;
    document.querySelector('#circuit-list').innerHTML = listRows(project(),evaluateProject(project().circuits)); return;
  }
  if (el.closest('#current-form')) {
    currentInput[el.name] = el.value;
    document.querySelector('#current-results').innerHTML = currentResults(); return;
  }
  if (!el.closest('#editor') || !Object.hasOwn(fields,el.name)) return;
  const c = project().circuits.find(item=>item.id===route().id);
  saveEdited(c,el.name,el.value,true);
  if (redrawOn.has(el.name)) {
    const focused = document.activeElement === el;
    render();
    if (focused) document.querySelector(`#editor [name="${el.name}"]`)?.focus({preventScroll:true});
  } else refreshCircuitResults(c);
});

document.addEventListener('input',event=>{
  const el = event.target;
  if (el.id === 'filter-query') {
    filters.query = el.value;
    document.querySelector('#circuit-list').innerHTML = listRows(project(),evaluateProject(project().circuits));
    return;
  }
  if (el.closest('#current-form') && el.tagName === 'INPUT') {
    currentInput[el.name] = el.value;
    document.querySelector('#current-results').innerHTML = currentResults();
    return;
  }
  if (!el.closest('#editor') || el.tagName === 'SELECT' || !Object.hasOwn(fields,el.name)) return;
  const c = project().circuits.find(item=>item.id===route().id);
  saveEdited(c,el.name,el.value);
  if (el.name === 'name') main.querySelector('h1').textContent = circuitName(c);
  if (el.name !== 'name' && el.name !== 'notes' && !el.name.startsWith('parallel')) refreshCircuitResults(c);
});
document.addEventListener('submit',event=>{
  if (['editor','current-form'].includes(event.target.id)) event.preventDefault();
});
document.addEventListener('click',event=>{
  const action = event.target.closest('[data-action]');
  if (!action) return;
  const p = project(), c = p.circuits.find(item=>item.id===route().id);
  switch (action.dataset.action) {
    case 'add': {
      const item = fresh(`מעגל ${p.circuits.length+1}`);
      p.circuits.push(item); save(); move('circuits/'+item.id); break;
    }
    case 'edit': move('circuits/'+action.dataset.id); break;
    case 'parallel-toggle':
      c.parallelOpen = c.parallelOpen === 'yes' ? 'no' : 'yes';
      save(); render(); document.querySelector('[data-action="parallel-toggle"]')?.focus();
      break;
    case 'parallel-preview':
      c.parallelCount = action.dataset.count;
      c.parallelSection = action.dataset.size;
      save(); render(); document.querySelector('[name="parallelSection"]')?.focus();
      break;
    case 'parallel-apply':
      if (evaluate(c).parallel.status) {
        c.solution = 'parallel';
        c.parallelOpen = 'yes';
        save(); render(); document.querySelector('[data-action="parallel-toggle"]')?.focus(); tell('חלופת הכבלים נשמרה כפתרון המעגל');
      }
      break;
    case 'parallel-revert':
      c.solution = '';
      save(); render(); tell('החישוב חזר לכבל יחיד');
      break;
    case 'jump-results': {
      const output = document.querySelector('#computed');
      output.closest('section.panel').scrollIntoView({block:'start'});
      output.focus({preventScroll:true});
      break;
    }
    case 'copy': {
      const duplicate = { ...c,id:fresh().id,name:circuitName(c)+' (עותק)' };
      p.circuits.push(duplicate); save(); move('circuits/'+duplicate.id); break;
    }
    case 'remove': {
      dialog.innerHTML = `<h2>למחוק את ${h(circuitName(c))}?</h2><p>המעגל יוסר מהפרויקט.</p><div class="actions">${btn('confirm-remove','מחיקת מעגל','danger')}${btn('close','ביטול')}</div>`;
      dialog.showModal(); break;
    }
    case 'confirm-remove':
      p.circuits = p.circuits.filter(item=>item.id!==c.id);
      dialog.close(); save(); move('circuits'); break;
    case 'rename': ask('שינוי שם פרויקט','שם הפרויקט',p.name,name=>{p.name=name; save(); render();}); break;
    case 'print': window.print(); break;
    case 'csv': exportCsv(p); break;
    case 'backup': download('ElectroPro-project.json',JSON.stringify({schema:'electropro',version:1,project:p},null,2),'application/json'); break;
    case 'import': importControl.click(); break;
    case 'close': dialog.close(); break;
    default: break;
  }
});

importControl.addEventListener('change',async () => {
  const file = importControl.files[0];
  if (!file) return;
  try {
    if (file.size > 5000000) throw new Error();
    const backup = JSON.parse(await file.text());
    if (backup.schema !== 'electropro' || backup.version !== 1) throw new Error();
    const p = cleanProject(backup.project);
    state.active = p.id;
    state.projects.push(p);
    save(); move('dashboard'); tell('הגיבוי נטען כפרויקט חדש');
  } catch {
    tell('לא ניתן לייבא את הקובץ. בחרו גיבוי JSON של ElectroPro.');
  } finally {
    importControl.value = '';
  }
});

const theme = document.querySelector('#theme');
function applyTheme(value) {
  document.documentElement.dataset.theme = value;
  const label = value === 'dark' ? 'מצב בהיר' : 'מצב כהה';
  theme.innerHTML = `${icon(value === 'dark' ? 'sun' : 'moon')}<span>${label}</span>`;
  theme.setAttribute('aria-label',label);
}
let prefer = matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
try { prefer = localStorage.getItem('electropro.theme') ?? prefer; } catch {}
applyTheme(prefer);
theme.onclick = () => {
  const value = document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark';
  applyTheme(value);
  try { localStorage.setItem('electropro.theme',value); } catch {}
};
const create = document.querySelector('#new-project');
create.innerHTML = icon('plus')+'פרויקט חדש';
create.onclick = ()=>ask('פרויקט חדש','שם הפרויקט','',name=>{
  const p = newProject(name);
  state.projects.push(p); state.active = p.id; save(); move('dashboard');
});
const reportButton = document.querySelector('#report-button');
reportButton.innerHTML = icon('report')+'דוח וייצוא';
reportButton.onclick = ()=>move('report');
const install = document.querySelector('#install');
install.innerHTML = icon('install')+'<span>התקנת אפליקציה</span>';
install.setAttribute('aria-label','התקנת אפליקציה');
install.onclick = showInstall;
addEventListener('beforeinstallprompt',event=>{event.preventDefault(); installEvent=event;});

function connectivity() {
  const message = offlineReady
    ? (navigator.onLine ? 'זמין ללא אינטרנט' : 'עבודה ללא אינטרנט')
    : (navigator.onLine ? 'מחובר · מכין גישה לא מקוונת' : 'אין חיבור לרשת');
  for (const el of document.querySelectorAll('#connection,#mobile-connection')) el.textContent = message;
}
if ('serviceWorker' in navigator) {
  const worker = navigator.serviceWorker;
  let registration;
  let controlled = Boolean(worker.controller);
  let pendingReload = false;
  const reloadAfterUpdate = () => {
    if (!pendingReload || document.hidden || dialog.open ||
        document.activeElement?.matches('input,select,textarea,[contenteditable]')) return;
    pendingReload = false;
    location.reload();
  };
  const checkForUpdate = () => {
    if (navigator.onLine && !document.hidden) registration?.update().catch(()=>{});
    reloadAfterUpdate();
  };
  worker.addEventListener('controllerchange',()=>{
    if (controlled && worker.controller) pendingReload = true;
    controlled = Boolean(worker.controller);
    reloadAfterUpdate();
  });
  document.addEventListener('visibilitychange',checkForUpdate);
  document.addEventListener('focusout',()=>setTimeout(reloadAfterUpdate,0));
  dialog.addEventListener('close',reloadAfterUpdate);
  addEventListener('online',checkForUpdate);
  worker.register('./sw.js',{updateViaCache:'none'}).then(result=>{
    registration = result;
    checkForUpdate();
    return worker.ready;
  }).then(()=>{
    offlineReady = true;
    connectivity();
  }).catch(()=>{
    for (const el of document.querySelectorAll('#connection,#mobile-connection')) el.textContent = 'גישה לא מקוונת לא זמינה';
  });
}
addEventListener('online',connectivity);
addEventListener('offline',connectivity);
addEventListener('hashchange',()=>{render(); main.focus({preventScroll:true}); scrollTo(0,0);});
save(); render(); connectivity();
