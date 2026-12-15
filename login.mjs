import settings from './auth-config.mjs';
import {memberName,selectMembers,membersCsv,neverSignedIn} from './admin-utils.mjs';
import {createActivityTracker} from './activity-client.mjs';
import {createUsageTracker,calculationMetrics} from './usage-client.mjs';
import {mountUsageReport} from './usage-report.mjs';
import { mountQuotes } from './quotation.mjs?v=252';
import { adaptEngineeringRoutes } from './engineering-routes.mjs?v=252';
import { mountIpReference } from './ip-reference.mjs';
import { mountQuickVoltage } from './quick-voltage.mjs';
import { mountCompactVoltage } from './compact-voltage.mjs?v=252';
import {mountShortCircuit} from './short-circuit-ui.mjs?v=252';
import { mountDashboard } from './dashboard.mjs?v=252';
import {mountAppRoutes} from './app-routes.mjs?v=252';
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
let access, activityTracker,usageTracker,usageReport;
let referenceRoute=false,calcTimer,calcEvents=new Set();
const track=(...events)=>usageTracker?.record(currentMember?.id,events);
function queueCalculation(result){
  if(!running||!currentMember)return;
  for(const key of calculationMetrics(result))calcEvents.add(key);
  clearTimeout(calcTimer);calcTimer=setTimeout(flushCalculation,1500);
}
function flushCalculation(){clearTimeout(calcTimer);if(calcEvents.size)track(...calcEvents);calcEvents.clear();}
function trackReference(){const next=location.hash.split('/')[0]==='#reference';if(next&&!referenceRoute)track('reference');referenceRoute=next;}
let memberRows=[];
const adminFilters=element('access-admin-filters');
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
  if(!location.hash)history.replaceState(history.state,'','#dashboard');
  globalThis.electroProWorkspace = { id:member.id,migrateLocal:!offline && member.role === 'admin' };
  globalThis.electroProRecordCalculation=queueCalculation;
  globalThis.electroProRecordPdfRequest=()=>track('pdf');
  const url = URL.createObjectURL(new Blob([adaptEngineeringRoutes(source)],{type:'text/javascript'}));
  try { await import(url); } finally { URL.revokeObjectURL(url); }
  currentMember = member;
  mountQuotes(access,track);
  mountIpReference();
  running = true;
  activityTracker.record(member.id,{force:true});
  track('opens',...(offline?['offline_opens']:[]));
  if(!offline){void activityTracker.sync(member.id);void usageTracker.sync(member.id);}
  workspace.inert = false;
  element('workspace-skip').onclick=event=>{event.preventDefault();const target=workspace.querySelector('.eq-panel:not([hidden])')||element('main');target.tabIndex=-1;target.focus();};
  workspace.hidden = false;
  gate.hidden = true;
  element('workspace-skip').hidden = false;
  adminButton.hidden = member.role !== 'admin';
  const openShortCircuit=mountShortCircuit({access,track,getMember:()=>currentMember});
  mountAppRoutes();
  mountDashboard({workspace,adminButton,getMember:()=>currentMember,openAdmin,openShortCircuit});
  try { mountQuickVoltage(track); } catch(error) { console.warn('ElectroPro: quick voltage unavailable',error); }
  try { mountCompactVoltage(); } catch(error) { console.warn('ElectroPro: compact voltage unavailable',error); }
  const releaseLabel=document.createElement('span');
  releaseLabel.textContent='גרסה 2.4.26';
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
      activityTracker.record(currentMember.id);
      void activityTracker.sync(currentMember.id);
      track();void usageTracker.sync(currentMember.id);
    } else if (!access.offlineMember()) {
      workspace.hidden = true;
      workspace.inert = true;
      location.reload();
    } else {
      activityTracker.record(currentMember?.id);track();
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
    } else {
      activityTracker.record(currentMember?.id);track();
    }
  } finally {
    validating = false;
  }
}

async function endSession() {
  flushCalculation();
  if(navigator.onLine&&currentMember)void usageTracker.sync(currentMember.id,{force:true});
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
  const originalLabel=button.textContent;button.textContent='שומר סיסמה ונכנס…';passwordForm.setAttribute('aria-busy','true');
  status.textContent='שומר את הסיסמה החדשה…';
  let changed=false;
  try {
    const {currentPassword,password,confirmPassword}=Object.fromEntries(new FormData(passwordForm));
    if(password!==confirmPassword){status.textContent='הסיסמאות אינן תואמות. נסה שוב.';button.disabled=false;return;}
    await access.admin('set-password',{currentPassword,password});changed=true;
    status.textContent='הסיסמה נשמרה. טוען את סביבת העבודה…';
    const member=await access.profile();
    if(member.needs_password){screen('הסיסמה נשלחה. בדוק מחדש את מצב החשבון לפני ניסיון נוסף.');return;}
    await start(member);
    passwordForm.reset();
  } catch(error) {
    if(changed){passwordForm.reset();screen('הסיסמה נשמרה אך טעינת המערכת לא הושלמה. לחץ על בדיקה מחדש.');}
    else if(!navigator.onLine||!error.status)screen('לא ניתן היה להשלים את הבקשה. בדוק את החיבור לרשת ונסה שוב.','password');
    else screen('שמירת הסיסמה לא הושלמה. בדוק את הסיסמה הזמנית ואת דרישות הסיסמה החדשה.','password');
  } finally {
    button.disabled = false;button.textContent=originalLabel;passwordForm.removeAttribute('aria-busy');
  }
});

const signedInAt = new Intl.DateTimeFormat('he-IL',{dateStyle:'short',timeStyle:'short',timeZone:'Asia/Jerusalem'});
function formattedDate(value){
  const d=new Date(value);
  return value&&Number.isFinite(d.getTime())?signedInAt.format(d):'לא זמין';
}
function visibleMembers(){
  return selectMembers(memberRows,{
    query:element('access-member-search').value,
    status:element('access-member-status').value,
    activity:element('access-member-activity').value,
    sort:element('access-member-sort').value
  });
}
function renderMembers(){
  memberList.replaceChildren();
  if(!adminDialog.open||currentMember?.role!=='admin'||!navigator.onLine)return;
  const members=visibleMembers();
  element('access-member-count').textContent=members.length+' מתוך '+memberRows.length+' משתמשים';
  element('access-member-export').disabled=!members.length;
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
      const name=document.createElement('strong');
      name.dir='auto';name.textContent=memberName(member);
      if(name.textContent)label.append(name);
      label.append(email,badge);
      if (Object.hasOwn(member,'last_sign_in_at')) {
        const activity = document.createElement('small');
        activity.className = 'admin-activity';
        const date = new Date(member.last_sign_in_at);
        activity.textContent = member.last_sign_in_at && Number.isFinite(date.getTime()) ?
          'כניסה אחרונה · '+signedInAt.format(date) : 'טרם נרשמה כניסה';
        details.append(activity);
      }
      if(!Object.hasOwn(member,'last_sign_in_at')){
        const activity=document.createElement('small');activity.className='admin-activity';
        activity.textContent='התחברות אחרונה · הנתון אינו זמין כרגע';details.append(activity);
      }
      for(const [caption,value] of [
        ['הצטרפות',member.created_at],
        ['פעילות אחרונה מדווחת',member.last_activity_at],
        ['סנכרון אחרון',member.last_synced_at]
      ]){
        const line=document.createElement('small');line.className='admin-activity';
        line.textContent=caption+' · '+formattedDate(value);details.append(line);
      }
      details.prepend(label);
      item.append(details);
      const controls = document.createElement('div');
      controls.className = 'admin-member-actions';
      let editForm;
      if (member.role === 'member') {
        editForm=document.createElement('form');
        editForm.className='admin-member-password admin-member-edit';
        editForm.hidden=true;
        const makeField=(caption,name,type,value,maxLength)=>{
          const label=document.createElement('label'),input=document.createElement('input');
          label.textContent=caption;input.name=name;input.type=type;input.value=value||'';
          input.required=true;input.maxLength=maxLength;input.autocomplete='off';
          if(type==='email')input.dir='ltr';else input.dir='auto';
          label.append(input);editForm.append(label);return input;
        };
        const first=makeField('שם פרטי','firstName','text',member.first_name,80);
        makeField('שם משפחה','lastName','text',member.last_name,80);
        makeField('דוא״ל לכניסה','email','email',member.email,254);
        const save=document.createElement('button');save.type='submit';save.className='button primary';save.textContent='שמירת פרטים';
        const cancelEdit=document.createElement('button');cancelEdit.type='button';cancelEdit.className='button secondary';cancelEdit.textContent='ביטול';
        const edit=document.createElement('button');edit.type='button';edit.className='button secondary';edit.textContent='עריכת פרטים';
        edit.onclick=()=>{editForm.hidden=false;first.focus();};
        cancelEdit.onclick=()=>{editForm.reset();editForm.hidden=true;edit.focus();};
        editForm.append(save,cancelEdit);
        editForm.onsubmit=async event=>{
          event.preventDefault();
          const data=Object.fromEntries(new FormData(editForm));
          if(data.email.trim().toLowerCase()!==member.email.toLowerCase()&&!confirm('לשנות את כתובת הכניסה עבור '+member.email+'?'))return;
          save.disabled=true;
          try{await access.admin('edit-member',{id:member.id,...data});await loadMembers();adminStatus.textContent='פרטי המשתמש עודכנו.';}
          catch{adminStatus.textContent='עדכון הפרטים נכשל. בדוק את השם ואת כתובת המייל.';}
          finally{save.disabled=false;}
        };
        controls.append(edit);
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
      if(editForm)item.append(editForm);
      memberList.append(item);
  }
  if(!members.length){
    const empty=document.createElement('li');empty.textContent='לא נמצאו משתמשים מתאימים.';memberList.append(empty);
  }
}
let loadGeneration=0;
async function loadMembers(){
  const attempt=++loadGeneration;
  createForm.hidden=true;adminFilters.hidden=true;memberRows=[];memberList.replaceChildren();
  if(currentMember?.role!=='admin'||!adminDialog.open)return;
  if(!navigator.onLine){adminStatus.textContent='כדי לנהל משתמשים, התחבר לאינטרנט.';return;}
  adminStatus.textContent='טוען חשבונות…';
  try{
    const {members}=await access.admin('list');
    if(attempt!==loadGeneration||!adminDialog.open||currentMember?.role!=='admin')return;
    if(!Array.isArray(members))throw new Error('members');
    memberRows=members;adminFilters.hidden=false;createForm.hidden=false;renderMembers();adminStatus.textContent='';
  }catch{
    if(attempt===loadGeneration)adminStatus.textContent='לא ניתן לטעון את החשבונות. בדוק את החיבור ואת הרשאת המנהל.';
  }
}
element('access-member-search').addEventListener('input',renderMembers);
for(const id of ['access-member-status','access-member-activity','access-member-sort'])element(id).addEventListener('change',renderMembers);
element('access-member-export').onclick=()=>{
  if(currentMember?.role!=='admin'||!adminDialog.open||!navigator.onLine)return;
  const rows=visibleMembers();if(!rows.length)return;
  const url=URL.createObjectURL(new Blob([membersCsv(rows)],{type:'text/csv;charset=utf-8'}));
  const a=document.createElement('a');a.href=url;a.download='ElectroPro-users-'+new Date().toISOString().slice(0,10)+'.csv';
  document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),1000);
};

function showTemporaryPassword(account) {
  issued.querySelector('output').textContent = account.email+' / '+account.password;
  inviteText=['ברוכים הבאים ל-ElectroPro ⚡','החשבון שלך מוכן.','קישור: '+new URL('./',location.href).href,'מייל: '+account.email,'סיסמה זמנית: '+account.password,'בכניסה הראשונה יש לבחור סיסמה אישית. נא להשיב להודעה זו עם מספר הטלפון שלך.'].join('\n');
  element('access-copy-status').textContent='';
  issued.hidden = false;
  issued.scrollIntoView({block:'nearest'});
}

async function openAdmin() {
  if(location.hash!=='#dashboard'&&location.hash!=='')return;
  if (currentMember?.role !== 'admin'||!currentMember.active||currentMember.needs_password) return;
  if (!adminDialog.open) adminDialog.showModal();
  await loadMembers();
  if(currentMember?.role==='admin'&&adminDialog.open)void usageReport.load();
}
adminButton.onclick = () => void openAdmin();
element('access-admin-close').onclick = () => adminDialog.close();
adminDialog.addEventListener('close',()=>{
  issued.querySelector('output').textContent = '';inviteText='';element('access-copy-status').textContent='';
  issued.hidden = true;
  ++loadGeneration;memberRows=[];adminFilters.hidden=true;
  memberList.replaceChildren();
  createForm.reset();
});
createForm.addEventListener('submit',async event=>{
  event.preventDefault();
  const action = createForm.querySelector('button');
  if (action.disabled) return;
  action.disabled = true;
  try {
    const account = await access.admin('create',Object.fromEntries(new FormData(createForm)));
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
    else if (!gate.querySelector('form:not([hidden]) input:focus')&&!gate.querySelector('form[aria-busy=true]')&&!gate.querySelector('button[type=submit]:disabled')) location.reload();
  });
  updateButton.onclick = () => {
    if (confirm('לפתוח את הגרסה החדשה? שמור תחילה שינויים פתוחים.')) location.reload();
  };
  navigator.serviceWorker.register('./sw.js',{updateViaCache:'none'}).catch(()=>{});
}
try {
  access = createAccess(settings);
  activityTracker=createActivityTracker(access);
  usageTracker=createUsageTracker(access);
  usageReport=mountUsageReport({access,root:element('access-usage-report'),isAdmin:()=>currentMember?.role==='admin'&&!currentMember.needs_password,dialog:adminDialog,getMembers:()=>memberRows});
  addEventListener('hashchange',trackReference);
  addEventListener('pagehide',flushCalculation);
  let hiddenAt=0;
  document.addEventListener('visibilitychange',()=>{if(document.hidden){flushCalculation();hiddenAt=Date.now();}else if(running&&hiddenAt&&Date.now()-hiddenAt>=300000){track('opens',...(!navigator.onLine?['offline_opens']:[]));hiddenAt=0;}});
  addEventListener('error',()=>{if(running)track('errors_runtime');});
  addEventListener('unhandledrejection',()=>{if(running)track('errors_runtime');});
  document.addEventListener('visibilitychange',verifyActive);
  addEventListener('online',async ()=>{
    if (running) {
      await verifyActive();
      if(currentMember?.active&&!currentMember.needs_password){void activityTracker.sync(currentMember.id,{force:true});void usageTracker.sync(currentMember.id,{force:true});}
      if (adminDialog.open && currentMember?.role === 'admin') await loadMembers();
    } else if (access.session() && !retry.hidden) void resume();
  });
  addEventListener('offline',()=>{ if (adminDialog.open){void loadMembers();usageReport.clear();} });
  setInterval(verifyActive,120000);
  void resume();
} catch {
  screen('עדיין לא הוגדר שירות הכניסה.','unconfigured');
}

