'use strict';
const ALLOWED=new Set(['authConfig','login','loginGoogle','logout','bootstrap','createJob','getJob','listJobs','beginUpload','uploadOffset','finishUpload','queueJob','importDrive','saveReview','approveReview','reopenReview','formatJob','savePreview','regenerateField','publish','retryJob','cancelJob','deleteJob','saveTemplate','deleteTemplate','saveUser','saveSettings','saveUserDrive','exportOutput','saveUserDriveOutput','getMedia','getRawSegment']);

/** Proxy dengan tujuan tetap: tidak menerima URL dari pengguna dan tidak mencatat body/token. */
module.exports=async function handler(req,res){
  res.setHeader('Cache-Control','no-store, private');
  res.setHeader('X-Content-Type-Options','nosniff');
  const reply=(status,message)=>res.status(status).json({success:false,message});
  if(req.method!=='POST'){
    res.setHeader('Allow','POST');return reply(405,'Metode tidak didukung.');
  }
  const endpoint=(process.env.GAS_API_URL||'').trim();
  if(!/^https:\/\/script\.google\.com\/macros\/s\/[A-Za-z0-9_-]+\/exec$/.test(endpoint))return reply(503,'Administrator perlu mengisi GAS_API_URL di Vercel.');
  // Browser hanya boleh memanggil proxy dari origin aplikasi yang sama.
  let verifiedOrigin='';
  if(req.headers.origin){
    let origin;try{origin=new URL(req.headers.origin);}catch(_){return reply(403,'Origin tidak valid.');}
    if(origin.host!==req.headers.host)return reply(403,'Origin tidak diizinkan.');
    verifiedOrigin=origin.origin;
  }
  let body=req.body;
  if(typeof body==='string'){try{body=JSON.parse(body);}catch(_){return reply(400,'Format JSON tidak valid.');}}
  if(!body||!ALLOWED.has(body.action)||!body.input||typeof body.input!=='object'||Array.isArray(body.input))return reply(400,'Permintaan tidak valid.');
  if(Buffer.byteLength(JSON.stringify(body),'utf8')>1024*1024)return reply(413,'Permintaan terlalu besar.');
  const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),110000);
  try{
    const upstream=await fetch(endpoint,{
      method:'POST',headers:{'Content-Type':'text/plain;charset=utf-8'},
      body:JSON.stringify({action:body.action,input:body.action==='beginUpload'&&verifiedOrigin?Object.assign({},body.input,{_origin:verifiedOrigin}):body.input}),redirect:'follow',signal:controller.signal,cache:'no-store'
    });
    if(!upstream.ok)return reply(502,'Backend Apps Script belum tersedia.');
    const contentType=upstream.headers.get('content-type')||'';
    if(!contentType.includes('application/json'))return reply(502,'Backend belum mengirim JSON. Perbarui Kode.gs, aktifkan REST_API_ENABLED, dan periksa akses deployment.');
    const result=await upstream.json();
    if(typeof result?.success!=='boolean')return reply(502,'Format respons backend tidak valid.');
    return res.status(200).json(result);
  }catch(err){return reply(err.name==='AbortError'?504:502,'Koneksi backend gagal. Periksa status pekerjaan sebelum mengulang tindakan.');}
  finally{clearTimeout(timer);}
};
