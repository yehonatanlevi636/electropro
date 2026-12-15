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

 // Preserve the native engine and its stored electrical data. Extend presentation and project lifecycle only.
 patch('key2 === page ? \'aria-current="page"\' : ""','key2 === location.hash.slice(1).split("/")[0] ? \'aria-current="page"\' : ""');
 patch('  const circuit = p.circuits.find((c) => c.id === id);',`  const epBusiness=["business","quotes","quote-history","price-list","business-profile"].includes(location.hash.slice(1).split("/")[0]);
  nav.insertAdjacentHTML("beforeend", '<a class="nav-link" href="#business" '+(epBusiness?'aria-current="page"':'')+'>'+icon("report")+'<span>ניהול העסק</span></a>');
  const circuit = p.circuits.find((c) => c.id === id);`);
 patch('return { projects: stored.projects.map((p) => ({ ...p, circuits: p.circuits.map(upgradeCircuit) })), active: stored.projects.find((p) => p.id === stored.active)?.id ?? stored.projects[0].id };',
 `return { projects: stored.projects.map((p) => ({ ...p, circuits: p.circuits.map(upgradeCircuit) })), active: stored.projects.find((p) => p.id === stored.active)?.id ?? stored.projects[0].id, trash: Array.isArray(stored.trash)?stored.trash.filter(x=>x?.project?.id&&Array.isArray(x.project.circuits)):[] };`);
 patch('var move = (path) => {',`function epStayOnProjectChange(){
  const [current,id]=location.hash.slice(1).split("/");
  if(id&&["circuits","voltage","breaker","saved"].includes(current))move(current);else render();
 }
 function epCommitProjectChange(candidate){
  if(!persist(candidate)){render();tell("לא ניתן לשמור את השינוי. הפרויקטים לא שונו.");return false;}
  state=candidate;epStayOnProjectChange();return true;
 }
 function epProjectManager(){
  const p=project(),trash=state.trash||[];
  dialog.innerHTML='<h2>ניהול פרויקטים</h2><p>'+h(p.name)+' · '+p.circuits.length+' מעגלים</p><div class="actions">'+btn("rename","שינוי שם")+btn("ep-project-delete","מחיקת פרויקט","danger")+btn("backup","גיבוי JSON")+'</div><h3>סל מחזור ('+trash.length+')</h3>'+(trash.map(record=>'<div class="actions"><span>'+h(record.project.name)+' · '+record.project.circuits.length+' מעגלים</span>'+btn("ep-project-restore","שחזור","secondary","",'data-id="'+h(record.project.id)+'"')+'</div>').join("")||'<p>אין פרויקטים שנמחקו</p>')+btn("close","סגירה","primary");
  if(!dialog.open)dialog.showModal();
 }
 var move = (path) => {`);
 patch('    state.active = select.value;\n    save();\n    move("dashboard");',`    if(state.projects.some(p=>p.id===select.value))epCommitProjectChange({...state,active:select.value});
    else render();`);
 patch('  state.projects.push(p);\n  state.active = p.id;\n  save();\n  move("dashboard");',`  epCommitProjectChange({...state,projects:[...state.projects,p],active:p.id});`);
 patch('    case "rename":',`    case "ep-project-manage":
      epProjectManager();break;
    case "ep-project-delete":
      dialog.innerHTML='<h2>למחוק את '+h(p.name)+'?</h2><p>הפרויקט וכל '+p.circuits.length+' המעגלים שלו יוסרו מהרשימה ויישמרו בסל המחזור במכשיר זה.</p><div class="actions">'+btn("ep-project-confirm-delete","מחיקת פרויקט","danger")+btn("ep-project-manage","ביטול")+'</div>';
      if(!dialog.open)dialog.showModal();break;
    case "ep-project-confirm-delete": {
      const remaining=state.projects.filter(item=>item.id!==p.id);
      if(!remaining.length)remaining.push(newProject("פרויקט חדש"));
      const candidate={...state,projects:remaining,active:remaining[0].id,trash:[{project:p,deletedAt:new Date().toISOString()},...(state.trash||[])]};
      if(epCommitProjectChange(candidate)){dialog.close();tell("הפרויקט הועבר לסל המחזור");}break;
    }
    case "ep-project-restore": {
      const record=(state.trash||[]).find(x=>x.project.id===action.dataset.id);
      if(record&&!state.projects.some(x=>x.id===record.project.id)){
       const candidate={...state,projects:[...state.projects,record.project],trash:state.trash.filter(x=>x!==record)};
       if(epCommitProjectChange(candidate)){epProjectManager();tell("הפרויקט שוחזר");}
      }break;
    }
    case "rename":
      if(dialog.open)dialog.close();`);
 patch('${btn("rename", "שינוי שם פרויקט")}</div>', '${btn("rename", "שינוי שם פרויקט")}${btn("ep-project-manage", "ניהול פרויקטים")}</div>');
 // Avoid the protected legacy worker's automatic reload while a quotation draft may be open.
 patch('    pendingReload = false;\n    location.reload();','    pendingReload = false;\n    // Public shell displays an explicit update button instead of reloading unsaved work.');
 // Optional read-only comparison, using existing engine; independent fallback.
 try{
 patch('function resultsView(r) {',"function epInstallationAlternatives(r){\n if(r.parallelSelected||!r.inputs||!Number.isFinite(r.ib)||!Number.isFinite(r.rating))return \"\";\n const c=r.inputs, method=Number(c.method);\n const available=sections.filter(s=>{const a=ampacity(c,s);return Number.isFinite(a)&&a>0;});\n const min=available[0];\n if(!min||min<16||r.recommendedSection!==min)return \"\";\n const options=[];\n if(method===8||method===7){\n  const other=method===8?7:8;\n  const candidate={...c,method:String(other),section:\"\",solution:\"single\",parallelCount:\"\",parallelSection:\"\",ikMin:\"\",tripTime:\"\",limiting:\"\",energy:\"\",ikMax:\"\",breaking:\"\"};\n  const a=evaluate(candidate);\n  if(a.single.size<min&&a.single.size>0&&a.requiredChecks.every(([ok])=>ok===true))options.push({method:other,size:a.single.size,rating:a.rating,drop:a.single.voltage.percent});\n }\n const list=options.map(a=>\"<p><strong>\"+h(methods[a.method-1][1])+\"</strong> · \"+fmt(a.size,\"ממ״ר\")+\" · \"+fmt(a.rating,\"A\")+\" · מפל מקומי \"+fmt(a.drop,\"%\")+\"</p>\").join(\"\");\n return \"<section class=\\\"result-summary\\\"><p class=\\\"subtle\\\">מגבלת טבלת ההעמסה: חתך מזערי זמין \"+fmt(min,\"ממ״ר\")+\".</p><details><summary>בדיקת חלופות</summary>\"+(list||\"<p>לא נמצאה חלופה קטנה יותר בתנאים שנבדקו. ניתן לבחון שיטת התקנה אחרת בהתאם לשטח.</p>\")+\"<p class=\\\"subtle\\\">החלופות הן לבדיקת העמסה ומפל מקומי בלבד. יש לאמת סוג כבל, סידור, טמפרטורה וקיבוץ, ולחשב מחדש הגנת קצר וזמני ניתוק. השיטה המקורית לא משתנה.</p></details></section>\";\n}\nfunction resultsView(r) {");
 patch('    </section>${shortResults}\n  </div>`;','    </section>${shortResults}${epInstallationAlternatives(r)}\n  </div>`;');
 }catch(error){console.warn('ElectroPro: installation comparison unavailable',error);}
 // The protected engine stays unchanged; observe only a committed evaluation result.
 try{patch('    const r = evaluate(c);\n    if (c.rating', '    const r = evaluate(c);\n    try { globalThis.electroProRecordCalculation?.(r); } catch {}\n    if (c.rating');}catch{console.warn('ElectroPro: calculation count unavailable');}
 try{patch('      window.print();','      try { globalThis.electroProRecordPdfRequest?.(); } catch {}\n      window.print();');}catch{console.warn('ElectroPro: print count unavailable');}
 return next;
 }catch(error){console.warn("ElectroPro: using original calculation routes",error);return source;}
}
