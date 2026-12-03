const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');
const {execFileSync}=require('node:child_process');
const {JSDOM}=require('jsdom');
const handler=require('../api/gas.js');
execFileSync(process.execPath,['scripts/build.cjs'],{cwd:require('node:path').resolve(__dirname,'..')});
const endpoint='https://script.google.com/macros/s/test-deployment/exec';
function response(){return {headers:{},statusCode:200,setHeader(k,v){this.headers[k]=v;},status(n){this.statusCode=n;return this;},json(body){this.body=body;return this;}};}
test('proxy menolak metode, tujuan tidak sah, origin asing, dan aksi di luar allowlist',async()=>{
  process.env.GAS_API_URL=endpoint;
  for(const [req,status] of [
    [{method:'GET',headers:{}},405],
    [{method:'POST',headers:{host:'app.test',origin:'https://evil.test'},body:{action:'login',input:{}}},403],
    [{method:'POST',headers:{},body:{action:'setupAppEnvironment',input:{}}},400],
    [{method:'POST',headers:{},body:{action:'login',input:[]}},400],
    [{method:'POST',headers:{},body:{action:'login',input:{password:'x'.repeat(1024*1024)}}},413]
  ]){const res=response();await handler(req,res);assert.equal(res.statusCode,status);assert.equal(res.headers['Cache-Control'],'no-store, private');}
  process.env.GAS_API_URL='https://evil.test/exec';const res=response();await handler({method:'POST',headers:{}},res);assert.equal(res.statusCode,503);
});
test('proxy mengikuti redirect GAS dan meneruskan sesi hanya lewat body POST',async()=>{
  process.env.GAS_API_URL=endpoint;const original=global.fetch;
  global.fetch=async(url,options)=>{
    assert.equal(url,endpoint);assert.equal(options.redirect,'follow');assert.equal(options.headers['Content-Type'],'text/plain;charset=utf-8');
    assert.equal(JSON.parse(options.body).input._token,'test-session');
    return {ok:true,headers:new Headers({'content-type':'application/json'}),json:async()=>({success:true,data:[],ms:10})};
  };
  try{const res=response();await handler({method:'POST',headers:{host:'app.test',origin:'https://app.test'},body:{action:'listJobs',input:{_token:'test-session'}}},res);assert.equal(res.statusCode,200);assert.equal(res.body.success,true);}finally{global.fetch=original;}
});
test('proxy mengenali halaman login Google dan tidak meneruskannya sebagai JSON',async()=>{
  process.env.GAS_API_URL=endpoint;const original=global.fetch;
  global.fetch=async()=>({ok:true,headers:new Headers({'content-type':'text/html'})});
  try{const res=response();await handler({method:'POST',headers:{},body:{action:'login',input:{}}},res);assert.equal(res.statusCode,502);assert.match(res.body.message,/deployment/);}finally{global.fetch=original;}
});
test('frontend hasil build login lewat REST satu kali dan memakai bootstrap gabungan',async()=>{
  const dom=new JSDOM(fs.readFileSync('dist/index.html','utf8'),{url:'https://app.test',runScripts:'outside-only'});
  const w=dom.window;w.scrollTo=()=>{};w.HTMLElement.prototype.scrollIntoView=()=>{};
  w.HTMLMediaElement.prototype.load=()=>{};w.CSS={escape:s=>s};w.AbortController=AbortController;
  const calls=[];
  w.fetch=async(url,options)=>{
    const body=JSON.parse(options.body);calls.push(body);assert.equal(url,'/api/gas');assert.equal(body.input._bootstrap,true);
    return {ok:true,json:async()=>({success:true,data:{token:'test-session',bootstrap:{user:{email:'user@org.test',role:'USER'},version:'1.2.0',jobs:[],templates:[],users:[],settings:{aiConfigured:true}}}})};
  };
  try{
    w.eval(fs.readFileSync('dist/transport.js','utf8'));w.eval(fs.readFileSync('dist/app.js','utf8'));
    const d=w.document;d.getElementById('loginSubmit').click();assert.match(d.getElementById('loginError').textContent,/email/);
    d.getElementById('loginEmail').value='user@org.test';d.getElementById('loginPassword').value='TestPassword12';
    d.getElementById('loginSubmit').click();d.getElementById('loginSubmit').click();
    await new Promise(resolve=>setTimeout(resolve,40));
    assert.equal(calls.length,1);assert.equal(calls[0].action,'login');assert.equal(w.sessionStorage.getItem('notulenai-token'),'test-session');
    assert.equal(d.getElementById('loginScreen').classList.contains('hidden'),true);assert.equal(d.getElementById('appLayout').classList.contains('hidden'),false);
    assert.equal(d.getElementById('loginSubmit').disabled,false);
  }finally{w.close();}
});
test('transport mengulang pembacaan yang gagal, tetapi tidak pernah mengulang aksi tulis',async()=>{
  for(const action of ['listJobs','createJob']){
    let calls=0;const context={window:{},navigator:{onLine:true},performance:{now:()=>0},AbortController,TypeError,
      setTimeout:fn=>{queueMicrotask(fn);return 1;},clearTimeout:()=>{},fetch:async()=>{calls++;throw new TypeError('Network failed');}};
    vm.runInNewContext(fs.readFileSync('web/transport.js','utf8'),context);
    await assert.rejects(context.window.NotulenAPI.request(action,{}),/Tidak dapat menghubungi server/);
    assert.equal(calls,action==='listJobs'?3:1);
  }
});
test('login menampilkan pesan konfigurasi GAS_API_URL dari proxy tanpa mengulang permintaan',async()=>{
  let calls=0;
  const context={window:{},navigator:{onLine:true},performance:{now:()=>0},AbortController,TypeError,setTimeout,clearTimeout,
    fetch:async()=>{calls++;return {ok:false,status:503,json:async()=>({success:false,message:'Administrator perlu mengisi GAS_API_URL di Vercel.'})};}};
  vm.runInNewContext(fs.readFileSync('web/transport.js','utf8'),context);
  await assert.rejects(context.window.NotulenAPI.request('login',{}),/GAS_API_URL/);
  assert.equal(calls,1);
});
test('PWA hanya melayani cache aset sendiri; API, data eksternal, dan POST tidak di-cache',()=>{
  const listeners={};const context={URL,self:{location:{origin:'https://app.test'},addEventListener:(name,fn)=>listeners[name]=fn}};
  vm.runInNewContext(fs.readFileSync('dist/sw.js','utf8'),context);
  for(const [url,method] of [['https://app.test/api/gas','POST'],['https://app.test/api/gas','GET'],['https://script.google.com/macros/s/id/exec','GET'],['https://app.test/private-data','GET'],['https://app.test/app.js?token=test','GET']]){
    let handled=false;listeners.fetch({request:{url,method,mode:'cors'},respondWith:()=>handled=true});assert.equal(handled,false,url);
  }
});
test('manifest, ukuran PNG, dan frontend Vercel tidak bergantung pada HtmlService',()=>{
  const manifest=JSON.parse(fs.readFileSync('dist/manifest.webmanifest','utf8'));
  assert.equal(manifest.display,'standalone');
  for(const icon of manifest.icons){const png=fs.readFileSync('dist/'+icon.src);const size=Number(icon.sizes.split('x')[0]);assert.equal(png.readUInt32BE(16),size);assert.equal(png.readUInt32BE(20),size);}
  assert.doesNotMatch(fs.readFileSync('dist/app.js','utf8'),/google\.script/);
  assert.doesNotMatch(fs.readFileSync('dist/index.html','utf8'),/<\?!=/);
});

test('proxy menolak GAS_API_URL yang kosong (tanpa URL fallback hardcoded) dan mendukung aksi Google Auth/Drive',async()=>{
  const savedEnv=process.env.GAS_API_URL;
  delete process.env.GAS_API_URL;
  try{
    const res=response();
    await handler({method:'POST',headers:{},body:{action:'authConfig',input:{}}},res);
    assert.equal(res.statusCode,503);
    assert.match(res.body.message,/GAS_API_URL/);
  }finally{process.env.GAS_API_URL=savedEnv||endpoint;}
  process.env.GAS_API_URL=endpoint;
  const original=global.fetch;
  const forwarded=[];
  global.fetch=async(url,options)=>{
    forwarded.push(JSON.parse(options.body));
    return {ok:true,headers:new Headers({'content-type':'application/json'}),json:async()=>({success:true,data:{ok:true}})};
  };
  try{
    for(const action of ['authConfig','loginGoogle','saveUserDrive','exportOutput','saveUserDriveOutput']){
      const res=response();
      await handler({method:'POST',headers:{host:'app.test',origin:'https://app.test'},body:{action,input:{}}},res);
      assert.equal(res.statusCode,200,action);
    }
    const upRes=response();
    await handler({method:'POST',headers:{host:'app.test',origin:'https://app.test'},body:{action:'beginUpload',input:{id:'j1'}}},upRes);
    assert.equal(upRes.statusCode,200);
    assert.equal(forwarded.at(-1).input._origin,'https://app.test');
  }finally{global.fetch=original;}
});
test('transport mengirim _bootstrap pada loginGoogle dan tidak mengulang loginGoogle saat gagal',async()=>{
  let calls=0, sentBody=null;
  const context={window:{},navigator:{onLine:true},performance:{now:()=>0},AbortController,TypeError,
    setTimeout:fn=>{queueMicrotask(fn);return 1;},clearTimeout:()=>{},fetch:async(url,opt)=>{calls++;sentBody=JSON.parse(opt.body);throw new TypeError('Network failed');}};
  vm.runInNewContext(fs.readFileSync('web/transport.js','utf8'),context);
  await assert.rejects(context.window.NotulenAPI.request('loginGoogle',{accessToken:'tok'}),/Tidak dapat menghubungi server/);
  assert.equal(calls,1);assert.equal(sentBody.input._bootstrap,true);
});

test('transport memakai credentials same-origin agar cookie Deployment Protection Vercel tidak ditolak 401',async()=>{
  let opts=null;
  const context={window:{},navigator:{onLine:true},performance:{now:()=>0},AbortController,TypeError,setTimeout,clearTimeout,
    fetch:async(url,options)=>{opts=options;return {ok:false,status:401,json:async()=>{throw new SyntaxError('HTML');}};}};
  vm.runInNewContext(fs.readFileSync('web/transport.js','utf8'),context);
  await assert.rejects(context.window.NotulenAPI.request('login',{}),/401.*Vercel/);
  assert.equal(opts.credentials,'same-origin');
});
