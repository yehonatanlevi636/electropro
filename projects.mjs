import { number } from './engine.mjs';
import { buriedGaps, buriedGrouping } from './reference.mjs';

const originalKey = 'electropro.projects.v1';
const workspace = globalThis.electroProWorkspace;
const key = workspace ? originalKey+'.'+workspace.id : originalKey;
const makeId = () => crypto.randomUUID();
export const fresh = (name = '') => ({
  id:makeId(), calcVersion:2, name, use:'power', phase:'', material:'', insulation:'', method:'', section:'',
  power:'', pf:'', length:'', breaker:'mcb', rating:'', ambient:'', soil:'', groundType:'', groupCount:'', groundFactor:'',
  parallelMode:'', parallelOpen:'', parallelCount:'', parallelSection:'', parallelGrouped:'', parallelFactor:'',
  parallelVerified:'', parallelProtection:'', parallelBreaker:'', parallelRating:'', parallelGround:'', solution:'',
  ikMin:'', tripTime:'', limiting:'', energy:'', ikMax:'', breaking:'', notes:''
});

function upgradeCircuit(c) {
  if (c.calcVersion === 2) return c;
  const inputs = { ...fresh(c.name), ...c, calcVersion:2 };
  if (c.input === 'current') {
    const ib = number(c.ib), pf = number(c.pf);
    const volts = c.phase === '3' ? 400 * Math.sqrt(3) : 230;
    inputs.power = ib > 0 && pf > 0 && pf <= 1 && ['1','3'].includes(c.phase) ? String(ib * volts * pf / 1000) : '';
  }
  if (['direct','duct'].includes(c.ground)) inputs.groundType = c.ground;
  const groundGroup = number(c.group);
  const compatibleGround = groundGroup === 5 ? c.ground === 'direct' : c.ground === 'duct';
  if (c.method === '6' && compatibleGround && groundGroup >= 5 && groundGroup <= 7) {
    const gap = buriedGaps[groundGroup - 5].indexOf(c.gap);
    const factor = buriedGrouping[groundGroup - 5].find(([count]) => count === number(c.groupCount))?.[gap + 1];
    if (gap >= 0 && factor > 0) inputs.groundFactor = String(factor);
  }
  return inputs;
}

function demo() {
  const a = {
    ...fresh('הזנה ללוח משנה'), phase:'3', material:'Cu', insulation:'90', method:'4', section:'25',
    power:'34.4', pf:'0.92', length:'39', rating:'63'
  };
  const b = {
    ...fresh('תאורת מחסן'), use:'light', phase:'1', material:'Cu', insulation:'70', method:'4',
    power:'1.7', pf:'0.94', length:'32', rating:'10', section:'1.5'
  };
  const c = {
    ...fresh('משאבת סחרור'), phase:'1', material:'Cu', insulation:'90', method:'7',
    power:'3.3', pf:'0.86', length:'67', rating:'20', section:'2.5'
  };
  return { id:makeId(), name:'פרויקט לדוגמה', circuits:[a,b,c] };
}

export function newProject(name) {
  return { id:makeId(), name, circuits:[] };
}

export function cleanProject(input) {
  if (!input || typeof input.name !== 'string' || !input.name.trim() || !Array.isArray(input.circuits)
      || input.circuits.length > 1000) throw new Error('קובץ פרויקט לא תקין');
  const ids = new Map();
  for (const c of input.circuits) {
    if (!c || typeof c.id !== 'string' || !c.id || ids.has(c.id)) throw new Error('זיהוי מעגל חסר או כפול');
    ids.set(c.id, makeId());
  }
  const oldFields = ['input','ib','volts','reactance','correctionMode','factor','ground','group','gap','previous'];
  const circuits = input.circuits.map(c => {
    const safe = { ...fresh(), id:ids.get(c.id) };
    safe.calcVersion = c.calcVersion;
    for (const field of [...Object.keys(safe).filter(key => key !== 'id' && key !== 'calcVersion'), ...oldFields]) {
      const value = c[field];
      if (field !== 'parent' && (typeof value === 'string' || (typeof value === 'number' && Number.isFinite(value)))) {
        safe[field] = String(value).slice(0,field === 'notes' ? 3000 : 150);
      }
    }
    if (c.parent) {
      safe.parent = ids.get(c.parent) ?? 'missing-feeder';
    }
    return upgradeCircuit(safe);
  });
  return { id:makeId(), name:input.name.trim().slice(0,150), circuits };
}

export function restore() {
  try {
    let raw = localStorage.getItem(key);
    if (!raw && workspace?.migrateLocal) {
      const legacy = localStorage.getItem(originalKey);
      if (legacy) {
        raw = legacy;
        localStorage.setItem(key,legacy);
      }
    }
    const stored = JSON.parse(raw);
    if (stored?.version === 1 && Array.isArray(stored.projects) && stored.projects.length > 0) {
      if (stored.projects.every(p => p?.id && typeof p.name === 'string' && Array.isArray(p.circuits))) {
        return { projects:stored.projects.map(p => ({ ...p, circuits:p.circuits.map(upgradeCircuit) })), active:stored.projects.find(p=>p.id===stored.active)?.id ?? stored.projects[0].id };
      }
    }
  } catch {
    // A new project remains usable when storage is disabled or damaged.
  }
  const project = demo();
  return { projects:[project], active:project.id };
}

export function persist(state) {
  try {
    localStorage.setItem(key,JSON.stringify({ version:1, ...state }));
    return true;
  } catch {
    return false;
  }
}

export function download(name, content, type) {
  const url = URL.createObjectURL(new Blob([content],{type}));
  const link = Object.assign(document.createElement('a'),{ href:url, download:name });
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(()=>URL.revokeObjectURL(url),30000);
}

// Prevent spreadsheet programs interpreting user-provided names as formulas.
export function csvCell(value) {
  const text = String(value ?? '');
  const safe = typeof value !== 'number' && /^[\s]*[=+\-@]|^[\t\r]/.test(text) ? "'" + text : text;
  return '"' + safe.replaceAll('"','""') + '"';
}
