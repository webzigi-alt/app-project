# 자주 나온 번호 옵션: 켜기/끄기, 불러오기 실패, 새 주 자동 적용
import json, os, re
from urllib.parse import urlparse, parse_qs
from playwright.sync_api import sync_playwright
ROOT=os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
URL='file://'+ROOT+'/www/index.html'
SHOTS=os.environ.get('SHOTS','/tmp/saju-shots'); os.makedirs(SHOTS,exist_ok=True)
errs=[]; calls=[]
def state(pg): return json.loads(pg.evaluate("localStorage.getItem('sajulotto.v1')"))
def balls(pg,sel): return [[int(b.inner_text()) for b in l.query_selector_all('.ball')] for l in pg.query_selector_all(sel)]
def tab(pg,name): pg.click(f'.seg >> text={name}')
def draw(ep):  # 7과 21은 매 회차 포함
    rest=[x for x in range(1,46) if x not in (7,21)]; n=sorted([7,21]+[rest[(ep*5+i*9)%43] for i in range(4)])
    while len(set(n))<6: n=sorted(set(n)|{rest[(ep+len(n)*3)%43]})[:6]
    return dict({'ltEpsd':ep,'bnsWnNo':[x for x in range(1,46) if x not in n][ep%39]},**{f'tm{i+1}WnNo':v for i,v in enumerate(n)})
def mock(pg,latest):
    def h(route):
        c=int(parse_qs(urlparse(route.request.url).query)['srchLtEpsd'][0]); calls.append(c)
        body={'data':{'list':[draw(e) for e in range(c-5,c+5) if 1<=e<=latest]}}
        route.fulfill(status=200,content_type='application/json',headers={'access-control-allow-origin':'*'},body=json.dumps(body))
    pg.unroute('**/*dhlottery.co.kr/**'); pg.route('**/*dhlottery.co.kr/**',h)
def newpage(b,when,store=None):
    ctx=b.new_context(viewport={'width':360,'height':800},device_scale_factor=2,locale='ko-KR',timezone_id='Asia/Seoul')
    pg=ctx.new_page(); pg.clock.install(time=when+'+09:00')
    pg.on('pageerror',lambda e:errs.append(str(e)))
    pg.on('console',lambda m:errs.append(m.text) if m.type=='error' and 'net::' not in m.text and 'Failed to load resource' not in m.text else None)
    pg.route('**/*dhlottery.co.kr/**',lambda r:r.abort())
    if store: pg.add_init_script("if(!localStorage.getItem('sajulotto.v1'))localStorage.setItem('sajulotto.v1',%s)"%json.dumps(store))
    pg.goto(URL); return pg
GUIDE_OFF='1등 당첨에 자주 나오는 번호를 선택하시려면 옵션을 켜주세요'
with sync_playwright() as pw:
    b=pw.chromium.launch()
    pg=newpage(b,'2026-12-21T10:00:00')   # 월요일, 이번 주 추첨 = 제1256회(12/26)
    pg.click('text=프로필 등록'); pg.fill('[name=name]','나'); pg.fill('[name=y]','1985'); pg.fill('[name=m]','5'); pg.fill('[name=d]','20'); pg.fill('[name=hh]','9'); pg.fill('[name=mm]','30'); pg.click('button[type=submit]'); pg.wait_for_selector('.pillars')
    # 기본: 꺼짐, 안내 문구, 사주 번호 6개
    assert pg.get_attribute('.sw','aria-checked')=='false' and GUIDE_OFF in pg.inner_text('.opt') and pg.locator('.ball.hot').count()==0
    tab(pg,'이번 주'); base=balls(pg,'.bydow .line'); assert len(base)==5 and all(len(l)==6 for l in base)
    assert '제1256회' in pg.inner_text('.card:has(.bydow) .card-h'); pg.screenshot(path=SHOTS+'/h0-off.png',full_page=True)
    # 불러오기 실패 → 꺼진 상태 유지, 번호 그대로
    pg.click('.sw'); pg.wait_for_selector('.hotst.err')
    assert pg.get_attribute('.sw','aria-checked')=='false' and balls(pg,'.bydow .line')==base and state(pg)['hot']=={'on':False,'by':{}}
    assert '불러오지 못했습니다' in pg.inner_text('.hotst.err') and pg.locator('[data-act=hotretry]').count()==0
    # 켜기 성공 → 자주 나온 번호 2개 + 사주 번호 4개
    mock(pg,1255); calls.clear(); pg.click('.sw'); pg.wait_for_selector('.bydow .ball.hot')
    on=balls(pg,'.bydow .line'); st=state(pg)
    assert len(on)==5 and all(len(l)==6 and len(set(l))==6 and 7 in l and 21 in l and l==sorted(l) for l in on), on
    assert len({tuple(l) for l in on})==5 and on!=base
    assert [[int(x.inner_text()) for x in l.query_selector_all('.ball.hot')] for l in pg.query_selector_all('.bydow .line')]==[[7,21]]*5
    assert st['hot']['on'] is True and st['hot']['by']['1256']=={'n':[21,7] if False else st['hot']['by']['1256']['n'],'c':[52,52],'from':1204,'to':1255} and sorted(st['hot']['by']['1256']['n'])==[7,21]
    assert all(str(r) in st['draws'] for r in range(1204,1256)) and len(calls)<=12, calls
    cap=pg.inner_text('.opt'); assert '최근 52회(제1204~1255회)' in cap and cap.count('52회')>=3 and '당첨 확률이 높아지는 것은 아닙니다' in cap and '사주 번호 4개' in cap and GUIDE_OFF not in cap
    assert pg.get_attribute('.sw','aria-checked')=='true'
    hw=[h for h in st['history'] if h['type']=='week' and h['key']=='2026-12-26']; assert len(hw)==1 and hw[0]['lines']==on
    assert pg.evaluate('document.documentElement.scrollWidth<=window.innerWidth'); pg.screenshot(path=SHOTS+'/h1-on-week.png',full_page=True)
    tab(pg,'오늘'); assert balls(pg,'.bydow .line')==[on[0]] and pg.locator('.bydow .ball.hot').count()==2; pg.screenshot(path=SHOTS+'/h1-on-day.png',full_page=True)
    pg.reload(); tab(pg,'이번 주'); assert balls(pg,'.bydow .line')==on   # 다시 열어도 같은 번호
    # 가족도 같은 2개
    pg.click('nav >> text=가족'); pg.click('text=프로필 추가'); pg.fill('[name=name]','어머니'); pg.fill('[name=y]','1958'); pg.fill('[name=m]','3'); pg.fill('[name=d]','15'); pg.check('[name=unknown]'); pg.click('button[type=submit]')
    pg.click('nav >> text=번호'); tab(pg,'이번 주'); mom=balls(pg,'.bydow .line'); assert all(7 in l and 21 in l for l in mom) and mom!=on
    pg.click('.pchip >> text=나'); tab(pg,'이번 주')
    # 끄기 → 사주 번호 6개로 복귀(기록도)
    pg.click('.sw'); pg.wait_for_function("document.querySelectorAll('.bydow .ball.hot').length===0")
    st=state(pg); pid=[p['id'] for p in st['profiles'] if p['name']=='나'][0]
    assert balls(pg,'.bydow .line')==base and st['hot']=={'on':False,'by':{}} and [h for h in st['history'] if h['pid']==pid and h['key']=='2026-12-26'][0]['lines']==base
    assert GUIDE_OFF in pg.inner_text('.opt')
    # 다시 켜면(당첨번호는 기기에 있음) 호출 없이 같은 결과
    calls.clear(); pg.click('.sw'); pg.wait_for_selector('.bydow .ball.hot'); assert balls(pg,'.bydow .line')==on and calls==[]
    store=pg.evaluate("localStorage.getItem('sajulotto.v1')")
    # 추첨이 끝난 뒤(토 21시)에 끄면: 이번 주 번호·기록은 그대로
    pg2=newpage(b,'2026-12-26T21:00:00',store); pg2.wait_for_selector('.pillars'); tab(pg2,'이번 주')
    assert balls(pg2,'.bydow .line')==on; pg2.click('.sw'); pg2.wait_for_function("document.querySelector('.sw').getAttribute('aria-checked')==='false'")
    assert balls(pg2,'.bydow .line')==on and '1256' in state(pg2)['hot']['by']
    # 다음 주 월요일: 켜진 채면 자동 적용(제1207~1256회), 지난 주 기록 유지
    pg3=newpage(b,'2026-12-28T10:00:00'); mock(pg3,1256); calls.clear()
    pg3.evaluate("s=>localStorage.setItem('sajulotto.v1',s)",store); pg3.reload(); pg3.wait_for_selector('.bydow .ball.hot'); tab(pg3,'이번 주')
    nw=balls(pg3,'.bydow .line'); st3=state(pg3)
    assert all(7 in l and 21 in l for l in nw) and nw!=on and '제1205~1256회' in pg3.inner_text('.opt') and calls and len(calls)<=2, calls
    assert [h for h in st3['history'] if h['pid']==pid and h['key']=='2026-12-26'][0]['lines']==on and [h for h in st3['history'] if h['pid']==pid and h['key']=='2027-01-02'][0]['lines']==nw
    # 새 주에 불러오기 실패: 켜진 상태 유지 + 다시 시도, 그동안 사주 6개
    pg4=newpage(b,'2026-12-28T10:00:00',store); pg4.wait_for_selector('.hotst.err'); tab(pg4,'이번 주')
    assert pg4.get_attribute('.sw','aria-checked')=='true' and pg4.locator('.bydow .ball.hot').count()==0 and '사주 번호 6개' in pg4.inner_text('.hotst.err')
    plain=balls(pg4,'.bydow .line'); mock(pg4,1256); pg4.click('[data-act=hotretry]'); pg4.wait_for_selector('.bydow .ball.hot'); assert balls(pg4,'.bydow .line')==nw and plain!=nw
    pg4.screenshot(path=SHOTS+'/h2-nextweek.png',full_page=True)
    # 추첨이 끝난 뒤(일요일)에 켜기: 스위치는 켜지고 '다음 주부터 적용' 안내, 이번 주 번호는 그대로
    pg5=newpage(b,'2026-12-27T01:00:00'); pg5.click('text=프로필 등록'); pg5.fill('[name=name]','나'); pg5.fill('[name=y]','1985'); pg5.fill('[name=m]','5'); pg5.fill('[name=d]','20'); pg5.fill('[name=hh]','9'); pg5.fill('[name=mm]','30'); pg5.click('button[type=submit]'); pg5.wait_for_selector('.pillars')
    tab(pg5,'이번 주'); before=balls(pg5,'.bydow .line'); pg5.click('.sw'); pg5.wait_for_function("document.querySelector('.sw').getAttribute('aria-checked')==='true'")
    assert '다음 주 번호부터 적용됩니다' in pg5.inner_text('.opt') and balls(pg5,'.bydow .line')==before and state(pg5)['hot']['on'] is True
    pg5.click('.sw'); pg5.wait_for_function("document.querySelector('.sw').getAttribute('aria-checked')==='false'"); assert GUIDE_OFF in pg5.inner_text('.opt')
    st6=json.loads(store); st6['hot']['by']['1256'].update({'from':1206,'to':1255,'c':[50,50]})
    pg6=newpage(b,'2026-12-22T10:00:00'); mock(pg6,1255); pg6.evaluate("s=>localStorage.setItem('sajulotto.v1',s)",json.dumps(st6)); pg6.reload(); pg6.wait_for_selector('.pillars')
    pg6.wait_for_function("(JSON.parse(localStorage.getItem('sajulotto.v1')).hot.by['1256']||{}).from===1204"); tab(pg6,'이번 주'); assert '최근 52회(제1204~1255회)' in pg6.inner_text('.opt')
    assert not errs, errs
    print('HOT UI PASS')
