import { methods, ampacityRows, temperatures, soil, airGrouping, groupCounts, buriedGrouping, buriedGaps } from './reference.mjs';
import { groupNames, tripNames, sections } from './engine.mjs';

export const regs = 'https://www.gov.il/BlobFolder/legalinfo/flammability_regulations/he/FlammabilityRegulations.pdf#page=2';
export const authority = 'https://www.gov.il/BlobFolder/legalinfo/peirushhokhasmalminhal/he/Files_Minhal_Hashmal_mapal_metach.pdf';
export const dropGuide = 'https://www.electrical-installation.org/enwiki/Calculation_of_voltage_drop_in_steady_load_conditions';
export const h = value => String(value ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const format = new Intl.NumberFormat('he-IL', { maximumFractionDigits: 3 });
export const fmt = (value, unit = '') => value === null || !Number.isFinite(value) ? '—' : `<bdi class="data" dir="ltr">${format.format(value)}${unit ? ' ' + unit : ''}</bdi>`;

const symbols = {
  dashboard:'<rect x="3" y="3" width="7" height="8" rx="1"/><rect x="14" y="3" width="7" height="5" rx="1"/><rect x="3" y="15" width="7" height="6" rx="1"/><rect x="14" y="12" width="7" height="9" rx="1"/>',
  circuits:'<circle cx="5" cy="5" r="2"/><circle cx="19" cy="5" r="2"/><circle cx="19" cy="19" r="2"/><path d="M5 7v10a2 2 0 0 0 2 2h10M5 10h12a2 2 0 0 0 2-2V7"/>',
  current:'<path d="m13 2-9 12h7l-1 8 10-12h-7z"/>',
  reference:'<path d="M3 5a3 3 0 0 1 3-3h5v18H6a3 3 0 0 0-3 2zm18 0a3 3 0 0 0-3-3h-5v18h5a3 3 0 0 1 3 2z"/>',
  report:'<path d="M6 2h9l4 4v16H5V2zM14 2v5h5M8 11h8m-8 4h8m-8 4h5"/>',
  moon:'<path d="M20.9 14A9 9 0 1 1 10 3a7 7 0 0 0 11 11z"/>',
  sun:'<circle cx="12" cy="12" r="4"/><path d="M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1.4 1.4m11.2 11.2L19 19M5 19l1.4-1.4M17.6 6.4 19 5"/>',
  install:'<rect x="6" y="2" width="12" height="20" rx="2"/><path d="M10 18h4m-2-13v9m-3-3 3 3 3-3"/>',
  plus:'<path d="M12 5v14M5 12h14"/>',
  alert:'<path d="M10.3 4.3 2.7 18a1.7 1.7 0 0 0 1.5 2.5h15.6a1.7 1.7 0 0 0 1.5-2.5L13.7 4.3a1.9 1.9 0 0 0-3.4 0zM12 9v4m0 4v.1"/>',
  activity:'<path d="M3 13h4l3-8 4 14 3-6h4"/>',
  shield:'<path d="M12 2 4 5v6c0 5 5 8 8 11 3-3 8-6 8-11V5zM8 12l3 3 5-6"/>',
  clock:'<circle cx="12" cy="12" r="9"/><path d="M12 7v6h4"/>'
};
export const icon = name => `<svg class="icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${symbols[name] ?? ''}</svg>`;
export const btn = (action, label, kind = 'secondary', glyph = '', attrs = '') =>
  `<button type="button" class="button ${kind}" data-action="${action}" ${attrs}>${glyph ? icon(glyph) : ''}${label}</button>`;
export const notice = text => `<p class="notice">${icon('alert')}<span>${text}</span></p>`;
export const panel = (title, body, subtitle = '', extra = '') =>
  `<section class="panel ${extra}"><div class="panel-head"><div><h2>${title}</h2>${subtitle ? `<p class="subtle">${subtitle}</p>` : ''}</div></div>${body}</section>`;
export const table = (headers, rows) => `<div class="table-scroll" tabindex="0" role="region" aria-label="טבלת נתונים נגללת"><table><thead><tr>${headers.map(x => `<th scope="col">${x}</th>`).join('')}</tr></thead><tbody>${rows.map(row => `<tr>${row.map(x => `<td>${x}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`;
const kinds = { pass:'עומד בבדיקות שבוצעו', pending:'נדרשים נתונים', fail:'חריגה' };
export const badge = (status, text = kinds[status]) => `<span class="status ${status}">${text}</span>`;
export const line = (label, value) => `<div class="result-line"><span>${label}</span><b>${value}</b></div>`;
export const checkBadge = status => status === null ? badge('pending','פתוח') : status ? badge('pass','עומד בתנאי') : badge('fail');

export const fields = {
  name:['שם מעגל','לדוגמה לוח משנה, מאור או מנוע.','text'],
  use:['סוג המעגל','הסיווג משמש לדוח. מגבלת המפל בשתי הקבוצות היא 3%.',[['power','כוח / אחר'],['light','מאור']]],
  phase:['סוג הזנה','בקירוב מפל המתח משתמשים ב־230 V חד־פאזי או 400 V תלת־פאזי מאוזן.',[['1','חד־פאזי · 230 V'],['3','תלת־פאזי · 400 V']]],
  material:['חומר המוליך','החומר קובע את ערכי הטבלה, ההתנגדות וקבוע הקצר.',[['Cu','נחושת'],['Al','אלומיניום']]],
  insulation:['בידוד','בחרו לפי דירוג הכבל ונתוני היצרן.',[['70','PVC · 70°C'],['90','XLPE · 90°C']]],
  method:['שיטת התקנה','סימון לפי התוספת השלישית. השוו את תיאור ההתקנה לתנאי המתקן בפועל.',methods.map(([id, code, description]) => [id, `${code} · ${description}`])],
  section:['חתך לבדיקה (ממ״ר)','זה החתך שעבורו מחושבים ההעמסה, המפל והקצר.',[['','בחרו חתך'],...sections.map(x => [x,x])]],
  input:['מקור זרם העבודה','זרם מתמשך של המעגל, כולל עומסים מוזנים במורד המסלול.',[['current','הזנת זרם ישירה'],['power','חישוב לפי הספק']]],
  ib:['זרם עבודה Ib (A)','הזרם המתמשך המרבי הצפוי במעגל.','number'],
  power:['הספק פעיל (kW)','הספק חשמלי נכנס. בתלת־פאזי הזינו את הסכום בשלוש הפאזות.','number'],
  volts:['מתח לחישוב זרם (V)','ריק משתמש במתח הנומינלי. תלת־פאזי נמדד בין פאזות.','number'],
  pf:['מקדם הספק cos φ','בין 0 ל־1. חישוב זרם מהספק דורש מקדם גדול מאפס.','number'],
  length:['אורך חד־כיווני (מ׳)','המרחק ממוצא המעגל לעומס, לפני הכפלת ההלוך־חזור.','number'],
  reactance:['היגב X (Ω/km)','ריק משתמש באומדן 0.08. הזינו נתון מתאים ממפרט הכבל כשזמין.','number'],
  breaker:['סוג מבטח','הסוג קובע את מכפלת זרם השימוט I₂ לפי תקנה 6.',Object.entries(tripNames)],
  rating:['זרם נקוב / מכוון In (A)','במפסק מתכוונן הזינו את ערך הכוונון בפועל.','number'],
  correctionMode:['אופן חישוב המקדם','בחרו מקדם משוקלל ידני או מכפלה של ערכים מהתוספת הראשונה.',[['manual','מקדם ידני'],['table','לפי טבלאות']]],
  factor:['מקדם תיקון משוקלל c','מכפלת המקדמים הרלוונטיים. 1 מתאים לתנאי הייחוס בלבד.','number'],
  ambient:['טמפרטורה אופפת (°C)','35°C באוויר או 30°C באדמה הם תנאי הייחוס של הטבלאות.',[['','בחרו טמפרטורה'],...temperatures.map(([t]) => [t,t])]],
  ground:['התקנה בקרקע','טבלה 3 להתנגדות הקרקע מיועדת להטמנה ישירה.',[['','בחרו התקנה'],['direct','ל׳ · הטמנה ישירה'],['duct','ל״א · צינור או תעלה בנויה']]],
  soil:['התנגדות תרמית של הקרקע (K·m/W)','הזינו ערך מטבלה 3 התואם לנתוני הקרקע.',[['','בחרו ערך'],...soil.map(([x])=>[x,x])]],
  group:['סידור קיבוץ','השאירו ״ללא מקדם קיבוץ״ רק אם תנאי ההתקנה מאפשרים זאת.',[['','ללא מקדם קיבוץ'],...groupNames.map((x,i)=>[i,x])]],
  groupCount:['מספר מעגלים / קבוצות','לפי יחידת הקיבוץ הנקובה בטבלה שנבחרה.','number'],
  gap:['מרווח בקרקע (ס״מ)','De הוא הקוטר החיצוני של הכבל. השתמשו במרווח מהטבלה.',[['','בחרו מרווח']]],
  parent:['מעגל במעלה המסלול','החישוב משתמש במפל המצטבר מהמעגל המזין שנבחר.',[]],
  previous:['מפל קודם (%)','הזינו 0 למעגל שיוצא מהדקי הצרכן. ערך ריק משאיר את הבדיקה המצטברת פתוחה.','number'],
  ikMin:['זרם קצר מזערי Ik min (A)','זרם קצר חד־מופעי צפוי בנקודה הרחוקה ביותר. הזינו באמפר.','number'],
  tripTime:['זמן ניתוק (s)','זמן ניתוק לפי עקומת היצרן בזרם הרלוונטי ובתנאי ההתקנה.','number'],
  limiting:['מבטח מגביל זרם','נדרשים נתוני אנרגיית מעבר בקצר מוגבל או בזמנים קצרים.',[['','טרם נקבע'],['yes','כן'],['no','לא']]],
  energy:['אנרגיית מעבר I²t ‏(A²s)','ערך יצרן עבור הדגם ומצב הקצר הרלוונטיים.','number'],
  ikMax:['זרם קצר מרבי Ik max (kA)','זרם הקצר המרבי הצפוי לעבור דרך המבטח. הזינו בקילו־אמפר.','number'],
  breaking:['כושר הפסקה (kA)','ערך מהיצרן עבור מתח העבודה ותנאי השימוש.','number'],
  notes:['הערות','תנאי התקנה, דגם מבטח ואסמכתאות לתכנון.','textarea']
};
export function field(key, object, options = fields[key][2]) {
  const [label, help] = fields[key];
  const value = object[key] ?? '';
  const attrs = `name="${key}" aria-describedby="help-${key}"`;
  let control;
  if (Array.isArray(options)) control = `<select ${attrs}>${options.map(([id,text])=> `<option value="${h(id)}" ${String(id) === String(value) ? 'selected' : ''}>${h(text)}</option>`).join('')}</select>`;
  else if (options === 'textarea') control = `<textarea maxlength="3000" ${attrs}>${h(value)}</textarea>`;
  else control = `<input type="${options}" ${options === 'number' ? 'step="any" inputmode="decimal"' : 'maxlength="150"'} value="${h(value)}" ${attrs}>`;
  return `<label class="field ${key === 'notes' || key === 'method' || key === 'parent' ? 'wide' : ''}"><span>${label}</span>${control}<small id="help-${key}">${help}</small></label>`;
}
export const group = (heading, content) => `<fieldset class="form-section"><legend>${heading}</legend><div class="form-grid">${content}</div></fieldset>`;

export const explanations = [
  ['זרם עבודה והספק מדומה', 'I₁φ = 1000 P / (U cos φ) · I₃φ = 1000 P / (√3 U cos φ) · S = P / cos φ','P הוא ההספק הפעיל בקילוואט. S הוא ההספק המדומה בקילו־וולט־אמפר. תלת־פאזי מניח עומס מאוזן.'],
  ['העמסה ומבטחים','I′z = Iz × c · Ib ≤ In ≤ I′z · I₂ ≤ 1.45 × I′z','Iz נלקח מטבלת ההעמסה לפי שטח חתך, שיטת התקנה, בידוד, חומר ומספר פאזות. c הוא מכפלת מקדמי התיקון. המכפלות לחישוב I₂ הן 1.45 למא״ז, 1.30 למפסק מתכוונן, 1.75 לנתיך מעל 10 ועד 25 A, ו־1.60 לנתיך מעל 25 A. נוספות מגבלות המבטח למוליכים בבידוד 70°C.'],
  ['מפל מתח מקומי ומצטבר','ΔU = F × L × Ib × [(ρ / S) × cos φ + (X / 1000) × sin φ]','F הוא 2 בחד־פאזי ו־√3 בתלת־פאזי מאוזן. ρ מחושב לטמפרטורת הבידוד לפי ρ₂₀×[1+α(T−20)]. נחושת ρ₂₀=0.0175 ו־α=0.00393. אלומיניום ρ₂₀=0.0285 ו־α=0.00403. המודל מניח עומס השראי, ומפל המתח המצטבר מתקבל מסכימת אחוזי המפל באותו מסלול. מגבלת 3% חלה מהדקי הצרכן ועד נקודת הצריכה.'],
  ['חתך ומבטח מוצעים','min(S) : Ib ≤ In ≤ I′z, I₂ ≤ 1.45 I′z, ΔUtotal ≤ 3%','החיפוש עובר על החתכים בטבלה. ללא מפל קודם מתקבלת הצעה לפי מפל מקומי בלבד. רשימת המבטחים בודקת זרמים נקובים אפשריים עבור החתך שנבחר. התאמת דגם, עקומת זמן־זרם, קצר והגנה בפני חישמול דורשות בדיקה נפרדת.'],
  ['בדיקות קצר','t = min(5, (kS / Ik min)²) · I²t ≤ (kS)² · Ibreak > Ik max','בידוד 70/90°C נותן k של 115/143 לנחושת ו־76/94 לאלומיניום. בודקים זמן ניתוק עם עקומת יצרן ואנרגיית מעבר במבטח מגביל זרם או אם הזמן קטן מ־0.1 שנייה. הבדיקה הפשוטה לכושר ההפסקה מניחה הגנה עצמאית, ללא גיבוי מדורג.']
];

export function referenceView(selection) {
  const id = Number(selection);
  const hot = id > 8;
  const method = (id - 1) % 8 + 1;
  const col = (id - 1) * 4 + 1;
  const captions = ['חתך ממ״ר','נחושת חד־פאזי','נחושת תלת־פאזי','אלומיניום חד־פאזי','אלומיניום תלת־פאזי'];
  const options = Array.from({length:16},(_,i) => `<option value="${i+1}" ${i+1 === id ? 'selected' : ''}>${i<8 ? 70 : 90}.${i%8+1} · ${h(methods[i%8][1])}</option>`).join('');
  const ampRows = ampacityRows.map(row => [row[0],...row.slice(col,col+4)]).filter(row=>row.slice(1).some(x=>x!==null)).map(row=>row.map((x,i)=>id===8 && row[0]===185 && i===4 ? '296*' : fmt(x)));
  return `<div class="section-title"><div><h1>טבלאות ונוסחאות</h1><p class="subtle">העמסה, מקדמי תיקון ואסמכתאות לחישוב</p></div></div>
    ${panel('טבלאות העמסה',`<div class="panel-body"><label class="field"><span>טבלה מהתוספת השנייה</span><select id="table-select">${options}</select></label><p class="subtle">${h(methods[method-1][2])} · בידוד ${hot ? 90 : 70}°C · זרמים באמפר</p></div>
    ${id===8 ? notice('296* הוא ערך האקסל ל־185 ממ״ר אלומיניום תלת־פאזי. בתעתיק הרשמי שנבדק הופיע גם 298 A. הצירוף מוחרג מהמנוע עד להכרעה.') : ''}
    ${table(captions,ampRows)}`)}
    ${panel('מקדמי תיקון',`<div class="panel-body">
       <details><summary>טבלאות 1–2 · טמפרטורה באוויר ובקרקע</summary>${table(['°C','אוויר 70°C','אוויר 90°C','קרקע 70°C','קרקע 90°C'],temperatures.map(row=>row.map(x=>fmt(x))))}</details>
       <details><summary>טבלה 3 · התנגדות תרמית של הקרקע</summary>${table(['K·m/W','מקדם'],soil.map(row=>row.map(x=>fmt(x))))}</details>
       <details><summary>טבלה 4 · קיבוץ באוויר</summary><p class="subtle">בחרו לפי סידור הכבלים, העמסה דומה ומספר המעגלים. אם המרווח גדול מפעמיים קוטר הכבל, ניתן לבדוק אם חלה ההקלה שבטבלה.</p>${table(['סידור',...groupCounts],airGrouping.map((row,i)=>[groupNames[i],...groupCounts.map((_,j)=>fmt(row[j]))]))}</details>
       ${buriedGrouping.map((rows,i)=>`<details><summary>${groupNames[5+i]}</summary><p class="subtle">מרווחים בסנטימטרים. De הוא הקוטר החיצוני של הכבל. תנאי הייחוס מפורטים במקור.</p>${table(['קבוצות / מעגלים',...buriedGaps[i]],rows.map(row=>row.map(x=>fmt(x))))}</details>`).join('')}
    </div>`)}
    ${panel('נוסחאות ותחולה',`<div class="panel-body">${explanations.map(([title,formula,body])=>`<details><summary>${title}</summary><code class="formula">${formula}</code><p>${body}</p></details>`).join('')}</div>`)}
    ${panel('מקורות',`<div class="panel-body"><ul><li><a href="${regs}" target="_blank" rel="noopener">תקנות העמסה והגנה, קובץ התקנות 7349</a></li><li><a href="${authority}" target="_blank" rel="noopener">פירוש מינהל החשמל למגבלת מפל המתח בתקנה 2(ג)</a></li><li><a href="${dropGuide}" target="_blank" rel="noopener">Electrical Installation Guide – מפל מתח במצב יציב</a></li><li><a href="https://webstore.iec.ch/en/publication/71891" target="_blank" rel="noopener">IEC 60228:2023 – מוליכים והתנגדות</a></li></ul><p class="subtle">תוצאות קצר תלויות בנתוני היצרן, בלולאת התקלה ובשיטת ההגנה בפני חישמול. חישוב מפל המתח הוא אומדן, ותנאי ההתקנה חייבים להתאים לשיטת הייחוס.</p></div>`)}`;
}
