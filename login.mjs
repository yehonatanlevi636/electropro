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
  issued.hidden = false;
  issued.scrollIntoView({block:'nearest'});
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
