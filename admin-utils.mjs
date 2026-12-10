const validDate=value=>typeof value==='string'&&value&&Number.isFinite(Date.parse(value))?Date.parse(value):null;
export const memberName=m=>[m.first_name,m.last_name].filter(Boolean).join(' ').trim();
export const memberState=m=>!m.active?'חסום':m.needs_password?'נדרשת החלפת סיסמה':'פעיל';
export const lastActivity=m=>{
  const values=[validDate(m.last_activity_at),validDate(m.last_sign_in_at)].filter(v=>v!==null);
  return values.length?Math.max(...values):null;
};
export const neverSignedIn=m=>m.last_sign_in_at===null&&lastActivity(m)===null;
export function selectMembers(rows,{query='',status='all',activity='all',sort='created',now=Date.now()}={}){
  const q=query.normalize('NFC').trim().toLocaleLowerCase('he-IL').split(/\s+/).filter(Boolean);
  const days={'7':7,'30':30,'90':90}[activity];
  return rows.filter(m=>{
    const hay=(memberName(m)+' '+(m.email||'')).normalize('NFC').toLocaleLowerCase('he-IL');
    if(!q.every(part=>hay.includes(part)))return false;
    if(status==='active'&&(!m.active||m.needs_password))return false;
    if(status==='pending'&&(!m.active||!m.needs_password))return false;
    if(status==='blocked'&&m.active)return false;
    if(activity==='never'&&!neverSignedIn(m))return false;
    if(days){const t=lastActivity(m);if(t===null||now-t<days*86400000)return false;}
    return true;
  }).sort((a,b)=>{
    const name=()=> (memberName(a)||a.email||'').localeCompare(memberName(b)||b.email||'','he');
    const time=(field)=> (validDate(b[field])??-Infinity)-(validDate(a[field])??-Infinity);
    if(sort==='name')return name();
    if(sort==='email')return (a.email||'').localeCompare(b.email||'')||name();
    if(sort==='activity')return ((lastActivity(b)??-Infinity)-(lastActivity(a)??-Infinity))||name();
    if(sort==='signin')return time('last_sign_in_at')||name();
    if(sort==='status')return memberState(a).localeCompare(memberState(b),'he')||name();
    return time('created_at')||name();
  });
}
function csvCell(value){
  let s=String(value??'');
  if(/^[\s\uFEFF]*[=+\-@]/.test(s)||/^[\t\r\n]/.test(s))s="'"+s;
  return '"'+s.replaceAll('"','""')+'"';
}
export function membersCsv(rows){
  const headers=['שם פרטי','שם משפחה','דוא״ל','הרשאה','מצב','תאריך הצטרפות','התחברות אחרונה','פעילות אחרונה מדווחת','סנכרון אחרון'];
  return '\uFEFF'+[headers,...rows.map(m=>[m.first_name,m.last_name,m.email,m.role==='admin'?'מנהל':'משתמש',memberState(m),m.created_at,m.last_sign_in_at??(neverSignedIn(m)?'טרם התחבר':'לא זמין'),m.last_activity_at,m.last_synced_at])].map(row=>row.map(csvCell).join(',')).join('\r\n');
}
