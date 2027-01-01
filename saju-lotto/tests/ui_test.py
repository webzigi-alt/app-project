import re
import json, sys, datetime
from playwright.sync_api import sync_playwright
import os
ROOT=os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
URL='file://'+ROOT+'/www/index.html'
SHOTS=os.environ.get('SHOTS','/tmp/saju-shots'); os.makedirs(SHOTS,exist_ok=True)
LS="localStorage.getItem('sajulotto.v1')"
errs=[]
def state(pg): return json.loads(pg.evaluate(LS))
def put(pg,st): pg.evaluate("s=>localStorage.setItem('sajulotto.v1',s)",json.dumps(st)); pg.reload()
def balls(pg,sel): return [[int(b.inner_text()) for b in l.query_selector_all('.ball')] for l in pg.query_selector_all(sel)]
def newpage(b,when,scheme='light',w=390,h=844):
    ctx=b.new_context(viewport={'width':w,'height':h},device_scale_factor=2,color_scheme=scheme,locale='ko-KR',timezone_id='Asia/Seoul')
    pg=ctx.new_page(); pg.clock.install(time=when+'+09:00')
    pg.on('pageerror',lambda e:errs.append(str(e)))
    pg.on('console',lambda m:errs.append(m.text) if m.type=='error' and 'net::' not in m.text and 'CORS' not in m.text and 'Failed to load resource' not in m.text else None)
    pg.goto(URL); return pg
def tab(pg,name): pg.click(f'.seg >> text={name}')
def nofit(pg,what): assert pg.evaluate('document.documentElement.scrollWidth<=window.innerWidth'), 'overflow '+what

def gom(pg,label):  # 당첨조회 월 선택 줄에서 label(예: '2026년 9월')이 될 때까지 이동
    for _ in range(40):
        cur=pg.inner_text('.mnav b')
        if cur==label: return
        y,m=[int(x) for x in cur.replace('월','').split('년 ')]; ty,tm=[int(x) for x in label.replace('월','').split('년 ')]
        pg.click('.mnav [aria-label="이전 달"]' if (ty,tm)<(y,m) else '.mnav [aria-label="다음 달"]')
    raise AssertionError('month not reachable: '+label)
with sync_playwright() as pw:
    b=pw.chromium.launch()
    # ---------- A. 월요일(12/14) 기본 흐름 ----------
    pg=newpage(b,'2026-12-14T10:00:00')
    pg.screenshot(path=SHOTS+'/a0-empty.png')
    pg.click('text=프로필 등록')
    assert pg.inner_text('#view').strip().startswith('입력하신 정보는 기기에만 보관됩니다.') and pg.evaluate("document.querySelector('#view .card').firstElementChild.classList.contains('privacy')")
    pg.screenshot(path=SHOTS+'/a0-form.png')
    # 윤달 칸: 항상 보이고, 양력일 때는 비활성 / 음력을 고르면 체크 가능
    lw=lambda:pg.evaluate("(()=>{const e=document.querySelector('#leapwrap'),i=e.querySelector('input');return [getComputedStyle(e).visibility,i.disabled,e.innerText.trim()]})()")
    assert lw()==['visible',True,'윤달 (음력만)'], lw()
    pg.check('[value=lunar]'); assert lw()==['visible',False,'윤달'], lw(); pg.check('[name=leap]'); pg.screenshot(path=SHOTS+'/a0-form-lunar.png')
    # 음력 1976 윤8월 15일 = 양력 1976-10-08 (癸巳일), 윤달 체크 안 하면 양력 9/8 (癸亥일)
    pg.fill('[name=name]','윤달'); pg.fill('[name=y]','1976'); pg.fill('[name=m]','8'); pg.fill('[name=d]','15'); pg.check('[name=unknown]'); pg.click('button[type=submit]')
    assert '(윤달)' in pg.inner_text('.card-h') and [e.inner_text().split()[0] for e in pg.query_selector_all('.pcol >> nth=1 >> .gz b')]==['癸','巳']
    pg.click('nav >> text=가족'); pg.click('.prof >> text=수정'); assert lw()==['visible',False,'윤달'] and pg.is_checked('[name=leap]')
    pg.uncheck('[name=leap]'); pg.click('button[type=submit]'); assert [e.inner_text().split()[0] for e in pg.query_selector_all('.pcol >> nth=1 >> .gz b')]==['癸','亥']
    pg.click('nav >> text=가족'); pg.click('.prof >> text=수정'); pg.check('[value=lunar]'); pg.check('[name=leap]'); pg.fill('[name=m]','7'); pg.click('button[type=submit]'); assert '해당 윤달이 없거나' in pg.inner_text('#ferr')
    pg.check('[value=solar]'); assert lw()[1] is True; pg.click('text=취소')
    pg.click('.prof >> text=삭제'); pg.click('.prof >> .danger'); pg.click('text=프로필 추가')
    pg.click('button[type=submit]'); assert '이름을 입력' in pg.inner_text('#ferr')
    pg.fill('[name=name]','나'); pg.fill('[name=y]','1975'); pg.fill('[name=m]','2'); pg.fill('[name=d]','30'); pg.fill('[name=hh]','9')
    pg.click('button[type=submit]'); assert '없는 날짜' in pg.inner_text('#ferr')
    pg.fill('[name=m]','5'); pg.fill('[name=d]','20'); pg.fill('[name=mm]','30'); pg.click('button[type=submit]')
    assert '乙' in pg.inner_text('.pillars')
    fw=pg.evaluate("[getComputedStyle(document.querySelector('.gz b')).fontWeight,getComputedStyle(document.querySelector('.gz b')).fontFamily,getComputedStyle(document.body).fontFamily]")
    assert fw[0]=='700' and fw[1]==fw[2], fw   # 사주 글자: 본문과 같은 고딕 계열의 굵은 글씨
    pg.locator('.card >> nth=0').screenshot(path=SHOTS+'/a1-pillars.png')
    assert pg.inner_text('.stline') in ['일간의 힘: 강한 편 (신강)','일간의 힘: 약한 편 (신약)','일간의 힘: 고른 편 (중화)'], pg.inner_text('.stline')
    dl=balls(pg,'.bydow .line')
    assert len(dl)==1 and pg.inner_text('.bydow .lno')=='월' and pg.inner_text('.dcap').startswith('월요일 12/14'), dl
    assert pg.locator('.point .tile').count()==4
    pg.screenshot(path=SHOTS+'/a1-day.png',full_page=True)
    assert pg.inner_text('.disclaimer')=='면책 조항 본 앱이 제공하는 번호와 운세는 명리학 기반의 참고 및 오락용이며, 실제 당첨을 보장하지 않습니다.', pg.inner_text('.disclaimer')
    assert '재미로 보는 번호' not in pg.inner_text('body') and '추첨)과 비교' in pg.inner_text('#view') and '오늘의 행운번호' in pg.inner_text('#view')
    # 이번 주 탭: 요일별 재물 기운 카드 (오늘·이번 달 탭에는 없음)
    assert pg.locator('.wealthweek').count()==0
    tab(pg,'이번 주'); ww=pg.inner_text('.wealthweek')
    assert pg.locator('.wealthweek .wd').count()==5 and pg.locator('.wealthweek .wd.best').count()==1 and '12/14 ~ 12/20' in ww and '이번 주는' in ww and '재물 기운이 가장 강합니다' in ww and pg.locator('.wealthweek .ball').count()==0, ww
    assert pg.inner_text('.wealthweek .wd.best b')+'요일(' in ww and len(balls(pg,'.bydow .line'))==5
    nofit(pg,'wealthweek'); pg.locator('.wealthweek').screenshot(path=SHOTS+'/a1-wealthweek.png')
    tab(pg,'이번 달'); assert pg.locator('.wealthweek').count()==0
    tab(pg,'오늘'); assert pg.locator('.wealthweek').count()==0 and pg.locator('.point .tile').count()==4
    # 더보기: 총점 + 재물운·애정운·소망운 (오늘·이번 주·이번 달)
    assert pg.locator('.more').count()==0 and pg.inner_text('[data-act=more]')=='더보기'
    base=pg.inner_text('.card:has([data-act=more]) .card-h')
    def more_check(pp,label):
        assert pp.locator('.more').count()==1 and pp.inner_text('[data-act=more]')=='접기' and pp.get_attribute('[data-act=more]','aria-expanded')=='true'
        assert [e.inner_text() for e in pp.query_selector_all('.more h3')]==['총운','재물운','애정운','소망운']
        nums=[int(e.text_content()) for e in pp.query_selector_all('.radar .rv.x')]; tot=int(pp.text_content('.radar .rv.t'))
        assert len(nums)==3 and all(30<=x<=98 for x in nums+[tot]) and [e.text_content() for e in pp.query_selector_all('.radar .rl.x')]==['재물운','애정운','소망운'], nums
        assert pp.text_content('.radar .rl.t')==label+' 총점' and pp.get_attribute('.radar','aria-label')==f'{label} 총점 {tot}점, 재물운 {nums[0]}점, 애정운 {nums[1]}점, 소망운 {nums[2]}점'
        assert pp.locator('.more .ftext').count()>=9 and '일간의 힘이' in pp.inner_text('.more')
        # 레이더 꼭짓점 = 점수 (R=95, 중심 150)
        d=pp.get_attribute('.rpoly','d'); got=[float(x) for x in re.findall(r'[\d.]+',d)]
        want=[150,150-0.95*tot,150+0.95*nums[0],150,150,150+0.95*nums[1],150-0.95*nums[2],150]; assert len(got)==8 and all(abs(a-b)<=0.06 for a,b in zip(got,want)), (d,want)
        ins=pp.inner_text('.rinsight'); parts=dict(zip(['재물운','애정운','소망운'],nums))
        if max(nums)!=min(nums): assert f'{max(parts,key=parts.get)} {max(nums)}' in ins and f'{min(parts,key=parts.get)} {min(nums)}' in ins, ins
        assert '{' not in pp.inner_text('.more') and 'undefined' not in pp.inner_text('.more')
        return (tot,nums,pp.inner_text('.more'))
    pg.click('[data-act=more]'); m_day=more_check(pg,'오늘'); pg.screenshot(path=SHOTS+'/g1-more-day.png',full_page=True); nofit(pg,'more day')
    assert balls(pg,'.bydow .line')==dl, 'numbers changed by more'
    tab(pg,'이번 주'); m_week=more_check(pg,'이번 주'); nofit(pg,'more week')
    tab(pg,'이번 달'); m_month=more_check(pg,'이번 달'); pg.screenshot(path=SHOTS+'/g2-more-month.png',full_page=True)
    assert all('참고·오락용 지표' not in x[2] and '점수와 풀이는' not in x[2] for x in (m_day,m_week,m_month))
    tab(pg,'내 로또'); assert pg.locator('[data-act=more]').count()==0
    tab(pg,'오늘'); assert more_check(pg,'오늘')==m_day, 'more not deterministic'
    pg.reload(); assert pg.locator('.more').count()==0; pg.click('[data-act=more]'); assert more_check(pg,'오늘')==m_day
    pg.click('[data-act=more]'); assert pg.locator('.more').count()==0 and pg.inner_text('[data-act=more]')=='더보기'
    tab(pg,'이번 주'); assert '12/14 ~ 12/20' in pg.inner_text('#view')
    wk=balls(pg,'.bydow .line'); lnos=[e.inner_text() for e in pg.query_selector_all('.bydow .lno')]
    assert lnos==['월','화','수','목','금'] and wk[0]==dl[0] and len({tuple(l) for l in wk})==5
    assert all(len(l)==6 and len(set(l))==6 and l==sorted(l) and 1<=l[0] and l[-1]<=45 for l in wk), wk
    pg.screenshot(path=SHOTS+'/a2-week.png',full_page=True)
    tab(pg,'이번 달'); v=pg.inner_text('#view')
    assert '이번 달의 운' in v and '이번 달 번호' in v and 'ABCDE'[0]+'\n' not in pg.inner_text('.month')
    DEC=['1화','2수','3목','4금','7월','8화','9수','10목','11금','14월','15화','16수','17목','18금']   # 11/30(월)은 11월, 토·일 없음
    assert balls(pg,'.month .line')[-5:]==wk and [e.inner_text() for e in pg.query_selector_all('.mday')]==DEC
    assert '추첨 전' in pg.inner_text('.month') and all(e.inner_text()=='' for e in pg.query_selector_all('.month .rank')) and '14줄' in pg.inner_text('.month .card-h')
    assert pg.locator('.mgroup').count()==3 and pg.locator('.month button:has-text("당첨번호 조회")').count()==2
    pg.screenshot(path=SHOTS+'/a3-month.png',full_page=True)
    # 음력·시간 모름 가족
    pg.click('nav >> text=가족'); pg.click('text=프로필 추가')
    pg.fill('[name=name]','어머니'); pg.check('[value=lunar]'); pg.fill('[name=y]','1950'); pg.fill('[name=m]','3'); pg.fill('[name=d]','15'); pg.check('[name=unknown]'); pg.click('button[type=submit]')
    assert '?' in pg.inner_text('.pillars')
    pg.click('#chips >> text=나'); pg.reload(); tab(pg,'이번 주'); assert balls(pg,'.bydow .line')==wk, 'not deterministic'
    st=state(pg); pid=st['profiles'][0]['id']
    assert [p['since'] for p in st['profiles']]==['2026-12-01']*2
    assert sorted((h['type'],h['key'],h.get('skip')) for h in st['history'])==sorted([('week','2026-12-05',1),('week','2026-12-12',0),('week','2026-12-19',0)]*2), st['history']
    # 예전 형식 기록 정리: 월 5줄, 추첨 전 오늘 기록, 시작 전인 다음 주 기록 제거 / 예전 방식 이번 주 기록 교체
    st['history']=[h for h in st['history'] if h['pid']!=pid]+[
      {'pid':pid,'type':'month','key':'2026-12','label':'2026년 12월','ts':1,'lines':[[1,2,3,4,5,6]]*5},
      {'pid':pid,'type':'day','key':'2026-12-14','label':'12월 14일','ts':2,'lines':[[1,2,3,4,5,6]]*5},
      {'pid':pid,'type':'week','key':'2026-12-26','label':'x','ts':3,'lines':[[1,2,3,4,5,6]]*5,'dow':True},
      {'pid':pid,'type':'week','key':'2026-12-19','label':'12/13 ~ 12/19','ts':4,'lines':[[1,2,3,4,5,6]]*5}]
    put(pg,st); h=[x for x in state(pg)['history'] if x['pid']==pid]; assert sorted(x['key'] for x in h)==['2026-12-05','2026-12-12','2026-12-19'] and all(x['type']=='week' for x in h)
    h=[x for x in h if x['key']=='2026-12-19']
    assert len(h)==1 and h[0]['lines']==wk and h[0]['dow'], h
    # ---------- B. 첫 사용 달(11월)이 지난 경우: 지난 주 기록 + 당첨 결과 ----------
    st=state(pg); st['profiles'][0]['since']='2026-11-25'; st['history']=[x for x in st['history'] if x['pid']!=pid]; put(pg,st)
    st=state(pg); hs=sorted([x for x in st['history'] if x['pid']==pid],key=lambda x:x['key'])
    assert st['profiles'][0]['since']=='2026-11-01'
    assert [(x['key'],x['skip']) for x in hs]==[('2026-11-07',0),('2026-11-14',0),('2026-11-21',0),('2026-11-28',0),('2026-12-05',0),('2026-12-12',0),('2026-12-19',0)], [(x['key'],x['skip']) for x in hs]
    assert hs[-1]['lines']==wk
    tab(pg,'이번 달')
    md=[e.inner_text() for e in pg.query_selector_all('.mday')]; assert md==DEC, md
    assert pg.locator('.mgroup').count()==3 and pg.locator('.month button:has-text("당첨번호 조회")').count()==2
    # 1254회(12/12): 12/9(수) 줄과 3개 일치하도록
    w2=hs[-2]['lines']; other=[x for x in range(1,46) if x not in w2[2]]
    st['draws']['1254']={'n':sorted(w2[2][:3]+other[:3]),'b':other[5]}; put(pg,st); tab(pg,'이번 달')
    rk=[e.inner_text() for e in pg.query_selector_all('.mgroup >> nth=1 >> .rank')]
    assert len(rk)==5 and rk[2]=='5등' and '당첨 1줄' in pg.inner_text('.month .card-h') and '14줄' in pg.inner_text('.month .card-h'), rk
    # 자동 조회 실패 → 직접 입력
    pg.route('**/*dhlottery.co.kr/**',lambda r:r.abort())
    pg.click('.mgroup >> nth=0 >> text=당첨번호 조회'); pg.wait_for_selector('.modal')
    assert '자동 조회가 되지' in pg.inner_text('.modal') and pg.input_value('[name=r]')=='1253'
    pg.click('.modal button[type=submit]'); assert '서로 다른' in pg.inner_text('#merr')
    for i,n in enumerate([3,9,17,25,33,41]): pg.fill(f'[name=n{i}]',str(n))
    pg.fill('[name=b]','8'); pg.screenshot(path=SHOTS+'/b1-modal.png'); pg.click('.modal button[type=submit]')
    rk0=[e.inner_text() for e in pg.query_selector_all('.mgroup >> nth=0 >> .rank')]; assert len(rk0)==4 and all(x.endswith('개') or x.endswith('등') for x in rk0), rk0
    pg.screenshot(path=SHOTS+'/b2-month.png',full_page=True); nofit(pg,'month')
    pg.unroute('**/*dhlottery.co.kr/**')
    # 당첨조회 탭: 자동 조회 성공(모의 응답, 주변 회차 함께 저장)
    pg.click('nav >> text=당첨조회'); assert pg.inner_text('.mnav b')=='2026년 12월' and pg.locator('.needrow').count()==0 and pg.is_disabled('.mnav [aria-label="다음 달"]')
    gom(pg,'2026년 11월'); assert pg.is_disabled('.mnav [aria-label="이전 달"]') and pg.locator('.needrow').count()==4 and '제1252회' in pg.inner_text('.needrow >> nth=0')
    w0=hs[3]['lines']; rec=lambda ep,n,bn:dict({'ltEpsd':ep,'bnsWnNo':bn},**{f'tm{i+1}WnNo':v for i,v in enumerate(n)})
    body={'resultCode':None,'data':{'list':[rec(1252,w0[4],[x for x in range(1,46) if x not in w0[4]][0]),rec(1251,[1,2,3,4,5,6],7),rec(1250,[11,12,13,14,15,16],17),rec(1249,[21,22,23,24,25,26],27)]}}
    pg.route('**/*dhlottery.co.kr/**',lambda r:r.fulfill(status=200,content_type='application/json',headers={'access-control-allow-origin':'*'},body=json.dumps(body)))
    pg.click('.needrow >> nth=0 >> text=조회'); pg.wait_for_selector('.hist:has-text("11/23") .rank.r1')
    assert [e.inner_text() for e in pg.locator('.hist:has-text("11/23") .lno').all()]==['월','화','수','목','금']
    assert '30줄 비교' in pg.inner_text('#view') and pg.locator('.needrow').count()==0, pg.inner_text('#view')[:200]
    keys=[e.inner_text() for e in pg.query_selector_all('.hist h3 .muted')]; assert keys[0].endswith('11/23 ~ 11/29') and keys[-1].endswith('11/2 ~ 11/8') and len(keys)==4, keys
    gom(pg,'2026년 12월'); keys=[e.inner_text() for e in pg.query_selector_all('.hist h3 .muted')]; assert keys[0].endswith('12/14 ~ 12/20') and keys[-1].endswith('11/30 ~ 12/6'), keys
    assert '30줄 비교' in pg.inner_text('#view')   # 누적 결과는 달을 바꿔도 전체 합계
    pg.screenshot(path=SHOTS+'/b3-check.png',full_page=True); nofit(pg,'check')
    pg.click('.cview >> text=내 로또'); assert '등록한 로또가 없습니다' in pg.inner_text('#view') and pg.locator('.hist').count()==0; pg.click('.cview >> text=행운번호'); assert pg.locator('.hist').count()>=3
    assert pg.inner_text('header .muted')=='사주 기반 행운번호v0.4'
    # 프로필 수정: 시작일 유지, 추첨 전 기록은 새 이름 기준으로 다시 뽑음(추첨 끝난 기록은 유지)
    pg.click('nav >> text=가족'); pg.screenshot(path=SHOTS+'/b4-fam.png',full_page=True)
    pg.click('.prof:has-text("1975") >> text=수정'); assert '입력하신 정보는 기기에만 보관됩니다.' in pg.inner_text('.privacy'); pg.fill('[name=name]','본인'); pg.click('button[type=submit]')
    st=state(pg); hs2=sorted([x for x in st['history'] if x['pid']==pid],key=lambda x:x['key'])
    assert st['profiles'][0]['since']=='2026-11-01' and hs2[-2]['lines']==hs[-2]['lines'] and hs2[-1]['lines']!=wk and len(hs2)==7
    tab(pg,'이번 주'); assert balls(pg,'.bydow .line')==hs2[-1]['lines']
    pg.click('nav >> text=가족'); pg.click('.prof:has-text("본인") >> text=수정'); pg.fill('[name=name]','나'); pg.click('button[type=submit]')
    pg.click('nav >> text=가족'); pg.click('.prof:has-text("어머니") >> text=삭제'); pg.click('.prof:has-text("어머니") >> .danger'); assert '어머니' not in pg.inner_text('#view')
    for t in ['번호','당첨조회','가족']: pg.click(f'nav >> text={t}'); nofit(pg,t)
    saved=state(pg); assert sorted(x['key'] for x in saved['history'])==['2026-11-07','2026-11-14','2026-11-21','2026-11-28','2026-12-05','2026-12-12','2026-12-19']
    assert [x for x in saved['history'] if x['key']=='2026-12-19'][0]['lines']==wk

    # ---------- C. 요일별 화면 ----------
    def at(when,extra=None,**kw):
        p2=newpage(b,when,**kw); sv=json.loads(json.dumps(saved))
        if extra: extra(sv)
        put(p2,sv); return p2
    for d,name,idx in [('15','화',1),('18','금',4)]:
        p2=at(f'2026-12-{d}T10:00:00'); assert balls(p2,'.bydow .line')==[wk[idx]] and p2.inner_text('.bydow .lno')==name and p2.locator('.point').count()==1
    # 토요일: 추첨일 안내
    p2=at('2026-12-19T10:00:00'); assert p2.locator('.weekend').count()==1 and p2.locator('.bydow').count()==0 and p2.locator('.point').count()==0
    assert balls(p2,'.drawday .line')==wk and '10시간' in p2.inner_text('.times'); p2.screenshot(path=SHOTS+'/c1-sat.png',full_page=True)
    tab(p2,'이번 주'); assert '12/14 ~ 12/20' in p2.inner_text('#view') and balls(p2,'.bydow .line')==wk
    p2.clock.fast_forward('11:00:00'); p2.reload(); assert '추첨이 끝났습니다' in p2.inner_text('.drawday') and p2.locator('.times').count()==0
    # 일요일: 아직 같은 주. 다음 주 번호는 보이지 않음
    oth=[x for x in range(1,46) if x not in wk[2]]
    def d1255(sv): sv['draws']['1255']={'n':sorted(wk[2][:3]+oth[:3]),'b':oth[5]}
    p2=at('2026-12-20T10:00:00',d1255)
    assert '이번 주 추첨 결과' in p2.inner_text('.lastweek') and '5등 당첨' in p2.inner_text('.lastweek') and [e.inner_text() for e in p2.query_selector_all('.lastweek .rank')][2]=='5등'
    assert '12/21 ~ 12/27' in p2.inner_text('.preview') and p2.locator('.preview .wd').count()==5 and p2.locator('.preview .wd.best').count()==1 and p2.locator('.preview .ball').count()==0
    p2.screenshot(path=SHOTS+'/c2-sun.png',full_page=True); nofit(p2,'sun')
    p2.click('[data-act=more]'); assert p2.locator('.more h3').count()==4 and p2.get_attribute('.radar','aria-label').startswith('오늘 총점'); p2.click('[data-act=more]')   # 주말에도 더보기
    tab(p2,'이번 주'); assert '12/14 ~ 12/20' in p2.inner_text('#view') and balls(p2,'.bydow .line')==wk
    tab(p2,'이번 달'); md=[e.inner_text() for e in p2.query_selector_all('.mday')]; assert md[-1]=='18금' and len(md)==14, md
    assert [e.inner_text() for e in p2.query_selector_all('.mgroup >> nth=2 >> .rank')][2]=='5등'
    assert not any(x['key']>'2026-12-19' for x in state(p2)['history'])
    # 다음 월요일: 새 주가 열림
    p2=at('2026-12-21T09:00:00'); tab(p2,'이번 주'); assert '12/21 ~ 12/27' in p2.inner_text('#view'); nw=balls(p2,'.bydow .line'); assert len(nw)==5 and nw!=wk
    tab(p2,'이번 달'); md=[e.inner_text() for e in p2.query_selector_all('.mday')]; assert md[-5:]==['21월','22화','23수','24목','25금'] and len(md)==19, md
    # 달이 바뀌는 주(12/28 월 ~ 1/1 금)
    p2=at('2026-12-28T09:00:00'); tab(p2,'이번 달'); md=[e.inner_text() for e in p2.query_selector_all('.mday')]; assert md[-4:]==['28월','29화','30수','31목'] and '1금' not in md[-4:] and len(md)==23, md
    tab(p2,'이번 주'); assert [e.inner_text() for e in p2.query_selector_all('.bydow .lno')]==['월','화','수','목','금'] and '1/1' in p2.inner_text('.bydow')
    p2=at('2027-01-01T09:00:00'); tab(p2,'이번 달'); md=[e.inner_text() for e in p2.query_selector_all('.mday')]; assert md==['1금'], md
    assert '2027년 1월' in p2.inner_text('#view'); p2.screenshot(path=SHOTS+'/c3-jan.png',full_page=True)
    # 좁은 화면·다크
    p2=at('2026-12-21T09:00:00',d1255,w=320,h=640)
    p2.click('[data-act=more]')
    for t in ['오늘','이번 주','이번 달']: tab(p2,t); assert p2.locator('.more').count()==1; nofit(p2,'320 more '+t)
    p2.screenshot(path=SHOTS+'/g3-320-more.png',full_page=True); p2.click('[data-act=more]')
    for t in ['오늘','이번 주','이번 달']: tab(p2,t); nofit(p2,'320 '+t)
    p2.screenshot(path=SHOTS+'/c4-320-month.png',full_page=True); p2.click('nav >> text=당첨조회'); nofit(p2,'320 check')
    p2=at('2026-12-21T09:00:00',d1255,scheme='dark'); tab(p2,'이번 달'); p2.screenshot(path=SHOTS+'/c5-dark-month.png',full_page=True)
    # 색상 고정(백자 청화): 폰이 다크 모드여도 같은 밝은 색
    css=lambda pp,sel,prop:pp.evaluate("([s,p])=>getComputedStyle(document.querySelector(s)).getPropertyValue(p)",[sel,prop])
    for pp in (p2,pg):
        assert css(pp,'body','background-color')=='rgb(242, 245, 250)' and css(pp,'.card','background-color')=='rgb(255, 255, 255)' and css(pp,'body','color')=='rgb(28, 36, 51)', css(pp,'body','background-color')
        assert css(pp,'nav button.on','color')=='rgb(47, 95, 168)'

    # ---------- E. 내 로또 (구입한 로또) ----------
    import cv2, numpy as np
    def qr_photo(text,path,photo=True):
        q=cv2.QRCodeEncoder_create().encode(text); q=cv2.copyMakeBorder(q,4,4,4,4,cv2.BORDER_CONSTANT,value=255)
        q=cv2.resize(q,None,fx=9,fy=9,interpolation=cv2.INTER_NEAREST)
        if photo:   # 용지 사진처럼: 큰 배경, 약간 기울고 흐림
            bg=np.full((3200,2400),205,np.uint8); h,w=q.shape; y,x=1700,900; bg[y:y+h,x:x+w]=q
            M=cv2.getRotationMatrix2D((1200,1600),7,1.0); bg=cv2.warpAffine(bg,M,(2400,3200),borderValue=205); bg=cv2.GaussianBlur(bg,(5,5),0); q=bg
        cv2.imwrite(path,q)
    SAMPLE='https://qr.dhlottery.co.kr/?v=1243q131617192739q041113253637q020310153740n000000000000n000000000000122859754011110245'
    pe=at('2026-12-14T10:00:00'); tab(pe,'내 로또')
    assert '아직 등록한 로또가 없습니다' in pe.inner_text('.minelist') and pe.locator('.seg.four button').count()==4 and pe.locator('[data-act=scan]').count()==0
    pe.screenshot(path=SHOTS+'/e0-mine-empty.png',full_page=True); nofit(pe,'mine empty')
    # 1) QR 주소 붙여넣기
    pe.click('text=QR 주소·번호 입력'); assert pe.input_value('#tform [name=r]')=='1255'
    pe.fill('[name=qr]','https://example.com/?x=1'); pe.click('text=읽기'); assert 'QR 주소를 읽지 못했습니다' in pe.inner_text('#terr')
    pe.fill('[name=qr]',SAMPLE); pe.click('text=읽기')
    assert pe.input_value('#tform [name=r]')=='1243' and '3줄을 읽었습니다' in pe.inner_text('.modal')
    rows=[[pe.input_value(f'[name=g{i}_{j}]') for j in range(6)] for i in range(5)]
    assert rows[:3]==[['13','16','17','19','27','39'],['4','11','13','25','36','37'],['2','3','10','15','37','40']] and rows[3]==['']*6, rows
    pe.screenshot(path=SHOTS+'/e1-modal.png'); pe.click('#tform button[type=submit]')
    assert balls(pe,'.minelist .line')==[[13,16,17,19,27,39],[4,11,13,25,36,37],[2,3,10,15,37,40]]
    assert [e.inner_text() for e in pe.query_selector_all('.minelist .kind')]==['자동']*3 and '제1243회' in pe.inner_text('.minelist') and 'QR 등록' in pe.inner_text('.minelist')
    assert pe.locator('.minelist button:has-text("당첨번호 조회")').count()==1
    pe.click('text=QR 주소·번호 입력'); pe.fill('[name=qr]',SAMPLE); pe.click('text=읽기'); pe.click('#tform button[type=submit]'); assert '이미 등록한 용지' in pe.inner_text('#terr'); pe.click('text=닫기')
    # 2) QR 사진: 이번 회차(1255), 수요일 행운번호를 수동으로 산 줄 + 자동 1줄
    auto=[3,12,21,30,39,45]; enc=lambda l:''.join(f'{x:02d}' for x in l)
    url2=f'https://qr.dhlottery.co.kr/?v=1255m{enc(wk[2])}q{enc(auto)}n000000000000n000000000000n000000000000556677889900112233'
    qr_photo(url2,'/tmp/qr_photo.png'); pe.set_input_files('#qrfile','/tmp/qr_photo.png'); pe.wait_for_selector('.modal')
    assert pe.input_value('#tform [name=r]')=='1255' and '2줄을 읽었습니다' in pe.inner_text('.modal'), pe.inner_text('.modal')[:200]
    pe.click('#tform button[type=submit]')
    g=pe.locator('.minelist .mgroup >> nth=0'); assert '제1255회' in g.inner_text() and '추첨 전' in g.inner_text()
    assert [e.inner_text() for e in g.locator('.kind').all()]==['수동','자동'] and '행운번호와 같은 줄입니다 (수요일)' in g.inner_text() and g.locator('.lm').count()==1
    # 읽을 수 없는 사진
    cv2.imwrite('/tmp/blank.png',np.full((800,600),200,np.uint8)); pe.set_input_files('#qrfile','/tmp/blank.png'); pe.wait_for_selector('.modal')
    assert '사진에서 QR을 읽지 못했습니다' in pe.inner_text('.modal')
    # 3) 직접 입력 + 행운번호 채우기
    pe.fill('#tform [name=r]','1255'); pe.click('text=이 회차의 내 행운번호 채우기'); assert '5줄을 채웠습니다' in pe.inner_text('.modal')
    assert [int(pe.input_value(f'[name=g4_{j}]')) for j in range(6)]==wk[4]
    for i in range(1,5):
        for j in range(6): pe.fill(f'[name=g{i}_{j}]','')
    pe.fill('[name=g1_0]','7'); pe.click('#tform button[type=submit]'); assert 'B줄' in pe.inner_text('#terr')
    for j,v in enumerate([45,7,8,9,10,11]): pe.fill(f'[name=g1_{j}]',str(v))
    pe.click('#tform button[type=submit]')
    g=pe.locator('.minelist .mgroup >> nth=0'); assert g.locator('.ticket').count()==2 and '직접 입력' in g.inner_text() and '(월요일)' in g.inner_text()
    assert balls(pe,'.minelist .mgroup >> nth=0 >> .ticket >> nth=0 >> .line')==[wk[0],[7,8,9,10,11,45]]
    assert '7줄' in pe.inner_text('.minelist .card-h')
    pe.screenshot(path=SHOTS+'/e2-mine.png',full_page=True); nofit(pe,'mine')
    # 4) 행운번호 쪽 '구입' 표시
    tab(pe,'이번 주'); bl=pe.locator('.bydow .line'); assert [bl.nth(i).locator('.bought').count() for i in range(5)]==[1,0,1,0,0]
    pe.screenshot(path=SHOTS+'/e3-week-bought.png',full_page=True); nofit(pe,'week bought')
    tab(pe,'오늘'); assert pe.locator('.bydow .bought').count()==1
    tab(pe,'이번 달'); assert [e.inner_text() for e in pe.query_selector_all('.month .line.bt .mday')]==['14월','16수'] and '구입한 번호' in pe.inner_text('.month')
    # 5) 당첨조회: 같은 회차에 행운번호와 내 로또, 누적은 따로
    st=state(pe); o=[x for x in range(1,46) if x not in [13,16,17,19,27,39]]
    st['draws']['1243']={'n':sorted([13,16,17]+o[:3]),'b':o[5]}; put(pe,st); pe.click('nav >> text=당첨조회')
    c=pe.locator('.hist:has-text("제1255회")'); assert c.locator('.sub').count()==1 and '행운번호' in c.inner_text() and '내 로또' not in c.inner_text() and c.locator('.line.bt').count()==2
    assert '30줄 비교' in pe.inner_text('.s-lucky') and pe.locator('.s-mine').count()==0
    pe.screenshot(path=SHOTS+'/e4-check-lucky.png',full_page=True); nofit(pe,'check lucky')
    # 토글: 내 로또만 보기, 선택은 다시 열어도 유지
    pe.click('.cview >> text=내 로또'); c=pe.locator('.hist:has-text("제1255회")'); assert c.locator('.sub').count()==1 and '행운번호와 같은 줄' in c.inner_text() and c.locator('.t-week').count()==0 and pe.locator('.s-lucky').count()==0
    pe.reload(); pe.click('nav >> text=당첨조회'); assert pe.get_attribute('.cview .on','data-v')=='mine' and state(pe)['cview']=='mine'
    assert pe.locator('.hist:has-text("제1243회")').count()==0; gom(pe,'2026년 9월'); c=pe.locator('.hist:has-text("제1243회")'); assert c.locator('.sub').count()==1 and [e.inner_text() for e in c.locator('.rank').all()][0]=='5등'
    assert '3줄 비교' in pe.inner_text('.s-mine') and pe.locator('.s-mine .stat.has').count()==1
    pe.screenshot(path=SHOTS+'/e4-check.png',full_page=True); nofit(pe,'check mine')
    # 6) 범위: 프로필별 / 모두 함께
    pe.click('nav >> text=가족'); pe.click('text=프로필 추가'); pe.fill('[name=name]','아내'); pe.fill('[name=y]','1978'); pe.fill('[name=m]','3'); pe.fill('[name=d]','3'); pe.check('[name=unknown]'); pe.click('button[type=submit]')
    tab(pe,'내 로또'); assert '아내님이 구입한 로또' in pe.inner_text('.minelist') and '아직 등록한 로또가 없습니다' in pe.inner_text('.minelist')
    pe.click('text=모두 함께'); assert '구입한 로또 (전체)' in pe.inner_text('.minelist') and pe.locator('.minelist .ticket').count()==3 and '· 나' in pe.inner_text('.minelist .thead >> nth=0')
    assert state(pe)['tmode']=='shared'
    pe.click('text=프로필별로 따로'); assert pe.locator('.minelist .ticket').count()==0
    # 7) 삭제, 프로필 삭제 시 함께 삭제
    pe.click('#chips >> text=나'); tab(pe,'내 로또'); n0=pe.locator('.minelist .ticket').count(); assert n0==3
    pe.click('.minelist .ticket >> nth=0 >> text=삭제'); pe.click('text=삭제 확인'); assert pe.locator('.minelist .ticket').count()==2 and len(state(pe)['tdel'])==1
    pe.reload(); tab(pe,'내 로또'); assert pe.locator('.minelist .ticket').count()==2
    p5=at('2026-12-14T10:00:00',lambda sv:sv.update(tickets=state(pe)['tickets']),w=320,h=640); tab(p5,'내 로또'); nofit(p5,'320 mine'); p5.screenshot(path=SHOTS+'/e5-320-mine.png',full_page=True)
    p5.click('text=QR 주소·번호 입력'); nofit(p5,'320 modal'); p5.click('text=닫기'); p5.click('nav >> text=당첨조회'); nofit(p5,'320 check mine')
    # 토요일 판매 마감 뒤·일요일에는 다음 회차가 기본값
    for when,exp in [('2026-12-19T19:00:00','1255'),('2026-12-19T20:30:00','1256'),('2026-12-20T10:00:00','1256')]:
        p6=at(when); tab(p6,'내 로또'); p6.click('text=QR 주소·번호 입력'); assert p6.input_value('#tform [name=r]')==exp, (when,p6.input_value('#tform [name=r]'))

    # ---------- D. 실제 사용 상황: 일요일(12/13)에 처음 사용 ----------
    p3=newpage(b,'2026-12-13T10:50:00')
    p3.click('text=프로필 등록'); p3.fill('[name=name]','나'); p3.fill('[name=y]','1975'); p3.fill('[name=m]','5'); p3.fill('[name=d]','20'); p3.fill('[name=hh]','9'); p3.fill('[name=mm]','30'); p3.click('button[type=submit]')
    assert p3.locator('.weekend').count()==1 and '당첨번호 조회' in p3.inner_text('.lastweek') and '12/14 ~ 12/20' in p3.inner_text('.preview') and p3.locator('.preview .ball').count()==0
    tab(p3,'이번 주'); assert '12/7 ~ 12/13' in p3.inner_text('#view')
    w13=balls(p3,'.bydow .line'); assert len(w13)==5 and [e.inner_text()[:8] for e in p3.query_selector_all('.dcap')]==['월요일 12/7','화요일 12/8','수요일 12/9','목요일 12/1','금요일 12/1'], [e.inner_text()[:8] for e in p3.query_selector_all('.dcap')]
    p3.screenshot(path=SHOTS+'/d1-sunday-week.png',full_page=True)
    tab(p3,'이번 달'); md=[e.inner_text() for e in p3.query_selector_all('.mday')]
    assert md==['1화','2수','3목','4금','7월','8화','9수','10목','11금'] and balls(p3,'.month .line')[-5:]==w13 and '12월 1일부터' in p3.inner_text('.month'), md
    p3.screenshot(path=SHOTS+'/d2-sunday-month.png',full_page=True); nofit(p3,'d month')
    s3=state(p3); assert sorted((h['key'],h['skip']) for h in s3['history'])==[('2026-12-05',1),('2026-12-12',0)] and s3['profiles'][0]['since']=='2026-12-01'
    # 이전 버전에서 만든 데이터 그대로 열었을 때 (시작일 12/13 또는 없음, 예전 기록)
    ts=int(datetime.datetime(2026,12,13,1,50,tzinfo=datetime.timezone(datetime.timedelta(hours=9))).timestamp()*1000); pid3=s3['profiles'][0]['id']
    for since in ['2026-12-13',None]:
        old=json.loads(json.dumps(s3)); old['profiles'][0].pop('since')
        if since: old['profiles'][0]['since']=since
        old['history']=[] if since else [{'pid':pid3,'type':'day','key':'2026-12-13','label':'12월 13일','ts':ts,'lines':[[1,2,3,4,5,6]]*5},{'pid':pid3,'type':'week','key':'2026-12-19','label':'12/13 ~ 12/19','ts':ts,'lines':wk,'dow':True},{'pid':pid3,'type':'month','key':'2026-12','label':'2026년 12월','ts':ts,'lines':[[1,2,3,4,5,6]]*5}]
        put(p3,old); s4=state(p3)
        assert s4['profiles'][0]['since']=='2026-12-01' and sorted((h['type'],h['key']) for h in s4['history'])==[('week','2026-12-05'),('week','2026-12-12')], s4
        assert [h['lines'] for h in s4['history'] if h['key']=='2026-12-12'][0]==w13
    # 다음 날(월요일)에 같은 데이터로 열면 이번 주 5줄이 나옴
    p4=newpage(b,'2026-12-14T08:00:00'); put(p4,s4); tab(p4,'이번 주'); assert balls(p4,'.bydow .line')==wk
    tab(p4,'이번 달'); assert [e.inner_text() for e in p4.query_selector_all('.mday')]==DEC
    b.close()
    # ---------- F. 앱(Capacitor) 전용: 카메라 QR 스캔, 앱 저장소 ----------
    frame=np.full((720,1280,3),200,np.uint8); q=cv2.QRCodeEncoder_create().encode(SAMPLE); q=cv2.copyMakeBorder(q,4,4,4,4,cv2.BORDER_CONSTANT,value=255)
    q=cv2.resize(q,None,fx=7,fy=7,interpolation=cv2.INTER_NEAREST); h,w=q.shape; frame[360-h//2:360-h//2+h,640-w//2:640-w//2+w]=q[:,:,None]
    jpg=cv2.imencode('.jpg',frame,[cv2.IMWRITE_JPEG_QUALITY,92])[1].tobytes(); open('/tmp/qr.mjpeg','wb').write(jpg*30)
    NAT="""window.__nat=[];window.Capacitor={isNativePlatform:()=>true,nativePromise:async(p,m,o)=>{window.__nat.push(p+'.'+m);if(p!=='Preferences')throw new Error('no plugin');if(m==='get')return{value:window.__prefs||null};if(m==='set'){window.__prefs=o.value;return{}}if(m==='remove'){window.__prefs=null;return{}}}};"""
    b=pw.chromium.launch(args=['--use-fake-ui-for-media-stream','--use-fake-device-for-media-stream','--use-file-for-fake-video-capture=/tmp/qr.mjpeg'])
    def napp(seed=None):
        ctx=b.new_context(viewport={'width':390,'height':844},device_scale_factor=2,locale='ko-KR',timezone_id='Asia/Seoul',permissions=['camera'])
        ctx.add_init_script(NAT+('window.__prefs='+json.dumps(seed)+';' if seed else ''))
        pg=ctx.new_page(); pg.clock.install(time='2026-12-14T10:00:00+09:00'); pg.on('pageerror',lambda e:errs.append(str(e))); pg.goto(URL); return pg
    pn=napp(); assert '오늘의 사주 로또' in pn.title() and '사주 로또' in pn.inner_text('h1')
    pn.click('text=프로필 등록'); pn.fill('[name=name]','나'); pn.fill('[name=y]','1975'); pn.fill('[name=m]','5'); pn.fill('[name=d]','20'); pn.check('[name=unknown]'); pn.click('button[type=submit]')
    tab(pn,'내 로또'); assert pn.locator('[data-act=scan]').count()==1
    pn.click('[data-act=scan]'); pn.wait_for_selector('#qrvideo'); pn.screenshot(path=SHOTS+'/f1-scan.png')
    pn.wait_for_selector('#tform',timeout=15000)
    assert pn.input_value('#tform [name=r]')=='1243' and '3줄을 읽었습니다' in pn.inner_text('.modal') and pn.locator('#qrvideo').count()==0
    pn.click('#tform button[type=submit]'); assert pn.locator('.minelist .line').count()==3
    # 시스템 바 여백: 앱이 주입하는 --safe-area-inset-* 값만큼 위아래를 비우는지 (상태바 32px, 내비게이션 바 48px 가정)
    pn.evaluate("document.documentElement.style.setProperty('--safe-area-inset-top','32px');document.documentElement.style.setProperty('--safe-area-inset-bottom','48px')")
    box=lambda sel:pn.evaluate("s=>{const r=document.querySelector(s).getBoundingClientRect();return [r.top,r.bottom]}",sel); H=pn.evaluate('innerHeight')
    assert box('nav button')[1]<=H-48+0.5, box('nav button')
    pn.evaluate('scrollTo(0,0)'); assert box('h1')[0]>=32, box('h1')
    pn.evaluate('scrollTo(0,400)'); assert pn.evaluate("getComputedStyle(document.body,'::before').height")=='32px'
    pn.click('[data-act=scan]'); pn.wait_for_selector('#qrvideo'); assert box('.scan .btn')[1]<=H-48+0.5, box('.scan .btn'); pn.screenshot(path=SHOTS+'/f2-scan-insets.png'); pn.click('.scan >> text=닫기')
    pn.click('text=QR 주소·번호 입력'); assert box('#tform button[type=submit]')[1]<=H-48+0.5; pn.click('text=닫기')
    # 스캔 창을 닫으면 카메라가 꺼지는지
    pn.click('[data-act=scan]'); pn.wait_for_selector('#qrvideo'); pn.click('.scan >> text=닫기'); assert pn.locator('.modal').count()==0
    prefs=pn.evaluate('window.__prefs'); pj=json.loads(prefs); assert pj['profiles'][0]['name']=='나' and len(pj['tickets'])==1 and 'Preferences.set' in pn.evaluate('window.__nat')
    # 웹뷰 저장소가 비워진 경우: 앱 저장소에서 복구
    pr=napp(seed=prefs); pr.wait_for_selector('.pillars'); assert '나님의 사주' in pr.inner_text('#view')
    tab(pr,'내 로또'); assert pr.locator('.minelist .line').count()==3 and pr.evaluate(LS) is not None
    # 앱 정보: 버전·면책·개인정보·문의처, 닫기 버튼 위치
    pr.click('nav >> text=가족'); pr.click('[data-act=about]'); ab=pr.inner_text('.about')
    for k in ['버전 0.4','비공식 앱','번호와 운세는 명리학 기반의 참고 및 오락용','이 기기에만 저장','개인정보처리방침 전문 보기','권영진','dongki76@naver.com','jsQR']: assert k in ab, k
    assert pr.get_attribute('.about a[target=_blank]','href').endswith('/saju-lotto/docs/privacy-policy.md')
    pr.evaluate("document.documentElement.style.setProperty('--safe-area-inset-bottom','48px')"); bb=pr.evaluate("document.querySelector('.about .btn').getBoundingClientRect().bottom"); assert bb<=pr.evaluate('innerHeight')-48+0.5, bb
    pr.screenshot(path=SHOTS+'/g1-about.png'); pr.click('.about >> text=닫기'); assert pr.locator('.modal').count()==0
    # 모든 데이터 삭제: 확인 단계, 취소, 삭제 후 기기 저장소까지 비워지는지
    pr.click('[data-act=wipe]'); assert '되돌릴 수 없습니다' in pr.inner_text('.famfoot'); pr.click('.famfoot >> text=취소'); assert pr.locator('.prof').count()==1
    pr.click('[data-act=wipe]'); pr.screenshot(path=SHOTS+'/g2-wipe.png'); pr.click('[data-act=wipeyes]')
    assert pr.locator('.prof').count()==0 and '등록된 프로필이 없습니다' in pr.inner_text('#view') and pr.evaluate(LS) is None and pr.evaluate('window.__prefs') is None and 'Preferences.remove' in pr.evaluate('window.__nat')
    pr.click('nav >> text=번호'); assert pr.locator('.ball').count()==0
    b.close()
print('errors:',errs); sys.exit(1 if errs else 0)
