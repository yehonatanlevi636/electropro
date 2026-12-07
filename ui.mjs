import { methods, ampacityRows, temperatures, soil, airGrouping, groupCounts, buriedGrouping, buriedGaps } from './reference.mjs';
import { groupNames, tripNames, sections } from './engine.mjs';

export const regs = 'https://www.gov.il/BlobFolder/legalinfo/flammability_regulations/he/FlammabilityRegulations.pdf#page=2';
export const authority = 'https://www.gov.il/BlobFolder/legalinfo/peirushhokhasmalminhal/he/Files_Minhal_Hashmal_mapal_metach.pdf';
export const dropGuide = 'https://www.electrical-installation.org/enwiki/Calculation_of_voltage_drop_in_steady_load_conditions';
export const h = value => String(value ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const format = new Intl.NumberFormat('he-IL', { maximumFractionDigits: 3 });
export const fmt = (value, unit = '') => value === null || !Number.isFinite(value) ? '-' : `<bdi class="data" dir="ltr">${format.format(value)}${unit ? ' ' + unit : ''}</bdi>`;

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
export const table = (headers, rows) => `<div class="table-scroll" tabindex="0" role="region" aria-label="���� ������ �����"><table><thead><tr>${headers.map(x => `<th scope="col">${x}</th>`).join('')}</tr></thead><tbody>${rows.map(row => `<tr>${row.map(x => `<td>${x}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`;
const kinds = { pass:'���� ������� ������', pending:'������ ������', fail:'�����' };
export const badge = (status, text = kinds[status]) => `<span class="status ${status}">${text}</span>`;
export const line = (label, value) => `<div class="result-line"><span>${label}</span><b>${value}</b></div>`;
export const checkBadge = status => status === null ? badge('pending','����') : status ? badge('pass','���� �����') : badge('fail');

export const fields = {
  name:['�� ����','������ ��� ����, ���� �� ����.','text'],
  use:['��� �����','������ ���� ����. ����� ���� ���� ������� ��� 3%.',[['power','��� / ���'],['light','����']]],
  phase:['��� ����','������ ��� ���� ������� �?230 V ��?���� �� 400 V ���?���� �����.',[['1','��?���� � 230 V'],['3','���?���� � 400 V']]],
  material:['���� ������','����� ���� �� ���� �����, �������� ����� ����.',[['Cu','�����'],['Al','���������']]],
  insulation:['�����','���� ��� ����� ���� ������ �����.',[['70','PVC � 70�C'],['90','XLPE � 90�C']]],
  method:['���� �����','����� ��� ������ �������. ���� �� ����� ������ ����� ����� �����.',methods.map(([id, code, description]) => [id, `${code} � ${description}`])],
  section:['��� ������ (��?�)','�� ���� ������ ������� ������, ���� �����.',[['','���� ���'],...sections.map(x => [x,x])]],
  input:['���� ��� ������','��� ����� �� �����, ���� ������ ������ ����� ������.',[['current','���� ��� �����'],['power','����� ��� ����']]],
  ib:['��� ����� Ib (A)','���� ������ ����� ����� �����.','number'],
  power:['���� ���� (kW)','���� ����� ����. ����?���� ����� �� ����� ����� ������.','number'],
  volts:['��� ������ ��� (V)','��� ����� ���� ��������. ���?���� ���� ��� �����.','number'],
  pf:['���� ���� cos �','��� 0 �?1. ����� ��� ����� ���� ���� ���� ����.','number'],
  length:['���� ��?������ (�?)','����� ����� ����� �����, ���� ����� �����?����.','number'],
  reactance:['���� X (�/km)','��� ����� ������ 0.08. ����� ���� ����� ����� ���� ������.','number'],
  breaker:['��� ����','���� ���� �� ����� ��� ������ I2 ��� ���� 6.',Object.entries(tripNames)],
  rating:['��� ���� / ����� In (A)','����� ������� ����� �� ��� ������� �����.','number'],
  correctionMode:['���� ����� �����','���� ���� ������ ���� �� ����� �� ����� ������� �������.',[['manual','���� ����'],['table','��� ������']]],
  factor:['���� ����� ������ c','����� ������� ����������. 1 ����� ����� ������ ����.','number'],
  ambient:['�������� ����� (�C)','35�C ������ �� 30�C ����� �� ���� ������ �� �������.',[['','���� ��������'],...temperatures.map(([t]) => [t,t])]],
  ground:['����� �����','���� 3 �������� ����� ������ ������ �����.',[['','���� �����'],['direct','�? � ����� �����'],['duct','�?� � ����� �� ���� �����']]],
  soil:['������� ����� �� ����� (K�m/W)','����� ��� ����� 3 ����� ������ �����.',[['','���� ���'],...soil.map(([x])=>[x,x])]],
  group:['����� �����','������ ?��� ���� �����? �� �� ���� ������ ������� ���.',[['','��� ���� �����'],...groupNames.map((x,i)=>[i,x])]],
  groupCount:['���� ������ / ������','��� ����� ������ ������ ����� ������.','number'],
  gap:['����� ����� (�?�)','De ��� ����� ������� �� ����. ������ ������ ������.',[['','���� �����']]],
  parent:['���� ����� ������','������ ����� ���� ������ ������ ����� �����.',[]],
  previous:['��� ���� (%)','����� 0 ����� ����� ����� �����. ��� ��� ����� �� ������ ������� �����.','number'],
  ikMin:['��� ��� ����� Ik min (A)','��� ��� ��?����� ���� ������ ������ �����. ����� �����.','number'],
  tripTime:['��� ����� (s)','��� ����� ��� ����� ����� ���� �������� ������ ������.','number'],
  limiting:['���� ����� ���','������ ����� ������� ���� ���� ����� �� ������ �����.',[['','��� ����'],['yes','��'],['no','��']]],
  energy:['������� ���� I�t ?(A�s)','��� ���� ���� ���� ���� ���� ����������.','number'],
  ikMax:['��� ��� ���� Ik max (kA)','��� ���� ����� ����� ����� ��� �����. ����� �����?����.','number'],
  breaking:['���� ����� (kA)','��� ������ ���� ��� ������ ����� ������.','number'],
  notes:['�����','���� �����, ��� ���� ��������� ������.','textarea']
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
  ['��� ����� ����� �����', 'I1� = 1000 P / (U cos �) � I3� = 1000 P / (�3 U cos �) � S = P / cos �','P ��� ����� ����� ��������. S ��� ����� ������ �����?����?����. ���?���� ���� ���� �����.'],
  ['����� �������','I'z = Iz x c � Ib � In � I'z � I2 � 1.45 x I'z','Iz ���� ����� ������ ��� ��� ���, ���� �����, �����, ���� ����� �����. c ��� ����� ����� ������. ������� ������ I2 �� 1.45 ���?�, 1.30 ����� �������, 1.75 ����� ��� 10 ��� 25 A, �?1.60 ����� ��� 25 A. ������ ������ ����� �������� ������ 70�C.'],
  ['��� ��� ����� ������','�U = F x L x Ib x [(? / S) x cos � + (X / 1000) x sin �]','F ��� 2 ���?���� �?�3 ����?���� �����. ? ����� ��������� ������ ��� ?20x[1+�(T-20)]. ����� ?20=0.0175 �?�=0.00393. ��������� ?20=0.0285 �?�=0.00403. ����� ���� ���� �����, ���� ���� ������ ����� ������ ����� ���� ����� �����. ����� 3% ��� ����� ����� ��� ����� ������.'],
  ['��� ����� ������','min(S) : Ib � In � I'z, I2 � 1.45 I'z, �Utotal � 3%','������ ���� �� ������ �����. ��� ��� ���� ������ ���� ��� ��� ����� ����. ����� ������� ����� ����� ������ ������� ���� ���� �����. ����� ���, ����� ���?���, ��� ����� ���� ������ ������ ����� �����.'],
  ['������ ���','t = min(5, (kS / Ik min)�) � I�t � (kS)� � Ibreak > Ik max','����� 70/90�C ���� k �� 115/143 ������ �?76/94 ����������. ������ ��� ����� �� ����� ���� �������� ���� ����� ����� ��� �� �� ���� ��� �?0.1 �����. ������ ������ ����� ������ ����� ���� ������, ��� ����� �����.']
];

export function referenceView(selection) {
  const id = Number(selection);
  const hot = id > 8;
  const method = (id - 1) % 8 + 1;
  const col = (id - 1) * 4 + 1;
  const captions = ['��� ��?�','����� ��?����','����� ���?����','��������� ��?����','��������� ���?����'];
  const options = Array.from({length:16},(_,i) => `<option value="${i+1}" ${i+1 === id ? 'selected' : ''}>${i<8 ? 70 : 90}.${i%8+1} � ${h(methods[i%8][1])}</option>`).join('');
  const ampRows = ampacityRows.map(row => [row[0],...row.slice(col,col+4)]).filter(row=>row.slice(1).some(x=>x!==null)).map(row=>row.map((x,i)=>id===8 && row[0]===185 && i===4 ? '296*' : fmt(x)));
  return `<div class="section-title"><div><h1>������ ��������</h1><p class="subtle">�����, ����� ����� ��������� ������</p></div></div>
    ${panel('������ �����',`<div class="panel-body"><label class="field"><span>���� ������� ������</span><select id="table-select">${options}</select></label><p class="subtle">${h(methods[method-1][2])} � ����� ${hot ? 90 : 70}�C � ����� �����</p></div>
    ${id===8 ? notice('296* ��� ��� ����� �?185 ��?� ��������� ���?����. ������ ����� ����� ����� �� 298 A. ������ ����� ������ �� ������.') : ''}
    ${table(captions,ampRows)}`)}
    ${panel('����� �����',`<div class="panel-body">
       <details><summary>������ 1-2 � �������� ������ ������</summary>${table(['�C','����� 70�C','����� 90�C','���� 70�C','���� 90�C'],temperatures.map(row=>row.map(x=>fmt(x))))}</details>
       <details><summary>���� 3 � ������� ����� �� �����</summary>${table(['K�m/W','����'],soil.map(row=>row.map(x=>fmt(x))))}</details>
       <details><summary>���� 4 � ����� ������</summary><p class="subtle">���� ��� ����� ������, ����� ���� ����� �������. �� ������ ���� ������� ���� ����, ���� ����� �� ��� ����� ������.</p>${table(['�����',...groupCounts],airGrouping.map((row,i)=>[groupNames[i],...groupCounts.map((_,j)=>fmt(row[j]))]))}</details>
       ${buriedGrouping.map((rows,i)=>`<details><summary>${groupNames[5+i]}</summary><p class="subtle">������� ����������. De ��� ����� ������� �� ����. ���� ������ ������� �����.</p>${table(['������ / ������',...buriedGaps[i]],rows.map(row=>row.map(x=>fmt(x))))}</details>`).join('')}
    </div>`)}
    ${panel('������� ������',`<div class="panel-body">${explanations.map(([title,formula,body])=>`<details><summary>${title}</summary><code class="formula">${formula}</code><p>${body}</p></details>`).join('')}</div>`)}
    ${panel('������',`<div class="panel-body"><ul><li><a href="${regs}" target="_blank" rel="noopener">����� ����� �����, ���� ������ 7349</a></li><li><a href="${authority}" target="_blank" rel="noopener">����� ����� ����� ������ ��� ���� ����� 2(�)</a></li><li><a href="${dropGuide}" target="_blank" rel="noopener">Electrical Installation Guide - ��� ��� ���� ����</a></li><li><a href="https://webstore.iec.ch/en/publication/71891" target="_blank" rel="noopener">IEC 60228:2023 - ������� ��������</a></li></ul><p class="subtle">������ ��� ������ ������ �����, ������ ����� ������ ����� ���� ������. ����� ��� ���� ��� �����, ����� ������ ������ ������ ����� ������.</p></div>`)}`;
}
