# 행운이 강한 날 알림: 권한, 예약 날짜, 시간 변경, 프로필 변경, 끄기, 웹앱 (알림 플러그인은 모의 객체)
import json, os
from playwright.sync_api import sync_playwright
ROOT=os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
URL='file://'+ROOT+'/www/index.html'
SHOTS=os.environ.get('SHOTS','/tmp/saju-shots'); os.makedirs(SHOTS,exist_ok=True)
NAT="""window.__perm='granted';window.__pend=new Map();window.__calls=[];
window.Capacitor={isNativePlatform:()=>true,nativePromise:async(p,m,o)=>{window.__calls.push(p+'.'+m);
 if(p==='Preferences')return{value:null};
 if(p!=='LocalNotifications')throw new Error('no plugin');
 if(m==='checkPermissions'||m==='requestPermissions')return{display:window.__perm};
 if(m==='getPending')return{notifications:[...window.__pend.values()]};
 if(m==='cancel'){o.notifications.forEach(n=>window.__pend.delete(n.id));return{}}
 if(m==='createChannel')return{};
 if(m==='schedule'){o.notifications.forEach(n=>window.__pend.set(n.id,JSON.parse(JSON.stringify(n))));return{notifications:o.notifications.map(n=>({id:n.id}))}}
 throw new Error('unknown '+m)}};"""
errs=[]
def page(b,native=True,when='2026-12-14T07:00:00',w=390):
    ctx=b.new_context(viewport={'width':w,'height':844},device_scale_factor=2,locale='ko-KR',timezone_id='Asia/Seoul')
    if native: ctx.add_init_script(NAT)
    pg=ctx.new_page(); pg.clock.install(time=when+'+09:00'); pg.on('pageerror',lambda e:errs.append(str(e))); pg.goto(URL); return pg
def profile(pg,name,y,m,d):
    pg.click('nav >> text=가족'); pg.click('[data-act=new]'); pg.fill('[name=name]',name); pg.fill('[name=y]',y); pg.fill('[name=m]',m); pg.fill('[name=d]',d); pg.check('[name=unknown]'); pg.click('button[type=submit]')
week=lambda pg: pg.click('.seg >> text=이번 주')
pend=lambda pg: sorted(pg.evaluate("[...window.__pend.values()]"),key=lambda n:n['id'])
state=lambda pg: json.loads(pg.evaluate("localStorage.getItem('sajulotto.v1')"))
SW='.alarm .sw'
def on(pg): return pg.get_attribute(SW,'aria-checked')=='true'
def settle(pg): pg.wait_for_timeout(150)
with sync_playwright() as pw:
    b=pw.chromium.launch()
    # 웹앱에는 알림 항목이 없다
    pw0=page(b,native=False); profile(pw0,'나','1975','5','20'); week(pw0); assert pw0.locator('.alarm').count()==0
    pg=page(b); profile(pg,'나','1975','5','20'); week(pg)
    assert not on(pg) and pg.locator('#alarmtime').count()==0 and pend(pg)==[] and 'LocalNotifications.requestPermissions' not in pg.evaluate('window.__calls')
    # 권한 거부: 꺼진 채로 안내
    pg.evaluate("window.__perm='denied'"); pg.click(SW); settle(pg)
    assert not on(pg) and '허용되어 있지 않습니다' in pg.inner_text('.alarm .err') and pend(pg)==[]
    # 허용: 8주치 예약, 화면의 '가장 강한 날'과 첫 알림 날짜가 같다
    pg.evaluate("window.__perm='granted'"); pg.click(SW); settle(pg)
    ns=pend(pg); assert on(pg) and len(ns)==8, ns
    best=pg.inner_text('.wealthweek .wd.best span').replace('/','월 ')+'일 '+pg.inner_text('.wealthweek .wd.best b')+'요일'
    assert ns[0]['body'].startswith(best) and '재물 기운이 가장 강한 날' in ns[0]['body'] and '당첨' not in json.dumps(ns,ensure_ascii=False), (best,ns[0])
    assert all(n['schedule']['at'].endswith('T23:00:00.000Z') and n['schedule']['allowWhileIdle'] and n['isExactNotification'] is False for n in ns)
    assert len({n['id'] for n in ns})==8 and pg.input_value('#alarmtime')=='08:00' and '다음 알림' in pg.inner_text('.alarm') and '오전 8:00' in pg.inner_text('.alarm') and '나님 기준' in pg.inner_text('.alarm')
    pg.locator('.wealthweek').screenshot(path=SHOTS+'/h1-alarm.png')
    # 시간 변경: 같은 날짜, 새 시간으로 다시 예약
    ids=[n['id'] for n in ns]; pg.fill('#alarmtime','19:30'); pg.dispatch_event('#alarmtime','change'); settle(pg)
    n2=pend(pg); assert [n['id'] for n in n2]==ids and all(n['schedule']['at'].endswith('T10:30:00.000Z') for n in n2) and '오후 7:30' in pg.inner_text('.alarm') and (state(pg)['alarm']['h'],state(pg)['alarm']['m'])==(19,30)
    # 다른 프로필을 봐도 알림 기준은 그대로, 버튼을 눌러야 바뀐다
    profile(pg,'아내','1978','3','3'); week(pg); settle(pg)
    assert '나님 기준' in pg.inner_text('.alarm') and [n['id'] for n in pend(pg)]==ids
    pg.click('[data-act=alarmwho]'); settle(pg); assert '아내님 기준' in pg.inner_text('.alarm') and pg.locator('[data-act=alarmwho]').count()==0 and len(pend(pg))==8
    # 기준 프로필을 삭제하면 예약도 사라지고 꺼진다
    pg.click('nav >> text=가족'); c=pg.locator('.prof',has_text='아내'); c.locator('text=삭제').click(); pg.click('.prof >> .danger'); settle(pg)
    assert pend(pg)==[] and state(pg)['alarm']['on'] is False
    # 다시 켠 뒤 끄면 예약이 모두 사라진다
    pg.click('nav >> text=번호'); week(pg); pg.click(SW); settle(pg); assert len(pend(pg))==8
    pg.click(SW); settle(pg); assert not on(pg) and pend(pg)==[] and pg.locator('#alarmtime').count()==0
    # 켠 뒤 폰에서 알림을 막으면 다시 볼 때 안내하고 예약을 비운다
    pg.click(SW); settle(pg); pg.evaluate("window.__perm='denied';document.dispatchEvent(new Event('visibilitychange'))"); settle(pg)
    assert '허용되어 있지 않습니다' in pg.inner_text('.alarm .err') and pend(pg)==[]
    pg.evaluate("window.__perm='granted';document.dispatchEvent(new Event('visibilitychange'))"); settle(pg); assert len(pend(pg))==8 and pg.locator('.alarm .err').count()==0
    # 전체 삭제
    pg.click('nav >> text=가족'); pg.click('[data-act=wipe]'); pg.click('[data-act=wipeyes]'); settle(pg); assert pend(pg)==[]
    # 당일 시간이 막 지났고 아직 울리지 않은 알림은 앱을 열어도 지우지 않는다
    p3=page(b); profile(p3,'나','1975','5','20'); week(p3); p3.click(SW); settle(p3); first=pend(p3)[0]
    p3.clock.set_system_time(first['schedule']['at'].replace(':00:00.000Z',':05:00.000Z')); p3.evaluate("document.dispatchEvent(new Event('visibilitychange'))"); settle(p3)
    got=[n['id'] for n in pend(p3)]; assert first['id'] in got and len(got)==9, got
    # 좁은 화면
    p4=page(b,w=320); profile(p4,'나','1975','5','20'); week(p4); p4.click(SW); settle(p4); assert p4.evaluate('document.documentElement.scrollWidth<=window.innerWidth')
    p4.screenshot(path=SHOTS+'/h2-alarm-320.png',full_page=True)
    b.close()
assert not errs, errs
print('ALARM UI PASS')
