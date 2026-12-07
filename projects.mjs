import { fields } from './ui.mjs';

const originalKey = 'electropro.projects.v1';
const workspace = globalThis.electroProWorkspace;
const key = workspace ? originalKey+'.'+workspace.id : originalKey;
const makeId = () => crypto.randomUUID();
export const fresh = (name = '') => ({
  id:makeId(), name, use:'power', phase:'1', material:'Cu', insulation:'90', method:'4', section:'',
  input:'current', ib:'', power:'', volts:'', pf:'', length:'', reactance:'', breaker:'mcb', rating:'',
  correctionMode:'manual', factor:'', ambient:'', ground:'', soil:'', group:'', groupCount:'', gap:'',
  parent:'', previous:'', ikMin:'', tripTime:'', limiting:'', energy:'', ikMax:'', breaking:'', notes:''
});

function demo() {
  const a = {
    ...fresh('הזנה ללוח משנה'), phase:'3', section:'25', ib:'54', pf:'0.92', length:'39', rating:'63',
    factor:'0.96', previous:'0', ikMin:'1600', ikMax:'5.7', breaking:'10', limiting:'no', tripTime:'0.15'
  };
  const b = {
    ...fresh('תאורת מחסן'), use:'light', insulation:'70', section:'1.5', ib:'8', pf:'0.94',
    length:'32', rating:'10', factor:'1', parent:a.id
  };
  const c = {
    ...fresh('משאבת סחרור'), section:'2.5', ib:'17', pf:'0.86', length:'67', rating:'20',
    factor:'0.91', parent:a.id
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
  const circuits = input.circuits.map(c => {
    const safe = { ...fresh(), id:ids.get(c.id) };
    for (const field of Object.keys(fields)) {
      const value = c[field];
      if (field !== 'parent' && (typeof value === 'string' || (typeof value === 'number' && Number.isFinite(value)))) {
        safe[field] = String(value).slice(0,field === 'notes' ? 3000 : 150);
      }
    }
    if (c.parent) {
      safe.parent = ids.get(c.parent) ?? 'missing-feeder';
    }
    return safe;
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
        return { projects:stored.projects, active:stored.projects.find(p=>p.id===stored.active)?.id ?? stored.projects[0].id };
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
