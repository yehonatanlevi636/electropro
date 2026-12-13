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
#ep-ip-reference .ep-ip-calculator{padding:14px;border-bottom:1px solid var(--line)}
#ep-ip-reference .ep-ip-calculator h2{margin:0 0 12px;font-size:18px}
#ep-ip-reference .ep-ip-entry{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));align-items:stretch;gap:9px}
#ep-ip-reference .ep-ip-digit{min-width:0;display:flex;flex-direction:column;gap:8px;padding:12px;border:1px solid var(--line);border-radius:12px;background:var(--accent-soft);color:var(--ink)}
#ep-ip-reference .ep-ip-digit.ep-ip-water{background:var(--raised);background:color-mix(in srgb,var(--panel) 92%,#3182ce)}
#ep-ip-reference .ep-ip-icon{width:24px;height:24px;color:var(--accent-ink)}
#ep-ip-reference .ep-ip-water .ep-ip-icon{color:#3182ce}
#ep-ip-reference .ep-ip-digit label{font-size:13px;font-weight:650}
#ep-ip-reference .ep-ip-digit select{width:100%;min-width:0;text-align:center;font-size:20px;direction:ltr;min-height:44px;background:var(--panel);color:var(--ink)}
#ep-ip-reference .ep-ip-value{font-size:13px;font-weight:600;line-height:1.45;overflow-wrap:anywhere;margin:0}
#ep-ip-reference .ep-ip-answer{text-align:center;padding:12px 0 0}
#ep-ip-reference .ep-ip-answer small{color:var(--muted);font-size:12px}
#ep-ip-reference .ep-ip-answer h3{font-size:30px;color:var(--accent-ink);direction:ltr;margin:3px 0}
#ep-ip-reference .ep-ip-answer p{margin:6px 0 0;text-align:start;font-size:12px}
#ep-ip-reference .ep-ip-table{table-layout:fixed;width:100%;min-width:0}
#ep-ip-reference .ep-ip-table th,#ep-ip-reference .ep-ip-table td{display:table-cell!important;min-width:0!important;white-space:normal;overflow-wrap:anywhere;padding:9px 5px;text-align:center}
#ep-ip-reference .ep-ip-table th:first-child,#ep-ip-reference .ep-ip-table td:first-child{width:48px;min-width:0!important;font-weight:750}
#ep-ip-reference .ep-ip-table tr{display:table-row!important}
#ep-ip-reference .ep-ip-table thead{display:table-header-group!important}
#ep-ip-reference .ep-ip-table tbody{display:table-row-group!important}
`;panel.append(style);
    const calc=el('div',null,'ep-ip-calculator');calc.append(el('h2','מחשבון דרגות הגנה IP'));
    const entry=el('div',null,'ep-ip-entry');
    function digit(id,title,values,value,kind){
      const wrap=el('div',null,'ep-ip-digit ep-ip-'+kind),label=el('label',title),select=el('select'),description=el('p',null,'ep-ip-value');
      const svg=document.createElementNS('http://www.w3.org/2000/svg','svg');svg.setAttribute('viewBox','0 0 24 24');svg.setAttribute('class','ep-ip-icon');svg.setAttribute('fill','none');svg.setAttribute('stroke','currentColor');svg.setAttribute('stroke-width','1.8');svg.setAttribute('stroke-linecap','round');svg.setAttribute('stroke-linejoin','round');svg.setAttribute('aria-hidden','true');
      const path=document.createElementNS(svg.namespaceURI,'path');path.setAttribute('d',kind==='water'?'M12 3C9 7 5 11 5 15a7 7 0 0 0 14 0c0-4-4-8-7-12z':'M12 3 4 6v6c0 4 4 7 8 9 4-2 8-5 8-9V6z');svg.append(path);
      label.htmlFor=id;select.id=id;description.id=id+'-description';select.setAttribute('aria-describedby',description.id);
      for(const v of values){const o=el('option',v);o.value=v;select.append(o);}select.value=value;wrap.append(svg,label,select,description);entry.append(wrap);return {select,description};
    }
    const solidCard=digit('ep-ip-first','מוצקים',['0','1','2','3','4','5','6','X'],code[0],'solid');
    const waterCard=digit('ep-ip-second','מים',['0','1','2','3','4','5','6','7','8','9','X'],code[1],'water');
    const first=solidCard.select,second=waterCard.select;
    calc.append(entry);
    const answer=el('div',null,'ep-ip-answer');answer.setAttribute('aria-live','polite');calc.append(answer);
    function update(){code=first.value+second.value;const result=decodeIp(code);answer.replaceChildren();if(!result)return;
      solidCard.description.textContent=result.solid;waterCard.description.textContent=result.water;
      answer.append(el('small','דרגת הגנה'),el('h3','IP'+result.code));
      if(['7','8','9'].includes(result.code[1]))answer.append(el('p','דרגת מים זו אינה מעידה בהכרח על עמידות בכל דרגות סילוני המים האחרות. יש לבדוק את סימון היצרן.','subtle'));
    }
    first.addEventListener('change',update);second.addEventListener('change',update);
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

