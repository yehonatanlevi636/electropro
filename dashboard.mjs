import { dashboardStyles } from './dashboard-styles.mjs';

export function mountDashboard({workspace,adminButton,getMember,openAdmin}) {
  const element=id=>document.getElementById(id);
  const main=element('main'), nav=element('nav'), projects=element('projects');
  if (!main || !nav || main.dataset.dashboardMounted) return;
  main.dataset.dashboardMounted='1';
  const make=(tag,cls,value)=>{
    const n=document.createElement(tag);
    if(cls)n.className=cls;
    if(value!=null)n.textContent=value;
    return n;
  };
  const style=make('style');
  style.textContent=dashboardStyles;
  document.head.append(style);
  const label=n=>(n.textContent.trim()||n.getAttribute('aria-label')||n.title||'').trim();
  const isHome=n=>n.getAttribute('href')==='#dashboard'||/^(דשבורד|לוח בקרה|בית|ראשי|סקירה כללית|מסך הבית)$/.test(label(n));
  const desc=t=>{
    if(/מפל מתח/.test(t))return 'בדיקת מפל המתח ותכנון הזנה';
    if(/מבטח|הגנות/.test(t))return 'בחירת הגנה ובדיקת התאמה למעגל';
    if(/מעגל|כבל|חתך/.test(t))return 'תכנון, בחירת חתך ובדיקת מעגלים';
    if(/טבלאות|נוסחאות/.test(t))return 'נתוני ייחוס וטבלאות מקצועיות';
    if(/דוח|דו״ח|דו"ח/.test(t))return 'הפקת מסמכים ותוצאות';
    if(/פרויקט|שמור|היסטורי/.test(t))return 'גישה לעבודה ולנתונים הקיימים';
    return 'פתיחת סביבת העבודה';
  };
  let signature='', searchTerm='';
  function render(){
    const view=main.querySelector(':scope > .view'), old=main.querySelector('#ep-home');
    const active=nav.querySelector('[aria-current="page"]');
    const home=active ? active.getAttribute('href')==='#dashboard' : location.hash==='#dashboard'||!location.hash;
    main.dataset.epMode=active?.getAttribute('href')?.slice(1)||'';
    const isHomeVisible=!!(home&&view&&!main.hidden);
    workspace.classList.toggle('ep-home-active',isHomeVisible);
    if(!home||!view){old?.remove();signature='';return;}
    if(main.hidden)return;
    const routes=[...nav.querySelectorAll('a[href],button')].filter(n=>!n.hidden&&!n.disabled&&label(n)&&!isHome(n)&&!/ניהול משתמשים|הצעות מחיר|יציאה/.test(label(n)));
    const quote=element('ep-quote-entry');
    const admin=getMember()?.role==='admin'&&!adminButton.hidden;
    const project=projects?.selectedOptions[0]?.textContent||'לא נבחר פרויקט';
    const choices=projects?[...projects.options].map(o=>[o.value,o.textContent]):[];
    const metrics=[...view.querySelectorAll('.metrics .metric')].map(n=>[n.querySelector('.metric-head span')?.textContent,n.querySelector('.value')?.textContent]);
    const next=JSON.stringify([routes.map(n=>[n.getAttribute('href'),label(n)]),!!quote,admin,project,choices,projects?.value,metrics]);
    if(old&&view.contains(old)&&signature===next)return;
    old?.remove();signature=next;
    const section=make('section','ep-home');section.id='ep-home';section.setAttribute('aria-labelledby','ep-home-title');
    const welcome=make('div','ep-home-welcome');
    welcome.append(make('small',null,'ENGINEERING WORKSPACE'),make('h1',null,'מרכז הבקרה'),make('p',null,'כל כלי התכנון והניהול החשמלי במקום אחד'));
    if(projects){
      const box=make('div','ep-home-select'), l=make('label',null,'פרויקט פעיל');l.htmlFor='ep-home-project-select';
      const select=make('select');select.id='ep-home-project-select';
      for(const [value,title] of choices){const opt=make('option',null,title);opt.value=value;select.append(opt);}
      select.value=projects.value;
      select.onchange=()=>{projects.value=select.value;projects.dispatchEvent(new Event('change',{bubbles:true}));};
      box.append(l,select);welcome.append(box);
    }
    const stats=make('div','ep-home-stats');
    for(const [title,value] of metrics.filter(([label])=>/מעגלים בפרויקט|בדיקות פתוחות/.test(label||''))){
      const item=make('div','ep-home-stat');item.append(make('strong',null,value||'—'),make('small',null,title));stats.append(item);
    }
    if(stats.childElementCount)welcome.append(stats);
    section.append(welcome);
    const search=make('input','ep-home-search');search.type='search';search.placeholder='חיפוש כללי באפליקציה';search.setAttribute('aria-label',search.placeholder);search.value=searchTerm;
    const empty=make('p','ep-home-search-empty','לא נמצאו תוצאות מתאימות');empty.hidden=true;
    section.append(search,empty);
    const entries=[];
    const normalize=v=>String(v??'').toLocaleLowerCase('he');
    function filter(){
      searchTerm=search.value;const words=normalize(searchTerm).trim().split(/\s+/), active=!!searchTerm.trim();let count=0;
      for(const item of entries){const show=(!item.searchOnly||active)&&words.every(word=>item.text.includes(word));item.node.hidden=!show;if(show)count++;}
      for(const group of section.querySelectorAll('.ep-home-section'))group.hidden=![...group.querySelectorAll('.ep-home-card')].some(n=>!n.hidden);
      empty.hidden=!active||count>0;
    }
    search.oninput=filter;
    welcome.querySelector('h1').id='ep-home-title';
    let grid;
    function group(title){
      const block=make('section','ep-home-section'),head=make('div','ep-home-header');head.append(make('h2',null,title));block.append(head);
      grid=make('div','ep-home-grid');block.append(grid);section.append(block);
    }
    function card(title,detail,action,source,searchOnly=false,keywords=''){
      const btn=make('button','ep-home-card');btn.type='button';
      const icon=make('span','ep-home-icon');icon.setAttribute('aria-hidden','true');
      const original=source?.querySelector('svg');
      if(original){const copy=original.cloneNode(true);copy.removeAttribute('id');copy.setAttribute('aria-hidden','true');icon.append(copy);}
      else{
        const svg=document.createElementNS('http://www.w3.org/2000/svg','svg');
        for(const [k,v] of Object.entries({viewBox:'0 0 24 24',fill:'none',stroke:'currentColor','stroke-width':'1.7','stroke-linecap':'round','stroke-linejoin':'round'}))svg.setAttribute(k,v);
        const p=document.createElementNS('http://www.w3.org/2000/svg','path');
        p.setAttribute('d',source?'M13 2 4 14h7l-1 8 10-13h-7z':'M7 3h7l5 5v13H5V3h2m7 0v6h5M8 13h8m-8 4h6');svg.append(p);icon.append(svg);
      }
      const copy=make('span','ep-home-copy');copy.append(make('strong',null,title),make('small',null,detail));
      const arrow=make('span','ep-home-arrow','‹');arrow.setAttribute('aria-hidden','true');
      btn.append(icon,copy,arrow);btn.addEventListener('click',action);grid.append(btn);entries.push({node:btn,text:normalize([title,detail,keywords].join(' ')),searchOnly});
    }
    const routeTitles={'#circuits':['מעגלים','תכנון וניהול מעגלים'],'#voltage':['חישוב מפל מתח','בדיקת מפל מתח ובחירת כבל'],'#current':['מחשבון זרם','חישוב זרם עבודה'],'#breaker':['מבטח למעגל','בחירת הגנה ובדיקת התאמה'],'#reference':['טבלאות ונוסחאות','מידע הנדסי ונתוני ייחוס'],'#saved':['חישובים שמורים','מעגלים בפרויקט הפעיל'],'#report':['דוח פרויקט','הפקת דוח וייצוא']};
    const addRoute=(route)=>{
      const copy=routeTitles[route.getAttribute('href')]||[label(route),desc(label(route))];
      card(copy[0],copy[1],()=>{
        const target=[...nav.querySelectorAll('a[href],button')].find(n=>n.getAttribute('href')===route.getAttribute('href')&&label(n)===label(route));
        (target||route).click();
      },route,false,{'#circuits':'כבלים חתך מוליך בחירת שטח חתך','#voltage':'מתח נפילת מתח כבל voltage drop','#current':'זרם אמפר הספק IB','#breaker':'מפסק מבטח מאמ״ת מאמט הגנות','#reference':'IP דרגות הגנה חוק חשמל טבלאות נוסחאות','#saved':'שמורים חישובים היסטוריה','#report':'PDF דוחות יצוא ייצוא'}[route.getAttribute('href')]||label(route));
    };
    const business=routes.filter(n=>n.getAttribute('href')==='#report');
    group('כלי תכנון וחישוב');
    for(const route of routes.filter(n=>!business.includes(n)))addRoute(route);
    if(business.length||quote){
      group('ניהול עסק ומסמכים');
      for(const route of business)addRoute(route);
      if(quote){
        card('הצעות מחיר','הצעות, מחירון ופרטי עסק',()=>element('ep-quote-entry')?.click());
        const openTab=tab=>{const entry=element('ep-quote-entry');if(entry){entry.dataset.openTab=tab;entry.click();}};
        card('מחירון אישי','חיפוש וניהול פריטי מחירון',()=>openTab('catalog'),null,true,'עבודות חומרים תעריפים');
        card('היסטוריית הצעות מחיר','פתיחת הצעות שמורות לפי לקוח או מספר',()=>openTab('history'),null,true);
        card('פרטי העסק','לוגו ופרטי עסק להצעות מחיר',()=>openTab('profile'),null,true);
      }
    }
    const tools=make('div','ep-home-tools');
    const newProject=make('button','button secondary','+ פרויקט חדש');newProject.type='button';newProject.onclick=()=>element('new-project')?.click();
    const logout=make('button','button secondary','יציאה');logout.type='button';logout.onclick=()=>element('access-logout')?.click();
    tools.append(newProject,logout);section.append(tools);
    if(admin){
      const block=make('div','ep-home-admin'),copy=make('div');
      copy.append(make('strong',null,'ניהול האפליקציה'),make('small',null,'משתמשים והרשאות גישה'));
      const btn=make('button','button secondary','ניהול משתמשים');btn.type='button';
      btn.onclick=()=>{if(getMember()?.role==='admin'&&!adminButton.hidden)void openAdmin();};
      block.append(copy,btn);section.append(block);entries.push({node:block,text:normalize('ניהול האפליקציה משתמשים הרשאות גישה ניהול משתמשים'),searchOnly:false});
    }
    filter();view.prepend(section);
    if(!view.querySelector(':scope > .ep-home-overview')){
      const nodes=[...view.children].filter(n=>n.matches('.metrics,.grid-main'));
      if(nodes.length){
        const details=make('details','ep-home-overview');
        details.append(make('summary',null,'סקירת הפרויקט ונתוני הבקרה'),...nodes);
        view.append(details);
      }
    }
  }
  const observer=new MutationObserver(render);
  observer.observe(main,{childList:true,subtree:true,attributes:true,attributeFilter:['hidden']});
  observer.observe(nav,{childList:true,subtree:true});
  observer.observe(adminButton,{attributes:true,attributeFilter:['hidden']});
  if(projects){observer.observe(projects,{childList:true,subtree:true});projects.addEventListener('change',render);}
  addEventListener('hashchange',render);render();
}
