# 스토어 이미지 만들기: 그래픽 이미지(1024x500)와 스크린샷 7장(1080x1920)
# 사용: npm run build 뒤에  python3 scripts/make_store_images.py <출력 폴더>
# Pretendard 글꼴이 설치되어 있으면 그 글꼴로 그린다.
import base64, json, os, sys
from playwright.sync_api import sync_playwright
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
URL = 'file://' + ROOT + '/www/index.html'
OUT = sys.argv[1] if len(sys.argv) > 1 else '/tmp/store-images'
os.makedirs(OUT, exist_ok=True)
APP = '오늘의 사주 로또'
FONT = "'Pretendard Variable','Pretendard','Noto Sans KR',sans-serif"
NOW = '2027-01-06T10:00:00+09:00'  # 수요일, 이번 주 추첨 1/9
CAPS = [
    ('생년월일로 세우는 나의 사주', '음력·윤달 지원, 태어난 시간을 몰라도 괜찮아요'),
    ('오늘의 일진에 맞춘 행운번호', '색·방향·시간대 행운 포인트까지 함께'),
    ('오늘·이번 주·이번 달 운세', '총운·재물운·애정운·소망운을 점수와 풀이로'),
    ('월~금, 요일마다 한 줄씩', '그날의 기운을 담은 이번 주 번호'),
    ('재물 기운이 강한 날은 언제?', '이번 주 요일별 기운을 한눈에'),
    ('구입한 로또는 QR로 간편 등록', '회차별 당첨번호와 비교해 등수 확인'),
    ('가족 사주도 따로따로', '입력한 정보는 기기에만 저장돼요'),
]
def b64(path):
    return base64.b64encode(open(path, 'rb').read()).decode()

with sync_playwright() as pw:
    b = pw.chromium.launch()
    ctx = b.new_context(viewport={'width': 360, 'height': 640}, device_scale_factor=3, locale='ko-KR', timezone_id='Asia/Seoul')
    pg = ctx.new_page(); pg.clock.install(time=NOW)
    pg.route('**/*dhlottery.co.kr/**', lambda r: r.abort())
    pg.goto(URL)
    def style(): pg.add_style_tag(content='body,button,input,svg text{font-family:%s!important}' % FONT)
    def add(name, y, m, d, hh=None, mm=None, lunar=False, gender=None):
        pg.click('[data-act=new]'); pg.wait_for_selector('#pform')
        pg.fill('[name=name]', name); pg.fill('[name=y]', str(y)); pg.fill('[name=m]', str(m)); pg.fill('[name=d]', str(d))
        if lunar: pg.check('[name=cal][value=lunar]')
        if gender: pg.check('[name=gender][value=%s]' % gender)
        if hh is None: pg.check('[name=unknown]')
        else: pg.fill('[name=hh]', str(hh)); pg.fill('[name=mm]', str(mm))
        pg.click('button[type=submit]'); pg.wait_for_selector('.pillars')
    add('나', 1985, 5, 20, 9, 30, gender='m')
    pg.click('nav [data-v=fam]'); add('어머니', 1958, 3, 15, lunar=True)
    # 등록일을 지난주로 돌려 이번 주 월~금 번호가 모두 보이게 한다
    st = json.loads(pg.evaluate("localStorage.getItem('sajulotto.v1')"))
    for p in st['profiles']: p['since'] = '2026-12-01'
    st['activeId'] = st['profiles'][0]['id']
    pg.evaluate("s => localStorage.setItem('sajulotto.v1', s)", json.dumps(st))
    pg.reload(); pg.wait_for_selector('.pillars')
    raw = []
    def snap():
        style(); pg.wait_for_timeout(150); raw.append(pg.screenshot())
    def top_of(sel, text, pad=12):
        pg.evaluate("([sel, text, pad]) => { const el = [...document.querySelectorAll(sel)].find(e => e.textContent.includes(text)); window.scrollTo(0, el.closest('section').getBoundingClientRect().top + window.scrollY - pad); }", [sel, text, pad])
    period = lambda v: pg.click('.seg [data-act=period][data-v=%s]' % v)
    # 1 사주
    pg.evaluate('window.scrollTo(0,0)'); snap()
    # 2 오늘의 행운번호
    top_of('h2', '오늘의 행운번호'); snap()
    # 3 더보기
    pg.click('[data-act=more]'); pg.evaluate("document.querySelector('.more').scrollIntoView(); window.scrollBy(0,-12)"); snap()
    pg.click('[data-act=more]')
    # 4 이번 주 번호
    period('week'); top_of('h2', '이번 주 행운번호'); snap()
    # 5 이번 주 재물 기운
    top_of('h2', '이번 주 재물 기운', 110); snap()
    # 6 내 로또
    period('mine'); pg.click('text=QR 주소·번호 입력'); pg.wait_for_selector('#tform')
    pg.fill('#tform [name=r]', '1258')
    rows = [[13, 16, 17, 19, 27, 39], [4, 11, 13, 25, 36, 37], [2, 3, 10, 15, 37, 40]]
    for i, row in enumerate(rows):
        for j, n in enumerate(row): pg.fill('[name=g%d_%d]' % (i, j), str(n))
    pg.click('#tform button[type=submit]'); pg.wait_for_selector('.minelist')
    pg.evaluate("document.querySelector('.seg.four').scrollIntoView(); window.scrollBy(0,-12)"); snap()
    # 7 가족
    pg.click('nav [data-v=fam]'); pg.evaluate('window.scrollTo(0,0)'); snap()
    ctx.close()

    # 합성
    c2 = b.new_context(viewport={'width': 1080, 'height': 1920}, device_scale_factor=1)
    p2 = c2.new_page()
    for i, (png, (t, s)) in enumerate(zip(raw, CAPS), 1):
        p2.set_content(f'''<html><body style="margin:0;width:1080px;height:1920px;background:#1b2444;font-family:{FONT};overflow:hidden">
          <div style="text-align:center;color:#fff;padding-top:96px"><div style="font-size:70px;font-weight:800;letter-spacing:-.02em">{t}</div>
          <div style="font-size:38px;color:#c9d2ee;margin-top:22px">{s}</div></div>
          <img src="data:image/png;base64,{base64.b64encode(png).decode()}" style="display:block;width:840px;height:1494px;object-fit:cover;object-position:top;margin:64px auto 0;border-radius:44px;box-shadow:0 30px 80px rgba(0,0,0,.45)">
        </body></html>''')
        p2.wait_for_timeout(200); p2.screenshot(path=f'{OUT}/screenshot-{i}.png')
    # 그래픽 이미지
    c3 = b.new_context(viewport={'width': 1024, 'height': 500}, device_scale_factor=1); p3 = c3.new_page()
    balls = [(3, '#f6c431'), (7, '#f6c431'), (12, '#6cc3ee'), (25, '#f27a7a'), (31, '#a3a3a8'), (41, '#a9d63f')]
    p3.set_content(f'''<html><body style="margin:0;width:1024px;height:500px;background:#1b2444;font-family:{FONT};overflow:hidden;position:relative">
      <div style="position:absolute;right:-120px;top:-120px;width:360px;height:360px;border-radius:50%;background:#222e54"></div>
      <div style="position:absolute;right:-100px;bottom:-160px;width:280px;height:280px;border-radius:50%;background:#222e54"></div>
      <img src="data:image/png;base64,{b64(ROOT + '/assets/icon-512.png')}" style="position:absolute;left:84px;top:94px;width:312px;height:312px;border-radius:70px">
      <div style="position:absolute;left:440px;top:118px;color:#fff">
        <div style="font-size:78px;font-weight:800;letter-spacing:-.03em;white-space:nowrap">{APP}</div>
        <div style="font-size:35px;color:#d5dcf3;margin-top:20px;line-height:1.5;white-space:nowrap">사주로 뽑는 요일별 행운번호<br>오늘·이번 주·이번 달 운세까지</div>
        <div style="display:flex;gap:12px;margin-top:24px">{''.join(f'<span style="width:50px;height:50px;border-radius:50%;background:{c};color:#fff;font-weight:800;font-size:24px;display:flex;align-items:center;justify-content:center">{n}</span>' for n, c in balls)}</div>
      </div></body></html>''')
    p3.wait_for_timeout(200); p3.screenshot(path=f'{OUT}/feature-graphic.png')
    b.close()
print('saved to', OUT)
