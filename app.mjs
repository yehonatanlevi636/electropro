import { evaluateProject, loadCurrent, limit, tripNames } from './engine.mjs';
import { buriedGaps } from './reference.mjs';
import { h, fmt, icon, btn, notice, panel, table, badge, line, checkBadge, fields, field, group, referenceView } from './ui.mjs';
import { fresh, newProject, cleanProject, restore, persist, download, csvCell } from './projects.mjs';

const main = document.querySelector('#main');
const nav = document.querySelector('#nav');
const dialog = document.querySelector('#dialog');
const select = document.querySelector('#projects');
const importControl = document.querySelector('#import');
const toast = document.querySelector('#toast');
const state = restore();
const pages = {dashboard:'���� ����',circuits:'������',current:'������ ���',reference:'������ ��������',report:'��� ������'};
const filters = {query:'', status:''};
let tableId = 1;
let installEvent;
let toastTimer;
let offlineReady = false;
let currentInput = { phase:'1', power:'', pf:'', volts:'' };

const project = () => state.projects.find(p=>p.id===state.active);
const circuitName = c => c.name.trim() || '���� ��� ��';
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
  if (!persist(state)) tell('������ �� ����� �����. ������ ����� JSON ���� �������.');
};

function heading(title, description, action = '') {
  return `<div class="section-title"><div><h1>${title}</h1><p class="subtle">${description}</p></div>${action}</div>`;
}

const newButton = () => btn('add','���� ���','primary','plus');
const editButton = c => btn('edit','�����','small secondary','',`data-id="${h(c.id)}" aria-label="����� ${h(circuitName(c))}"`);
const drop = value => fmt(value,'%');
const terms = (result, compact = false) => {
  const p = result.protection, v = result.voltage, s = result.short;
  return [
    ['��� ����� Ib',fmt(result.ib,'A')],['��� ����� Iz',fmt(p.iz,'A')],
    ['��� ����� I'z',fmt(p.corrected,'A')],['��� ����� I2',fmt(p.i2,'A')],
    ['���� ����', fmt(v?.active,'V')],['���� ������', fmt(v?.reactive,'V')],
    ['��� �����', `${drop(v?.percent)} � ${fmt(v?.volts,'V')}`],
    ['��� �����',drop(result.accumulated)],
    ['��� ����',fmt(result.candidate?.size,'mm�')],
    ...compact ? [] : [['���� ��� k',fmt(s.k)],['��� ��� ����',fmt(s.maxTime,'s')],['������ ����� �����',fmt(s.kEnergy,'A�s')]]
  ];
};

function circuitTable(circuits, results) {
  if (!circuits.length) return '<p class="empty">��� ������ �����.</p>';
  return table(['����','��� �����','��� ������','��� �����','��� �����','�����','�����'],
    circuits.map(c=>{
      const r = results.get(c.id);
      return [`<strong>${h(circuitName(c))}</strong>`,fmt(r.ib,'A'),fmt(r.size,'mm�'),drop(r.voltage?.percent),
        drop(r.accumulated),badge(r.status),editButton(c)];
    }));
}

function dashboard(p, results) {
  const entries = p.circuits.map(c=>[c,results.get(c.id)]);
  const sorted = entries.filter(([,r])=>r.voltage).sort(([,a],[,b])=>b.voltage.percent-a.voltage.percent).slice(0,5);
  const failures = entries.filter(([,r])=>r.failures);
  const pending = entries.filter(([,r])=>r.pending);
  const metrics = [
    ['������ �������',fmt(entries.length),'circuits','�� ������� �������'],
    ['������ �� �����',fmt(failures.length),'alert','��� ���� ������ �������'],
    ['������ ������',fmt(pending.reduce((sum,[,r])=>sum+r.pending,0)),'clock',`�?${pending.length} ������`],
    ['��� ����� ����',drop(sorted[0]?.[1].voltage.percent),'activity','����� ������ ������ 3%']
  ];
  const chart = sorted.length ? sorted.map(([c,r])=>`<div class="chart-row"><div class="chart-label"><span>${h(circuitName(c))}</span><b>${drop(r.voltage.percent)}</b></div><div class="track ${r.voltage.percent>limit?'over':''}"><span style="--w:${Math.min(100,r.voltage.percent/limit*100)}%"></span></div></div>`).join('') : '<p class="subtle">��� ��� ����� ���� ���� ������ �����.</p>';
  const alerts = [...failures,...pending.filter(([,r])=>!r.failures)].slice(0,6).map(([c,r])=>{
    const why = r.checks.filter(([ok])=>r.failures ? ok === false : ok === null).map(([,label])=>label).join(' � ');
    return `<button type="button" class="alert" data-action="edit" data-id="${h(c.id)}"><strong>${h(circuitName(c))}</strong> ${badge(r.status)}<small>${h(why)}</small></button>`;
  }).join('') || '<p class="subtle">��� ������ �� ������ ������ �����.</p>';
  return `<section class="hero"><div><h1>���� ����</h1><p>${h(p.name)} � ���� �����, ���� ��� ������ ���</p></div>${newButton()}</section>
    <div class="metrics">${metrics.map(([label,value,glyph,note])=>`<div class="metric"><div class="metric-head"><span>${label}</span>${icon(glyph)}</div><strong class="value">${value}</strong><small>${note}</small></div>`).join('')}</div>
    <div class="grid-main">
      <div class="stack">
        ${panel('������ �������',circuitTable(p.circuits.slice(0,7),results) + (p.circuits.length>7 ? '<div class="panel-body"><a href="#circuits">��� �������</a></div>' : ''),'������ ��� ��� ������ ������ ��� ����')}
      </div>
      <div class="stack">
        ${panel('������ ������� ������',`<div class="panel-body">${alerts}</div>`)}
        ${panel('���� ���� ������� �����',`<div class="panel-body">${chart}</div>`,'�� ����� ������, ��� ��� �����')}
      </div>
    </div>`;
}

function listRows(p, results) {
  const query = filters.query.trim().toLowerCase();
  return circuitTable(p.circuits.filter(c => circuitName(c).toLowerCase().includes(query) &&
    (!filters.status || (filters.status === 'pending' ? results.get(c.id).pending : results.get(c.id).status === filters.status))),results);
}

function circuitList(p, results) {
  return heading('������','�����, ����� ������� ����� ��� ���� �������',newButton()) +
    panel('����� �������',`<div class="panel-body filters"><input id="filter-query" type="search" aria-label="����� ��� �� ����" placeholder="����� ����" value="${h(filters.query)}"><select id="filter-status" aria-label="����� ��� ���">
    ${[['','�� ������'],['fail','�� �����'],['pending','������ ������'],['pass','���� �������']].map(([value,label])=>`<option value="${value}" ${value===filters.status?'selected':''}>${label}</option>`).join('')}</select></div><div id="circuit-list">${listRows(p,results)}</div>`);
}

function resultsView(r) {
  const missing = r.previous === null ? notice('���� ����� ���. ���� ��� ������ ������ �� ���� ������ ����.') : '';
  const issue = r.short.relation ? notice('��� ���� ������ ���� ������ ���� ���� ������. ���� �� ����.') : '';
  const rcd = r.short.timeRaw > 5 ? notice('���� ��� ������ ���� ������ ���� �?5 �����. ���� �� ������ ����� ��� ���� ��� ���� 10(�).') : '';
  const choice = r.candidate ? `<p class="subtle">${r.candidate.reason}</p>${r.candidate.size !== null && r.candidate.size !== r.size ? btn('use-section','���� ���� �����','small secondary') : ''}` : '';
  const ratings = r.breakerOptions.map(x=>`<option value="${x}">${x} A</option>`).join('');
  const protector = ratings ? `<label class="field"><span>����� ������ ������� ���� �����</span><select id="apply-rating"><option value="">����� ��� ����</option>${ratings}</select><small>��� ����� ���� ���. ����� ���� ������ ��� ����� ���� ������.</small></label>` : '';
  return `${badge(r.status)}${r.coeff ? line('���� ����� c',fmt(r.coeff.factor)) : ''}
    ${terms(r).map(([label,value])=>line(label,value)).join('')}
    ${missing}${issue}${rcd}${choice}${protector}
    <div style="margin-top:14px"><h3>������ ���� ���</h3>${r.checks.map(([status,label,detail])=>`<div class="result-line"><span>${label}<br><small class="subtle">${detail}</small></span>${checkBadge(status)}</div>`).join('')}</div>`;
}

function parents(p,c) {
  const byId = new Map(p.circuits.map(other=>[other.id,other]));
  const options = [['','��� ���� ����']];
  for (const other of p.circuits) {
    const seen = new Set();
    let id = other.id;
    while (id && id !== c.id && !seen.has(id)) {
      seen.add(id);
      id = byId.get(id)?.parent;
    }
    if (id !== c.id) options.push([other.id,circuitName(other)]);
  }
  if (c.parent && !options.some(([id])=>id === c.parent)) options.push([c.parent,'���� ���� ��� �� �����']);
  return options;
}

function circuitEdit(p,c,r) {
  const shown = keys=>keys.map(key=>field(key,c)).join('');
  const air = c.method !== '6';
  const tableFactors = c.correctionMode === 'table';
  const gap = buriedGaps[Number(c.group)-5];
  const groups = fields.group[2].filter(([id])=>id==='' || (air ? id<5 : id>=5));
  const corrections = tableFactors ? shown(['ambient']) + (air ? '' : shown(['ground']) + (c.ground==='direct' ? shown(['soil']) : ''))
    + field('group',c,groups) + (c.group==='' ? '' : shown(['groupCount'])) + (gap ? field('gap',c,[['','���� �����'],...gap.map(x=>[x,x])]) : '') : shown(['factor']);
  return heading(h(circuitName(c)),'����� ������ ������ ���� �����',`<div class="actions"><a class="button secondary" href="#circuits">������ �������</a>${btn('copy','�����')}${btn('remove','�����','danger')}</div>`) +
    `<div class="grid-main">
    ${panel('����� �����',`<form id="editor" class="panel-body">
      ${group('���� �����',shown(['name','use','phase','input',c.input==='power'?'power':'ib',...(c.input==='power'?['volts']:[]),'pf']))}
      ${group('��� ������',shown(['material','insulation','method','section','length','reactance','correctionMode'])+corrections)}
      ${group('���� ������ ����',shown(['breaker','rating'])+field('parent',c,parents(p,c))+(c.parent?'':shown(['previous'])))}
      ${group('��� ������ ����',shown(['ikMin','tripTime','limiting','energy','ikMax','breaking','notes']))}
    </form>`)}
    ${panel('������ �����',`<div id="computed" class="panel-body" aria-live="polite">${resultsView(r)}</div>`,'����� ��� ������� ������','result-panel')}</div>`;
}

function currentResults() {
  const calculated = loadCurrent(currentInput);
  const comparison = ['1','3'].map(phase=>{
    const r = loadCurrent({...currentInput,phase,volts:''});
    return [phase==='1'?'��?���� � 230 V':'���?���� � 400 V',fmt(r?.current,'A')];
  });
  return `${line('��� �����',fmt(calculated?.current,'A'))}${line('���� �����',fmt(calculated?.kva,'kVA'))}
    ${line('��� ����� ������',fmt(calculated?.u,'V'))}<h3 style="margin-top:20px">������ ���� �������</h3>${table(['����','���'],comparison)}`;
}

function currentView() {
  return heading('������ ���','����� ��� ���� ����, ��� ����� ����') +
    `<div class="grid-main">${panel('����� �����',`<form id="current-form" class="panel-body form-grid">${['phase','power','volts','pf'].map(key=>field(key,currentInput)).join('')}</form>`)}
    ${panel('�����',`<div id="current-results" class="panel-body">${currentResults()}</div>`)}</div>
    ${panel('����� ������',`<div class="panel-body"><code class="formula">I = 1,000 x P / (U x cos� x F)</code><p class="subtle">F ���� 1 ���?���� ������ 3 ����?���� �����. ��� ���?���� ���� ��� �����.</p></div>`)}`;
}

function reportView(p,results) {
  const today = new Intl.DateTimeFormat('he-IL',{dateStyle:'long',timeZone:'Asia/Jerusalem'}).format(new Date());
  const rows = p.circuits.map(c=>{
    const r = results.get(c.id);
    return [h(circuitName(c)),fmt(r.ib,'A'),fmt(r.size,'mm�'),fmt(r.protection.corrected,'A'),drop(r.accumulated),badge(r.status)];
  });
  return heading(`��� � ${h(p.name)}`,`${today} � ${p.circuits.length} ������`) +
    `<div class="actions report-actions" style="margin-bottom:17px">${btn('print','����� / ����� �?PDF','primary','report')}${btn('csv','����� CSV')}${btn('backup','����� JSON')}${btn('import','����� ������')}${btn('rename','����� �� ������')}</div>
    ${notice('���� ���� ������ �������� ��� ��� ������. �� ���� �� ����� ������, ����� ����� ����� ����� ����� �����.')}
    ${panel('����� ������',table(['����','Ib','���','I'z','��� �����','�����'],rows))}
    ${p.circuits.map(c=>{
      const r = results.get(c.id);
      return panel(h(circuitName(c)),`<div class="panel-body"><div class="form-grid">
       <div>${line('����',`${h(tripNames[c.breaker])} � ${fmt(r.rating,'A')}`)}${terms(r,true).map(([title,value])=>line(title,value)).join('')}</div>
       <div>${r.checks.map(([ok,title])=>line(title,checkBadge(ok))).join('')}</div>
       ${c.notes ? `<p class="wide" style="white-space:pre-wrap">${h(c.notes)}</p>` : ''}</div></div>`);
    }).join('')}`;
}

function render() {
  const {page,id} = route(), p = project(), values = evaluateProject(p.circuits);
  select.innerHTML = state.projects.map(item=>`<option value="${h(item.id)}" ${p.id===item.id?'selected':''}>${h(item.name)}</option>`).join('');
  nav.innerHTML = Object.entries(pages).map(([key,label])=>`<a class="nav-link" href="#${key}" ${key===page?'aria-current="page"':''}>${icon(key)}<span>${label}</span></a>`).join('');
  const circuit = p.circuits.find(c=>c.id===id);
  const views = { dashboard:()=>dashboard(p,values), circuits:()=>circuit ? circuitEdit(p,circuit,values.get(id)) : circuitList(p,values),
    current:currentView, reference:()=>referenceView(tableId), report:()=>reportView(p,values) };
  main.innerHTML = `<div class="view">${views[page]()}</div>`;
}

function ask(title, label, initial, execute) {
  dialog.innerHTML = `<form id="name-form"><h2>${title}</h2><label class="field"><span>${label}</span><input name="title" value="${h(initial)}" maxlength="150" required autofocus></label><div class="actions" style="margin-top:14px"><button class="button primary" type="submit">�����</button>${btn('close','�����')}</div></form>`;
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
  dialog.innerHTML = `<h2>����� ElectroPro</h2><p><strong>������</strong> � ���� �?Safari, ���� �� �����, ���� ?����� ���� ����? ������� ?����� ������ �������? �� ������� ������.</p>
    <p><strong>�����</strong> � ���� �?Chrome, ���� �� ?, ���� ?����� ���� ����? ��� ?�����?.</p>
    <p>���� ��� ��� �� ����� ���� ������� ������ ?���� ��� �������?.</p>${btn('close','�����','primary')}`;
  dialog.showModal();
}

function exportCsv(p) {
  const computed = evaluateProject(p.circuits);
  const rows = [['����','��� ����� (A)','��� (��?�)','���� (A)','Iz (A)','Iz ����� (A)','I2 (A)','��� ����� (%)','��� ���� (%)','��� ����� (%)','��� ���� (��?�)','������','������ ������','�����']];
  for (const c of p.circuits) {
    const r = computed.get(c.id);
    rows.push([circuitName(c),r.ib,r.size,r.rating,r.protection.iz,r.protection.corrected,r.protection.i2,r.voltage?.percent,r.previous,r.accumulated,r.candidate?.size,
      r.checks.filter(([ok])=>ok===false).map(([,title])=>title).join(' / '),
      r.checks.filter(([ok])=>ok===null).map(([,title])=>title).join(' / '),c.notes]);
  }
  download('ElectroPro-report.csv','\ufeff'+rows.map(row=>row.map(csvCell).join(',')).join('\r\n'),'text/csv;charset=utf-8');
}

function saveEdited(c, key, value) {
  c[key] = value;
  if (key === 'method') { c.ambient = ''; c.group = ''; c.groupCount = ''; c.gap = ''; }
  if (key === 'group') { c.groupCount = ''; c.gap = ''; }
  save();
}

const redrawOn = new Set(['input','correctionMode','method','ground','group','parent']);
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
  if (el.id === 'apply-rating' && el.value) {
    const c = project().circuits.find(item=>item.id===route().id);
    saveEdited(c,'rating',el.value); render(); document.querySelector('[name=rating]').focus(); return;
  }
  if (el.closest('#current-form')) {
    currentInput[el.name] = el.value;
    document.querySelector('#current-results').innerHTML = currentResults(); return;
  }
  if (!el.closest('#editor') || !Object.hasOwn(fields,el.name)) return;
  const c = project().circuits.find(item=>item.id===route().id);
  saveEdited(c,el.name,el.value);
  if (redrawOn.has(el.name)) {
    const focused = document.activeElement === el;
    render();
    if (focused) document.querySelector(`#editor [name="${el.name}"]`)?.focus({preventScroll:true});
  } else document.querySelector('#computed').innerHTML = resultsView(evaluateProject(project().circuits).get(c.id));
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
  if (el.name !== 'name' && el.name !== 'notes') {
    document.querySelector('#computed').innerHTML = resultsView(evaluateProject(project().circuits).get(c.id));
  }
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
      const item = fresh(`���� ${p.circuits.length+1}`);
      p.circuits.push(item); save(); move('circuits/'+item.id); break;
    }
    case 'edit': move('circuits/'+action.dataset.id); break;
    case 'copy': {
      const duplicate = { ...c,id:fresh().id,name:circuitName(c)+' (����)' };
      p.circuits.push(duplicate); save(); move('circuits/'+duplicate.id); break;
    }
    case 'remove': {
      dialog.innerHTML = `<h2>����� �� ${h(circuitName(c))}?</h2><p>������� ������ ���� ����� ��� ���� ����� ����� �� ������ ���� ������.</p><div class="actions">${btn('confirm-remove','����� ����','danger')}${btn('close','�����')}</div>`;
      dialog.showModal(); break;
    }
    case 'confirm-remove':
      p.circuits = p.circuits.filter(item=>item.id!==c.id);
      dialog.close(); save(); move('circuits'); break;
    case 'use-section': {
      const size = evaluateProject(p.circuits).get(c.id).candidate?.size;
      if (size) { saveEdited(c,'section',String(size)); render(); tell('��� ������ �����'); }
      break;
    }
    case 'rename': ask('����� �� ������','�� �������',p.name,name=>{p.name=name; save(); render();}); break;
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
    save(); move('dashboard'); tell('������ ���� ������� ���');
  } catch {
    tell('�� ���� ����� �� �����. ���� ����� JSON �� ElectroPro.');
  } finally {
    importControl.value = '';
  }
});

const theme = document.querySelector('#theme');
function applyTheme(value) {
  document.documentElement.dataset.theme = value;
  const label = value === 'dark' ? '��� ����' : '��� ���';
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
create.innerHTML = icon('plus')+'������ ���';
create.onclick = ()=>ask('������ ���','�� �������','',name=>{
  const p = newProject(name);
  state.projects.push(p); state.active = p.id; save(); move('dashboard');
});
const reportButton = document.querySelector('#report-button');
reportButton.innerHTML = icon('report')+'��� ������';
reportButton.onclick = ()=>move('report');
const install = document.querySelector('#install');
install.innerHTML = icon('install')+'<span>����� ��������</span>';
install.setAttribute('aria-label','����� ��������');
install.onclick = showInstall;
addEventListener('beforeinstallprompt',event=>{event.preventDefault(); installEvent=event;});

function connectivity() {
  const message = offlineReady
    ? (navigator.onLine ? '���� ��� �������' : '����� ��� �������')
    : (navigator.onLine ? '����� � ���� ���� �� ������' : '��� ����� ����');
  for (const el of document.querySelectorAll('#connection,#mobile-connection')) el.textContent = message;
}
if ('serviceWorker' in navigator) {
  navigator.serviceWorker.register('./sw.js').then(()=>navigator.serviceWorker.ready).then(()=>{
    offlineReady = true;
    connectivity();
  }).catch(()=>{
    for (const el of document.querySelectorAll('#connection,#mobile-connection')) el.textContent = '���� �� ������ �� �����';
  });
}
addEventListener('online',connectivity);
addEventListener('offline',connectivity);
addEventListener('hashchange',()=>{render(); main.focus({preventScroll:true}); scrollTo(0,0);});
save(); render(); connectivity();
