// 웹앱(아이폰 등 브라우저용) 배포 폴더를 만든다: www/index.html에 홈 화면 추가용 태그를 넣어 web/에 둔다.
const fs = require('fs');
const path = require('path');
const root = path.join(__dirname, '..');
const out = path.join(root, 'web');
const html = fs.readFileSync(path.join(root, 'www/index.html'), 'utf8');
const head = [
  '<meta name="apple-mobile-web-app-capable" content="yes">',
  '<meta name="mobile-web-app-capable" content="yes">',
  '<meta name="apple-mobile-web-app-title" content="오늘의 사주 로또">',
  '<meta name="apple-mobile-web-app-status-bar-style" content="default">',
  '<meta name="theme-color" content="#f2f5fa">',
  '<link rel="apple-touch-icon" href="apple-touch-icon.png">',
  '<link rel="icon" type="image/png" sizes="192x192" href="icon-192.png">',
  '<link rel="manifest" href="manifest.webmanifest">',
].join('\n');
const mark = '<title>오늘의 사주 로또</title>';
if (!html.includes(mark)) throw new Error('title tag not found');
fs.rmSync(out, { recursive: true, force: true });
fs.mkdirSync(out, { recursive: true });
fs.writeFileSync(path.join(out, 'index.html'), html.replace(mark, () => mark + '\n' + head));
for (const f of ['apple-touch-icon.png', 'icon-192.png', 'icon-512.png']) fs.copyFileSync(path.join(root, 'assets/web', f), path.join(out, f));
fs.writeFileSync(path.join(out, 'manifest.webmanifest'), JSON.stringify({
  name: '오늘의 사주 로또', short_name: '오늘의 사주 로또', description: '사주 데이터 기반 로또 행운번호 분석', lang: 'ko',
  start_url: './', scope: './', display: 'standalone', background_color: '#f2f5fa', theme_color: '#f2f5fa',
  icons: [{ src: 'icon-192.png', sizes: '192x192', type: 'image/png' }, { src: 'icon-512.png', sizes: '512x512', type: 'image/png' }],
}, null, 2));
// 앱 소개·테스터 모집 페이지 등 정적 페이지(site/) → web/ (예: site/intro → /intro/)
fs.cpSync(path.join(root, 'site'), out, { recursive: true });
fs.writeFileSync(path.join(out, '.nojekyll'), '');
console.log('built web/', fs.readdirSync(out).join(' '));
