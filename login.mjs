import settings from './auth-config.mjs';
import { mountQuotes } from './quotation.mjs';
import { AccessError, createAccess, runtimeStore } from './access-client.mjs';

const element = id => document.getElementById(id);
const gate = element('access-gate'), workspace = element('protected-workspace');
const login = element('access-login'), passwordForm = element('access-password');
const status = element('access-status'), title = element('access-title'), retry = element('access-retry');
const adminDialog = element('access-admin-dialog'), adminStatus = element('access-admin-status');
const adminButton = element('access-admin'), memberList = element('access-members');
const issued = element('access-issued'), createForm = element('access-create');
const cached = 'caches' in globalThis ? runtimeStore(caches, new URL('./',location.href).href) : null;
let access;
let running = false;
let validating = false;
let currentMember;
let manageOnEntry = new URLSearchParams(location.search).get('manage') === '1';

function screen(message, mode = 'retry') {
  status.textContent = message;
  title.textContent = mode === 'password' ? 'החלפת סיסמה זמנית' : 'כניסה לאפליקציה';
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
  globalThis.electroProWorkspace = { id:member.id,migrateLocal:!offline && member.role === 'admin' };
  const url = URL.createObjectURL(new Blob([source],{type:'text/javascript'}));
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
  const button = login.querySelector('button');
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
    await access.admin('set-password',Object.fromEntries(new FormData(passwordForm)));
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
    memberList.replaceChildren();
    for (const member of members) {
      const item = document.createElement('li'), label = document.createElement('span');
      const state = member.role === 'admin' ? 'מנהל' : !member.active ? 'חסום' : member.needs_password ? 'ממתין לכניסה ראשונה' : 'פעיל';
      label.textContent = member.email+' · '+state;
      if (Object.hasOwn(member,'last_sign_in_at')) {
        const activity = document.createElement('small');
        activity.className = 'admin-activity';
        const date = new Date(member.last_sign_in_at);
        activity.textContent = member.last_sign_in_at && Number.isFinite(date.getTime()) ?
          'כניסה אחרונה · '+signedInAt.format(date) : 'טרם נרשמה כניסה';
        label.append(activity);
      }
      item.append(label);
      if (member.role === 'member') {
        const button = document.createElement('button');
        button.className = 'button secondary';
        button.textContent = member.active ? 'חסימת גישה' : 'הפעלת גישה';
        button.onclick = async () => {
          button.disabled = true;
          try { await access.admin('set-active',{id:member.id,active:!member.active}); await loadMembers(); }
          catch { adminStatus.textContent = 'שינוי הגישה לא הושלם.'; button.disabled = false; }
        };
        item.append(button);
      }
      memberList.append(item);
    }
    adminStatus.textContent = '';
    createForm.hidden = false;
  } catch {
    adminStatus.textContent = 'לא ניתן לטעון את החשבונות. בדוק את החיבור ואת הרשאת המנהל.';
  }
}

async function openAdmin() {
  if (currentMember?.role !== 'admin') return;
  if (!adminDialog.open) adminDialog.showModal();
  await loadMembers();
}
adminButton.onclick = () => void openAdmin();
element('access-admin-close').onclick = () => adminDialog.close();
adminDialog.addEventListener('close',()=>{
  issued.querySelector('output').textContent = '';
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
      issued.querySelector('output').textContent = account.email+' / '+account.password;
      issued.hidden = false;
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
    if (persistent && !running && !document.activeElement?.matches('input[type=password]')) location.reload();
  });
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

/* IP reference: Israeli Electricity Regulations, KT 5474 (1992), p. 6.
   Kept in the reference view only; does not alter the calculation runtime. */
function mountIpReference() {
  const main = document.getElementById('main');
  if (!main || main.dataset.ipReferenceMounted) return;
  main.dataset.ipReferenceMounted = '1';
  const groups = [
    ['ספרה ראשונה – מוצקים ומגע בחלקים חיים', ['ספרה','משמעות'], [
      ['0','ללא הגנה'],['1','גופים מוצקים מעל 50 מ״מ'],['2','גופים מוצקים מעל 12 מ״מ (לפי הטבלה שבתקנות)'],
      ['3','גופים מוצקים מעל 2.5 מ״מ'],['4','גופים מוצקים מעל 1 מ״מ'],['5','הגנה מפני הצטברות אבק מזיקה'],['6','אטימות לאבק']]],
    ['ספרה שנייה – חדירת מים', ['ספרה','משמעות'], [
      ['0','ללא הגנה'],['1','טפטוף אנכי'],['2','טפטוף כשהמעטפת מוטה עד 15°'],['3','גשם'],
      ['4','התזת מים'],['5','סילון מים'],['6','סילון מים חזק'],['7','טבילה זמנית'],['8','אטימות למים בתנאי הבדיקה']]],
    ['ספרה שלישית – פגיעות מכניות (סימון ישן)', ['ספרה','מסת ההולם','גובה'], [
      ['0','ללא הגנה','—'],['1','150 גרם','15 ס״מ'],['2','150 גרם','25 ס״מ'],['3','250 גרם','20 ס״מ'],
      ['5','500 גרם','40 ס״מ'],['7','1.5 ק״ג','40 ס״מ'],['9','5 ק״ג','40 ס״מ']]]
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
    const summary=el('summary','דרגות הגנה IP – תקנות החשמל'); summary.style.fontSize='18px';
    details.append(summary);
    details.addEventListener('toggle',()=>{ expanded=details.open; });
    details.append(el('p','סיכום טבלת IPXXX לפי ת״י 981 שבתוספת לתקנות החשמל (מעגלים סופיים), קובץ התקנות 5474, 5.10.1992, עמ׳ 6.','subtle'));
    details.append(el('p','הספרה הראשונה מציינת מוצקים ומגע; השנייה מים; השלישית פגיעות מכניות לפי הסימון הישן. X מציין דרגה שלא צוינה. בסימון IEC 60529 המודרני יש שתי ספרות אופייניות; פגיעות מכניות מסומנות בנפרד לפי IEC 62262 (IK).','subtle'));
    for (const [title, headers, rows] of groups) {
      const sub=el('details'); sub.append(el('summary',title),makeTable(headers,rows)); details.append(sub);
    }
    const example=el('details'); example.append(el('summary','דוגמאות לקריאת סימון'));
    example.append(makeTable(['סימון','פירוש'],[['IP44','מוצקים מעל 1 מ״מ והתזת מים'],['IP55','הגנה מאבק מזיק ומסילוני מים'],['IP65','אטימות לאבק וסילוני מים'],['IP559 (ישן)','הגנה מאבק ומסילון מים; הולם 5 ק״ג מגובה 40 ס״מ']]));
    example.append(el('p','הדירוג אינו אישור התאמה לכל תנאי התקנה. טבילה אינה בהכרח מעידה על עמידות בסילוני מים.','subtle')); details.append(example);
    const sources=el('p');
    for (const [label,url] of [['הטבלה המקורית בקובץ התקנות','https://olaw.org.il/takanot/takanot-5474.pdf#page=6'],['IEC 60529','https://webstore.iec.ch/en/publication/2452'],['IEC 62262 (IK)','https://webstore.iec.ch/en/publication/71109']]) {
      if(sources.childNodes.length) sources.append(document.createTextNode(' · '));
      const a=el('a',label); a.href=url; a.target='_blank'; a.rel='noopener noreferrer'; sources.append(a);
    }
    details.append(sources); panel.append(details); heading.after(panel);
  }
  renderIp();
  new MutationObserver(renderIp).observe(main,{childList:true});
}
