const IP_ROWS = [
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

/* Enclosure protection reference, aligned with the workbook's IP sheet. */
export function decodeIp(raw, rows=IP_ROWS){
 const code=String(raw).trim().toUpperCase().replace(/^IP\s*/,'');
 if(!/^[0-6X][0-9X]$/.test(code))return null;
 return {code,solid:rows.find(r=>r[0]===code[0])[1],water:rows.find(r=>r[0]===code[1])[2]};
}
export function mountIpReference() {
  const main = document.getElementById('main');
  if (!main || main.dataset.ipReferenceMounted) return;
  main.dataset.ipReferenceMounted = '1';
  const rows=IP_ROWS;
  const el = (tag, value, cls) => {
    const node = document.createElement(tag);
    if (value != null) node.textContent = value;
    if (cls) node.className = cls;
    return node;
  };
  const makeTable = (headers, rows) => {
    const wrap = el('div');
    wrap.style.overflowX = 'auto';
    const table = el('table',null,'ep-ip-table'), head = el('thead'), hr = el('tr'), body = el('tbody');
    for (const title of headers) { const th = el('th',title); th.scope='col'; hr.append(th); }
    head.append(hr);
    for (const row of rows) { const tr=el('tr'); for (const value of row) tr.append(el('td',value)); body.append(tr); }
    table.append(head,body); wrap.append(table); return wrap;
  };
  let expanded = false, code='65';
  function renderIp() {
    const view = main.querySelector(':scope > .view');
    const heading = view?.querySelector(':scope > .section-title');
    if (!heading || heading.querySelector('h1')?.textContent.trim() !== 'טבלאות ונוסחאות' || view.querySelector('#ep-ip-reference')) return;
    const panel = el('section',null,'panel'); panel.id='ep-ip-reference';
    panel.style.marginBlockEnd = '17px';
    const style=el('style');style.textContent=`
#ep-ip-reference .ep-ip-calculator{padding:16px;border-bottom:1px solid var(--line)}
#ep-ip-reference .ep-ip-entry{display:flex;align-items:center;gap:10px;margin:10px 0}
#ep-ip-reference .ep-ip-entry input{width:100%;min-width:0;text-align:center;font-size:20px;direction:ltr}
#ep-ip-reference .ep-ip-answer{background:var(--raised);border:1px solid var(--line);border-radius:10px;padding:12px;margin:10px 0}
#ep-ip-reference .ep-ip-answer p{margin:8px 0}
#ep-ip-reference .ep-ip-quick{display:flex;flex-wrap:wrap;gap:6px;margin-top:10px}
#ep-ip-reference .ep-ip-quick button{min-height:40px;padding:6px 10px}
#ep-ip-reference .ep-ip-table{table-layout:fixed;width:100%;min-width:0}
#ep-ip-reference .ep-ip-table th,#ep-ip-reference .ep-ip-table td{display:table-cell!important;min-width:0!important;white-space:normal;overflow-wrap:anywhere;padding:9px 5px;text-align:center}
#ep-ip-reference .ep-ip-table th:first-child,#ep-ip-reference .ep-ip-table td:first-child{width:48px;min-width:0!important;font-weight:750}
#ep-ip-reference .ep-ip-table tr{display:table-row!important}
#ep-ip-reference .ep-ip-table thead{display:table-header-group!important}
#ep-ip-reference .ep-ip-table tbody{display:table-row-group!important}
`;panel.append(style);
    const calc=el('div',null,'ep-ip-calculator');calc.append(el('h2','מחשבון דרגות הגנה IP'));
    const label=el('label','הזן שתי ספרות הגנה או X');label.htmlFor='ep-ip-code';calc.append(label);
    const entry=el('div',null,'ep-ip-entry'),input=el('input');input.id='ep-ip-code';input.type='text';input.autocomplete='off';input.maxLength=6;input.placeholder='65';input.value=code;entry.append(el('strong','IP'),input);calc.append(entry);
    const answer=el('div',null,'ep-ip-answer');answer.setAttribute('aria-live','polite');calc.append(answer);
    const quick=el('div',null,'ep-ip-quick');calc.append(el('p','בחירה מהירה','subtle'),quick);
    function update(){code=input.value;const result=decodeIp(code);answer.replaceChildren();input.setAttribute('aria-invalid',String(!result));if(!result){answer.append(el('p','הזן שתי ספרות: ראשונה 0–6, שנייה 0–9, או X.'));return;}
      answer.append(el('h3','IP'+result.code),el('p','הגנה מפני מוצקים: '+result.solid),el('p','הגנה מפני מים: '+result.water));
      if(['7','8','9'].includes(result.code[1]))answer.append(el('p','דרגת מים זו אינה מעידה בהכרח על עמידות בכל דרגות סילוני המים האחרות. יש לבדוק את סימון היצרן.','subtle'));
    }
    input.addEventListener('input',update);
    for(const value of ['20','44','54','55','65','66','67','68']){const button=el('button','IP'+value,'button secondary');button.type='button';button.onclick=()=>{input.value=value;update();};quick.append(button);}
    update();panel.append(calc);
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

