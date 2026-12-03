'use strict';
/* Hanya aset publik di browser; rahasia dan URL backend disimpan di server. */
window.NotulenAPI={
  metrics:[],
  async request(action,input){
    if(navigator.onLine===false)throw new Error('Tidak ada koneksi internet. Sambungkan kembali lalu coba lagi.');
    const reads=new Set(['authConfig','bootstrap','listJobs','getJob','getRawSegment','getMedia','uploadOffset','exportOutput']);
    const retryable=reads.has(action), started=performance.now();
    const payload={action,input:{...input}};
    if(action==='login'||action==='loginGoogle')payload.input._bootstrap=true;
    for(let attempt=0;attempt<(retryable?3:1);attempt++){
      const controller=new AbortController();
      const timer=setTimeout(()=>controller.abort(),retryable?30000:120000);
      try{
        const response=await fetch('/api/gas',{
          method:'POST',headers:{'Content-Type':'application/json'},
          body:JSON.stringify(payload),signal:controller.signal,cache:'no-store',credentials:'same-origin'
        });
        if(!response.ok){
          let detail;
          try{detail=await response.json();}catch(_){}
          const fallback=response.status===504?'Server belum merespons. Coba lagi beberapa saat.':response.status===401?'Akses server ditolak (401). Buka domain Production Vercel atau muat ulang halaman bila memakai URL Preview terproteksi.':'Layanan belum tersedia ('+response.status+'). Coba lagi.';
          const err=new Error(detail?.success===false&&typeof detail.message==='string'?detail.message:fallback);
          err.retryable=response.status===429||response.status>=500;throw err;
        }
        let result;
        try{result=await response.json();}catch(_){throw new Error('Respons layanan tidak valid. Hubungi administrator.');}
        if(typeof result?.success!=='boolean')throw new Error('Respons layanan tidak valid. Hubungi administrator.');
        this.metrics.push({action,totalMs:Math.round(performance.now()-started),serverMs:Number(result.ms)||0,attempts:attempt+1});
        if(this.metrics.length>30)this.metrics.shift();
        return result;
      }catch(err){
        if(retryable&&attempt<2&&(err.retryable||err.name==='AbortError'||err instanceof TypeError)){
          await new Promise(resolve=>setTimeout(resolve,500*(attempt+1)));continue;
        }
        if(err.name==='AbortError')throw new Error('Waktu tunggu habis. Periksa status pekerjaan sebelum mengulang tindakan.');
        if(err instanceof TypeError)throw new Error('Tidak dapat menghubungi server aplikasi. Periksa koneksi internet lalu muat ulang halaman.');
        throw err;
      }finally{clearTimeout(timer);}
    }
  }
};
