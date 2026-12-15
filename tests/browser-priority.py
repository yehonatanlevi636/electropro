import json, pathlib, time, os
from playwright.sync_api import sync_playwright, expect
source=pathlib.Path(os.environ['ELECTROPRO_RUNTIME']).read_text()
url=os.environ.get('ELECTROPRO_TEST_URL','http://127.0.0.1:8765/')
member={'id':'eptest-demo','email':'example@example.invalid','role':'user','active':True,'needs_password':False}
rev='2026-12-15T00:00:00.000Z'
data={'profile':{'name':'Test Business','type':'עוסק מורשה','vat':18},'quotes':[{'id':'quote-1','number':'0001','customer':'לקוח בדיקה','date':'2026-12-15','rows':[{'name':'פריט','unit':'יחידה','qty':2,'price':1500,'cost':''}],'status':'טיוטה'}],'catalog':[],'nextQuoteNumber':2}
pending=False
def respond(route):
 global rev,data,pending
 request=route.request; path=request.url; method=request.method
 if method=='OPTIONS':return route.fulfill(status=204,headers={'Access-Control-Allow-Origin':'*','Access-Control-Allow-Methods':'GET,POST,PATCH,OPTIONS','Access-Control-Allow-Headers':'*'})
 if 'electropro_members' in path: body=[dict(member,needs_password=pending)]
 elif 'electropro_releases' in path: body=[{'source':source}]
 elif 'electropro_quotation_workspace' in path:
  if method=='GET':body=[{'data':data,'updated_at':rev}]
  else:
   payload=request.post_data_json; data=payload['data'];rev=payload['updated_at'];body=[{'updated_at':rev}]
 elif '/auth/v1/token' in path: body={'user':{'id':member['id']},'access_token':'mock-token','refresh_token':'mock-refresh','expires_in':3600}
 elif 'electropro-access' in path:
  if request.post_data_json.get('action')=='set-password':time.sleep(.25);pending=False
  body={}
 else:body=[]
 return route.fulfill(status=200,headers={'Access-Control-Allow-Origin':'*','Access-Control-Allow-Headers':'*'},json=body)
def click_text(page,text):
 page.get_by_role('button',name=text,exact=True).first.click()
def check_route(page,route):
 expect(page).to_have_url(url+'#'+route)
def check_heading(page,title):
 expect(page.get_by_role('heading',name=title,exact=True).first).to_be_visible()
with sync_playwright() as p:
 browser=p.chromium.launch(executable_path=os.environ.get('CHROMIUM_EXECUTABLE'),args=['--disable-dev-shm-usage'])
 ctx=browser.new_context(viewport={'width':1280,'height':900},service_workers='block')
 ctx.route('https://*.supabase.co/**',respond)
 session=dict(id=member['id'],accessToken='mock-token',refreshToken='mock-refresh',expires=9999999999999,member=member,offlineUntil=9999999999999)
 ctx.add_init_script("localStorage.setItem('electropro.access.v1',"+json.dumps(json.dumps(session))+")")
 page=ctx.new_page();page.on('pageerror',lambda err:print('PAGEERROR:',err,flush=True));page.on('dialog',lambda d:d.accept())
 page.goto(url+'#dashboard');expect(page.locator('#protected-workspace')).to_be_visible(timeout=15000)
 check_heading(page,'מסך הבית')
 page.locator('[data-category="business"]').click();check_route(page,'business');check_heading(page,'ניהול העסק')
 click_text(page,'הצעות מחיר הצעות, מחירון ופרטי עסק');check_route(page,'quotes');check_heading(page,'הצעות מחיר')
 expect(page.locator('#nav [aria-current=page]')).to_have_attribute('href','#business')
 page.go_back();check_route(page,'business');check_heading(page,'ניהול העסק');page.go_forward();check_route(page,'quotes');check_heading(page,'הצעות מחיר')
 page.reload();check_heading(page,'הצעות מחיר');print('PASS deep links / refresh / back forward / active business',flush=True)
 page.evaluate("location.hash='#report'");check_heading(page,'דוח · פרויקט לדוגמה');expect(page.locator('.eq-panel:not(.ep-sc)')).to_be_hidden()
 page.evaluate("location.hash='#price-list'");check_heading(page,'מחירון אישי')
 page.evaluate("location.hash='#quote-history'");check_heading(page,'הצעות שמורות');click_text(page,'מחיקה');expect(page.get_by_text('אין הצעות שמורות',exact=True)).to_be_visible();assert len(data['quotes'])==0 and len(data['deletedQuotes'])==1
 page.reload();check_heading(page,'הצעות שמורות');expect(page.get_by_text('אין הצעות שמורות',exact=True)).to_be_visible()
 page.get_by_text('סל מחזור (1)',exact=True).click();click_text(page,'שחזור');expect(page.get_by_text('לקוח בדיקה',exact=True)).to_be_visible();assert len(data['quotes'])==1 and data['nextQuoteNumber']==2
 print('PASS quote trash / backend revision / reload / restore',flush=True)
 page.evaluate("location.hash='#voltage'");check_heading(page,'חישוב מפל מתח');click_text(page,'פרויקט חדש') if page.get_by_role('button',name='פרויקט חדש',exact=True).count() else page.locator('#new-project').click()
 page.locator('#name-form input').fill('Project QA');click_text(page,'שמירה');check_route(page,'voltage');expect(page.locator('#projects option:checked')).to_have_text('Project QA')
 page.locator('#projects').select_option(label='פרויקט לדוגמה');check_route(page,'voltage');expect(page.locator('#projects option:checked')).to_have_text('פרויקט לדוגמה')
 page.evaluate("location.hash='#workspace'");check_heading(page,'סביבת העבודה');page.locator('#ep-home-project-select').select_option(label='Project QA')
 click_text(page,'ניהול פרויקטים');click_text(page,'מחיקת פרויקט');expect(page.locator('#dialog')).to_be_visible();click_text(page,'ביטול');expect(page.locator('#dialog h2')).to_have_text('ניהול פרויקטים')
 click_text(page,'מחיקת פרויקט');click_text(page,'מחיקת פרויקט');expect(page.locator('#projects option')).to_have_count(1)
 page.reload();check_heading(page,'סביבת העבודה');expect(page.locator('#projects option')).to_have_count(1)
 click_text(page,'ניהול פרויקטים');click_text(page,'שחזור');expect(page.locator('#projects option')).to_have_count(2);click_text(page,'סגירה')
 print('PASS project change / create same route / cancel / delete / reload / restore',flush=True)
 page.set_viewport_size({'width':390,'height':844});page.evaluate("location.hash='#circuits'");check_heading(page,'מעגלים');expect(page.locator('.ep-voltage-table')).to_be_visible();expect(page.locator('#nav')).to_be_hidden()
 assert page.locator('.ep-voltage-table th:visible').count()==4
 print(page.locator('.ep-voltage-table').evaluate("(t)=>({client:t.clientWidth,scroll:t.scrollWidth,cells:[...t.querySelectorAll('td[data-ep-col=voltage]')].map(c=>({text:c.textContent,client:c.clientWidth,scroll:c.scrollWidth}))})"),flush=True)
 assert page.locator('.ep-voltage-table').evaluate('(t)=>t.scrollWidth<=t.clientWidth+1')
 assert page.locator('.ep-voltage-table td[data-ep-col=voltage]').evaluate_all('(a)=>a.every(c=>c.scrollWidth<=c.clientWidth+1)')
 print('PASS mobile 390px compact circuit table and bottom navigation',flush=True)
 page.locator('.ep-mobile-link[data-destination=quote]').click();check_route(page,'business');check_heading(page,'ניהול העסק')
 page.locator('.ep-mobile-link[data-destination=calc]').click();check_route(page,'calculations');check_heading(page,'חישובים')
 page.get_by_role('button',name='חישוב זרמי קצר והלם סוג קצר ומתח לבחירה').click();check_route(page,'short-circuit');check_heading(page,'חישוב זרמי קצר והלם')
 page.evaluate("location.hash='#circuits'");check_heading(page,'מעגלים');expect(page.locator('.ep-sc')).to_be_hidden()
 print('PASS mobile routes and short circuit overlay',flush=True)
 pending=True
 pg=ctx.new_page();pg.goto(url+'#quotes');expect(pg.locator('#access-password')).to_be_visible();pg.locator('#access-password [name=currentPassword]').fill('temporary-password');pg.locator('#access-password [name=password]').fill('new-password-123');pg.locator('#access-password [name=confirmPassword]').fill('new-password-123');pg.locator('#access-password button[type=submit]').click();expect(pg.locator('#protected-workspace')).to_be_visible(timeout=15000);check_heading(pg,'הצעות מחיר');print('PASS first password change one submit',flush=True)
 browser.close()
