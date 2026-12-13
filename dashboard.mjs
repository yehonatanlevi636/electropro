import { dashboardStyles } from './dashboard-styles.mjs';

// Map actual view and dashboard category to the bottom navigation destination.
export function mobileDestination({route='',category='',panel='',panelOrigin='' }={}){
  if(panel==='short')return panelOrigin==='saved'?'more':'calc';
  if(panel==='quote')return 'quote';
  const page=route.replace(/^#/,'').split('/')[0];
  if(!page||page==='dashboard')return ({calc:'calc',workspace:'workspace',business:'quote',saved:'more'})[category]||'home';
  if(['circuits','voltage','current','breaker'].includes(page))return 'calc';
  if(page==='saved')return 'more';
  if(page==='report')return 'quote';
  return 'home';
}

export function mountDashboard({workspace,adminButton,getMember,openAdmin,openShortCircuit}) {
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
  let signature='', searchTerm='', category='';
  const preferenceKey=()=> 'electropro.dashboard.favorites.v1.'+(getMember()?.id||'local');
  function readFavorites(){try{const a=JSON.parse(localStorage.getItem(preferenceKey()));return Array.isArray(a)?a.filter(x=>typeof x==='string'):[];}catch{return [];}}
  let favorites=readFavorites();
  function writeFavorites(){try{localStorage.setItem(preferenceKey(),JSON.stringify(favorites));}catch{}}
  const mobile=make('nav','ep-mobile-nav');mobile.setAttribute('aria-label','ניווט מהיר');
  const routeLink=href=>[...nav.querySelectorAll('a[href]')].find(n=>n.getAttribute('href')===href);
  function goHome(action){
    const home=routeLink('#dashboard');if(!home)return;
    const already=location.hash==='#dashboard'||!location.hash;
    home.click();
    if(already)action?.();else addEventListener('hashchange',()=>{if(location.hash==='#dashboard')action?.();},{once:true});
  }
  const rail=workspace.querySelector('.rail')||document.querySelector('.rail');
  const railBottom=rail?.querySelector('.rail-bottom');
  let customizing=false;
  const menuButton=make('button','ep-side-trigger','☰');menuButton.type='button';menuButton.setAttribute('aria-label','פתיחת תפריט');menuButton.setAttribute('aria-haspopup','dialog');menuButton.setAttribute('aria-expanded','false');
  const drawer=make('dialog','ep-side-drawer');drawer.id='ep-side-drawer';drawer.setAttribute('aria-label','תפריט האפליקציה');menuButton.setAttribute('aria-controls',drawer.id);
  const drawerHead=make('div','ep-side-head'),closeButton=make('button','ep-side-close','×');closeButton.type='button';closeButton.setAttribute('aria-label','סגירת תפריט');drawerHead.append(make('strong',null,'ElectroPro'),closeButton);drawer.append(drawerHead);
  const menuRows=make('div','ep-side-rows');drawer.append(menuRows);
  function closeMenu(){if(drawer.open)drawer.close();}
  function menuRow(title,symbol,action){const b=make('button','ep-side-row');b.type='button';const ico=make('span','ep-side-icon',symbol);ico.setAttribute('aria-hidden','true');b.append(ico,make('span',null,title));b.onclick=action;menuRows.append(b);return b;}
  const isAdmin=()=>{const m=getMember();return m?.role==='admin'&&m.active===true&&!m.needs_password;};
  const heading=t=>menuRows.append(make('div','ep-side-label',t));
  function info(title,lines){menuRows.replaceChildren();heading(title);for(const line of lines)menuRows.append(make('p','ep-side-info',line));menuRow('חזרה לתפריט','‹',fillMenu);}
  function adminView(target){closeMenu();goHome(async()=>{if(!isAdmin())return;await openAdmin();if(target==='usage')element('access-usage-report')?.scrollIntoView({block:'start'});if(target==='storage'){const root=element('access-usage-report');const h=[...(root?.querySelectorAll('h4')||[])].find(n=>n.textContent.includes('נפח מסד הנתונים'));(h||root)?.scrollIntoView({block:'start'});}});}
  function fillMenu(){
    menuRows.replaceChildren();heading('החשבון וההעדפות שלי');
    menuRow('פרטים אישיים','♙',()=>{const m=getMember();info('פרטים אישיים',[m?.email||'כתובת לא זמינה',isAdmin()?'סוג חשבון: מנהל':'סוג חשבון: משתמש','לשינוי פרטי החשבון יש לפנות למנהל.']);});
    menuRow('שינוי סיסמה','🔑',()=>info('שינוי סיסמה',['שינוי ואיפוס סיסמה מתבצעים כרגע דרך מנהל האפליקציה בלבד.','פנה למנהל בערוץ שבו קיבלת את ההזמנה.']));
    menuRow(customizing?'סיום התאמה אישית':'התאמה אישית','⚙',()=>{closeMenu();goHome(()=>{customizing=!customizing;const home=element('ep-home');home?.classList.toggle('ep-home-customizing',customizing);if(customizing)home?.querySelector('[data-category="calc"]')?.click();});});
    menuRow(document.documentElement.dataset.theme==='dark'?'מצב בהיר':'מצב כהה','☾',()=>{element('theme')?.click();fillMenu();});
    if(isAdmin()){
      heading('ניהול המערכת · מנהל בלבד');
      menuRow('ניהול משתמשים','♙',()=>adminView('members'));
      menuRow('סטטיסטיקות שימוש','▥',()=>adminView('usage'));
      menuRow('מצב אחסון','▤',()=>adminView('storage'));
      menuRow('מרכז אבטחת מידע','⛨',()=>{if(isAdmin())info('מרכז אבטחת מידע',['הגישה לניהול מוגבלת למנהל.','נתוני חשבון נשמרים לפי הרשאות השרת.','בדיקת אבטחה, סריקת קוד וגיבויים מתבצעים בכלי הניהול במחשב.','זהו מסך מידע, לא סריקת אבטחה בזמן אמת.']);});
    }
    heading('האפליקציה');
    const update=element('access-update');
    menuRow('בדיקת עדכונים','↻',async()=>{if(update&&!update.hidden){closeMenu();update.click();return;}try{const reg=await navigator.serviceWorker?.getRegistration();if(!reg)throw Error('unavailable');await reg.update();info('בדיקת עדכונים',['הסתיימה בדיקת שרת העדכונים. אם קיימת גרסה חדשה, תופיע הודעת עדכון.']);}catch{info('בדיקת עדכונים',['לא ניתן לבדוק עדכונים כרגע. בדוק את החיבור לאינטרנט.']);}});
    menuRow('מידע ועזרה','ⓘ',()=>info('מידע ועזרה',['ElectroPro — כלי תכנון חשמל במתח נמוך.','גרסה 2.4.19','לסיוע בחשבון או בחישובים פנה למנהל האפליקציה.','תוצאות חישוב דורשות אימות מקצועי.']));
    const logout=menuRow('יציאה מהחשבון','↪',()=>{closeMenu();if(confirm('לצאת מהחשבון?'))element('access-logout')?.click();});logout.classList.add('ep-side-logout');
  }
  closeButton.onclick=closeMenu;drawer.addEventListener('click',e=>{if(e.target===drawer)closeMenu();});drawer.addEventListener('close',()=>{menuButton.setAttribute('aria-expanded','false');menuButton.focus();});
  menuButton.onclick=()=>{fillMenu();if(!drawer.open){drawer.showModal();menuButton.setAttribute('aria-expanded','true');closeButton.focus();}};
  if(railBottom){railBottom.append(menuButton);workspace.append(drawer);workspace.classList.add('ep-side-ready');}
  const mobileItems=[];
  function mobileItem(key,title,path,action){
    const b=make('button','ep-mobile-link');b.type='button';b.dataset.destination=key;
    const svg=document.createElementNS('http://www.w3.org/2000/svg','svg');
    for(const [k,v] of Object.entries({viewBox:'0 0 24 24',fill:'none',stroke:'currentColor','stroke-width':'1.8','stroke-linecap':'round','stroke-linejoin':'round','aria-hidden':'true'}))svg.setAttribute(k,v);
    const p=document.createElementNS(svg.namespaceURI,'path');p.setAttribute('d',path);svg.append(p);
    b.append(svg,make('span',null,title));b.onclick=action;mobile.append(b);mobileItems.push(b);
  }
  mobileItem('home','ראשי','M3 10 12 3l9 7v10h-6v-7H9v7H3z',()=>goHome(()=>{element('ep-home')?.querySelector('.ep-category-back')?.click();window.scrollTo({top:0});}));
  mobileItem('calc','חישובים','M5 3h14v18H5zM8 7h8M8 11h1m6 0h1m-8 4h1m6 0h1',()=>goHome(()=>element('ep-home')?.querySelector('[data-category="calc"]')?.click()));
  mobileItem('workspace','סביבת עבודה','M3 4h18v16H3zM3 9h18M9 9v11',()=>goHome(()=>element('ep-home')?.querySelector('[data-workspace-open]')?.click()));
  mobileItem('quote','עסק','M6 3h8l4 4v14H6zM14 3v5h4M9 12h6m-6 4h6',()=>{if(document.querySelector('.eq-panel:not(.ep-sc):not([hidden])'))return;goHome(()=>element('ep-home')?.querySelector('[data-category="business"]')?.click());});
  mobileItem('more','שמורים','M4 6h16M4 12h16M4 18h16',()=>goHome(()=>element('ep-home')?.querySelector('[data-category="saved"]')?.click()));
  workspace.append(mobile);
  function syncMobile(active){
    const panel=document.querySelector('.ep-sc:not([hidden])')?'short':document.querySelector('.eq-panel:not(.ep-sc):not([hidden])')?'quote':'';
    const key=mobileDestination({route:active||location.hash,category,panel,panelOrigin:category});
    for(const b of mobileItems){if(b.dataset.destination===key)b.setAttribute('aria-current','page');else b.removeAttribute('aria-current');}
    mobileItems.find(b=>b.dataset.destination==='quote').hidden=!element('ep-quote-entry');
  }
  function render(){
    const view=main.querySelector(':scope > .view'), old=main.querySelector('#ep-home');
    const active=nav.querySelector('[aria-current="page"]');
    const home=active ? active.getAttribute('href')==='#dashboard' : location.hash==='#dashboard'||!location.hash;
    main.dataset.epMode=active?.getAttribute('href')?.slice(1)||'';
    syncMobile(active?.getAttribute('href'));
    const isHomeVisible=!!(home&&view&&!main.hidden);
    workspace.classList.toggle('ep-home-active',isHomeVisible);
    if(!home||!view){old?.remove();signature='';category='';searchTerm='';syncMobile(active?.getAttribute('href'));return;}
    if(main.hidden)return;
    const routes=[...nav.querySelectorAll('a[href],button')].filter(n=>!n.hidden&&!n.disabled&&label(n)&&!isHome(n)&&!/ניהול משתמשים|הצעות מחיר|יציאה/.test(label(n)));
    const quote=element('ep-quote-entry');
    const admin=getMember()?.role==='admin'&&getMember()?.active===true&&!getMember()?.needs_password;
    const project=projects?.selectedOptions[0]?.textContent||'לא נבחר פרויקט';
    const choices=projects?[...projects.options].map(o=>[o.value,o.textContent]):[];
    const metrics=[...view.querySelectorAll('.metrics .metric')].map(n=>[n.querySelector('.metric-head span')?.textContent,n.querySelector('.value')?.textContent]);
    const next=JSON.stringify([routes.map(n=>[n.getAttribute('href'),label(n)]),!!quote,admin,project,choices,projects?.value,metrics]);
    if(old&&view.contains(old)&&signature===next)return;
    old?.remove();signature=next;
    const section=make('section','ep-home');section.id='ep-home';section.setAttribute('aria-labelledby','ep-home-title');
    const welcome=make('div','ep-home-welcome');
    welcome.append(make('h1',null,'סביבת העבודה'),make('p',null,'פרויקט פעיל ונתוני בקרה'));
    section.classList.toggle('ep-home-customizing',customizing);
    if(projects){
      const box=make('div','ep-home-select'), l=make('label',null,'פרויקט פעיל');l.htmlFor='ep-home-project-select';
      const select=make('select');select.id='ep-home-project-select';
      for(const [value,title] of choices){const opt=make('option',null,title);opt.value=value;select.append(opt);}
      select.value=projects.value;
      select.onchange=()=>{projects.value=select.value;projects.dispatchEvent(new Event('change',{bubbles:true}));};
      box.append(l,select);welcome.append(box);
    }
    const start=make('button','ep-new-calc','+ חישוב חדש');start.type='button';start.onclick=()=>selectCategory('calc');
    const newProject=make('button','button secondary','+ פרויקט חדש');newProject.type='button';newProject.onclick=()=>element('new-project')?.click();
    const projectActions=make('div','ep-workspace-actions');projectActions.append(start,newProject);welcome.append(projectActions);
    const homeHeader=make('div','ep-home-pagehead');const homeTitle=make('h1',null,'מסך הבית');homeTitle.id='ep-home-title';homeHeader.append(homeTitle);
    const workspaceShortcut=make('button','ep-workspace-shortcut','סביבת עבודה');workspaceShortcut.type='button';workspaceShortcut.dataset.workspaceOpen='1';workspaceShortcut.onclick=()=>selectCategory('workspace');homeHeader.append(workspaceShortcut);
    section.append(homeHeader,welcome);
    const search=make('input','ep-home-search');search.type='search';search.placeholder='חיפוש כללי באפליקציה';search.setAttribute('aria-label',search.placeholder);search.value=searchTerm;
    const empty=make('p','ep-home-search-empty','לא נמצאו תוצאות מתאימות');empty.hidden=true;
    section.append(search,empty);
    const entries=[]; const categories=make('div','ep-category-grid'); section.append(categories); const back=make('button','ep-category-back','חזרה לכל הכלים');back.type='button';back.onclick=()=>selectCategory('');section.append(back); function selectCategory(key){category=key;search.value='';filter();window.scrollTo({top:0});}

    const normalize=v=>String(v??'').toLocaleLowerCase('he');
    function filter(){
      searchTerm=search.value;const words=normalize(searchTerm).trim().split(/\s+/), active=!!searchTerm.trim();let count=0;
      for(const item of entries){const show=(active||!!category&&item.category===category||item.node.classList.contains('ep-home-admin')&&!category)&&(!item.searchOnly||active||category==='business')&&words.every(word=>item.text.includes(word));item.node.hidden=!show;if(show)count++;}
      for(const group of section.querySelectorAll('.ep-home-section'))group.hidden=![...group.querySelectorAll('.ep-home-row')].some(n=>!n.hidden);
      const inWorkspace=category==='workspace';
      welcome.hidden=!inWorkspace;homeHeader.hidden=inWorkspace;search.hidden=inWorkspace;
      categories.hidden=active||!!category;back.hidden=inWorkspace||(!category&&!active);empty.hidden=inWorkspace||!(active||category)||count>0;
      if(overview)overview.hidden=!inWorkspace;
      const adminBlock=section.querySelector('.ep-home-admin');if(adminBlock)adminBlock.hidden=!!category||active;
      const toolsBlock=section.querySelector('.ep-home-tools');if(toolsBlock)toolsBlock.hidden=!!category||active;
      homeTitle.textContent=({calc:'חישובים',business:'ניהול העסק',saved:'שמורים',reference:'מידע מקצועי'})[category]||'מסך הבית';
      section.setAttribute('aria-labelledby',inWorkspace?'ep-workspace-title':'ep-home-title');
      syncMobile('#dashboard');
    }
    search.oninput=filter;
    welcome.querySelector('h1').id='ep-workspace-title';
    let overview=view.querySelector(':scope > .ep-home-overview');
    if(!overview){
      const nodes=[...view.children].filter(n=>n.matches('.metrics,.grid-main'));
      if(nodes.length){overview=make('details','ep-home-overview');overview.open=true;overview.append(make('summary',null,'סקירת הפרויקט ונתוני הבקרה'),...nodes);view.append(overview);}
    }
    let grid,groupKey;
    function group(title,key,detail,symbol){groupKey=key;const tile=make('button','ep-category-tile');tile.type='button';tile.dataset.category=key;tile.append(make('span','ep-category-symbol',symbol),make('strong',null,title),make('small',null,detail));tile.onclick=()=>selectCategory(key);categories.append(tile);
      const block=make('section','ep-home-section'),head=make('div','ep-home-header');head.append(make('h2',null,title));block.append(head);
      grid=make('div','ep-home-grid');block.append(grid);section.append(block);
    }
    function card(title,detail,action,source,searchOnly=false,keywords=''){
      const row=make('div','ep-home-row');const id=source?.getAttribute('href')||title;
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
      btn.append(icon,copy,arrow);btn.addEventListener('click',action);row.append(btn);grid.append(row);
      if(!searchOnly){
        const star=make('button','ep-home-favorite');star.type='button';star.setAttribute('aria-label','מועדף: '+title);
        function update(){const on=favorites.includes(id);star.textContent=on?'★':'☆';star.setAttribute('aria-pressed',String(on));row.classList.toggle('ep-favorite',on);}
        star.onclick=()=>{favorites=favorites.includes(id)?favorites.filter(x=>x!==id):[...favorites,id];writeFavorites();update();orderRows();};update();row.append(star);
      }
      entries.push({node:row,text:normalize([title,detail,keywords].join(' ')),searchOnly,category:groupKey});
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
    group('כלי תכנון וחישוב','calc','כבלים, זרם ומבטחים','ϟ');
    if(openShortCircuit)card('חישוב זרמי קצר והלם','סוג קצר ומתח לבחירה',openShortCircuit,null,false,'Ik זרם הלם שנאי');
    for(const route of routes.filter(n=>!business.includes(n)&&!['#reference','#saved'].includes(n.getAttribute('href'))))addRoute(route);
    if(business.length||quote){
      group('ניהול העסק','business','הצעות מחיר ומסמכים','₪');
      for(const route of business)addRoute(route);
      if(quote){
        card('הצעות מחיר','הצעות, מחירון ופרטי עסק',()=>element('ep-quote-entry')?.click());
        const openTab=tab=>{const entry=element('ep-quote-entry');if(entry){entry.dataset.openTab=tab;entry.click();}};
        card('מחירון אישי','חיפוש וניהול פריטי מחירון',()=>openTab('catalog'),null,true,'עבודות חומרים תעריפים');
        card('היסטוריית הצעות מחיר','פתיחת הצעות שמורות לפי לקוח או מספר',()=>openTab('history'),null,true);
        card('פרטי העסק','לוגו ופרטי עסק להצעות מחיר',()=>openTab('profile'),null,true);
      }
    }
    group('מידע מקצועי','reference','טבלאות ונתוני עזר','▤');for(const route of routes.filter(n=>n.getAttribute('href')==='#reference'))addRoute(route);
    group('העבודות שלי','saved','פרויקטים וחישובים שמורים','▣');if(openShortCircuit)card('חישובי קצר שמורים','פתיחת חישובים בחשבון',openShortCircuit,null,false);for(const route of routes.filter(n=>n.getAttribute('href')==='#saved'))addRoute(route);
    function orderRows(){for(const group of section.querySelectorAll('.ep-home-grid')){const rows=[...group.children];for(const row of rows.filter(n=>n.classList.contains('ep-favorite')))group.append(row);for(const row of rows.filter(n=>!n.classList.contains('ep-favorite')))group.append(row);}}
    orderRows();
    filter();view.prepend(section);
  }
  const observer=new MutationObserver(render);
  observer.observe(main,{childList:true,subtree:true,attributes:true,attributeFilter:['hidden']});
  observer.observe(nav,{childList:true,subtree:true,attributes:true,attributeFilter:['aria-current']});
  for(const panel of workspace.querySelectorAll('.eq-panel'))observer.observe(panel,{attributes:true,attributeFilter:['hidden']});
  observer.observe(adminButton,{attributes:true,attributeFilter:['hidden']});
  if(projects){observer.observe(projects,{childList:true,subtree:true});projects.addEventListener('change',render);}
  addEventListener('hashchange',render);render();
}
