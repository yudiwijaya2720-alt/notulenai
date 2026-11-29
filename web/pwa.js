'use strict';
(()=>{
  const buttons=['installApp','installAppWorkspace'].map(id=>document.getElementById(id)).filter(Boolean);
  const dismissButtons=['dismissInstall','dismissInstallWorkspace'].map(id=>document.getElementById(id)).filter(Boolean);
  const hint=document.getElementById('installHint');
  const standalone=window.matchMedia?.('(display-mode: standalone)').matches||navigator.standalone;
  let installPrompt;
  let dismissed=false;
  try{dismissed=sessionStorage.getItem('notulen-install-dismissed')==='1';}catch{}
  const reveal=on=>[...buttons,...dismissButtons].forEach(button=>button.classList.toggle('hidden',!on||dismissed));
  const ios=/iPad|iPhone|iPod/.test(navigator.userAgent)||(navigator.platform==='MacIntel'&&navigator.maxTouchPoints>1);
  if(!standalone&&!dismissed&&ios&&hint){hint.textContent='Untuk memasang di iPhone/iPad: buka di Safari, pilih Bagikan, lalu Tambahkan ke Layar Utama.';hint.classList.remove('hidden');document.getElementById('dismissInstall')?.classList.remove('hidden');}
  dismissButtons.forEach(button=>button.addEventListener('click',()=>{
    dismissed=true;
    try{sessionStorage.setItem('notulen-install-dismissed','1');}catch{}
    reveal(false);
    if(hint)hint.classList.add('hidden');
  }));
  window.addEventListener('beforeinstallprompt',event=>{event.preventDefault();installPrompt=event;reveal(!standalone);});
  buttons.forEach(button=>button.addEventListener('click',async()=>{
    if(!installPrompt)return;
    try{await installPrompt.prompt();await installPrompt.userChoice;}finally{installPrompt=null;reveal(false);}
  }));
  window.addEventListener('appinstalled',()=>{installPrompt=null;reveal(false);if(hint)hint.classList.add('hidden');});
  if('serviceWorker' in navigator)window.addEventListener('load',()=>{
    navigator.serviceWorker.register('/sw.js').then(registration=>{
      const notify=()=>{if(registration.waiting&&hint){hint.textContent='Pembaruan tersedia. Setelah pekerjaan tersimpan, tutup semua jendela NotulenAI lalu buka kembali.';hint.classList.remove('hidden');}};
      notify();registration.addEventListener('updatefound',()=>registration.installing?.addEventListener('statechange',notify));
    }).catch(()=>{if(hint){hint.textContent='Pemasangan belum siap. Muat ulang saat koneksi kembali stabil.';hint.classList.remove('hidden');}});
  });
})();
