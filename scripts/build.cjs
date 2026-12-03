const fs=require('node:fs');
const path=require('node:path');
const crypto=require('node:crypto');
const root=path.resolve(__dirname,'..');
const read=file=>fs.readFileSync(path.join(root,file),'utf8');
const out=path.join(root,'dist');
fs.mkdirSync(out,{recursive:true});
let html=read('Index.html');
let js=read('JavaScript.html').replace(/^<script>\s*/,'').replace(/<\/script>\s*$/,'');
const start=js.indexOf('function requestApi(action,payload){');
const end=js.indexOf('\nfunction bind(',start);
if(start<0||end<0)throw new Error('Transport API tidak ditemukan.');
js=js.slice(0,start)+'function requestApi(action,payload){return window.NotulenAPI.request(action,payload);}\n'+js.slice(end);
js=js.replaceAll('!window.NotulenAPI&&!window.google?.script?.run','!window.NotulenAPI')
  .replace('window.NotulenAPI?location.origin:google.script.host.origin','location.origin');
if(/google\.script/.test(js))throw new Error('Frontend Vercel masih bergantung pada google.script.');
const googleClientId=(process.env.GOOGLE_CLIENT_ID||process.env.PICKER_CLIENT_ID||'').trim().replace(/[&<>"']/g,'');
html=html.replace('<?= googleClientId ?>',googleClientId)
  .replace("<?!= include('Stylesheet'); ?>",'<link rel="stylesheet" href="./style.css">')
  .replace("<?!= include('JavaScript'); ?>",'<script src="./transport.js"></script>\n<script src="./app.js"></script>\n<script src="./pwa.js"></script>')
  .replace('<base target="_top">','<title>NotulenAI</title>\n  <meta name="theme-color" content="#004ac6">\n  <meta name="apple-mobile-web-app-capable" content="yes">\n  <link rel="manifest" href="./manifest.webmanifest">\n  <link rel="apple-touch-icon" href="./icons/icon-192.png">')
  .replace(' onsubmit="login(event); return false;"','')
  .replace(' onclick="login(event)"','')
  .replace('<p class="login-footnote">','<p class="login-footnote"><button id="installApp" type="button" class="btn btn-outline-secondary hidden">Pasang di HP</button> <button id="dismissInstall" type="button" class="btn btn-outline-secondary hidden">Nanti saja</button></p>\n      <p id="installHint" class="login-footnote hidden"></p>\n      <p class="login-footnote">')
  .replace('<div id="busy"','<div style="position:fixed;right:16px;bottom:84px;z-index:70;display:flex;align-items:center;gap:4px;white-space:nowrap"><button id="installAppWorkspace" type="button" class="btn btn-outline-secondary hidden">Pasang aplikasi</button><button id="dismissInstallWorkspace" type="button" class="btn btn-outline-secondary hidden" aria-label="Tutup ajakan pasang aplikasi" title="Nanti saja" style="min-width:44px;min-height:44px;padding:8px;font-size:24px;line-height:1">&times;</button></div>\n<div id="busy"');
if(html.includes('<?'))throw new Error('Template GAS belum seluruhnya diganti.');
fs.writeFileSync(path.join(out,'index.html'),html);
fs.writeFileSync(path.join(out,'app.js'),js);
fs.writeFileSync(path.join(out,'style.css'),read('Stylesheet.html').replace(/^<style>\s*/,'').replace(/<\/style>\s*$/,''));
for(const name of ['transport.js','pwa.js','manifest.webmanifest'])fs.copyFileSync(path.join(root,'web',name),path.join(out,name));
fs.cpSync(path.join(root,'web','icons'),path.join(out,'icons'),{recursive:true});
const digest=crypto.createHash('sha256').update(html+js+read('Stylesheet.html')+read('web/transport.js')+read('web/pwa.js')+read('web/manifest.webmanifest')+read('web/sw.js')).digest('hex').slice(0,12);
fs.writeFileSync(path.join(out,'sw.js'),read('web/sw.js').replace('__BUILD__',digest));
console.log('Frontend Vercel dan PWA siap di dist/; versi cache '+digest);
