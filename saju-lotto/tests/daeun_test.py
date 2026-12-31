# 성별 입력과 대운 표시, 더보기의 올해 운·대운 문장
import json, os
from playwright.sync_api import sync_playwright
ROOT=os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
URL='file://'+ROOT+'/www/index.html'
SHOTS=os.environ.get('SHOTS','/tmp/saju-shots'); os.makedirs(SHOTS,exist_ok=True)
errs=[]
def state(pg): return json.loads(pg.evaluate("localStorage.getItem('sajulotto.v1')"))
with sync_playwright() as pw:
    b=pw.chromium.launch()
    ctx=b.new_context(viewport={'width':360,'height':800},device_scale_factor=2,locale='ko-KR',timezone_id='Asia/Seoul')
    pg=ctx.new_page(); pg.clock.install(time='2026-12-29T10:00:00+09:00')
    pg.on('pageerror',lambda e:errs.append(str(e)))
    pg.route('**/*dhlottery.co.kr/**',lambda r:r.abort())
    pg.goto(URL)
    # 성별 없이 등록: 대운 줄 없음, 더보기에 안내와 올해 운
    pg.click('text=프로필 등록'); pg.fill('[name=name]','나'); pg.fill('[name=y]','1990'); pg.fill('[name=m]','5'); pg.fill('[name=d]','15'); pg.fill('[name=hh]','14'); pg.fill('[name=mm]','30')
    assert pg.is_checked('[name=gender][value=""]')
    pg.click('button[type=submit]'); pg.wait_for_selector('.pillars')
    assert 'gender' not in state(pg)['profiles'][0]
    assert pg.locator('.dline').count()==0
    nums0=pg.locator('.lines').first.inner_text()
    pg.click('[data-act=more]'); more=pg.inner_text('.more')
    assert '올해 丙午(병오)년은 일간 기준' in more and ' 대운(20' not in more
    assert '프로필에 성별을 넣으면 대운' in more
    # 안내의 '프로필 수정'으로 성별 입력
    pg.click('.more [data-act=edit]'); pg.wait_for_selector('#pform')
    assert pg.input_value('[name=y]')=='1990'
    pg.check('[name=gender][value=m]'); pg.screenshot(path=SHOTS+'/daeun_form.png'); pg.click('button[type=submit]'); pg.wait_for_selector('.pillars')
    assert state(pg)['profiles'][0]['gender']=='m'
    dl=pg.inner_text('.dline'); assert '甲申' in dl and '2017~2026년' in dl and '순행' in dl and '대운수 7' in dl, dl
    assert pg.locator('.lines').first.inner_text()==nums0   # 성별을 넣어도 번호는 그대로
    if pg.locator('.more').count()==0: pg.click('[data-act=more]')
    more=pg.inner_text('.more')
    assert '甲申(갑신) 대운(2017~2026년)' in more and '대운이 재성이라' in more and '프로필에 성별을 넣으면' not in more
    pg.screenshot(path=SHOTS+'/daeun_more.png',full_page=True)
    b.close()
assert not errs, errs
print('DAEUN UI PASS')
