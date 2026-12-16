/* Toy SDK contract verified against official publish/sdk, 2026-11-05. */
(function(){
'use strict';
let connected=false,dirty=false,busy=false,bank='b',blockedUntil=0,revision=0;
const metaKey='cet4.toy_meta', root='cet4_save', memory={};
let meta;try{meta=JSON.parse(localStorage.getItem(metaKey)||'{}')}catch(e){meta={}}
function status(t){const el=document.getElementById('cloud-state');if(el)el.textContent=t}
function notify(t){if(window.toast)toast(t)}
function error(e){return Number(e&&e.code)===307044?'请求较多，请稍后手动重试':(e&&e.message)||'当前无法连接，请在 B站 Toy 内重试'}
function mark(k){meta[k]=Date.now();try{localStorage.setItem(metaKey,JSON.stringify(meta))}catch(e){}dirty=true;revision++}
function snapshot(){const values={};for(let i=0;i<localStorage.length;i++){const k=localStorage.key(i);if(k.startsWith('cet4.')&&k!==metaKey)values[k.slice(5)]=Store.get(k.slice(5),null)}return {v:1,values,times:meta}}
async function encode(data){const bytes=new TextEncoder().encode(JSON.stringify(data));let zip=false,out=bytes;if(typeof CompressionStream!=='undefined'){out=new Uint8Array(await new Response(new Blob([bytes]).stream().pipeThrough(new CompressionStream('gzip'))).arrayBuffer());zip=true}let s='';for(const b of out)s+=String.fromCharCode(b);return {text:btoa(s),zip}}
async function decode(text,zip){let b=Uint8Array.from(atob(text),c=>c.charCodeAt(0));if(zip)b=new Uint8Array(await new Response(new Blob([b]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer());return JSON.parse(new TextDecoder().decode(b))}
async function supported(name){if(window.parent===window && !window.__TOY_META__)return false;return !!(window.toy&&typeof toy[name]==='function'&&await toy.isSupport(name))}
async function load(){const first=await toy.getCloudStorage([root]);if(!first[root])return;const m=JSON.parse(first[root]);if(!['a','b'].includes(m.bank)||!Number.isInteger(m.n)||m.n<1||m.n>60)throw Error('云存档格式不支持');bank=m.bank;const keys=Array.from({length:m.n},(_,i)=>root+'_'+m.bank+'_'+i);const result=await toy.getCloudStorage(keys);if(keys.some(k=>typeof result[k]!=='string'))throw Error('云存档不完整，本机数据已保留');const data=await decode(keys.map(k=>result[k]).join(''),m.zip);if(data.v!==1||!data.values||!data.times)throw Error('云存档格式不支持');for(const [k,v] of Object.entries(data.values)){if(['__proto__','prototype','constructor'].includes(k))continue;if(!Object.hasOwn(meta,k)||Number(data.times[k]||0)>Number(meta[k]||0)){localStorage.setItem('cet4.'+k,JSON.stringify(v));meta[k]=data.times[k]||0}}localStorage.setItem(metaKey,JSON.stringify(meta));dirty=true;revision++;if(document.body.dataset.view==='home')showView('home')}
async function flush(){if(!connected||!dirty||busy||Date.now()<blockedUntil)return;busy=true;status('正在保存云存档…');const rev=revision;try{const data=await encode(snapshot());const chunks=data.text.match(/.{1,900}/g)||[''];if(chunks.length>60)throw Error('存档容量较大，已保留本机；可导出备份');const next=bank==='a'?'b':'a',items={};chunks.forEach((s,i)=>items[root+'_'+next+'_'+i]=s);await toy.setCloudStorage(items);await toy.setCloudStorage({[root]:JSON.stringify({v:1,bank:next,n:chunks.length,zip:data.zip,t:Date.now()})});bank=next;if(rev===revision)dirty=false;status(dirty?'有新进度待同步':'云存档已同步')}catch(e){blockedUntil=Date.now()+(Number(e.code)===307044?60000:15000);status('本机已保存 · 云同步待重试');notify(error(e))}finally{busy=false}}
async function connect(){if(busy)return;try{if(!await supported('getCloudStorage'))throw Error('请在 B站 Toy 中连接云存档');busy=true;status('正在连接…');await load();connected=true;dirty=true;revision++;document.getElementById('cloud-connect').hidden=true;document.getElementById('cloud-sync').hidden=false;status('云存档已连接');}catch(e){status('进度保存在本机');notify(error(e))}finally{busy=false}await flush()}
async function settlement(pid,rec){await flush();/* Only complete, timed exams are eligible; self scores are never submitted. */if(!rec.rankedExam)return;try{if(!await supported('submitScore'))return;await toy.submitScore({board:1,score:rec.correct});window.dispatchEvent(new Event('toy-rank-changed'));notify('本次客观题成绩已提交同学榜')}catch(e){notify('成绩已保存在本机；上榜失败：'+error(e))}}
window.ToyPlatform={changed:mark,flush,connect,settlement,supported,error};
document.addEventListener('visibilitychange',()=>{if(document.hidden)flush()});
window.addEventListener('pagehide',()=>flush());
document.getElementById('cloud-connect').addEventListener('click',connect);
document.getElementById('cloud-sync').addEventListener('click',async()=>{if(busy)return;if(Date.now()<blockedUntil){notify('请稍后再同步，本机进度已保存');return}busy=true;try{await load()}catch(e){notify(error(e))}finally{busy=false}await flush()});
})();
