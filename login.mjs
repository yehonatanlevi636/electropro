import settings from './auth-config.mjs';
import { mountQuotes } from './quotation.mjs';
import { AccessError, createAccess, runtimeStore } from './access-client.mjs';

const element = id => document.getElementById(id);
const gate = element('access-gate'), workspace = element('protected-workspace');
const login = element('access-login'), passwordForm = element('access-password');
const status = element('access-status'), title = element('access-title'), retry = element('access-retry');
const adminDialog = element('access-admin-dialog'), adminStatus = element('access-admin-status');
const adminButton = element('access-admin'), memberList = element('access-members');
const updateButton = element('access-update');
const issued = element('access-issued'), createForm = element('access-create');
const cached = 'caches' in globalThis ? runtimeStore(caches, new URL('./',location.href).href) : null;
let access;
let running = false;
let validating = false;
let currentMember;
let manageOnEntry = new URLSearchParams(location.search).get('manage') === '1';
let inviteText='';
for(const input of gate.querySelectorAll('input[type=password]')){
 const wrap=document.createElement('span');wrap.className='access-password-wrap';input.before(wrap);wrap.append(input);
 const toggle=document.createElement('button');toggle.type='button';toggle.className='access-password-toggle';toggle.textContent='הצג';toggle.setAttribute('aria-label','הצגת סיסמה');toggle.setAttribute('aria-pressed','false');
 toggle.onclick=()=>{const show=input.type==='password';input.type=show?'text':'password';toggle.textContent=show?'הסתר':'הצג';toggle.setAttribute('aria-pressed',String(show));toggle.setAttribute('aria-label',show?'הסתרת סיסמה':'הצגת סיסמה');};
 wrap.append(toggle);
}
element('access-help').onclick=()=>{const h=element('access-help-text');h.hidden=!h.hidden;};
element('access-copy-invite').onclick=async()=>{if(!inviteText)return;const s=element('access-copy-status');try{await navigator.clipboard.writeText(inviteText);s.textContent='ההודעה הועתקה. אפשר לשלוח אותה ידנית.';}catch{s.textContent='ההעתקה לא הצליחה. העתק את פרטי הכניסה המוצגים מעל.';}};

function screen(message, mode = 'retry') {
  status.textContent = message;
  title.textContent = mode === 'password' ? 'הגדרת החשבון שלך' : 'ברוכים הבאים';
  login.hidden = mode !== 'login';
  passwordForm.hidden = mode !== 'password';
  retry.hidden = mode !== 'retry';
}

async function removeAccess() {
  const id = access.session()?.id;
  if (id) await cached?.remove(id).catch(()=>{});
  await access.signOut();
}

async function start(member, offline = false) {
  if (member.needs_password) {
    screen('בחר סיסמה אישית באורך של 12 תווים לפחות.','password');
    return;
  }
  let source;
  if (offline) {
    source = await cached?.read(member.id).catch(()=>null);
    if (!source) throw new AccessError(503,'offline');
  } else {
    source = await access.bundle();
    if (!source) throw new AccessError(503,'runtime');
    await cached?.write(member.id,source).catch(()=>{});
  }
  history.replaceState(history.state,'','#dashboard');
  globalThis.electroProWorkspace = { id:member.id,migrateLocal:!offline && member.role === 'admin' };
  const url = URL.createObjectURL(new Blob([adaptEngineeringRoutes(source)],{type:'text/javascript'}));
  try { await import(url); } finally { URL.revokeObjectURL(url); }
  currentMember = member;
  mountQuotes(access);
  mountIpReference();
  running = true;
  workspace.inert = false;
  workspace.hidden = false;
  gate.hidden = true;
  element('workspace-skip').hidden = false;
  adminButton.hidden = member.role !== 'admin';
  mountDashboard();
  const releaseLabel=document.createElement('span');
  releaseLabel.textContent='גרסה 2.4.2';
  releaseLabel.dir='rtl';
  document.querySelector('.footer')?.append(releaseLabel);
  element('main').focus({preventScroll:true});
  if (manageOnEntry && member.role === 'admin') {
    manageOnEntry = false;
    await openAdmin();
  }
}

async function resume() {
  if (!access.session()) {
    screen(navigator.onLine ? 'הכניסה זמינה לחשבונות שנפתחו על ידי המנהל.' : 'נדרש חיבור לאינטרנט בכניסה הראשונה.','login');
    return;
  }
  try {
    const member = navigator.onLine ? await access.profile() : access.offlineMember();
    if (!member) {
      screen('הגישה ללא אינטרנט פגה. התחבר לאינטרנט ובדוק מחדש.');
      return;
    }
    await start(member,!navigator.onLine);
  } catch (error) {
    if (error.status === 401 || error.status === 403) {
      await removeAccess();
      screen('ההתחברות פגה או שהחשבון אינו פעיל.','login');
    } else {
      screen('לא הצלחנו לטעון את סביבת העבודה. בדוק את החיבור ונסה שוב.');
    }
  }
}

async function verifyActive() {
  if (!running || validating || document.hidden) return;
  validating = true;
  try {
    if (navigator.onLine) {
      currentMember = await access.profile();
      if (currentMember.needs_password) { location.reload(); return; }
      adminButton.hidden = currentMember.role !== 'admin';
      if (adminButton.hidden && adminDialog.open) adminDialog.close();
    } else if (!access.offlineMember()) {
      workspace.hidden = true;
      workspace.inert = true;
      location.reload();
    }
  } catch (error) {
    if (error.status === 401 || error.status === 403) {
      workspace.hidden = true;
      workspace.inert = true;
      await removeAccess();
      location.reload();
    } else if (!access.offlineMember()) {
      workspace.hidden = true;
      workspace.inert = true;
      location.reload();
    }
  } finally {
    validating = false;
  }
}

async function endSession() {
  workspace.hidden = true;
  workspace.inert = true;
  if (adminDialog.open) adminDialog.close();
  await removeAccess();
  location.reload();
}

login.addEventListener('submit',async event=>{
  event.preventDefault();
  const button = login.querySelector('button[type=submit]');
  if (button.disabled) return;
  button.disabled = true;
  const {email,password} = Object.fromEntries(new FormData(login));
  status.textContent = 'מאמת את פרטי הכניסה…';
  try {
    const member = await access.login(email.trim(),password);
    await start(member);
  } catch (error) {
    if (error.status === 401 || error.status === 403 || error.status === 400) await removeAccess();
    screen('הכניסה לא הצליחה. בדוק את הפרטים ואת שהחשבון פעיל.','login');
  } finally {
    login.elements.password.value = '';
    button.disabled = false;
  }
});

passwordForm.addEventListener('submit',async event=>{
  event.preventDefault();
  const button = passwordForm.querySelector('button[type=submit]');
  if (button.disabled) return;
  button.disabled = true;
  try {
    const {currentPassword,password,confirmPassword}=Object.fromEntries(new FormData(passwordForm));
    if(password!==confirmPassword){status.textContent='הסיסמאות אינן תואמות. נסה שוב.';button.disabled=false;return;}
    await access.admin('set-password',{currentPassword,password});
    await start(await access.profile());
  } catch {
    screen('שמירת הסיסמה לא הושלמה. בדוק את הסיסמה הזמנית ואת דרישות הסיסמה החדשה.','password');
  } finally {
    button.disabled = false;
    passwordForm.reset();
  }
});

async function loadMembers() {
  createForm.hidden = true;
  if (!navigator.onLine) {
    memberList.replaceChildren();
    adminStatus.textContent = 'כדי לנהל משתמשים, התחבר לאינטרנט.';
    return;
  }
  adminStatus.textContent = 'טוען חשבונות…';
  const signedInAt = new Intl.DateTimeFormat('he-IL',{dateStyle:'short',timeStyle:'short',timeZone:'Asia/Jerusalem'});
  try {
    const {members} = await access.admin('list');
    if (!adminDialog.open) return;
    memberList.replaceChildren();
    for (const member of members) {
      const item = document.createElement('li'), label = document.createElement('span');
      const state = !member.active ? 'חסום' : member.needs_password ? 'נדרשת החלפת סיסמה' : 'פעיל';
      const details = document.createElement('div');
      details.className = 'admin-member-details';
      const email = document.createElement('strong');
      email.dir = 'ltr';
      email.textContent = member.email;
      const badge = document.createElement('span');
      badge.className = 'admin-member-state';
      badge.dataset.state = !member.active ? 'inactive' : member.needs_password ? 'pending' : 'active';
      badge.textContent = member.role === 'admin' ? 'מנהל · '+state : state;
      label.className = 'admin-member-identity';
      label.append(email,badge);
      if (Object.hasOwn(member,'last_sign_in_at')) {
        const activity = document.createElement('small');
        activity.className = 'admin-activity';
        const date = new Date(member.last_sign_in_at);
        activity.textContent = member.last_sign_in_at && Number.isFinite(date.getTime()) ?
          'כניסה אחרונה · '+signedInAt.format(date) : 'טרם נרשמה כניסה';
        details.append(activity);
      }
      details.prepend(label);
      item.append(details);
      const controls = document.createElement('div');
      controls.className = 'admin-member-actions';
      if (member.role === 'member') {
        const button = document.createElement('button');
        button.className = 'button secondary';
        button.textContent = member.active ? 'חסימת גישה' : 'הפעלת גישה';
        button.onclick = async () => {
          if (!confirm(button.textContent+' עבור '+member.email+'?')) return;
          button.disabled = true;
          try { await access.admin('set-active',{id:member.id,active:!member.active}); await loadMembers(); }
          catch { adminStatus.textContent = 'שינוי הגישה לא הושלם.'; button.disabled = false; }
        };
        controls.append(button);
      }
      const form = document.createElement('form');
      form.className = 'admin-member-password';
      form.hidden = true;
      const password = document.createElement('input');
      password.type = 'password'; password.minLength = 12; password.required = true; password.dir = 'ltr';
      password.autocomplete = 'new-password'; password.placeholder = 'סיסמה חדשה (12 תווים לפחות)';
      password.setAttribute('aria-label','סיסמה חדשה עבור '+member.email);
      const submit = document.createElement('button');
      submit.type = 'submit'; submit.className = 'button primary'; submit.textContent = 'שמירה';
      const cancel = document.createElement('button');
      cancel.type = 'button'; cancel.className = 'button secondary'; cancel.textContent = 'ביטול';
      cancel.onclick = () => { form.reset(); form.hidden = true; change.focus(); };
      form.append(password,submit,cancel);
      const change = document.createElement('button');
      change.type = 'button'; change.className = 'button secondary'; change.textContent = 'שינוי סיסמה';
      change.onclick = () => { form.hidden = false; password.focus(); };
      const reset = document.createElement('button');
      reset.type = 'button'; reset.className = 'button secondary'; reset.textContent = 'איפוס סיסמה';
      reset.onclick = async () => {
        if (!confirm('לאפס את הסיסמה עבור '+member.email+'? הסיסמה הקיימת תוחלף.')) return;
        reset.disabled = true;
        try {
          const result = await access.admin('reset-password',{id:member.id});
          if (!adminDialog.open) return;
          showTemporaryPassword(result);
          await loadMembers();
          adminStatus.textContent = result.stateWarning ? 'הסיסמה אופסה, אך עדכון מצב החשבון נכשל. נסה שוב.' : 'הסיסמה אופסה בהצלחה. העתק את הסיסמה הזמנית לפני סגירת החלון.';
          if (member.id === currentMember.id) {
            adminStatus.textContent += ' זהו החשבון שלך: העתק את הסיסמה הזמנית וצא כדי להתחבר מחדש.';
          }
        } catch { adminStatus.textContent = 'איפוס הסיסמה נכשל.'; }
        finally { reset.disabled = false; }
      };
      form.onsubmit = async event => {
        event.preventDefault();
        if (!confirm('לשנות את הסיסמה עבור '+member.email+'?')) return;
        submit.disabled = true;
        try {
          const result = await access.admin('change-password',{id:member.id,password:password.value});
          form.reset(); form.hidden = true;
          await loadMembers();
          adminStatus.textContent = result.stateWarning ? 'הסיסמה השתנתה, אך עדכון מצב החשבון נכשל.' : 'הסיסמה שונתה בהצלחה.';
          if (member.id === currentMember.id) adminStatus.textContent += ' בכניסה הבאה השתמש בסיסמה החדשה.';
        } catch { adminStatus.textContent = 'שינוי הסיסמה נכשל. בדוק את דרישות הסיסמה.'; }
        finally { submit.disabled = false; }
      };
      controls.append(change,reset);
      item.append(controls,form);
      memberList.append(item);
    }
    adminStatus.textContent = '';
    createForm.hidden = false;
  } catch {
    adminStatus.textContent = 'לא ניתן לטעון את החשבונות. בדוק את החיבור ואת הרשאת המנהל.';
  }
}

function showTemporaryPassword(account) {
  issued.querySelector('output').textContent = account.email+' / '+account.password;
  inviteText=['ברוכים הבאים ל-ElectroPro ⚡','החשבון שלך מוכן.','קישור: '+new URL('./',location.href).href,'מייל: '+account.email,'סיסמה זמנית: '+account.password,'בכניסה הראשונה יש לבחור סיסמה אישית. נא להשיב להודעה זו עם מספר הטלפון שלך.'].join('\n');
  element('access-copy-status').textContent='';
  issued.hidden = false;
  issued.scrollIntoView({block:'nearest'});
}

async function openAdmin() {
  if(location.hash!=='#dashboard'&&location.hash!=='')return;
  if (currentMember?.role !== 'admin') return;
  if (!adminDialog.open) adminDialog.showModal();
  await loadMembers();
}
adminButton.onclick = () => void openAdmin();
element('access-admin-close').onclick = () => adminDialog.close();
adminDialog.addEventListener('close',()=>{
  issued.querySelector('output').textContent = '';inviteText='';element('access-copy-status').textContent='';
  issued.hidden = true;
  memberList.replaceChildren();
  createForm.reset();
});
createForm.addEventListener('submit',async event=>{
  event.preventDefault();
  const action = createForm.querySelector('button');
  if (action.disabled) return;
  action.disabled = true;
  try {
    const account = await access.admin('create',{email:new FormData(createForm).get('email')});
    if (adminDialog.open) {
      showTemporaryPassword(account);
      createForm.reset();
      await loadMembers();
    }
  } catch {
    adminStatus.textContent = 'פתיחת החשבון לא הושלמה. בדוק אם הכתובת כבר משויכת לחשבון.';
  } finally {
    action.disabled = false;
  }
});

retry.onclick = () => void resume();
element('access-back').onclick = () => void endSession();
element('access-logout').onclick = () => void endSession();

if ('serviceWorker' in navigator) {
  // Also refresh the public sign-in shell when no workspace has been opened.
  const persistent = Boolean(navigator.serviceWorker.controller);
  navigator.serviceWorker.addEventListener('controllerchange',()=>{
    if (!persistent) return;
    if (running) updateButton.hidden = false;
    else if (!document.activeElement?.matches('input[type=password]')) location.reload();
  });
  updateButton.onclick = () => {
    if (confirm('לפתוח את הגרסה החדשה? שמור תחילה שינויים פתוחים.')) location.reload();
  };
  navigator.serviceWorker.register('./sw.js',{updateViaCache:'none'}).catch(()=>{});
}
try {
  access = createAccess(settings);
  document.addEventListener('visibilitychange',verifyActive);
  addEventListener('online',async ()=>{
    if (running) {
      await verifyActive();
      if (adminDialog.open && currentMember?.role === 'admin') await loadMembers();
    } else if (access.session() && !retry.hidden) void resume();
  });
  addEventListener('offline',()=>{ if (adminDialog.open) void loadMembers(); });
  setInterval(verifyActive,120000);
  void resume();
} catch {
  screen('עדיין לא הוגדר שירות הכניסה.','unconfigured');
}

/* Enclosure protection reference, aligned with the workbook's IP sheet. */
function mountIpReference() {
  const main = document.getElementById('main');
  if (!main || main.dataset.ipReferenceMounted) return;
  main.dataset.ipReferenceMounted = '1';
  const rows = [
    ['0','ללא הגנה','ללא הגנה'],
    ['1','50 מ״מ ומעלה','טפטוף אנכי'],
    ['2','12.5 מ״מ ומעלה','טפטוף בהטיה עד 15°'],
    ['3','2.5 מ״מ ומעלה','התזה עד 60° מהאנך'],
    ['4','1 מ״מ ומעלה','נתזים מכל כיוון'],
    ['5','מוגן מאבק','סילוני מים'],
    ['6','אטום לאבק','סילוני מים חזקים'],
    ['7','—','טבילה זמנית'],
    ['8','—','טבילה לפי תנאים מוסכמים עם היצרן'],
    ['9','—','סילון בלחץ ובטמפרטורה גבוהים'],
    ['X','דרגה לא צוינה','דרגה לא צוינה']
  ];
  const el = (tag, value, cls) => {
    const node = document.createElement(tag);
    if (value != null) node.textContent = value;
    if (cls) node.className = cls;
    return node;
  };
  const makeTable = (headers, rows) => {
    const wrap = el('div');
    wrap.style.overflowX = 'auto';
    const table = el('table'), head = el('thead'), hr = el('tr'), body = el('tbody');
    for (const title of headers) { const th = el('th',title); th.scope='col'; hr.append(th); }
    head.append(hr);
    for (const row of rows) { const tr=el('tr'); for (const value of row) tr.append(el('td',value)); body.append(tr); }
    table.append(head,body); wrap.append(table); return wrap;
  };
  let expanded = false;
  function renderIp() {
    const view = main.querySelector(':scope > .view');
    const heading = view?.querySelector(':scope > .section-title');
    if (!heading || heading.querySelector('h1')?.textContent.trim() !== 'טבלאות ונוסחאות' || view.querySelector('#ep-ip-reference')) return;
    const panel = el('section',null,'panel'); panel.id='ep-ip-reference';
    panel.style.marginBlockEnd = '17px';
    const details=el('details'); details.open=expanded; details.style.cssText='border:0;padding:16px';
    const summary=el('summary','טבלת דרגות הגנה IP'); summary.style.fontSize='18px';
    details.append(summary);
    details.addEventListener('toggle',()=>{ expanded=details.open; });
    details.append(makeTable(['ספרה','ראשונה · מוצקים וגישה','שנייה · מים'],rows));
    details.append(el('p','טבלת IP לפי IEC 60529. פגיעות מכניות מדורגות לפי IK בתקן IEC 62262. הספרה השלישית בטבלת ת״י 981 שייכת לסימון ההיסטורי.','subtle'));
    panel.append(details); heading.after(panel);
  }
  renderIp();
  new MutationObserver(renderIp).observe(main,{childList:true});
}

/* Dashboard: use live navigation, never duplicate calculation logic or access policy. */
function adaptEngineeringRoutes(source){
 try{
 let next=source;
 const patch=(a,b)=>{if(next.split(a).length!==2)throw Error("Route anchor changed: "+a.slice(0,60));next=next.replace(a,()=>b)};
 patch('var pages = { dashboard: "מרכז בקרה", circuits: "מעגלים", current: "מחשבון זרם", reference: "טבלאות ונוסחאות", report: "דוח פרויקט" };','var pages = { dashboard: "מסך הבית", circuits: "מעגלים", voltage: "חישוב מפל מתח", current: "מחשבון זרם", breaker: "מבטח למעגל", reference: "טבלאות ונוסחאות", saved: "חישובים שמורים", report: "דוח פרויקט" };');
 patch('function render() {',`function epCircuitPage(){return ["voltage","breaker","saved"].includes(route().page)?route().page:"circuits";}
 function epCircuitTitle(c){const prefix={voltage:"חישוב מפל מתח",breaker:"בחירת מבטח"}[route().page];return prefix?prefix+" · "+circuitName(c):circuitName(c);}
 function epCircuitView(p,values,circuit,expanded,mode){
 if(circuit)return circuitEdit(circuit,values.get(circuit.id),expanded);
 const titles={voltage:["חישוב מפל מתח","בחר מעגל קיים או צור מעגל לחישוב מפל מתח ובחירת כבל"],breaker:["בחירת מבטח למעגל","בחר מעגל קיים או צור מעגל לבדיקת ההגנה"],saved:["חישובים שמורים","כל המעגלים השמורים בפרויקט הפעיל"]};
 const [title,description]=titles[mode];
 return circuitList(p,values).replace(heading("מעגלים","עריכה, חיפוש ותוצאות חישוב לכל מעגל בפרויקט",newButton()),heading(title,description,newButton()));
 }
 function render() {`);
 patch('    current: currentView,','    voltage: () => epCircuitView(p, values, circuit, expanded, "voltage"),\n    breaker: () => epCircuitView(p, values, circuit, expanded, "breaker"),\n    saved: () => epCircuitView(p, values, circuit, expanded, "saved"),\n    current: currentView,');
 patch('return heading(h(circuitName(c)), "ערכים נשמרים מקומית לאחר עריכה",','return heading(h(epCircuitTitle(c)), "ערכים נשמרים מקומית לאחר עריכה",');
 patch('href="#circuits">לרשימת המעגלים</a>','href="#${epCircuitPage()}">לרשימת המעגלים</a>');
 patch('main.querySelector("h1").textContent = circuitName(c);','main.querySelector("h1").textContent = epCircuitTitle(c);');
 for(const suffix of ['item.id','action.dataset.id','duplicate.id'])patch('move("circuits/" + '+suffix+');','move(epCircuitPage() + "/" + '+suffix+');');
 patch('move("circuits");','move(epCircuitPage());');
 patch('${icon(key2)}<span>${label}</span>','${icon(({voltage:"current",breaker:"circuits",saved:"report"})[key2]||key2)}<span>${label}</span>');
 return next;
 }catch(error){console.warn("ElectroPro: using original calculation routes",error);return source;}
}
function mountDashboard() {
  const main=element('main'), nav=element('nav'), projects=element('projects');
  if (!main || !nav || main.dataset.dashboardMounted) return;
  main.dataset.dashboardMounted='1';
  const make=(tag,cls,value)=>{
    const n=document.createElement(tag);
    if(cls)n.className=cls;
    if(value!=null)n.textContent=value;
    return n;
  };
  const style=make('style');
  style.textContent=`
    .ep-home{margin:0 0 22px;color:#edf6fa}
    .ep-home-active{background:#0b1520;display:block}
    .ep-home-active .rail{position:static;height:auto;display:flex;flex-direction:row;justify-content:space-between;align-items:center;flex-wrap:wrap;padding:12px clamp(14px,3.2vw,46px);gap:12px}
    .ep-home-active .rail nav{display:none!important}
    .ep-home-active .rail-bottom{display:flex;align-items:center;margin:0;gap:4px}
    .ep-home-active .rail-version{display:none}
    .ep-home-active .rail-action{width:auto}
    .ep-home-active .footer{color:#a6bbc9}
    .ep-home-active .workspace{max-width:1200px;margin:auto}
    .ep-home-active .ep-home-welcome{border:1px solid #365765;background:linear-gradient(135deg,#132c3b,#1a3745)}
    .ep-home-active .ep-home-card{background:#1b2d3c;border-color:#304757;color:#fff}
    .ep-home-active .ep-home-card:hover{border-color:#72e7cf;box-shadow:0 8px 25px #0003}
    .ep-home-active .ep-home-icon{background:#264653;color:#72e7cf}
    .ep-home-active .ep-home-card small,.ep-home-active .ep-home-arrow{color:#a6bbc9}
    .ep-home-active .ep-home-admin,.ep-home-active .ep-home-tools{background:#1b2d3c;border-color:#304757;color:#fff}
    .ep-home-active .ep-home-admin small,.ep-home-active .ep-home-tools label{color:#a6bbc9}
    .ep-home-active .ep-home .button{background:#203746;border-color:#365765;color:#edf6fa}
    .ep-home-active .ep-home .button:hover{border-color:#72e7cf}
    .ep-home-active .ep-home select{background:#203746;border:1px solid #365765;color:#edf6fa;color-scheme:dark}
    .ep-home-active .ep-home-header h2{font-size:15px;font-weight:700;color:#b5ccda}
    .ep-home-section{margin-top:19px}
    .ep-home-stats{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:10px;margin-top:15px;border-top:1px solid #365765;padding-top:13px}
    .ep-home-stat{padding:4px 0;text-align:center}
    .ep-home-stat strong{display:block;font-size:25px;color:#72e7cf;font-variant-numeric:tabular-nums}
    .ep-home-stat small{color:#a6bbc9;font-size:12px;letter-spacing:0}
    .ep-home-select{display:flex;flex-wrap:wrap;gap:8px;align-items:center;margin-top:14px}
    .ep-home-select select{flex:1;min-width:0;font-size:16px;max-width:100%;padding:9px;border-radius:9px}
    .ep-home-select label{font-size:12px;color:#b5ccda}
    .ep-home-active .ep-home-overview{background:var(--panel);color:var(--ink)}
    main[data-ep-mode=voltage] .circuit-results{display:flex;flex-direction:column}
    main[data-ep-mode=voltage] .circuit-results>.result-summary:nth-child(2){order:-1}
    @media(min-width:601px){.ep-home-active .ep-home-grid{grid-template-columns:repeat(3,minmax(0,1fr))}}
    @media(max-width:600px){.ep-home-active .rail-bottom .rail-action span{display:none}.ep-home-active .rail{padding:10px 14px}.ep-home-active .ep-home-card{min-height:108px}}

    .ep-home-active .top,#ep-quote-entry,#access-admin{display:none!important}
    .access-admin-bar:not(:has(#access-update:not([hidden]))){display:none!important}
    .ep-home-active .access-admin-bar:not(:has(#access-update:not([hidden]))){display:none!important}
    .ep-home-active main{padding-top:20px}
    .ep-home-active main>.view>.hero{display:none}
    .ep-home-welcome{background:linear-gradient(120deg,#112131,#1b4350);color:#fff;border-radius:16px;padding:22px;margin-bottom:20px;box-shadow:var(--shadow)}
    .ep-home-welcome h1{color:#fff;margin:5px 0;font-size:clamp(24px,4vw,36px)}
    .ep-home-welcome p{color:#d5e7ec;font-size:13px;margin:0}
    .ep-home-welcome small{color:#80e8d2;font-weight:700;letter-spacing:.1em}
    .ep-home-tools{display:flex;flex-wrap:wrap;align-items:center;gap:8px;margin:15px 0 0;padding:12px;border:1px solid var(--line);border-radius:12px;background:var(--panel)}
    .ep-home-tools select{min-width:0;flex:1 1 145px;max-width:100%;font-size:16px}
    .ep-home-tools label{font-size:12px;color:var(--muted)}
    .ep-home-tools .button{font-size:12px;min-height:40px}
    .ep-home-overview{border:1px solid var(--line);background:var(--panel);border-radius:12px;padding:12px}
    .ep-home-overview>summary{cursor:pointer;font-weight:700;color:var(--ink);padding:4px}
    .ep-home-overview .metrics{margin:12px 0}
    @media(max-width:850px){.ep-home-active .rail nav{display:none!important}}
    @media(max-width:600px){.ep-home-active main{padding-top:14px}.ep-home-welcome{padding:16px;margin-bottom:16px}.ep-home-tools select{flex-basis:65%}}
    .ep-home-header{display:flex;align-items:end;justify-content:space-between;flex-wrap:wrap;gap:10px;margin:0 0 14px}
    .ep-home-header h2{font-size:clamp(20px,2.8vw,27px);margin:0 0 4px;letter-spacing:-.025em}
    .ep-home-header p{color:var(--muted);font-size:13px;margin:0}
    .ep-home-project{border:1px solid var(--line);background:var(--panel);border-radius:10px;padding:7px 12px;max-width:100%;overflow-wrap:anywhere;color:var(--muted);font-size:12px}
    .ep-home-project strong{color:var(--ink);margin-inline-start:6px}
    .ep-home-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,230px),1fr));gap:12px}
    .ep-home-card{display:grid;grid-template-columns:44px minmax(0,1fr) 18px;align-items:center;text-align:start;gap:12px;min-height:108px;padding:16px;color:var(--ink);background:var(--panel);border:1px solid var(--line);border-radius:14px;box-shadow:var(--shadow);transition:transform .16s,border-color .16s}
    .ep-home-card:hover{border-color:var(--accent);transform:translateY(-2px)}
    .ep-home-card:active{transform:none}
    .ep-home-icon{display:grid;place-items:center;width:44px;height:44px;background:var(--accent-soft);color:var(--accent-ink);border-radius:11px}
    .ep-home-icon svg{width:24px;height:24px}
    .ep-home-card strong{display:block;font-size:15px;margin-bottom:3px;line-height:1.35}
    .ep-home-card small{display:block;color:var(--muted);font-size:12px;line-height:1.5}
    .ep-home-arrow{font-size:23px;color:var(--muted)}
    .ep-home-admin{display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap;margin-top:14px;border:1px solid var(--line);border-radius:12px;background:var(--raised);padding:12px 15px}
    .ep-home-admin strong{display:block;font-size:14px}
    .ep-home-admin small{display:block;color:var(--muted);font-size:12px}
    @media(max-width:600px){
      .ep-home-grid{grid-template-columns:repeat(2,minmax(0,1fr));gap:9px}
      .ep-home-card{grid-template-columns:1fr auto;gap:8px;min-height:112px;padding:11px;align-content:start}
      .ep-home-icon{width:36px;height:36px}
      .ep-home-icon svg{width:20px;height:20px}
      .ep-home-copy{grid-column:1/-1;grid-row:2}
      .ep-home-arrow{grid-column:2;grid-row:1}
      .ep-home-card strong{font-size:14px}
      .ep-home-card small{font-size:11px}
    }
    @media(max-width:330px){.ep-home-grid{grid-template-columns:1fr}}
    @media(prefers-reduced-motion:reduce){.ep-home-card{transition:none}}
    @media print{.ep-home{display:none!important}}
  `;
  document.head.append(style);
  const label=n=>(n.textContent.trim()||n.getAttribute('aria-label')||n.title||'').trim();
  const isHome=n=>n.getAttribute('href')==='#dashboard'||/^(דשבורד|לוח בקרה|בית|ראשי|סקירה כללית|מסך הבית)$/.test(label(n));
  const desc=t=>{
    if(/מפל מתח/.test(t))return 'בדיקת מפל המתח ותכנון הזנה';
    if(/מבטח|הגנות/.test(t))return 'בחירת הגנה ובדיקת התאמה למעגל';
    if(/מעגל|כבל|חתך/.test(t))return 'תכנון, בחירת חתך ובדיקת מעגלים';
    if(/טבלאות|נוסחאות/.test(t))return 'נתוני ייחוס וטבלאות מקצועיות';
    if(/דוח|דו״ח|דו"ח/.test(t))return 'הפקת מסמכים ותוצאות';
    if(/פרויקט|שמור|היסטורי/.test(t))return 'גישה לעבודה ולנתונים הקיימים';
    return 'פתיחת סביבת העבודה';
  };
  let signature='';
  function render(){
    const view=main.querySelector(':scope > .view'), old=main.querySelector('#ep-home');
    const active=nav.querySelector('[aria-current="page"]');
    const home=active ? active.getAttribute('href')==='#dashboard' : location.hash==='#dashboard'||!location.hash;
    main.dataset.epMode=active?.getAttribute('href')?.slice(1)||'';
    const isHomeVisible=!!(home&&view&&!main.hidden);
    workspace.classList.toggle('ep-home-active',isHomeVisible);
    if(!home||!view){old?.remove();signature='';return;}
    if(main.hidden)return;
    const routes=[...nav.querySelectorAll('a[href],button')].filter(n=>!n.hidden&&!n.disabled&&label(n)&&!isHome(n)&&!/ניהול משתמשים|הצעות מחיר|יציאה/.test(label(n)));
    const quote=element('ep-quote-entry');
    const admin=currentMember?.role==='admin'&&!adminButton.hidden;
    const project=projects?.selectedOptions[0]?.textContent||'לא נבחר פרויקט';
    const choices=projects?[...projects.options].map(o=>[o.value,o.textContent]):[];
    const metrics=[...view.querySelectorAll('.metrics .metric')].map(n=>[n.querySelector('.metric-head span')?.textContent,n.querySelector('.value')?.textContent]);
    const next=JSON.stringify([routes.map(n=>[n.getAttribute('href'),label(n)]),!!quote,admin,project,choices,projects?.value,metrics]);
    if(old&&view.contains(old)&&signature===next)return;
    old?.remove();signature=next;
    const section=make('section','ep-home');section.id='ep-home';section.setAttribute('aria-labelledby','ep-home-title');
    const welcome=make('div','ep-home-welcome');
    welcome.append(make('small',null,'ENGINEERING WORKSPACE'),make('h1',null,'מרכז הבקרה'),make('p',null,'כל כלי התכנון והניהול החשמלי במקום אחד'));
    if(projects){
      const box=make('div','ep-home-select'), l=make('label',null,'פרויקט פעיל');l.htmlFor='ep-home-project-select';
      const select=make('select');select.id='ep-home-project-select';
      for(const [value,title] of choices){const opt=make('option',null,title);opt.value=value;select.append(opt);}
      select.value=projects.value;
      select.onchange=()=>{projects.value=select.value;projects.dispatchEvent(new Event('change',{bubbles:true}));};
      box.append(l,select);welcome.append(box);
    }
    const stats=make('div','ep-home-stats');
    for(const [title,value] of metrics.filter(([label])=>/מעגלים בפרויקט|בדיקות פתוחות/.test(label||''))){
      const item=make('div','ep-home-stat');item.append(make('strong',null,value||'—'),make('small',null,title));stats.append(item);
    }
    if(stats.childElementCount)welcome.append(stats);
    section.append(welcome);
    welcome.querySelector('h1').id='ep-home-title';
    let grid;
    function group(title){
      const block=make('section','ep-home-section'),head=make('div','ep-home-header');head.append(make('h2',null,title));block.append(head);
      grid=make('div','ep-home-grid');block.append(grid);section.append(block);
    }
    function card(title,detail,action,source){
      const btn=make('button','ep-home-card');btn.type='button';
      const icon=make('span','ep-home-icon');icon.setAttribute('aria-hidden','true');
      const original=source?.querySelector('svg');
      if(original){const copy=original.cloneNode(true);copy.removeAttribute('id');copy.setAttribute('aria-hidden','true');icon.append(copy);}
      else{
        const svg=document.createElementNS('http://www.w3.org/2000/svg','svg');
        for(const [k,v] of Object.entries({viewBox:'0 0 24 24',fill:'none',stroke:'currentColor','stroke-width':'1.7','stroke-linecap':'round','stroke-linejoin':'round'}))svg.setAttribute(k,v);
        const p=document.createElementNS('http://www.w3.org/2000/svg','path');
        p.setAttribute('d',source?'M13 2 4 14h7l-1 8 10-13h-7z':'M7 3h7l5 5v13H5V3h2m7 0v6h5M8 13h8m-8 4h6');svg.append(p);icon.append(svg);
      }
      const copy=make('span','ep-home-copy');copy.append(make('strong',null,title),make('small',null,detail));
      const arrow=make('span','ep-home-arrow','‹');arrow.setAttribute('aria-hidden','true');
      btn.append(icon,copy,arrow);btn.addEventListener('click',action);grid.append(btn);
    }
    const routeTitles={'#circuits':['מעגלים','תכנון וניהול מעגלים'],'#voltage':['חישוב מפל מתח','בדיקת מפל מתח ובחירת כבל'],'#current':['מחשבון זרם','חישוב זרם עבודה'],'#breaker':['מבטח למעגל','בחירת הגנה ובדיקת התאמה'],'#reference':['טבלאות ונוסחאות','מידע הנדסי ונתוני ייחוס'],'#saved':['חישובים שמורים','מעגלים בפרויקט הפעיל'],'#report':['דוח פרויקט','הפקת דוח וייצוא']};
    const addRoute=(route)=>{
      const copy=routeTitles[route.getAttribute('href')]||[label(route),desc(label(route))];
      card(copy[0],copy[1],()=>{
        const target=[...nav.querySelectorAll('a[href],button')].find(n=>n.getAttribute('href')===route.getAttribute('href')&&label(n)===label(route));
        (target||route).click();
      },route);
    };
    const business=routes.filter(n=>n.getAttribute('href')==='#report');
    group('כלי תכנון וחישוב');
    for(const route of routes.filter(n=>!business.includes(n)))addRoute(route);
    if(business.length||quote){
      group('ניהול עסק ומסמכים');
      for(const route of business)addRoute(route);
      if(quote)card('הצעות מחיר','הצעות, מחירון ופרטי עסק',()=>element('ep-quote-entry')?.click());
    }
    const tools=make('div','ep-home-tools');
    const newProject=make('button','button secondary','+ פרויקט חדש');newProject.type='button';newProject.onclick=()=>element('new-project')?.click();
    const logout=make('button','button secondary','יציאה');logout.type='button';logout.onclick=()=>element('access-logout')?.click();
    tools.append(newProject,logout);section.append(tools);
    if(admin){
      const block=make('div','ep-home-admin'),copy=make('div');
      copy.append(make('strong',null,'ניהול האפליקציה'),make('small',null,'משתמשים והרשאות גישה'));
      const btn=make('button','button secondary','ניהול משתמשים');btn.type='button';
      btn.onclick=()=>{if(currentMember?.role==='admin'&&!adminButton.hidden)void openAdmin();};
      block.append(copy,btn);section.append(block);
    }
    view.prepend(section);
    if(!view.querySelector(':scope > .ep-home-overview')){
      const nodes=[...view.children].filter(n=>n.matches('.metrics,.grid-main'));
      if(nodes.length){
        const details=make('details','ep-home-overview');
        details.append(make('summary',null,'סקירת הפרויקט ונתוני הבקרה'),...nodes);
        view.append(details);
      }
    }
  }
  const observer=new MutationObserver(render);
  observer.observe(main,{childList:true,subtree:true,attributes:true,attributeFilter:['hidden']});
  observer.observe(nav,{childList:true,subtree:true});
  observer.observe(adminButton,{attributes:true,attributeFilter:['hidden']});
  if(projects){observer.observe(projects,{childList:true,subtree:true});projects.addEventListener('change',render);}
  addEventListener('hashchange',render);render();
}
