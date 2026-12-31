# 내 로또: 번호 칸 자동 이동, 삭제 버튼, 낙첨 용지 한꺼번에 삭제 / 당첨조회: 손 입력 회차에만 '당첨번호 수정'
import json, os
from playwright.sync_api import sync_playwright
ROOT=os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
URL='file://'+ROOT+'/www/index.html'
SHOTS=os.environ.get('SHOTS','/tmp/saju-shots'); os.makedirs(SHOTS,exist_ok=True)
errs=[]
def state(pg): return json.loads(pg.evaluate("localStorage.getItem('sajulotto.v1')"))
def nav(pg,name): pg.click(f'nav >> text={name}')
def focused(pg): return pg.evaluate("document.activeElement.name||''")
def bk(pg): pg.clock.fast_forward(200); pg.keyboard.press('Backspace')   # 고정된 시계를 넘겨 연속 입력 방지 간격(80ms)을 지나게 함
def newpage(b,when,store=None,w=360):
    ctx=b.new_context(viewport={'width':w,'height':800},device_scale_factor=2,locale='ko-KR',timezone_id='Asia/Seoul')
    pg=ctx.new_page(); pg.clock.install(time=when+'+09:00')
    pg.on('pageerror',lambda e:errs.append(str(e)))
    pg.on('console',lambda m:errs.append(m.text) if m.type=='error' and 'net::' not in m.text and 'Failed to load resource' not in m.text else None)
    pg.route('**/*dhlottery.co.kr/**',lambda r:r.abort())
    if store: pg.add_init_script("if(!localStorage.getItem('sajulotto.v1'))localStorage.setItem('sajulotto.v1',%s)"%json.dumps(store))
    pg.goto(URL); return pg
def gom(pg,label):  # 당첨조회 월 선택 줄에서 label(예: '2026년 9월')이 될 때까지 이동
    for _ in range(40):
        cur=pg.inner_text('.mnav b')
        if cur==label: return
        y,m=[int(x) for x in cur.replace('월','').split('년 ')]; ty,tm=[int(x) for x in label.replace('월','').split('년 ')]
        pg.click('.mnav [aria-label="이전 달"]' if (ty,tm)<(y,m) else '.mnav [aria-label="다음 달"]')
    raise AssertionError('month not reachable: '+label)
with sync_playwright() as pw:
    b=pw.chromium.launch()
    pg=newpage(b,'2026-12-29T10:00:00')   # 화요일, 이번 주 추첨 = 제1257회(1/2)
    pg.click('text=프로필 등록'); pg.fill('[name=name]','나'); pg.fill('[name=y]','1985'); pg.fill('[name=m]','5'); pg.fill('[name=d]','20'); pg.fill('[name=hh]','9'); pg.fill('[name=mm]','30'); pg.click('button[type=submit]'); pg.wait_for_selector('.pillars')
    assert pg.inner_text('header .muted')=='사주 기반 행운번호v0.3'
    # --- 번호 칸: 2자리 → 다음 칸, 줄 끝 → 다음 줄, 한 자리는 그대로, 빈 칸에서 지우기 → 이전 칸
    nav(pg,'내 로또') if pg.locator('nav >> text=내 로또').count() else pg.click('.seg >> text=내 로또')
    pg.click('text=QR 주소·번호 입력'); pg.wait_for_selector('#tform')
    pg.fill('[name=r]','1256'); pg.click('[name=g0_0]')
    pg.keyboard.type('12'); assert focused(pg)=='g0_1'
    pg.keyboard.type('7'); assert focused(pg)=='g0_1'            # 한 자리는 넘어가지 않음
    bk(pg); assert focused(pg)=='g0_1' and pg.input_value('[name=g0_1]')==''
    bk(pg); assert focused(pg)=='g0_0' and pg.input_value('[name=g0_0]')=='12'   # 이전 칸으로만 이동, 값은 그대로
    bk(pg); assert pg.input_value('[name=g0_0]')=='1' and focused(pg)=='g0_0'
    pg.keyboard.type('0'); assert focused(pg)=='g0_1' and pg.input_value('[name=g0_0]')=='10'
    pg.keyboard.type('111213a14'); assert focused(pg)=='g0_5' and pg.input_value('[name=g0_4]')=='14'     # 글자는 무시
    pg.keyboard.type('45'); assert focused(pg)=='g1_0'           # 줄 끝 → 다음 줄 첫 칸
    assert [pg.input_value(f'[name=g0_{j}]') for j in range(6)]==['10','11','12','13','14','45']
    bk(pg); assert focused(pg)=='g0_5'
    pg.click('[name=g4_5]'); pg.keyboard.type('33'); assert focused(pg)=='g4_5'   # 마지막 칸에서는 그대로
    pg.fill('[name=g4_5]',''); pg.click('[name=g0_0]'); bk(pg); bk(pg); bk(pg); assert focused(pg)=='g0_0'  # 첫 칸에서는 그대로
    pg.fill('[name=g0_0]','10'); pg.screenshot(path=SHOTS+'/t0-form.png'); pg.click('#tform button[type=submit]')
    assert pg.locator('.minelist .ticket').count()==1
    # 제1256회(낙첨 예정) 한 장 더, 제1255회(당첨 예정) 한 장, 제1257회(추첨 전) 한 장
    def add(r,nums):
        pg.click('text=QR 주소·번호 입력'); pg.fill('[name=r]',str(r)); pg.click('[name=g0_0]'); pg.keyboard.type(''.join('%02d'%n for n in nums)); pg.click('#tform button[type=submit]')
    add(1256,[1,2,3,4,5,6]); add(1255,[1,2,3,20,21,22]); add(1257,[5,6,7,8,9,10])
    assert pg.locator('.minelist .ticket').count()==4 and pg.locator('.tclean').count()==0   # 당첨번호가 없으면 정리 버튼 없음
    # 삭제 버튼이 버튼 모양
    assert pg.locator('.minelist .ticket >> nth=0 >> button.btn.tiny:has-text("삭제")').count()==1
    # --- 당첨번호 직접 입력 화면: 같은 이동 + 보너스 칸까지
    nav(pg,'당첨조회') if pg.locator('nav >> text=당첨조회').count() else pg.click('.seg >> text=당첨조회')
    # '다른 회차 당첨번호 직접 입력'은 자동 조회가 안 된 뒤에만 보임
    assert pg.locator('text=다른 회차 당첨번호 직접 입력').count()==0
    pg.click('.needrow:has-text("1256") >> text=조회'); pg.wait_for_selector('#mform'); assert pg.input_value('#mform [name=r]')=='1256' and '자동 조회가 되지 않았습니다' in pg.inner_text('#mform')
    pg.click('text=닫기'); assert pg.locator('text=다른 회차 당첨번호 직접 입력').count()==1
    pg.click('text=다른 회차 당첨번호 직접 입력'); pg.fill('#mform [name=r]','1256'); pg.click('[name=n0]')
    pg.keyboard.type('303132333435'); assert focused(pg)=='b'
    bk(pg); assert focused(pg)=='n5' and pg.input_value('[name=n5]')=='35'
    pg.click('#mform [name=b]'); pg.keyboard.type('36'); assert focused(pg)=='b'
    pg.click('#mform button[type=submit]')
    pg.click('text=다른 회차 당첨번호 직접 입력'); pg.fill('#mform [name=r]','1255'); pg.click('[name=n0]'); pg.keyboard.type('01020340414207'); pg.click('#mform button[type=submit]')
    st=state(pg); assert st['draws']['1256'].get('m')==1 and st['draws']['1255']['n']==[1,2,3,40,41,42]
    assert pg.locator('.needrow:has-text("1256")').count()==0 and pg.locator('.needrow:has-text("1255")').count()==0
    # 필요한 회차가 모두 채워지면 다시 숨김
    for r in [int(x.inner_text().split('회')[0].replace('제','')) for x in pg.query_selector_all('.needrow span')]:
        pg.click('text=다른 회차 당첨번호 직접 입력'); pg.fill('#mform [name=r]',str(r)); pg.click('[name=n0]'); pg.keyboard.type('01020304050607'); pg.click('#mform button[type=submit]')
    assert pg.locator('.needrow').count()==0 and pg.locator('text=다른 회차 당첨번호 직접 입력').count()==0
    # 손 입력 회차: '당첨번호 수정' 보임
    pg.click('.cview >> text=내 로또'); assert pg.inner_text('.mnav b')=='2026년 12월' and pg.locator('.hist').count()==2
    gom(pg,'2027년 1월'); assert pg.locator('.hist').count()==1 and '제1257회' in pg.inner_text('.hist'); gom(pg,'2026년 12월')   # 1/2 추첨 회차는 1월에 표시
    assert pg.locator('.hist:has-text("1256") >> text=당첨번호 수정').count()==1 and pg.locator('.hist >> text=당첨번호 수정').count()==2
    pg.screenshot(path=SHOTS+'/t1-check-manual.png',full_page=True)
    pg.click('.hist:has-text("1256") >> text=당첨번호 수정'); assert pg.input_value('#mform [name=r]')=='1256' and pg.input_value('[name=n0]')=='30'; pg.click('text=닫기')
    # --- 낙첨 용지 한꺼번에 삭제: 1256회 2장만, 당첨(1255회 5등)·추첨 전(1257회)은 남김
    pg.click('nav >> text=번호') if pg.locator('nav >> text=번호').count() else None
    pg.click('.seg >> text=내 로또') if pg.locator('.seg >> text=내 로또').count() else nav(pg,'내 로또')
    assert pg.inner_text('.tclean button')=='추첨 끝난 낙첨용지 전부 삭제'; pg.screenshot(path=SHOTS+'/t2-mine.png',full_page=True)
    pg.click('.tclean button'); assert '당첨된 용지와 추첨 전 용지는 남습니다' in pg.inner_text('.tclean') and '낙첨용지 2장을 전부 삭제합니다' in pg.inner_text('.tclean'); pg.screenshot(path=SHOTS+'/t3-clean-ask.png',full_page=True)
    pg.click('.tclean >> text=취소'); assert pg.locator('.minelist .ticket').count()==4
    pg.click('.tclean button'); pg.click('text=2장 삭제')
    assert pg.locator('.minelist .ticket').count()==2 and pg.locator('.tclean').count()==0
    st=state(pg); assert sorted(t['round'] for t in st['tickets'])==[1255,1257] and len(st['tdel'])==2
    pg.reload(); assert len(state(pg)['tickets'])==2
    # --- 자동 조회로 받은 회차(m 표시 없음): '수정' 숨김. 업데이트 전 저장분도 같음
    st['draws']['1256']={'n':[30,31,32,33,34,35],'b':36}; st['tickets'].append({'id':'tx','pid':st['profiles'][0]['id'],'round':1256,'games':[{'n':[1,2,3,4,5,6],'kind':''}],'src':'manual','key':'','ts':1798500000000})
    p2=newpage(b,'2026-12-29T10:00:00',json.dumps(st),w=320)
    (p2.click('nav >> text=당첨조회') if p2.locator('nav >> text=당첨조회').count() else p2.click('.seg >> text=당첨조회')); p2.click('.cview >> text=내 로또')
    assert p2.locator('.hist:has-text("1256")').count()==1 and p2.locator('.hist:has-text("1256") >> text=수정').count()==0
    assert p2.locator('.hist:has-text("1255") >> text=당첨번호 수정').count()==1
    assert p2.evaluate('document.documentElement.scrollWidth<=window.innerWidth'); p2.screenshot(path=SHOTS+'/t4-320-check.png',full_page=True)
    b.close()
assert not errs, errs
print('TICKET UI PASS')
