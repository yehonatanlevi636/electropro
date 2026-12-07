import { ampacityRows, temperatures, soil, groupCounts, airGrouping, buriedGrouping, buriedGaps, ratings } from './reference.mjs';

export const limit = 3;
export const sections = ampacityRows.map(row => row[0]);
export const tripFactors = { mcb: 1.45, adjustable: 1.3, fuseSmall: 1.75, fuseLarge: 1.6 };
export const tripNames = { mcb: 'מא״ז', adjustable: 'מפסק אוטומטי מתכוונן', fuseSmall: 'נתיך מעל 10 ועד 25 A', fuseLarge: 'נתיך מעל 25 A' };
export const groupNames = ['מקבץ באוויר או בהתקנה סמויה', 'שכבה על קיר, רצפה או מגש לא מחורר', 'שכבה צמודה לתקרה', 'שכבה על מגש מחורר', 'שכבה על סולם כבלים או חבקים', 'כבלים טמונים ישירות באדמה (טבלה 5)', 'צינורות במישור אופקי בקרקע (טבלה 6)', 'צינורות במישור אנכי בקרקע (טבלה 7)'];

export function number(value) {
  if (typeof value !== 'number' && (typeof value !== 'string' || !value.trim())) return null;
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : null;
}

const nonnegative = value => value !== null && value >= 0;
const positive = value => value !== null && value > 0;
const atMost = (left, right) => left <= right + Number.EPSILON * 8 * Math.max(1, Math.abs(left), Math.abs(right));
const blank = value => value === '' || value === null || value === undefined;
const usable = (value, predicate) => blank(value) || predicate(number(value));
const validFactor = value => nonnegative(value) && value <= 1;

export function loadCurrent({ phase, power, pf, volts }) {
  const p = number(power), factor = number(pf);
  const u = blank(volts) ? (phase === '3' ? 400 : 230) : number(volts);
  if (!['1', '3'].includes(phase) || !nonnegative(p) || !positive(u) || !positive(factor) || factor > 1) return null;
  const kva = p / factor;
  const current = p * 1000 / (u * factor * (phase === '3' ? Math.sqrt(3) : 1));
  return Number.isFinite(current) && Number.isFinite(kva) ? { current, kva, u } : null;
}

export function ampacity(c, section) {
  const method = number(c.method);
  if (!['70', '90'].includes(c.insulation) || !['1', '3'].includes(c.phase) || !['Cu', 'Al'].includes(c.material)
      || !Number.isInteger(method) || method < 1 || method > 8) return null;
  const col = 1 + (c.insulation === '90' ? 32 : 0) + (method - 1) * 4
    + (c.material === 'Al' ? 2 : 0) + (c.phase === '3' ? 1 : 0);
  // Two published transcriptions disagree for this cell. Keep the workbook value visible in the reference only.
  if (col === 32 && section === 185) return null;
  return ampacityRows.find(row => row[0] === section)?.[col] ?? null;
}

export function correction(c) {
  if (c.correctionMode !== 'table') {
    const factor = blank(c.factor) ? (c.correctionMode === 'manual' ? null : 1) : number(c.factor);
    return positive(factor) ? { factor, parts: [factor], source: 'מקדם שהוזן ידנית' } : null;
  }
  const buried = c.method === '6';
  const is90 = c.insulation === '90';
  const tempRow = temperatures.find(row => row[0] === number(c.ambient));
  const temp = tempRow?.[(buried ? 3 : 1) + (is90 ? 1 : 0)];
  const ground = buried && c.ground === 'direct' ? soil.find(row => row[0] === number(c.soil))?.[1] : 1;
  let grouping = 1;
  if (!blank(c.group)) {
    const group = number(c.group);
    const count = number(c.groupCount);
    if (!Number.isInteger(group) || group < 0 || group > 7) return null;
    if (group < 5) {
      if (buried) return null;
      grouping = airGrouping[group][groupCounts.indexOf(count)];
    } else {
      if (!buried || (group === 5 ? c.ground !== 'direct' : c.ground !== 'duct')) return null;
      const gap = buriedGaps[group - 5].indexOf(c.gap);
      grouping = buriedGrouping[group - 5].find(row => row[0] === count)?.[gap + 1];
      if (gap === -1) return null;
    }
  }
  const parts = [temp, ground, grouping];
  if (buried && !['direct', 'duct'].includes(c.ground)) return null;
  if (!parts.every(value => Number.isFinite(value) && value > 0)) return null;
  return { factor: temp * ground * grouping, parts, source: 'תוספת ראשונה, טבלאות 1–7' };
}

export function voltageDrop(c, size, ib) {
  const length = number(c.length), pf = number(c.pf);
  const x = blank(c.reactance) ? 0.08 : number(c.reactance);
  if (!positive(size) || !nonnegative(ib) || !nonnegative(length) || !validFactor(pf) || !nonnegative(x)
      || !['1', '3'].includes(c.phase) || !['Cu', 'Al'].includes(c.material) || !['70', '90'].includes(c.insulation)) return null;
  const three = c.phase === '3';
  const alu = c.material === 'Al';
  const rho = (alu ? 0.0285 : 0.0175) * (1 + (alu ? 0.00403 : 0.00393) * (Number(c.insulation) - 20));
  const scale = (three ? Math.sqrt(3) : 2) * length * ib;
  const r = rho / size;
  const active = scale * r * pf;
  const reactive = scale * x / 1000 * Math.sqrt(1 - pf * pf);
  const volts = active + reactive;
  return Number.isFinite(volts) ? { active, reactive, volts, percent: 100 * (volts / (three ? 400 : 230)), rho, x } : null;
}

function compatibleTrip(kind, rating) {
  if (!Object.hasOwn(tripFactors, kind) || !positive(rating)) return false;
  if (kind === 'fuseSmall') return rating > 10 && rating <= 25;
  return kind !== 'fuseLarge' || rating > 25;
}

function overload(c, size, ib, factor, rating) {
  const iz = ampacity(c, size);
  const corrected = iz === null || factor === null ? null : iz * factor;
  const i2 = compatibleTrip(c.breaker, rating) ? tripFactors[c.breaker] * rating : null;
  if (corrected === null || !Number.isFinite(corrected) || ib === null || i2 === null) return { iz, corrected: Number.isFinite(corrected) ? corrected : null, i2, order: null, trip: null, pvc: null };
  const pvc = c.insulation !== '70' || !((size === 1.5 && rating > 10) || (size === 2.5 && rating > 16));
  return { iz, corrected, i2, order: atMost(ib, rating) && atMost(rating, corrected), trip: atMost(i2, 1.45 * corrected), pvc };
}

function shortestSection(c, ib, factor, rating, previous) {
  if (!compatibleTrip(c.breaker, rating) || !nonnegative(ib) || !atMost(ib, rating)
      || !positive(factor) || !voltageDrop(c, sections[0], ib)) return null;
  let loadMin = null, dropMin = null, chosen = null, first = null;
  for (const size of sections) {
    const p = overload(c, size, ib, factor, rating);
    if (p.iz === null) continue;
    first ??= size;
    const load = p.order && p.trip && p.pvc;
    const drop = atMost(voltageDrop(c, size, ib).percent + previous, limit);
    if (load) loadMin ??= size;
    if (drop) dropMin ??= size;
    if (load && drop) { chosen = size; break; }
  }
  if (chosen === null) return { size: null, reason: 'לא נמצא חתך מתאים בטבלאות' };
  const reason = chosen === first ? 'החתך הראשון בטבלה' :
    loadMin === dropMin ? 'עומס יתר ומפל מתח' : loadMin > dropMin ? 'עומס יתר' : 'מפל מתח';
  return { size: chosen, reason };
}

export function shortCircuit(c, size) {
  const k = { Cu70: 115, Cu90: 143, Al70: 76, Al90: 94 }[c.material + c.insulation] ?? null;
  const ikMin = number(c.ikMin), time = number(c.tripTime), energy = number(c.energy);
  const ikMax = number(c.ikMax), breaking = number(c.breaking);
  const relation = positive(ikMin) && positive(ikMax) && ikMin / 1000 > ikMax;
  const timeRaw = positive(size) && k && positive(ikMin) ? (k * size / ikMin) ** 2 : null;
  const maxTime = timeRaw === null ? null : Math.min(5, timeRaw);
  const kEnergy = k && positive(size) ? (k * size) ** 2 : null;
  const needsEnergy = c.limiting === 'yes' || (positive(time) && time < 0.1) || (maxTime !== null && maxTime < 0.1);
  let thermal = null;
  if (!relation && maxTime !== null && positive(time) && ['yes','no'].includes(c.limiting)) {
    if (!atMost(time, maxTime)) thermal = false;
    else if (!needsEnergy || positive(energy)) thermal = !needsEnergy || atMost(energy, kEnergy);
  }
  const capacity = positive(ikMax) && positive(breaking) && !relation ? breaking > ikMax : null;
  return { k, maxTime, timeRaw, kEnergy, thermal, capacity, needsEnergy, relation };
}

function checkSummary(checks) {
  const failures = checks.filter(([status]) => status === false).length;
  const pending = checks.filter(([status]) => status === null).length;
  return { failures, pending, status: failures ? 'fail' : pending ? 'pending' : 'pass' };
}

export function evaluate(c, previousOverride) {
  const typedCurrent = number(c.ib);
  const ib = c.input === 'power' ? (loadCurrent(c)?.current ?? null) : nonnegative(typedCurrent) ? typedCurrent : null;
  const size = number(c.section), rating = number(c.rating);
  const previousInput = previousOverride === undefined ? c.previous : previousOverride;
  const parsedPrevious = number(previousInput);
  const previous = nonnegative(parsedPrevious) ? parsedPrevious : null;
  const validPrevious = previousOverride === undefined ? usable(previousInput, nonnegative) : previous !== null;
  const coeff = correction(c);
  const factor = coeff?.factor ?? null;
  const protection = overload(c, size, ib, factor, rating);
  const voltage = voltageDrop(c, size, ib);
  const accumulated = voltage && previous !== null ? voltage.percent + previous : null;
  const candidate = validPrevious ? shortestSection(c, ib, factor, rating, previous ?? 0) : null;
  const breakerOptions = validPrevious && positive(factor) && nonnegative(ib) && voltage && atMost(voltage.percent + (previous ?? 0), limit)
    ? ratings.filter(rated => {
      const test = overload(c, size, ib, factor, rated);
      return test.order && test.trip && test.pvc;
    }) : [];
  const short = shortCircuit(c, size);
  const requiredChecks = [
    [protection.order, 'עומס ומבטח', 'Ib ≤ In ≤ I′z'],
    [protection.trip, 'זרם שימוט', 'I₂ ≤ 1.45 × I′z'],
    [protection.pvc, 'הגבלת מבטח PVC', '1.5 ממ״ר עד 10 A, 2.5 ממ״ר עד 16 A'],
    [voltage ? atMost(voltage.percent, limit) : null, 'מפל מתח מקומי', 'על קטע המעגל הנבחר'],
    [accumulated === null ? null : atMost(accumulated, limit), 'מפל מתח מצטבר', 'מהדקי הצרכן לנקודת הצריכה']
  ];
  const shortRequested = ['ikMin','tripTime','limiting','energy','ikMax','breaking'].some(key => !blank(c[key]));
  const checks = shortRequested ? [...requiredChecks,
    [short.thermal, 'עמידות תרמית בקצר', short.needsEnergy ? 'כולל השוואת I²t לפי נתוני יצרן' : 'לפי זרם קצר מזערי וזמן ניתוק'],
    [short.capacity, 'כושר הפסקה', 'כושר ההפסקה גדול מזרם הקצר המרבי']
  ] : requiredChecks;
  return { ib, size, rating, previous, coeff, protection, voltage, accumulated, candidate, breakerOptions,
    short, shortRequested, checks, requiredChecks, requiredStatus: checkSummary(requiredChecks).status, ...checkSummary(checks) };
}

export function evaluateProject(circuits) {
  const byId = new Map(circuits.map(c => [c.id, c]));
  const results = new Map();
  for (const start of circuits) {
    if (results.has(start.id)) continue;
    const path = [];
    const seen = new Set();
    let c = start;
    while (c && !results.has(c.id) && !seen.has(c.id)) {
      seen.add(c.id);
      path.push(c);
      c = c.parent ? byId.get(c.parent) : null;
    }
    for (const step of path.reverse()) {
      const previous = step.parent ? (results.get(step.parent)?.accumulated ?? null) : undefined;
      results.set(step.id, evaluate(step, previous));
    }
  }
  return results;
}
