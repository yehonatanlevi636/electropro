/* Enclosure protection reference, aligned with the workbook's IP sheet. */
export function mountIpReference() {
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

