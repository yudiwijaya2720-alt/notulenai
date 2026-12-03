const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const {JSDOM}=require('jsdom');
const {IDBFactory}=require('fake-indexeddb');
function frontend(){
  const dom=new JSDOM(fs.readFileSync('Index.html','utf8'),{url:'https://notulen.test',runScripts:'outside-only',pretendToBeVisual:true});
  const w=dom.window;w.indexedDB=new IDBFactory();w.structuredClone=structuredClone;w.scrollTo=()=>{};w.URL.createObjectURL=()=> 'blob:test';w.URL.revokeObjectURL=()=>{};
  w.HTMLMediaElement.prototype.load=function(){};w.HTMLElement.prototype.scrollIntoView=function(){};
  w.CSS={escape:s=>s};const calls=[];let responder=()=>({});
  const runner={withSuccessHandler(fn){this.success=fn;return this;},withFailureHandler(fn){this.failure=fn;return this;},api(action,input){calls.push({action,input});Promise.resolve().then(()=>responder(action,input)).then(data=>this.success({success:true,data}),e=>this.success({success:false,message:e.message}));}};
  w.google={script:{run:runner}};
  let js=fs.readFileSync('JavaScript.html','utf8').replace(/^<script>\s*/,'').replace(/<\/script>\s*$/,'').replace(/\nbootstrap\(\);\s*$/,'');
  js+='\nwindow.T={S,R,U,esc,formatTime,renderDashboard,renderUserDriveCard,renderHistory,renderSegments,renderPreview,renderOutput,renderSettings,selectSource,selectMedia,localPut,localGet,localAll,removeRecording,loadRecoveries,flushReview,markDirty,startRecording,pauseRecording,stopRecording,recordingSeconds,protectedWork,updateRecorder,savePreview,bootstrap,login,loginWithGoogle,logout,getToken,setToken,navigate,saveJobOutputToUserDrive};';
  w.eval(js);const t=w.T;
  t.S.user={email:'user@org.test',role:'USER'};t.S.settings={maxSeconds:10800,maxFileBytes:2*1024**3,maxPartBytes:24*1024**2,partSeconds:600,aiConfigured:true};
  return {w,t,calls,respond:fn=>responder=fn,close:()=>dom.window.close()};
}
test('riwayat dan preview mengamankan judul atau teks HTML dari data pengguna',()=>{const f=frontend();try{f.t.S.jobs=[{id:'j',title:'<img src=x onerror=alert(1)>',status:'IN_REVIEW',source:'UPLOAD',created:new Date().toISOString(),duration:12}];f.t.renderHistory();assert.equal(f.w.document.querySelector('#historyJobs img'),null);assert.match(f.w.document.getElementById('historyJobs').textContent,/<img/);}finally{f.close();}});
test('render review mengamankan penutup textarea dan atribut pembicara',()=>{const f=frontend();try{f.t.S.job={status:'IN_REVIEW',transcript:{segments:[{id:'s',start:0,end:3,speaker:'"><img src=x>',text:'</textarea><script>alert(1)</script>'}]}};f.t.renderSegments();assert.equal(f.w.document.querySelector('#segments script'),null);assert.equal(f.w.document.querySelector('#segments img'),null);assert.equal(f.w.document.querySelector('[data-edit-text]').value,'</textarea><script>alert(1)</script>');}finally{f.close();}});
test('autosave hanya menyatakan tersimpan sesudah server mengonfirmasi revisi',async()=>{const f=frontend();try{f.t.S.job={id:'j',status:'IN_REVIEW',revision:2,transcript:{segments:[{id:'s',start:0,end:1,speaker:'S1',text:'lama'}]}};f.t.S.dirty=true;f.respond((action,input)=>{assert.equal(action,'saveReview');assert.equal(input.revision,2);assert.equal(f.w.document.getElementById('saveStatus').textContent,'Menyimpan…');return {revision:3};});await f.t.flushReview();assert.equal(f.t.S.dirty,false);assert.equal(f.t.S.job.revision,3);assert.match(f.w.document.getElementById('saveStatus').textContent,/Tersimpan/);}finally{f.close();}});
test('konflik revisi mempertahankan perubahan lokal dan menampilkan gagal simpan',async()=>{const f=frontend();try{f.t.S.job={id:'j',status:'IN_REVIEW',revision:2,transcript:{segments:[]}};f.t.S.dirty=true;f.respond(()=>{throw new Error('Konflik revisi');});await assert.rejects(f.t.flushReview(),/Konflik/);assert.equal(f.t.S.dirty,true);assert.match(f.w.document.getElementById('saveStatus').textContent,/Gagal/);}finally{f.close();}});
test('perubahan yang terjadi ketika save berjalan dikirim dengan revisi baru',async()=>{const f=frontend();try{f.t.S.job={id:'j',status:'IN_REVIEW',revision:1,transcript:{segments:[{text:'pertama'}]}};f.t.S.dirty=true;let count=0;f.respond((action,input)=>{count++;if(count===1){f.t.S.job.transcript.segments[0].text='kedua';f.t.S.editSequence++;}return {revision:input.revision+1};});await f.t.flushReview();assert.equal(f.calls.length,2);assert.equal(f.calls[0].input.transcript.segments[0].text,'pertama');assert.equal(f.calls[1].input.transcript.segments[0].text,'kedua');assert.equal(f.calls[1].input.revision,2);assert.equal(f.t.S.dirty,false);}finally{f.close();}});
test('IndexedDB menyimpan bagian secara terpisah dan menghapus hanya sesi sasaran',async()=>{const f=frontend();try{await f.t.localPut({id:'r1',kind:'recording',owner:'user@org.test'});await f.t.localPut({id:'r1-0',recordingId:'r1',sequence:0,bytes:[1]});await f.t.localPut({id:'r2',kind:'recording',owner:'user@org.test'});await f.t.removeRecording('r1');const all=await f.t.localAll();assert.equal(all.length,1);assert.equal(all[0].id,'r2');}finally{f.close();}});
test('pemulihan lokal tidak menampilkan rekaman akun lain',async()=>{const f=frontend();try{await f.t.localPut({id:'r1',kind:'recording',owner:'other@org.test',created:new Date().toISOString(),duration:2,mime:'audio/ogg'});await f.t.loadRecoveries();assert.equal(f.w.document.querySelector('[data-recover]'),null);assert.ok(f.w.document.getElementById('recoveryPanel').classList.contains('hidden'));}finally{f.close();}});
test('perekam menghitung durasi aktif dan tidak memasukkan jeda',()=>{const f=frontend();try{let clock=1000;Object.defineProperty(f.w.performance,'now',{value:()=>clock});f.t.R.recorder={state:'recording',pause(){this.state='paused';},resume(){this.state='recording';}};f.t.R.started=1000;clock=6000;f.t.pauseRecording();assert.equal(f.t.recordingSeconds(),5);clock=10000;assert.equal(f.t.recordingSeconds(),5);f.t.pauseRecording();clock=12000;assert.equal(f.t.recordingSeconds(),7);assert.equal(f.w.document.getElementById('pauseRecord').textContent,'Jeda');}finally{f.close();}});
test('start rekam memerlukan persetujuan sebelum MediaRecorder dibuat',async()=>{const f=frontend();try{await assert.rejects(f.t.startRecording(),/persetujuan/);assert.equal(f.t.R.recorder,null);}finally{f.close();}});
test('review melakukan paginasi 40 segmen agar media panjang tidak merender sekaligus',()=>{const f=frontend();try{f.t.S.job={status:'IN_REVIEW',transcript:{segments:Array.from({length:1500},(_,i)=>({id:'s'+i,start:i,end:i+1,speaker:'S1',text:'Ucapan '+i}))}};f.t.renderSegments();assert.equal(f.w.document.querySelectorAll('[data-segment]').length,40);f.t.S.segmentPage=37;f.t.renderSegments();assert.equal(f.w.document.querySelectorAll('[data-segment]').length,20);}finally{f.close();}});
test('preview tabel memakai input terstruktur dan menyimpan tipe data',async()=>{const f=frontend();try{f.t.S.templates=[{id:'t',schema:[{key:'judul_rapat',type:'text',required:true},{key:'keputusan',type:'list'},{key:'tindak_lanjut',type:'table',columns:['uraian','pic']}]}];f.t.S.job={id:'j',templateId:'t',previewVersion:1,transcript:{segments:[]},preview:{fields:{judul_rapat:'Rapat',keputusan:['A'],tindak_lanjut:[{uraian:'Laporan',pic:null}]},flags:[],evidence:[]}};f.t.renderPreview();f.w.document.querySelector('[data-preview-table][data-col="pic"]').value='Budi';f.respond((action,input)=>{assert.equal(action,'savePreview');assert.equal(input.fields.tindak_lanjut[0].pic,'Budi');assert.deepEqual(Array.from(input.fields.keputusan),['A']);return {previewVersion:2};});await f.t.savePreview();assert.equal(f.t.S.job.previewVersion,2);}finally{f.close();}});
test('halaman pengguna biasa tidak menampilkan kontrol administrator',()=>{const f=frontend();try{f.t.renderSettings();assert.ok(f.w.document.getElementById('adminSettings').classList.contains('hidden'));}finally{f.close();}});
test('bootstrap tanpa token menampilkan halaman login dan menyembunyikan workspace',async()=>{
  const f=frontend();
  try{
    f.t.setToken('');await f.t.bootstrap();
    assert.equal(f.w.document.getElementById('loginScreen').classList.contains('hidden'),false);
    assert.equal(f.w.document.getElementById('appLayout').classList.contains('hidden'),true);
    assert.equal(f.calls.length,0);
  }finally{f.close();}
});
test('form login memanggil endpoint login, menyimpan token, dan membuka workspace',async()=>{
  const f=frontend();
  try{
    f.respond((action,input)=>{
      if(action==='login'){assert.equal(input.email,'admin@org.test');assert.equal(input.password,'AdminPass12');return {token:'tok-123',user:{email:'admin@org.test',role:'ADMIN'}};}
      if(action==='bootstrap'){assert.equal(input._token,'tok-123');return {user:{email:'admin@org.test',role:'ADMIN'},version:'1.2.0',jobs:[],templates:[],settings:f.t.S.settings,users:[{email:'admin@org.test',role:'ADMIN',active:true,hasPassword:true}]};}
      return {};
    });
    f.w.document.getElementById('loginEmail').value='admin@org.test';
    f.w.document.getElementById('loginPassword').value='AdminPass12';
    await f.t.login({preventDefault(){}});
    assert.equal(f.t.getToken(),'tok-123');
    assert.equal(f.w.document.getElementById('loginScreen').classList.contains('hidden'),true);
    assert.equal(f.w.document.getElementById('appLayout').classList.contains('hidden'),false);
    assert.equal(f.w.document.getElementById('adminSettings').classList.contains('hidden'),false);
    assert.match(f.w.document.getElementById('userList').textContent,/Password aktif/);
  }finally{f.close();}
});
test('admin dapat mengganti password dan hak akses pengguna melalui form akses pengguna',async()=>{
  const f=frontend();
  try{
    f.t.setToken('tok-admin');
    f.t.S.user={email:'admin@org.test',role:'ADMIN'};
    f.t.S.users=[{email:'user@org.test',role:'USER',active:true,hasPassword:false}];
    f.t.renderSettings();
    assert.match(f.w.document.getElementById('userList').textContent,/Belum ada password/);
    f.w.document.querySelector('[data-edit-user="user@org.test"]').click();
    assert.equal(f.w.document.getElementById('userEmail').readOnly,true);
    f.w.document.getElementById('userRole').value='TEMPLATE_ADMIN';
    f.w.document.getElementById('userPassword').value='PassBaru123';
    f.respond((action,input)=>{
      assert.equal(action,'saveUser');
      assert.equal(input._token,'tok-admin');
      assert.equal(input.email,'user@org.test');
      assert.equal(input.role,'TEMPLATE_ADMIN');
      assert.equal(input.password,'PassBaru123');
      return {users:[{email:'user@org.test',role:'TEMPLATE_ADMIN',active:true,hasPassword:true}]};
    });
    f.w.document.getElementById('userForm').dispatchEvent(new f.w.Event('submit',{bubbles:true,cancelable:true}));
    await new Promise(r=>setTimeout(r,20));
    assert.match(f.w.document.getElementById('userList').textContent,/Admin Template/);
    assert.match(f.w.document.getElementById('userList').textContent,/Password aktif/);
  }finally{f.close();}
});
test('menu pengaturan hanya tampil dan dapat diakses oleh Admin Sistem',async()=>{
  const f=frontend();
  try{
    for(const role of ['USER','TEMPLATE_ADMIN']){
      f.t.S.user={email:'user@org.test',role};
      f.t.renderSettings();
      assert.equal(f.w.document.getElementById('navSettings').classList.contains('hidden'),true);
      await f.t.navigate('settings');
      assert.equal(f.w.document.getElementById('page-settings').classList.contains('active'),false);
      assert.equal(f.w.document.getElementById('page-home').classList.contains('active'),true);
    }
    f.t.S.user={email:'admin@org.test',role:'ADMIN'};
    f.t.renderSettings();
    assert.equal(f.w.document.getElementById('navSettings').classList.contains('hidden'),false);
    await f.t.navigate('settings');
    assert.equal(f.w.document.getElementById('page-settings').classList.contains('active'),true);
  }finally{f.close();}
});

test('login Google memverifikasi token, auto-register, membuat folder NotulenAI di Drive pengguna, dan menampilkan instruksi',async()=>{
  const f=frontend();
  try{
    f.t.setToken('');
    f.w.google.accounts={oauth2:{initTokenClient:cfg=>({requestAccessToken:()=>cfg.callback({access_token:'ya29.user-drive',expires_in:3500,scope:'openid email profile https://www.googleapis.com/auth/drive.file'})})}};
    const driveCalls=[];
    f.w.fetch=async(url,opt)=>{
      driveCalls.push({url,method:opt?.method||'GET'});
      if(url.includes('/drive/v3/files?q='))return {ok:true,json:async()=>({files:[]})};
      if(url.includes('/drive/v3/files?fields=id,name'))return {ok:true,json:async()=>({id:'folder-user-12345',name:'NotulenAI'})};
      return {ok:false,status:404};
    };
    f.respond((action,input)=>{
      if(action==='authConfig')return {googleAuthEnabled:true,googleClientId:'cid-test.apps.googleusercontent.com',autoRegister:true};
      if(action==='loginGoogle'){
        assert.equal(input.accessToken,'ya29.user-drive');
        return {token:'tok-google',user:{email:'pengguna@gmail.com',role:'USER'},authMethod:'GOOGLE',driveGranted:true,autoRegistered:true,
          bootstrap:{user:{email:'pengguna@gmail.com',role:'USER'},userDrive:null,version:'1.2.0',jobs:[],templates:[],users:[],settings:{aiConfigured:true,googleAuthEnabled:true,googleClientId:'cid-test.apps.googleusercontent.com',googleAutoRegister:true}}};
      }
      if(action==='saveUserDrive'){
        assert.equal(input.folderId,'folder-user-12345');
        return {folderId:'folder-user-12345',folderName:'NotulenAI',folderUrl:'https://drive.google.com/drive/folders/folder-user-12345'};
      }
      return {};
    });
    await f.t.loginWithGoogle();
    await new Promise(r=>setTimeout(r,30));
    assert.equal(f.t.getToken(),'tok-google');
    assert.equal(f.w.document.getElementById('loginScreen').classList.contains('hidden'),true);
    assert.equal(f.w.document.getElementById('appLayout').classList.contains('hidden'),false);
    assert.match(f.w.document.getElementById('userDriveBadge').textContent,/Terhubung aktif/);
    assert.match(f.w.document.getElementById('userDriveStatus').textContent,/NotulenAI/);
    assert.match(f.w.document.getElementById('userDriveGuidePanel').textContent,/Instruksi Menggunakan Google Drive Anda/);
    assert.equal(driveCalls.length,2);
  }finally{f.close();}
});
test('output panel menyediakan tombol Simpan ke Drive Saya dan menyalin Docs, PDF, DOCX ke Google Drive pengguna',async()=>{
  const f=frontend();
  try{
    f.t.S.googleAuth={clientId:'cid-test',accessToken:'ya29.active-tok',expiresAt:Date.now()+3600000,email:'user@org.test',scope:'https://www.googleapis.com/auth/drive.file'};
    f.t.S.userDrive={folderId:'1UserFolder12345',folderName:'NotulenAI',folderUrl:'https://drive.google.com/drive/folders/1UserFolder12345'};
    f.t.S.job={id:'job-9',title:'Rapat Evaluasi',status:'COMPLETED',revision:1,output:{docId:'srv-doc',pdfId:'srv-pdf',docxId:'srv-docx',revision:1,templateVersion:1}};
    f.t.renderOutput();
    assert.match(f.w.document.getElementById('outputPanel').textContent,/Simpan ke Google Drive Saya/);
    let uploadCount=0;
    f.w.fetch=async(url,opt)=>{
      if(url.includes('/drive/v3/files/1UserFolder12345'))return {ok:true,json:async()=>({id:'1UserFolder12345',name:'NotulenAI',trashed:false})};
      if(url.includes('/upload/drive/v3/files?uploadType=multipart')){uploadCount++;return {ok:true,json:async()=>({id:'1UploadedFile00'+uploadCount})};}
      return {ok:false,status:404};
    };
    f.respond((action,input)=>{
      if(action==='exportOutput')return {format:input.format,fileName:'Rapat_Evaluasi.'+input.format,mimeType:input.format==='pdf'?'application/pdf':'application/vnd.openxmlformats-officedocument.wordprocessingml.document',base64:'SGVsbG8=',size:5,revision:1};
      if(action==='saveUserDriveOutput'){
        assert.equal(input.folderId,'1UserFolder12345');
        assert.ok(input.docId&&input.pdfId&&input.docxId);
        return {userDriveOutput:{folderId:input.folderId,folderName:input.folderName,folderUrl:'https://drive.google.com/drive/folders/'+input.folderId,docId:input.docId,docUrl:'https://docs.google.com/document/d/'+input.docId+'/edit',pdfId:input.pdfId,pdfUrl:'https://drive.google.com/file/d/'+input.pdfId+'/view',docxId:input.docxId,docxUrl:'https://drive.google.com/file/d/'+input.docxId+'/view',revision:1}};
      }
      return {};
    });
    await f.t.saveJobOutputToUserDrive('job-9');
    assert.equal(uploadCount,3);
    assert.match(f.w.document.getElementById('outputPanel').textContent,/Tersimpan di Google Drive Anda/);
    assert.match(f.w.document.getElementById('outputPanel').innerHTML,/Buka Docs Saya/);
  }finally{f.close();}
});
