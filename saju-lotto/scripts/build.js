// src/app.js를 한 파일로 묶어 www/index.html에 넣는다.
const esbuild = require('esbuild');
const fs = require('fs');
const path = require('path');
const root = path.join(__dirname, '..');
// 화면에 보이는 버전: package.json의 0.1.0 → 0.1. 버전업 때마다 0.1씩 올리고 정식 출시 때 1.0.0으로 바꾼다.
const version = require(path.join(root, 'package.json')).version.split('.').slice(0, 2).join('.');
esbuild.buildSync({ entryPoints: [path.join(root, 'src/app.js')], bundle: true, format: 'iife', minify: true, define: { __APP_VERSION__: JSON.stringify(version) }, target: 'es2019', outfile: path.join(root, '.tmp/app.js'), logLevel: 'error' });
const js = fs.readFileSync(path.join(root, '.tmp/app.js'), 'utf8');
if (js.includes('</script')) throw new Error('script close in bundle');
const html = fs.readFileSync(path.join(root, 'src/template.html'), 'utf8').replace('<!--VERSION-->', `v${version}`).replace('/*BUNDLE*/', () => js);
fs.mkdirSync(path.join(root, 'www'), { recursive: true });
fs.writeFileSync(path.join(root, 'www/index.html'), html);
console.log('built www/index.html', html.length, 'bytes');
