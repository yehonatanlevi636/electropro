import { ampacityRows, temperatures, soil, groupCounts, airGrouping, ratings, methods } from './reference.mjs';

export const limit = 3;
export const sections = ampacityRows.map(row => row[0]);
export const tripFactors = { mcb: 1.45, fuseLarge: 1.6, fuseSmall: 1.75, adjustable: 1.3 };
export const tripNames = { mcb: 'מא״ז', fuseLarge: 'נתיך מעל 25 A', fuseSmall: 'נתיך מעל 10 ועד 25 A', adjustable: 'מפסק אוטומטי מתכוונן' };
export const groupNames = ['מקבץ באוויר או בהתקנה סמויה', 'שכבה על קיר, רצפה או מגש לא מחורר', 'שכבה צמודה לתקרה', 'שכבה על מגש מחורר', 'שכבה על סולם כבלים או חבקים', 'כבלים טמונים ישירות באדמה (טבלה 5)', 'צינורות במישור אופקי בקרקע (טבלה 6)', 'צינורות במישור אנכי בקרקע (טבלה 7)'];

export function number(value) {
  if (typeof value !== 'number' && (typeof value !== 'string' || !value.trim())) return null;
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : null;
}

const positive = value => value !== null && value > 0;
const nonnegative = value => value !== null && value >= 0;
const blank = value => value === '' || value === null || value === undefined;
const atMost = (left, right) => left <= right + Number.EPSILON * 8 * Math.max(1, Math.abs(left), Math.abs(right));
const phases = ['1', '3'];
const materials = ['Cu', 'Al'];
const insulations = ['70', '90'];

export function loadCurrent({ phase, power, pf, volts }) {
  const p = number(power), factor = number(pf);
  const u = blank(volts) ? (phase === '3' ? 400 : 230) : number(volts);
  if (!phases.includes(phase) || !positive(p) || !positive(u) || !positive(factor) || factor > 1) return null;
  const kva = p / factor;
  const current = p * 1000 / (u * factor * (phase === '3' ? Math.sqrt(3) : 1));
  return Number.isFinite(current) && Number.isFinite(kva) ? { current, kva, u } : null;
}

function ampacityUnverified(c, size) {
  return +c.method === 8 && c.insulation === '70' && c.material === 'Al' && c.phase === '3' && size === 185;
}

export function ampacity(c, section) {
  const method = number(c.method);
  if (!insulations.includes(c.insulation) || !phases.includes(c.phase) || !materials.includes(c.material)
      || !Number.isInteger(method) || !methods[method - 1] || ampacityUnverified(c, section)) return null;
  const col = 1 + (c.insulation === '90' ? 32 : 0) + (method - 1) * 4
    + (c.material === 'Al' ? 2 : 0) + (c.phase === '3' ? 1 : 0);
  return ampacityRows.find(row => row[0] === section)?.[col] ?? null;
}

export function correction(c) {
  const method = number(c.method);
  if (!Number.isInteger(method) || !methods[method - 1] || !insulations.includes(c.insulation)) return null;
  const buried = method === 6;
  const temp = temperatures.find(row => row[0] === c.ambient)?.[(buried ? 3 : 1) + (c.insulation === '90' ? 1 : 0)];
  const soilTableApplies = !buried || c.soil === 2.5 || c.groundType === 'direct';
  const ground = !buried ? 1 : soilTableApplies ? soil.find(row => row[0] === c.soil)?.[1] : null;
  let grouping;
  if (buried) {
    if (c.groupCount === 1) grouping = 1;
    else if (Number.isSafeInteger(c.groupCount) && c.groupCount >= 2 && c.groundFactor > 0 && c.groundFactor <= 1) grouping = c.groundFactor;
  } else {
    const index = groupCounts.indexOf(c.groupCount);
    // R: installation groups 1–4 use the first row. For 5, 7 and 8 the sheet takes the lower applicable value.
    const rows = method <= 4 ? [0] : method === 5 ? [1, 2] : [3, 4];
    const factors = rows.map(row => airGrouping[row][index]);
    if (factors.every(Number.isFinite)) grouping = Math.min(...factors);
  }
  const error = !Number.isFinite(temp) ? 'אין מקדם לטמפרטורה, לבידוד ולסביבת ההתקנה שנבחרו.' :
    !soilTableApplies ? (c.groundType === 'duct' ?
      'טבלת התנגדות הקרקע מיועדת להטמנה ישירה. בצינור או בתעלה עם התנגדות שונה מתנאי הייחוס נדרש חישוב ייעודי.' :
      'בחרו אם הכבל מוטמן ישירות או בצינור כדי לבדוק אם מקדם הקרקע חל.') :
    !Number.isFinite(ground) ? 'בחרו התנגדות תרמית שמופיעה בטבלת הקרקע.' :
    !Number.isFinite(grouping) ? (buried ? 'הזינו מספר מעגלים שלם ומקדם קיבוץ מאומת כשיש יותר ממעגל אחד.' :
      'אין בטבלת האקסל מקדם קיבוץ לשיטת ההתקנה ולמספר המעגלים שנבחרו.') : '';
  return { factor: error ? null : temp * grouping * ground, temp, grouping, ground, error };
}

export function voltageDrop(c, size, ib) {
  const length = number(c.length), pf = number(c.pf);
  const x = 0.08;
  if (!positive(size) || !positive(ib) || !nonnegative(length) || !positive(pf) || pf > 1
      || !phases.includes(c.phase) || !materials.includes(c.material) || !insulations.includes(c.insulation)) return null;
  const three = c.phase === '3';
  const alu = c.material === 'Al';
  const rho = (alu ? 0.0285 : 0.0175) * (1 + (alu ? 0.00403 : 0.00393) * (Number(c.insulation) - 20));
  const scale = (three ? Math.sqrt(3) : 2) * length * ib;
  const active = scale * rho / size * pf;
  const reactive = scale * x / 1000 * Math.sqrt(Math.max(0, 1 - pf * pf));
  const volts = active + reactive;
  return Number.isFinite(volts) ? { active, reactive, volts, percent: volts / (three ? 400 : 230) * 100, rho, x } : null;
}

function compatibleTrip(kind, rating) {
  if (!Object.hasOwn(tripFactors, kind) || !positive(rating)) return false;
  if (kind === 'fuseSmall') return rating > 10 && rating <= 25;
  return kind !== 'fuseLarge' || rating > 25;
}

function overload(c, size, factor, rating) {
  const iz = ampacity(c, size);
  const corrected = iz === null || factor === null ? null : iz * factor;
  const i2 = rating === null ? null : tripFactors[c.breaker] * rating;
  const pvc = c.insulation !== '70' || !((size === 1.5 && rating > 10) || (size === 2.5 && rating > 16));
  return { iz, corrected, i2, pvc, order: corrected === null || rating === null ? null : rating <= corrected,
    trip: corrected === null || i2 === null ? null : i2 <= 1.45 * corrected };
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

export function evaluate(c) {
  const buried = +c.method === 6;
  const inputs = {
    ...c, breaker: blank(c.breaker) ? 'mcb' : c.breaker,
    ambient: blank(c.ambient) ? (buried ? 40 : 35) : number(c.ambient),
    groupCount: blank(c.groupCount) ? 1 : number(c.groupCount),
    soil: blank(c.soil) ? 2.5 : number(c.soil),
    groundFactor: number(c.groundFactor)
  };
  const load = loadCurrent({ ...inputs, volts: undefined });
  const ib = load?.current ?? null;
  const breakerOptions = ib === null ? [] : ratings.filter(rated => rated > ib && compatibleTrip(inputs.breaker, rated));
  const rating = breakerOptions.includes(number(c.rating)) ? number(c.rating) : breakerOptions[0] ?? null;
  const coeff = correction(inputs);
  const factor = coeff?.factor ?? null;
  const sectionOptions = (rating === null || factor === null) ? [] : sections.filter(size => {
    const test = overload(inputs, size, factor, rating);
    return test.order && test.trip && test.pvc;
  });
  const size = sectionOptions.includes(number(c.section)) ? number(c.section) : sectionOptions[0] ?? null;
  const protection = overload(inputs, size, factor, rating);
  const voltage = voltageDrop(inputs, size, ib);
  const table = methods[number(c.method) - 1]?.[c.insulation === '90' ? 4 : 3] ?? null;
  let loadReason = '';
  let loadStatus = null;
  if (ib === null || !materials.includes(c.material) || !insulations.includes(c.insulation) || !table) {
    loadReason = 'השלימו או תקנו את סוג ההזנה, החומר, הבידוד, שיטת ההתקנה, ההספק ומקדם ההספק.';
  } else if (!Object.hasOwn(tripFactors, inputs.breaker)) {
    loadReason = 'בחרו סוג מבטח מתוך הרשימה.';
  } else if (rating === null) {
    loadStatus = false;
    loadReason = 'אין ברשימה מבטח מהסוג שנבחר עם זרם נקוב גדול מזרם העבודה.';
  } else if (factor === null) {
    loadReason = coeff?.error || 'חסר מקדם תיקון.';
  } else if (size === null) {
    loadStatus = false;
    loadReason = 'אין חתך שעומד בזרם המבטח, בזרם השימוט ובמגבלות הבידוד.';
  } else {
    loadStatus = true;
  }
  const dropStatus = voltage ? voltage.percent <= limit : null;
  const dropReason = dropStatus === null ? 'נדרשים אורך קו תקין במטרים, זרם עבודה וחתך מתאים.' :
    dropStatus === false ? 'מפל המתח במקטע עולה על 3%. אפשר לבדוק חתך גדול יותר.' : '';
  const requiredChecks = [[loadStatus, 'העמסה בלבד', loadReason], [dropStatus, 'מפל מתח מקומי בלבד', dropReason]];
  const short = shortCircuit(c, size);
  const shortRequested = ['ikMin','tripTime','limiting','energy','ikMax','breaking'].some(key => !blank(c[key]));
  const checks = shortRequested ? [...requiredChecks,
    [short.thermal, 'עמידות תרמית בקצר', 'לפי נתוני הקצר והיצרן שהוזנו'],
    [short.capacity, 'כושר הפסקה', 'כושר ההפסקה גדול מזרם הקצר המרבי']
  ] : requiredChecks;
  const failures = checks.filter(([ok]) => ok === false).length;
  const pending = checks.filter(([ok]) => ok === null).length;
  return { ib, size, rating, inputs, coeff, protection, voltage, table, breakerOptions, sectionOptions,
    unverifiedSection: ampacityUnverified(c, 185), short, shortRequested, requiredChecks, checks,
    failures, pending, status: failures ? 'fail' : pending ? 'pending' : 'pass' };
}

export function evaluateProject(circuits) {
  return new Map(circuits.map(circuit => [circuit.id, evaluate(circuit)]));
}
