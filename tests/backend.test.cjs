const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');
const crypto=require('node:crypto');

function harness(){
  const sheets={},files=new Map(),cache=new Map(),properties={SPREADSHEET_ID:'db',ROOT_FOLDER_ID:'root',ADMIN_EMAIL:'admin@org.test',GEMINI_API_KEY:'secret-key',GEMINI_MODEL:'gemini-2.5-flash'};
  let active='user@org.test',sequence=0;
  const headers={Jobs:['id','owner','status','updated','payload'],Templates:['id','owner','visibility','name','docId','version','schema'],Users:['email','role','active'],AuditLog:['at','actor','job','action','result']};
  for(const [name,h] of Object.entries(headers))sheets[name]=[h];
  sheets.Users.push(['admin@org.test','ADMIN','true'],['user@org.test','USER','true'],['other@org.test','USER','true']);
  const sheet=name=>({getDataRange:()=>({getValues:()=>structuredClone(sheets[name])}),appendRow:row=>sheets[name].push(row),setFrozenRows:()=>{},
    getRange:(row,col,n,m)=>({setValues:values=>{for(let i=0;i<n;i++){sheets[name][row+i-1]??=[];for(let j=0;j<m;j++)sheets[name][row+i-1][col+j-1]=values[i][j];}}}),deleteRow:row=>sheets[name].splice(row-1,1)});
  const makeFile=(id,text='')=>{let content=text;const file={getId:()=>id,setContent:value=>{content=value;},getBlob:()=>({getDataAsString:()=>content,getBytes:()=>[1,2,3]}),setTrashed:()=>{},getAccess:()=> 'VIEW',getName:()=>id,moveTo:()=>{},addEditor:()=>{}};files.set(id,file);return file;};
  const folder=id=>({getId:()=>id,getUrl:()=>id,addViewer:()=>{},createFolder:()=>folder('folder-'+(++sequence)),createFile:(name,text)=>makeFile('file-'+(++sequence),text)});
  const context=vm.createContext({console,Set,Map,Date,JSON,Math,Number,String,Object,Array,RegExp,
    Session:{getActiveUser:()=>({getEmail:()=>active}),getEffectiveUser:()=>({getEmail:()=>properties.ADMIN_EMAIL})},
    PropertiesService:{getScriptProperties:()=>({getProperty:k=>properties[k]||null,setProperty:(k,v)=>properties[k]=v,setProperties:v=>Object.assign(properties,v),deleteProperty:k=>delete properties[k]})},
    SpreadsheetApp:{create:()=>makeFile('db'),openById:()=>({getSheetByName:n=>sheets[n]?sheet(n):null,insertSheet:n=>{sheets[n]=[];return sheet(n);},getUrl:()=>'https://docs.google.com/spreadsheets/d/db'})},
    LockService:{getScriptLock:()=>({waitLock:()=>{},releaseLock:()=>{}})},
    Utilities:{getUuid:()=> 'uuid-'+(++sequence),DigestAlgorithm:{SHA_256:'SHA_256'},
      computeDigest:(alg,v)=>Array.from(crypto.createHash('sha256').update(String(v)).digest()),
      computeHmacSha256Signature:(v,k)=>Array.from(crypto.createHmac('sha256',String(k)).update(String(v)).digest()),
      base64Encode:d=>Buffer.from(Array.isArray(d)?d:String(d)).toString('base64'),
      base64EncodeWebSafe:d=>Buffer.from(Array.isArray(d)?d:String(d)).toString('base64url'),
      base64DecodeWebSafe:s=>Array.from(Buffer.from(String(s),'base64url')),
      newBlob:b=>({getDataAsString:()=>Buffer.from(b).toString('utf8')})},
    DriveApp:{createFolder:()=>folder('root'),getFolderById:folder,getFileById:id=>{if(!files.has(id))throw new Error('File missing: '+id);return files.get(id);},Permission:{NONE:'NONE'}},
    CacheService:{getScriptCache:()=>({get:k=>cache.has(k)?cache.get(k):null,put:(k,v)=>cache.set(k,String(v)),remove:k=>cache.delete(k)})},
    ScriptApp:{getProjectTriggers:()=>[],newTrigger:()=>({timeBased:()=>({everyMinutes:()=>({create:()=>{}})})})},
    UrlFetchApp:{fetch:()=>{throw new Error('Panggilan jaringan tidak diharapkan.');}},
    DocumentApp:{ElementType:{TABLE:'TABLE'},ParagraphHeading:{TITLE:'TITLE',HEADING2:'HEADING2'},create:()=>{const f=makeFile('doc-'+(++sequence));return {getId:()=>f.getId(),getBody:()=>({appendParagraph:()=>({setHeading:()=>{}}),appendTable:()=>{},getText:()=>'{{judul_rapat}}'}),getHeader:()=>null,getFooter:()=>null,saveAndClose:()=>{}};}},
  });
  vm.runInContext(fs.readFileSync('Kode.gs','utf8'),context);
  const actor={email:'user@org.test',role:'USER'};
  function seed(overrides={}){
    const job={id:'job-1',owner:actor.email,title:'Rapat',date:'2026-11-26',language:'Indonesia',source:'UPLOAD',duration:60,status:'IN_REVIEW',parts:[{index:0,ready:true,transcriptId:'part'}],folderId:'folder',created:new Date().toISOString(),updated:new Date().toISOString(),revision:2,reviewedRevision:null,outputs:[],...overrides};
    sheets.Jobs.push([job.id,job.owner,job.status,job.updated,JSON.stringify(job)]);return job;
  }
  function template(){const schema=[{key:'judul_rapat',type:'text',required:true,columns:[]},{key:'keputusan',type:'list',columns:[]},{key:'tindak_lanjut',type:'table',columns:['uraian','pic']}];
    sheets.Templates.push(['t1','admin@org.test','ORG','Standar','doc',1,JSON.stringify(schema)]);return schema;}
  return {c:context,sheets,files,properties,actor,seed,template,makeFile,setActive:v=>active=v,job:()=>context.readJob_('job-1')};
}
function transcript(){return {segments:[{id:'s1',start:0,end:20,speaker:'S1',text:'Anggaran ditinjau.'},{id:'s2',start:21,end:50,speaker:'S2',text:'Budi menyiapkan laporan.'}]};}

function rest(h,body){
  h.c.ContentService={MimeType:{JSON:'application/json'},createTextOutput:text=>({setMimeType:()=>JSON.parse(text)})};
  return h.c.doPost({postData:{contents:typeof body==='string'?body:JSON.stringify(body)}});
}
test('REST dinonaktifkan secara default dan memvalidasi JSON serta input',()=>{
  const h=harness();assert.equal(rest(h,{action:'bootstrap',input:{}}).success,false);
  h.properties.REST_API_ENABLED='true';
  for(const value of ['{',null,[],{action:'bootstrap',input:[]},{action:4,input:{}}])assert.equal(rest(h,value).success,false);
  assert.match(rest(h,{action:'bootstrap',input:{}}).message,/Sesi/);
  assert.equal(rest(h,{action:'setupAppEnvironment',input:{}}).success,false);
});
test('REST login mempertahankan sesi, bootstrap gabungan, dan pembatasan pemilik',()=>{
  const h=harness();h.properties.REST_API_ENABLED='true';h.c.setPassword_('user@org.test','TestPassword12');h.seed();
  const result=rest(h,{action:'login',input:{email:'user@org.test',password:'TestPassword12',_bootstrap:true}});
  assert.equal(result.success,true);assert.ok(result.data.token);assert.equal(result.data.bootstrap.user.role,'USER');assert.equal(result.data.bootstrap.jobs.length,1);
  assert.ok(!JSON.stringify(result.data.bootstrap).includes(h.properties.GEMINI_API_KEY));assert.ok(result.ms>=0);
  h.c.setPassword_('other@org.test','OtherPassword12');const other=rest(h,{action:'login',input:{email:'other@org.test',password:'OtherPassword12'}});
  assert.equal(rest(h,{action:'getJob',input:{_token:other.data.token,id:'job-1'}}).success,false);
  assert.equal(rest(h,{action:'saveUser',input:{_token:result.data.token,email:'new@org.test',role:'ADMIN'}}).success,false);
});

test('API menolak identitas kosong, pengguna nonaktif dan aksi di luar allowlist',()=>{
  const h=harness();h.setActive('');assert.equal(h.c.api('bootstrap').success,false);
  h.setActive('unknown@org.test');assert.equal(h.c.api('bootstrap').success,false);
  h.setActive('user@org.test');assert.equal(h.c.api('__proto__').success,false);assert.equal(h.c.api('constructor').success,false);
});
test('setiap pembacaan job membatasi akses pemilik walaupun ID diketahui',()=>{const h=harness();h.seed();assert.throws(()=>h.c.readJob_('job-1',{email:'other@org.test'}),/akses ditolak/);assert.equal(h.c.listJobs_({email:'other@org.test'}).length,0);});
test('job memerlukan persetujuan, durasi valid, dan judul',()=>{const h=harness();for(const q of [{consent:false},{consent:true,title:'Rapat',source:'UPLOAD',duration:0},{consent:true,title:'Rapat',source:'UPLOAD',duration:10801}])assert.throws(()=>h.c.createJob_(h.actor,q));});
test('pembuatan job menyimpan sumber rekam dan persetujuan',()=>{const h=harness();const j=h.c.createJob_(h.actor,{title:'Rapat harian',source:'RECORDING',consent:true,duration:45});assert.equal(j.source,'RECORDING');assert.equal(j.status,'DRAFT');assert.equal(h.sheets.Jobs.length,2);});
test('transkrip menolak timestamp buruk, ID duplikat, dan urutan salah',()=>{const h=harness();for(const edit of [d=>d.segments[0].start=-1,d=>d.segments[1].id='s1',d=>{d.segments[0].start=10;d.segments[1].start=0;},d=>d.segments[1].end=99]){const d=transcript();edit(d);assert.throws(()=>h.c.validTranscript_(d,60));}assert.doesNotThrow(()=>h.c.validTranscript_(transcript(),60));});
test('saveReview melakukan versi optimistis dan menolak edit setelah dikunci',()=>{const h=harness();h.seed();const result=h.c.saveReview_(h.actor,{id:'job-1',revision:2,transcript:transcript()});assert.equal(result.revision,3);assert.equal(h.job().revision,3);assert.throws(()=>h.c.saveReview_(h.actor,{id:'job-1',revision:2,transcript:transcript()}),/Konflik/);h.c.approveReview_(h.actor,{id:'job-1',revision:3});assert.equal(h.job().status,'REVIEWED');assert.throws(()=>h.c.saveReview_(h.actor,{id:'job-1',revision:3,transcript:transcript()}),/Buka kembali/);});
test('persetujuan review ditolak jika potongan belum lengkap',()=>{const h=harness();h.seed({parts:[{index:0,ready:true}]});assert.throws(()=>h.c.approveReview_(h.actor,{id:'job-1',revision:2}),/potongan/);});
test('reopen mencabut persetujuan dan menandai versi terdahulu',()=>{const h=harness();h.seed({status:'COMPLETED',reviewedId:'reviewed',reviewedRevision:2,output:{revision:2},outputs:[{revision:2}],previewId:'preview',previewVersion:1});h.c.reopenReview_(h.actor,{id:'job-1'});const j=h.job();assert.equal(j.status,'IN_REVIEW');assert.equal(j.reviewedRevision,null);assert.equal(j.output.stale,true);assert.equal(j.previewId,'');});
test('format tidak dapat dipanggil melewati gerbang review',()=>{const h=harness();h.seed();assert.throws(()=>h.c.formatJob_(h.actor,{id:'job-1',templateId:'t1'}),/review/);});
test('upload harus berurutan dan file resume harus identik',()=>{const h=harness();h.seed({status:'UPLOADING',parts:[{index:0,ready:true,size:100,fingerprint:'original',duration:60,offset:0}]});
  assert.throws(()=>h.c.beginUpload_(h.actor,{id:'job-1',index:3,size:100,duration:60,offset:0,mime:'audio/ogg'}),/berurutan/);
  assert.throws(()=>h.c.beginUpload_(h.actor,{id:'job-1',index:0,size:100,duration:60,offset:0,mime:'audio/ogg',fingerprint:'different'}),/File berbeda/);
  assert.equal(h.c.beginUpload_(h.actor,{id:'job-1',index:0,size:100,duration:60,offset:0,mime:'audio/ogg',fingerprint:'original'}).ready,true);
});
test('queue menolak celah timestamp dan upload belum lengkap',()=>{const h=harness();h.seed({status:'UPLOADING',parts:[{index:0,ready:false,duration:60,offset:0}]});assert.throws(()=>h.c.queueJob_(h.actor,{id:'job-1'}),/belum selesai/);
  h.c.mutate_(h.actor,'job-1',j=>{j.parts[0].ready=true;j.parts[0].offset=4;});assert.throws(()=>h.c.queueJob_(h.actor,{id:'job-1'}),/konsisten/);
});
test('queue idempoten dan mempertahankan job yang sudah antre',()=>{const h=harness();h.seed({status:'UPLOADING',parts:[{index:0,ready:true,duration:60,offset:0}]});h.c.queueJob_(h.actor,{id:'job-1'});h.c.queueJob_(h.actor,{id:'job-1'});assert.equal(h.job().status,'QUEUED');});
test('preview menolak field asing dan tipe tabel/list salah',()=>{const h=harness(),schema=h.template(),j={schema};const p={fields:{judul_rapat:'Rapat',keputusan:['Setuju'],tindak_lanjut:[]},evidence:[]};assert.doesNotThrow(()=>h.c.validPreview_(p,j));assert.throws(()=>h.c.validPreview_({...p,fields:{...p.fields,asing:'x'}},j),/di luar/);assert.throws(()=>h.c.validPreview_({...p,fields:{...p.fields,tindak_lanjut:'x'}},j),/Tabel/);});
test('grounding membuang bukti segmen palsu dan menandai setiap butir tanpa sumber',()=>{const h=harness(),schema=h.template(),p={fields:{judul_rapat:'Rapat',keputusan:['Setuju'],tindak_lanjut:[{uraian:'Tugas'}]},evidence:[{field:'keputusan[0]',segmentIds:['fake']} ]};h.c.verifyPreview_(p,{schema},transcript().segments);assert.equal(p.evidence.length,0);assert.ok(p.flags.some(x=>x.field==='keputusan[0]'));assert.ok(p.flags.some(x=>x.field==='tindak_lanjut[0]'));});
test('publish mensyaratkan versi preview, konfirmasi, dan field wajib',()=>{const h=harness(),schema=h.template();h.seed({status:'FORMATTED_PREVIEW',reviewedRevision:2,previewVersion:3,previewId:'p',schema});h.makeFile('p',JSON.stringify({fields:{judul_rapat:null,keputusan:[],tindak_lanjut:[]},evidence:[]}));assert.throws(()=>h.c.publish_(h.actor,{id:'job-1',previewVersion:2,confirmed:true}),/sesuai/);assert.throws(()=>h.c.publish_(h.actor,{id:'job-1',previewVersion:3,confirmed:false}),/Konfirmasi/);assert.throws(()=>h.c.publish_(h.actor,{id:'job-1',previewVersion:3,confirmed:true}),/wajib/);});
test('worker tidak menimpa pembatalan pengguna',()=>{const h=harness();h.seed({status:'TRANSCRIBING',lease:'lease-1'});const snapshot=h.job();h.c.cancelJob_(h.actor,{id:'job-1'});snapshot.status='IN_REVIEW';assert.equal(h.c.commitWorker_(snapshot),false);assert.equal(h.job().status,'CANCELED');});
test('worker retry memakai backoff dan berhenti pada kegagalan ketiga',()=>{const h=harness();h.seed({status:'TRANSCRIBING',lease:'one',attempts:0,stage:'TRANSCRIBE'});for(let i=1;i<=3;i++){const j=h.job();j.lease='lease-'+i;h.c.putJob_(j);h.c.workerError_(j,new Error('API tidak tersedia'));}assert.equal(h.job().status,'NEEDS_ATTENTION');assert.equal(h.job().attempts,3);});
test('lease yang berulang kali kedaluwarsa tidak diproses selamanya',()=>{const h=harness();h.seed({status:'TRANSCRIBING',lease:'old',leaseUntil:1,attempts:2});assert.equal(h.c.claimJob_(),null);assert.equal(h.job().status,'NEEDS_ATTENTION');});
test('getRawSegment mengembalikan teks asli, tetap memeriksa pemilik',()=>{const h=harness();h.seed({rawId:'raw'});h.makeFile('raw',JSON.stringify(transcript()));assert.equal(h.c.getRawSegment_(h.actor,{id:'job-1',segmentId:'s1'}).text,'Anggaran ditinjau.');assert.throws(()=>h.c.getRawSegment_({email:'other@org.test'},{id:'job-1',segmentId:'s1'}),/akses ditolak/);});
test('pengaturan/akun hanya admin dan akun operasional tidak dapat dinonaktifkan',()=>{const h=harness();assert.throws(()=>h.c.saveSettings_(h.actor,{model:'gemini-2.5-flash',retentionDays:90}),/administrator/);assert.throws(()=>h.c.saveUser_({email:'admin@org.test',role:'ADMIN'},{email:'admin@org.test',role:'USER',active:false}),/harus tetap/);});
test('pesan kegagalan tidak membocorkan API key atau URL sesi',()=>{const h=harness();const text=h.c.safeError_(new Error('secret-key https://example.test/upload?secret=123'));assert.ok(!text.includes('secret-key'));assert.ok(!text.includes('https://'));});
test('helper sel melindungi input yang diawali formula',()=>{const h=harness();assert.equal(h.c.cell_('=IMPORTXML("x")'),'\'=IMPORTXML("x")');assert.equal(h.c.cell_('rapat'),'rapat');});
test('parser template mengelompokkan kolom tabel dan menolak sintaks # lama',()=>{const h=harness();const doc=text=>({getBody:()=>({getText:()=>text})});const fields=h.c.templateSchema_(doc('{{judul_rapat}} {{tindak_lanjut.uraian}} {{tindak_lanjut.pic}}'));assert.equal(fields.length,2);assert.deepEqual(Array.from(fields[1].columns),['uraian','pic']);assert.throws(()=>h.c.templateSchema_(doc('{{judul_rapat}} {{#tindak_lanjut.no}}')),/tanpa penanda/);});
test('permintaan hapus memerlukan konfirmasi dan masuk antrean',()=>{const h=harness();h.seed();assert.throws(()=>h.c.deleteJob_(h.actor,{id:'job-1'}),/Konfirmasi/);h.c.deleteJob_(h.actor,{id:'job-1',confirmed:true,keepOutputs:true});assert.equal(h.job().status,'DELETE_PENDING');assert.equal(h.job().keepOutputs,true);});
test('penyusunan dan verifikasi berjalan pada tick terpisah sebelum preview diterbitkan',()=>{
  const h=harness(),schema=h.template();h.makeFile('review',JSON.stringify(transcript()));h.seed({status:'FORMATTING',stage:'WRITE',reviewedId:'review',reviewedRevision:2,schema,mapIndex:0,mapFiles:[],previewVersion:0,style:'formal',detail:'standar'});
  let calls=0;h.c.aiJson_=()=>{calls++;return calls===1?{fields:{judul_rapat:'Rapat',keputusan:['Anggaran ditinjau'],tindak_lanjut:[{uraian:'Laporan',pic:'Budi'}]},evidence:[{field:'keputusan[0]',segmentIds:['s1']},{field:'tindak_lanjut[0]',segmentIds:['s2']}]}:{flags:[]};};
  const job=h.job();h.c.writeStep_(job);assert.equal(calls,1);assert.equal(job.stage,'VERIFY');assert.equal(job.status,'FORMATTING');assert.equal(job.previewVersion,0);
  h.c.writeStep_(job);assert.equal(calls,2);assert.equal(job.status,'FORMATTED_PREVIEW');assert.equal(job.previewVersion,1);assert.equal(h.c.readJson_(job.previewId).verifiedByAI,true);
});
test('penggabungan transkrip menerapkan offset tanpa menyamakan speaker antarbagian',()=>{
  const h=harness();h.makeFile('part-a',JSON.stringify({segments:[{id:'p0s0',start:0,end:5,speaker:'S1',text:'Bagian satu'}]}));h.makeFile('part-b',JSON.stringify({segments:[{id:'p1s0',start:0,end:5,speaker:'S1',text:'Bagian dua'}]}));
  const j=h.seed({duration:120,parts:[{index:0,offset:0,duration:60,transcriptId:'part-a'},{index:1,offset:60,duration:60,transcriptId:'part-b'}]});h.c.assemble_(j);const reviewed=h.c.readJson_(j.reviewedId);assert.equal(reviewed.segments[1].start,60);assert.notEqual(reviewed.segments[0].speaker,reviewed.segments[1].speaker);assert.equal(j.status,'IN_REVIEW');assert.equal(j.reviewedRevision,null);
});
test('penggantian placeholder mempertahankan nilai dollar, backslash dan atribut gaya',()=>{
  const h=harness();let value='Biaya {{ringkasan}} selesai';const attributes={BOLD:true};
  const text={asText(){return this;},getAttributes:()=>attributes,deleteText:(a,b)=>{value=value.slice(0,a)+value.slice(b+1);},insertText:(a,s)=>{value=value.slice(0,a)+s+value.slice(a);},setAttributes:(a,b,attrs)=>assert.equal(attrs.BOLD,true)};
  const body={findText:(pattern,previous)=>{if(previous)return null;const m=value.match(new RegExp(pattern));return m?{getElement:()=>text,getStartOffset:()=>m.index,getEndOffsetInclusive:()=>m.index+m[0].length-1}:null;}};
  h.c.literalReplace_(body,'\\{\\{ringkasan\\}\\}','$1 \\ dana');assert.equal(value,'Biaya $1 \\ dana selesai');
});
test('safeError menyensor GEMINI_API_KEY dan GROQ_API_KEY',()=>{
  const h=harness();h.properties.GROQ_API_KEY='gsk-rahasia-123';
  const text=h.c.safeError_(new Error('Gagal secret-key dan gsk-rahasia-123 ke https://api.groq.com/openai/v1/chat/completions'));
  assert.ok(!text.includes('secret-key'));assert.ok(!text.includes('gsk-rahasia-123'));assert.ok(!text.includes('https://'));
});
test('aiJson memakai Gemini saat sukses dan beralih ke Groq saat Gemini gagal atau limit',()=>{
  const h=harness();h.properties.GROQ_API_KEY='gsk-test';
  const calls=[];
  h.c.UrlFetchApp.fetch=(url,opt)=>{
    calls.push({url,opt});
    if(url.includes('generativelanguage.googleapis.com'))return {getResponseCode:()=>200,getContentText:()=>JSON.stringify({candidates:[{finishReason:'STOP',content:{parts:[{text:'{"ok":"gemini"}'}]}}]})};
    throw new Error('Tidak boleh memanggil Groq saat Gemini sukses');
  };
  assert.deepEqual(h.c.aiJson_('Prompt tes'),{ok:'gemini'});assert.equal(calls.length,1);
  calls.length=0;
  h.c.UrlFetchApp.fetch=(url,opt)=>{
    calls.push({url,opt});
    if(url.includes('generativelanguage.googleapis.com'))return {getResponseCode:()=>429,getContentText:()=>'{}'};
    if(url.includes('api.groq.com/openai/v1/chat/completions')){
      const body=JSON.parse(opt.payload);assert.equal(body.model,'llama-3.3-70b-versatile');assert.equal(body.response_format.type,'json_object');
      assert.equal(opt.headers.Authorization,'Bearer gsk-test');
      return {getResponseCode:()=>200,getContentText:()=>JSON.stringify({choices:[{finish_reason:'stop',message:{content:'{"ok":"groq"}'}}]})};
    }
    throw new Error('URL tidak terduga: '+url);
  };
  assert.deepEqual(h.c.aiJson_('Prompt fallback'),{ok:'groq'});
  assert.equal(calls.length,2);assert.ok(h.sheets.AuditLog.some(r=>r[3]==='AI_FALLBACK_GROQ'&&r[4]==='LLM'));
  delete h.properties.GROQ_API_KEY;
  assert.throws(()=>h.c.aiJson_('Prompt tanpa groq'),/Layanan AI gagal \(429\)/);
});
test('workStep transkripsi fallback ke Groq Whisper, normalisasi timestamp, dan peta bahasa',()=>{
  const h=harness();h.properties.GROQ_API_KEY='gsk-test';
  let blobMeta={};
  h.files.set('audio-1',{getId:()=>'audio-1',getBlob:()=>({setContentType(t){blobMeta.type=t;return this;},setName(n){blobMeta.name=n;return this;},getBytes:()=>[1,2,3],getDataAsString:()=>''})});
  const j=h.seed({status:'QUEUED',duration:10,language:'Indonesia',glossary:'KPK, APBN',participants:'Budi',parts:[{index:0,fileId:'audio-1',mime:'audio/aac',name:'rekaman.aac',size:123,duration:10,offset:0,ready:true}]});
  const requests=[];
  h.c.UrlFetchApp.fetch=(url,opt)=>{
    requests.push({url,opt});
    if(url.includes('generativelanguage.googleapis.com'))return {getResponseCode:()=>429,getContentText:()=>'{}'};
    if(url.includes('api.groq.com/openai/v1/audio/transcriptions')){
      assert.equal(opt.contentType,undefined);
      assert.equal(opt.payload.language,'id');assert.equal(opt.payload.model,'whisper-large-v3-turbo');assert.equal(opt.payload.response_format,'verbose_json');
      return {getResponseCode:()=>200,getContentText:()=>JSON.stringify({segments:[{start:-1,end:4,text:'   '},{start:2,end:6,text:' Rapat dimulai. '},{start:4,end:25,text:' Selesai. '}]})};
    }
    throw new Error('URL tidak terduga: '+url);
  };
  h.c.workStep_(j);
  assert.equal(blobMeta.type,'audio/aac');assert.equal(blobMeta.name,'audio-0.m4a');
  assert.ok(j.parts[0].transcriptId);assert.equal(j.stage,'TRANSCRIBE');
  const saved=h.c.readJson_(j.parts[0].transcriptId);
  assert.equal(saved.segments.length,2);assert.equal(saved.segments[0].start,2);assert.equal(saved.segments[1].start,4);assert.equal(saved.segments[1].end,11.5);assert.equal(saved.segments[0].speaker,'Pembicara');
  assert.ok(h.sheets.AuditLog.some(r=>r[2]==='job-1'&&r[3]==='AI_FALLBACK_GROQ'&&r[4]==='TRANSCRIBE'));
  assert.equal(h.c.groqLang_('Campuran Indonesia–Inggris'),'');
  assert.equal(h.c.groqLang_('Inggris'),'en');
});
test('bootstrap dan queueJob menerima GROQ_API_KEY saat GEMINI_API_KEY kosong',()=>{
  const h=harness();delete h.properties.GEMINI_API_KEY;h.properties.GROQ_API_KEY='gsk-only';
  const boot=h.c.bootstrap_(h.actor);assert.equal(boot.settings.aiConfigured,true);assert.equal(boot.settings.groqConfigured,true);
  h.seed({status:'UPLOADING',parts:[{index:0,ready:true,duration:60,offset:0}]});
  h.c.queueJob_(h.actor,{id:'job-1'});assert.equal(h.job().status,'QUEUED');
});
test('setupAppEnvironment membuat password pertama admin, tidak menyimpannya di sheet Users, dan idempoten',()=>{
  const h=harness();h.setActive('admin@org.test');delete h.properties.SPREADSHEET_ID;delete h.properties.ROOT_FOLDER_ID;
  const first=h.c.setupAppEnvironment();assert.equal(first.success,true);
  assert.ok(first.data.adminInitialPassword&&first.data.adminInitialPassword.length>=12);
  assert.ok(h.properties['PWD_admin@org.test']);assert.ok(h.properties.SESSION_SECRET);
  assert.equal(JSON.stringify(h.sheets.Users).includes(first.data.adminInitialPassword),false);
  const loginRes=h.c.api('login',{email:'admin@org.test',password:first.data.adminInitialPassword});
  assert.equal(loginRes.success,true);assert.ok(loginRes.data.token);
  const second=h.c.setupAppEnvironment();assert.equal(second.success,true);
  assert.equal(second.data.adminInitialPassword,undefined);
});
test('login dan logout mengelola token HMAC-SHA256 dan endpoint terlindungi menolak tanpa token',()=>{
  const h=harness();h.setActive('admin@org.test');
  const setup=h.c.setupAppEnvironment();const adminPass=setup.data.adminInitialPassword;
  assert.equal(h.c.api('bootstrap').success,false);
  assert.equal(h.c.api('login',{email:'admin@org.test',password:'salah-password'}).success,false);
  const res=h.c.api('login',{email:'admin@org.test',password:adminPass});
  assert.equal(res.success,true);const token=res.data.token;
  assert.equal(h.c.api('bootstrap',{_token:token}).success,true);
  assert.equal(h.c.api('__proto__',{_token:token}).success,false);
  assert.equal(h.c.api('logout',{_token:token}).success,true);
  assert.equal(h.c.api('bootstrap',{_token:token}).success,false);
});
test('lima kali login gagal memicu penguncian akun 15 menit',()=>{
  const h=harness();h.c.setPassword_('user@org.test','RahasiaBenar123');
  for(let i=0;i<4;i++)assert.equal(h.c.api('login',{email:'user@org.test',password:'salah'}).success,false);
  const fifth=h.c.api('login',{email:'user@org.test',password:'salah'});
  assert.equal(fifth.success,false);assert.match(fifth.message,/dikunci/);
  const locked=h.c.api('login',{email:'user@org.test',password:'RahasiaBenar123'});
  assert.equal(locked.success,false);assert.match(locked.message,/dikunci/);
});
test('hanya Admin Sistem yang dapat membuat/mengganti password dan mengatur hak akses pengguna',()=>{
  const h=harness();h.setActive('admin@org.test');
  const setup=h.c.setupAppEnvironment();
  const adminToken=h.c.api('login',{email:'admin@org.test',password:setup.data.adminInitialPassword}).data.token;
  assert.throws(()=>h.c.saveUser_({email:'user@org.test',role:'USER'},{email:'baru@org.test',role:'USER',active:true,password:'PasswordBaru1'}),/administrator/);
  assert.throws(()=>h.c.saveUser_({email:'tpl@org.test',role:'TEMPLATE_ADMIN'},{email:'baru@org.test',role:'USER',active:true,password:'PasswordBaru1'}),/administrator/);
  const created=h.c.api('saveUser',{_token:adminToken,email:'baru@org.test',role:'TEMPLATE_ADMIN',active:true,password:'PasswordAwal9'});
  assert.equal(created.success,true);
  const baru=created.data.users.find(u=>u.email==='baru@org.test');
  assert.equal(baru.role,'TEMPLATE_ADMIN');assert.equal(baru.hasPassword,true);assert.equal(baru.h,undefined);assert.equal(baru.s,undefined);
  const userLogin=h.c.api('login',{email:'baru@org.test',password:'PasswordAwal9'});
  assert.equal(userLogin.success,true);const userToken=userLogin.data.token;
  assert.equal(h.c.api('bootstrap',{_token:userToken}).data.user.role,'TEMPLATE_ADMIN');
  const updated=h.c.api('saveUser',{_token:adminToken,email:'baru@org.test',role:'USER',active:true,password:'PasswordBaru9'});
  assert.equal(updated.success,true);
  assert.equal(h.c.api('bootstrap',{_token:userToken}).success,false);
  assert.equal(h.c.api('login',{email:'baru@org.test',password:'PasswordAwal9'}).success,false);
  const newLogin=h.c.api('login',{email:'baru@org.test',password:'PasswordBaru9'});
  assert.equal(newLogin.success,true);assert.equal(newLogin.data.user.role,'USER');
  const selfChange=h.c.api('saveUser',{_token:adminToken,email:'admin@org.test',role:'ADMIN',active:true,password:'AdminBaru123'});
  assert.equal(selfChange.success,true);assert.ok(selfChange.data.token);
  assert.equal(h.c.api('bootstrap',{_token:selfChange.data.token}).success,true);
  const secretLeak=h.c.safeError_(new Error('Leak '+h.properties.SESSION_SECRET));
  assert.ok(!secretLeak.includes(h.properties.SESSION_SECRET));
});
test('safeError menyensor ROUTER_API_KEY',()=>{
  const h=harness();h.properties.ROUTER_API_KEY='bw-rahasia-999';
  const text=h.c.safeError_(new Error('Gagal bw-rahasia-999 ke https://router.bangunweb.com/v1/chat/completions'));
  assert.ok(!text.includes('bw-rahasia-999'));assert.ok(!text.includes('https://'));
});
test('aiJson mengutamakan Router BangunWeb, menerapkan smart cooldown, dan pulih saat semua sempat cooldown',()=>{
  const h=harness();h.properties.ROUTER_API_KEY='bw-key';h.properties.GROQ_API_KEY='gsk-key';
  const urls=[];
  h.c.UrlFetchApp.fetch=(url,opt)=>{
    urls.push(url);
    if(url==='https://router.bangunweb.com/v1/chat/completions'){
      assert.equal(opt.headers.Authorization,'Bearer bw-key');
      return {getResponseCode:()=>200,getContentText:()=>JSON.stringify({choices:[{finish_reason:'stop',message:{content:'```json\n{"ok":"router"}\n```'}}]})};
    }
    throw new Error('Tidak boleh memanggil provider lain saat Router sukses: '+url);
  };
  assert.deepEqual(h.c.aiJson_('Prompt utama'),{ok:'router'});
  assert.deepEqual(urls,['https://router.bangunweb.com/v1/chat/completions']);
  // Router 429 -> fallback ke Gemini (karena prioritas ROUTER -> GEMINI -> GROQ)
  urls.length=0;
  h.c.UrlFetchApp.fetch=url=>{
    urls.push(url);
    if(url.includes('router.bangunweb.com'))return {getResponseCode:()=>429,getContentText:()=>'{}'};
    if(url.includes('generativelanguage.googleapis.com'))return {getResponseCode:()=>200,getContentText:()=>JSON.stringify({candidates:[{finishReason:'STOP',content:{parts:[{text:'{"ok":"gemini"}'}]}}]})};
    throw new Error('Tidak terduga: '+url);
  };
  assert.deepEqual(h.c.aiJson_('Prompt fallback 1'),{ok:'gemini'});
  assert.equal(urls.length,2);
  // Panggilan berikut langsung melompati Router yang sedang cooldown dan memakai Gemini; jika Gemini 429 -> ke Groq
  urls.length=0;
  h.c.UrlFetchApp.fetch=url=>{
    urls.push(url);
    if(url.includes('generativelanguage.googleapis.com'))return {getResponseCode:()=>429,getContentText:()=>'{}'};
    if(url.includes('api.groq.com/openai/v1/chat/completions'))return {getResponseCode:()=>200,getContentText:()=>JSON.stringify({choices:[{finish_reason:'stop',message:{content:'{"ok":"groq"}'}}]})};
    throw new Error('Seharusnya melewati Router yang sedang cooldown: '+url);
  };
  assert.deepEqual(h.c.aiJson_('Prompt lompat cooldown'),{ok:'groq'});
  assert.equal(urls[0].includes('generativelanguage.googleapis.com'),true);
  assert.equal(urls[1],'https://api.groq.com/openai/v1/chat/completions');
  assert.ok(h.sheets.AuditLog.some(r=>r[3]==='AI_FALLBACK_GROQ'&&r[4]==='LLM'));
  // Saat semua sempat cooldown (mis. Groq ikut 429), sistem tetap bisa mencoba ulang dan menghapus cooldown jika Router pulih
  h.c.markCooldown_('GROQ',429);
  urls.length=0;
  h.c.UrlFetchApp.fetch=url=>{
    urls.push(url);
    if(url.includes('router.bangunweb.com'))return {getResponseCode:()=>200,getContentText:()=>JSON.stringify({choices:[{finish_reason:'stop',message:{content:'{"ok":"recovered"}'}}]})};
    throw new Error('URL tidak terduga: '+url);
  };
  assert.deepEqual(h.c.aiJson_('Prompt pulih'),{ok:'recovered'});
  assert.equal(h.c.isCooling_('ROUTER'),false);
});
test('workStep transkripsi mengutamakan Router BangunWeb dan melompati provider cooldown di bagian berikutnya',()=>{
  const h=harness();h.properties.ROUTER_API_KEY='bw-key';h.properties.GROQ_API_KEY='gsk-key';
  h.files.set('audio-1',{getId:()=>'audio-1',getBlob:()=>({setContentType(){return this;},setName(){return this;},getBytes:()=>[1,2,3],getDataAsString:()=>''})});
  const j=h.seed({status:'QUEUED',duration:20,language:'Indonesia',parts:[
    {index:0,fileId:'audio-1',mime:'audio/ogg',name:'p0.ogg',size:123,duration:10,offset:0,ready:true},
    {index:1,fileId:'audio-1',mime:'audio/ogg',name:'p1.ogg',size:123,duration:10,offset:10,ready:true}
  ]});
  const calls=[];
  h.c.UrlFetchApp.fetch=(url,opt)=>{
    calls.push(url);
    if(url==='https://router.bangunweb.com/v1/audio/transcriptions')return {getResponseCode:()=>402,getContentText:()=>'{}'};
    if(url.includes('generativelanguage.googleapis.com'))return {getResponseCode:()=>429,getContentText:()=>'{}'};
    if(url==='https://api.groq.com/openai/v1/audio/transcriptions'){
      assert.equal(opt.payload.model,'whisper-large-v3-turbo');
      return {getResponseCode:()=>200,getContentText:()=>JSON.stringify({segments:[{start:0,end:5,text:'Bagian selesai.'}]})};
    }
    throw new Error('URL tidak terduga: '+url);
  };
  h.c.workStep_(j);
  assert.equal(calls.length,3);
  assert.ok(j.parts[0].transcriptId);
  assert.ok(h.c.isCooling_('ROUTER')&&h.c.isCooling_('GEMINI')&&!h.c.isCooling_('GROQ'));
  // Bagian kedua langsung memanggil Groq tanpa membuang panggilan ke Router atau Gemini yang cooldown
  calls.length=0;
  h.c.workStep_(j);
  assert.deepEqual(calls,['https://api.groq.com/openai/v1/audio/transcriptions']);
  assert.ok(j.parts[1].transcriptId);
});
test('bootstrap dan queueJob menerima ROUTER_API_KEY saat Gemini dan Groq kosong',()=>{
  const h=harness();delete h.properties.GEMINI_API_KEY;h.properties.ROUTER_API_KEY='bw-only';
  const boot=h.c.bootstrap_(h.actor);assert.equal(boot.settings.aiConfigured,true);assert.equal(boot.settings.routerConfigured,true);
  h.seed({status:'UPLOADING',parts:[{index:0,ready:true,duration:60,offset:0}]});
  h.c.queueJob_(h.actor,{id:'job-1'});assert.equal(h.job().status,'QUEUED');
});
test('createJob tidak gagal saat DriveApp addViewer melempar Access denied untuk peran pengguna',()=>{
  const h=harness();
  const origFolder=h.c.DriveApp.getFolderById;
  h.c.DriveApp.getFolderById=id=>{const f=origFolder(id);return {...f,createFolder:()=>({getId:()=>'f-child',addViewer:()=>{throw new Error('Access denied: DriveApp');}})};};
  const j=h.c.createJob_(h.actor,{title:'Rapat tim',source:'UPLOAD',consent:true,duration:60});
  assert.equal(j.owner,'user@org.test');assert.equal(j.status,'DRAFT');
  assert.ok(h.sheets.AuditLog.some(r=>r[3]==='DRIVE_SHARE_SKIPPED'&&r[4].includes('Access denied: DriveApp')));
});
test('hasDriveAccess mengembalikan false saat file.getAccess ditolak DriveApp untuk non-admin',()=>{
  const h=harness();
  const restricted={getAccess:()=>{throw new Error('Access denied: DriveApp');}};
  assert.equal(h.c.hasDriveAccess_(restricted,'user@org.test'),false);
  assert.equal(h.c.hasDriveAccess_(restricted,'admin@org.test'),true);
});
test('db dan root memberi pesan Execute as Me saat DriveApp atau SpreadsheetApp ditolak',()=>{
  const h=harness();
  h.c.SpreadsheetApp.openById=()=>{throw new Error('Access denied: DriveApp');};
  assert.throws(()=>h.c.db_(),/Execute as: Me/);
  h.c.DriveApp.getFolderById=()=>{throw new Error('Access denied: DriveApp');};
  assert.throws(()=>h.c.root_(),/Execute as: Me/);
});

test('resetPasswordAdmin menolak pemanggil non-operasional, memakai password acak, dan mencabut sesi lama',()=>{
  const h=harness();h.setActive('admin@org.test');
  const setup=h.c.setupAppEnvironment();
  const oldToken=h.c.api('login',{email:'admin@org.test',password:setup.data.adminInitialPassword}).data.token;
  assert.equal(h.c.api('bootstrap',{_token:oldToken}).success,true);
  // Pengunjung web anonim atau pengguna lain wajib ditolak
  h.setActive('');
  assert.equal(h.c.resetPasswordAdmin().success,false);
  h.setActive('user@org.test');
  assert.equal(h.c.resetPasswordAdmin().success,false);
  // Hanya akun operasional di editor yang diizinkan
  h.setActive('admin@org.test');
  const res=h.c.resetPasswordAdmin();
  assert.equal(res.success,true);
  assert.equal(res.data.email,'admin@org.test');
  assert.equal(res.data.password,undefined);
  // Sesi lama dicabut dan password hardcoded lama tidak berlaku
  assert.equal(h.c.api('bootstrap',{_token:oldToken}).success,false);
  assert.equal(h.c.api('login',{email:'admin@org.test',password:'AdminNotulen2026!'}).success,false);
});
test('authConfig mengembalikan konfigurasi Google Auth publik tanpa membocorkan rahasia',()=>{
  const h=harness();
  const off=h.c.api('authConfig',{});
  assert.equal(off.success,true);assert.equal(off.data.googleAuthEnabled,false);
  h.properties.GOOGLE_CLIENT_ID='123456-test.apps.googleusercontent.com';
  const on=h.c.api('authConfig',{});
  assert.equal(on.success,true);assert.equal(on.data.googleAuthEnabled,true);
  assert.equal(on.data.googleClientId,'123456-test.apps.googleusercontent.com');
  assert.equal(on.data.autoRegister,true);
  assert.ok(!JSON.stringify(on).includes(h.properties.GEMINI_API_KEY));
});
test('loginGoogle memverifikasi token server-side, mendukung auto-register, domain opsional, dan edit peran tanpa password',()=>{
  const h=harness();h.properties.GOOGLE_CLIENT_ID='client-abc.apps.googleusercontent.com';
  const origFetch=h.c.UrlFetchApp.fetch;
  // Tolak audience tidak cocok
  h.c.UrlFetchApp.fetch=(url,opt)=>{
    assert.equal(url,'https://oauth2.googleapis.com/tokeninfo');
    return {getResponseCode:()=>200,getContentText:()=>JSON.stringify({aud:'client-lain',email:'baru@gmail.com',email_verified:'true',expires_in:'3500'})};
  };
  assert.equal(h.c.api('loginGoogle',{accessToken:'ya29.wrong-aud'}).success,false);
  // Sukses login Google dengan auto-register + drive.file + _bootstrap
  h.c.UrlFetchApp.fetch=(url,opt)=>{
    assert.equal(url,'https://oauth2.googleapis.com/tokeninfo');
    assert.equal(opt.payload.access_token,'ya29.valid-token');
    return {getResponseCode:()=>200,getContentText:()=>JSON.stringify({aud:'client-abc.apps.googleusercontent.com',email:'baru@gmail.com',email_verified:'true',scope:'openid email profile https://www.googleapis.com/auth/drive.file',expires_in:'3500'})};
  };
  const res=h.c.api('loginGoogle',{accessToken:'ya29.valid-token',_bootstrap:true});
  assert.equal(res.success,true);
  assert.equal(res.data.user.email,'baru@gmail.com');
  assert.equal(res.data.user.role,'USER');
  assert.equal(res.data.autoRegistered,true);
  assert.equal(res.data.driveGranted,true);
  assert.ok(res.data.token&&res.data.bootstrap&&res.data.bootstrap.settings.googleAuthEnabled);
  assert.ok(h.sheets.AuditLog.some(r=>r[1]==='baru@gmail.com'&&r[3]==='USER_AUTO_REGISTER'));
  // Admin dapat mengubah peran user Google tanpa harus mengisi password lokal
  const updated=h.c.saveUser_({email:'admin@org.test',role:'ADMIN'},{email:'baru@gmail.com',role:'TEMPLATE_ADMIN',active:true,password:''});
  const rec=updated.users.find(u=>u.email==='baru@gmail.com');
  assert.equal(rec.role,'TEMPLATE_ADMIN');assert.equal(rec.hasGoogleAuth,true);
  // Akun nonaktif tetap ditolak walau token Google valid
  h.c.saveUser_({email:'admin@org.test',role:'ADMIN'},{email:'baru@gmail.com',role:'USER',active:false,password:''});
  assert.equal(h.c.api('loginGoogle',{accessToken:'ya29.valid-token'}).success,false);
  // Mode tutup auto-register menolak akun baru
  h.properties.GOOGLE_AUTO_REGISTER='false';
  h.c.UrlFetchApp.fetch=()=>({getResponseCode:()=>200,getContentText:()=>JSON.stringify({aud:'client-abc.apps.googleusercontent.com',email:'lain@gmail.com',email_verified:'true',expires_in:'3500'})});
  assert.equal(h.c.api('loginGoogle',{accessToken:'ya29.other'}).success,false);
  // Filter domain Google Workspace
  h.properties.GOOGLE_AUTO_REGISTER='true';h.properties.GOOGLE_ALLOWED_DOMAIN='instansi.go.id';
  assert.equal(h.c.api('loginGoogle',{accessToken:'ya29.other'}).success,false);
  h.c.UrlFetchApp.fetch=()=>({getResponseCode:()=>200,getContentText:()=>JSON.stringify({aud:'client-abc.apps.googleusercontent.com',email:'staf@instansi.go.id',hd:'instansi.go.id',email_verified:'true',expires_in:'3500'})});
  assert.equal(h.c.api('loginGoogle',{accessToken:'ya29.domain-ok'}).success,true);
  // safeError menyensor token Google OAuth & JWT
  const redacted=h.c.safeError_(new Error('Gagal Bearer ya29.secret_abc dan eyJhbGciOi.eyJzdWIiOi.c2ln'));
  assert.ok(!redacted.includes('ya29.secret_abc'));assert.ok(!redacted.includes('eyJhbGciOi'));
  h.c.UrlFetchApp.fetch=origFetch;
});
test('saveUserDrive, exportOutput, dan saveUserDriveOutput menjaga isolasi pemilik dan validasi ID',()=>{
  const h=harness();
  assert.throws(()=>h.c.saveUserDrive_(h.actor,{folderId:'bad id!'}),/tidak valid/);
  const saved=h.c.saveUserDrive_(h.actor,{folderId:'1FolderUserValid12345',folderName:'NotulenAI'});
  assert.equal(saved.folderUrl,'https://drive.google.com/drive/folders/1FolderUserValid12345');
  assert.equal(h.c.bootstrap_(h.actor).userDrive.folderId,'1FolderUserValid12345');
  assert.equal(h.c.bootstrap_({email:'other@org.test',role:'USER'}).userDrive,null);
  h.makeFile('docx-1','DOCXDATA');h.makeFile('pdf-1','PDFDATA');
  h.seed({status:'COMPLETED',output:{docId:'doc-1',pdfId:'pdf-1',docxId:'docx-1',revision:2}});
  const exp=h.c.exportOutput_(h.actor,{id:'job-1',format:'docx'});
  assert.equal(exp.format,'docx');assert.ok(exp.base64&&exp.size>0);
  assert.throws(()=>h.c.exportOutput_({email:'other@org.test',role:'USER'},{id:'job-1',format:'docx'}),/akses ditolak/);
  const updated=h.c.saveUserDriveOutput_(h.actor,{id:'job-1',folderId:'1FolderUserValid12345',folderName:'NotulenAI',docId:'1UserDocId12345',pdfId:'1UserPdfId12345',docxId:'1UserDocxId12345'});
  assert.equal(updated.userDriveOutput.docUrl,'https://docs.google.com/document/d/1UserDocId12345/edit');
  assert.equal(h.c.getJob_(h.actor,{id:'job-1'}).userDriveOutput.pdfId,'1UserPdfId12345');
});
