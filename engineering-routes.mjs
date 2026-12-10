/* Dashboard: use live navigation, never duplicate calculation logic or access policy. */
export function adaptEngineeringRoutes(source){
 try{
 let next=source;
 const patch=(a,b)=>{if(next.split(a).length!==2)throw Error("Route anchor changed: "+a.slice(0,60));next=next.replace(a,()=>b)};
 patch('var pages = { dashboard: "מרכז בקרה", circuits: "מעגלים", current: "מחשבון זרם", reference: "טבלאות ונוסחאות", report: "דוח פרויקט" };','var pages = { dashboard: "מסך הבית", circuits: "מעגלים", voltage: "חישוב מפל מתח", current: "מחשבון זרם", breaker: "מבטח למעגל", reference: "טבלאות ונוסחאות", saved: "חישובים שמורים", report: "דוח פרויקט" };');
 patch('function render() {',`function epCircuitPage(){return ["voltage","breaker","saved"].includes(route().page)?route().page:"circuits";}
 function epCircuitTitle(c){const prefix={voltage:"חישוב מפל מתח",breaker:"בחירת מבטח"}[route().page];return prefix?prefix+" · "+circuitName(c):circuitName(c);}
 function epCircuitView(p,values,circuit,expanded,mode){
 if(circuit)return circuitEdit(circuit,values.get(circuit.id),expanded);
 const titles={voltage:["חישוב מפל מתח","בחר מעגל קיים או צור מעגל לחישוב מפל מתח ובחירת כבל"],breaker:["בחירת מבטח למעגל","בחר מעגל קיים או צור מעגל לבדיקת ההגנה"],saved:["חישובים שמורים","כל המעגלים השמורים בפרויקט הפעיל"]};
 const [title,description]=titles[mode];
 return circuitList(p,values).replace(heading("מעגלים","עריכה, חיפוש ותוצאות חישוב לכל מעגל בפרויקט",newButton()),heading(title,description,newButton()));
 }
 function render() {`);
 patch('    current: currentView,','    voltage: () => epCircuitView(p, values, circuit, expanded, "voltage"),\n    breaker: () => epCircuitView(p, values, circuit, expanded, "breaker"),\n    saved: () => epCircuitView(p, values, circuit, expanded, "saved"),\n    current: currentView,');
 patch('return heading(h(circuitName(c)), "ערכים נשמרים מקומית לאחר עריכה",','return heading(h(epCircuitTitle(c)), "ערכים נשמרים מקומית לאחר עריכה",');
 patch('href="#circuits">לרשימת המעגלים</a>','href="#${epCircuitPage()}">לרשימת המעגלים</a>');
 patch('main.querySelector("h1").textContent = circuitName(c);','main.querySelector("h1").textContent = epCircuitTitle(c);');
 for(const suffix of ['item.id','action.dataset.id','duplicate.id'])patch('move("circuits/" + '+suffix+');','move(epCircuitPage() + "/" + '+suffix+');');
 patch('move("circuits");','move(epCircuitPage());');
 patch('${icon(key2)}<span>${label}</span>','${icon(({voltage:"current",breaker:"circuits",saved:"report"})[key2]||key2)}<span>${label}</span>');
 // The protected engine stays unchanged; observe only a committed evaluation result.
 try{patch('    const r = evaluate(c);\n    if (c.rating', '    const r = evaluate(c);\n    try { globalThis.electroProRecordCalculation?.(r); } catch {}\n    if (c.rating');}catch{console.warn('ElectroPro: calculation count unavailable');}
 try{patch('      window.print();','      try { globalThis.electroProRecordPdfRequest?.(); } catch {}\n      window.print();');}catch{console.warn('ElectroPro: print count unavailable');}
 return next;
 }catch(error){console.warn("ElectroPro: using original calculation routes",error);return source;}
}
