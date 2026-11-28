const fs=require('node:fs');
const vm=require('node:vm');
const {JSDOM}=require('jsdom');
for(const f of ['Kode.gs','JavaScript.html']){
  let src=fs.readFileSync(f,'utf8');if(f.endsWith('.html'))src=src.replace(/^<script>\s*/,'').replace(/<\/script>\s*$/,'');
  new vm.Script(src,{filename:f});console.log('Sintaks valid:',f);
}
const manifest=JSON.parse(fs.readFileSync('appsscript.json','utf8'));
if(manifest.runtimeVersion!=='V8')throw new Error('Runtime harus V8.');
const index=fs.readFileSync('Index.html','utf8');
const dom=new JSDOM(index);const ids=[...dom.window.document.querySelectorAll('[id]')].map(el=>el.id);
if(new Set(ids).size!==ids.length)throw new Error('ID HTML duplikat.');
const js=fs.readFileSync('JavaScript.html','utf8');
for(const [,id] of js.matchAll(/(?:\$|bind|show)\('([^']+)'/g))if(!ids.includes(id))throw new Error('ID DOM tidak ditemukan: '+id);
const backend=fs.readFileSync('Kode.gs','utf8');
for(const [,action] of js.matchAll(/call\('([^']+)'/g))if(!backend.includes(action+':'))throw new Error('Endpoint tidak ditemukan: '+action);
for(const helper of [...backend.matchAll(/^function (\w+)\(/gm)].map(m=>m[1])){
  if(!helper.endsWith('_')&&!['doGet','doPost','include','api','setupAppEnvironment','dispatchJobs','resetPasswordAdmin'].includes(helper))throw new Error('Helper terekspos: '+helper);
}
console.log('Manifest, DOM, kontrak endpoint, dan visibilitas helper valid.');
