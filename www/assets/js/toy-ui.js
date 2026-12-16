(function(){'use strict';
const $=s=>document.querySelector(s);let rankCache=null,rankBusy=false;
const overallRank={board:1,period:'all'};
function modal(id,title,html){let el=document.getElementById(id);if(!el){el=document.createElement('div');el.className='modal-wrap';el.id=id;el.innerHTML='<div class="modal"><div class="md-head"><b></b><button class="md-x" aria-label="关闭">×</button></div><div class="custom-body"></div></div>';document.body.appendChild(el);el.addEventListener('click',e=>{if(e.target===el||e.target.closest('.md-x')){el.hidden=true;el._opener?.focus()}})}el._opener=document.activeElement;el.querySelector('.md-head b').textContent=title;el.querySelector('.custom-body').innerHTML=html;el.hidden=false;el.querySelector('.md-x').focus();return el}
window.toyModal=modal;document.querySelector('.brand').addEventListener('click',e=>{e.preventDefault();showView('home')});
const backupButton=document.createElement('button');backupButton.textContent='备份';backupButton.id='export-backup';document.querySelector('.header-actions').appendChild(backupButton);backupButton.onclick=()=>{const data={};for(let i=0;i<localStorage.length;i++){const k=localStorage.key(i);if(k.startsWith('cet4.'))data[k]=localStorage.getItem(k)}const url=URL.createObjectURL(new Blob([JSON.stringify({version:1,exportedAt:new Date().toISOString(),data},null,2)],{type:'application/json'}));const a=document.createElement('a');a.href=url;a.download='四级真题模拟器-学习备份.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);toast('学习备份已导出')};
const importInput=document.createElement('input');importInput.type='file';importInput.accept='.json,application/json';importInput.hidden=true;document.body.appendChild(importInput);
const importButton=document.createElement('button');importButton.textContent='导入备份';importButton.id='import-backup';document.querySelector('.header-actions').appendChild(importButton);
importButton.onclick=()=>importInput.click();
importInput.onchange=()=>{const file=importInput.files&&importInput.files[0];if(!file)return;const reader=new FileReader();reader.onload=()=>{try{const parsed=JSON.parse(String(reader.result||''));if(!parsed||typeof parsed.data!=='object'||!parsed.data)throw Error('invalid');let count=0;Object.entries(parsed.data).forEach(([k,v])=>{if(k.startsWith('cet4.')&&typeof v==='string'){localStorage.setItem(k,v);count++}});if(!count)throw Error('empty');showView('home');toast('学习备份已恢复（'+count+' 项）')}catch(e){toast('备份文件格式无效')}finally{importInput.value=''}};reader.readAsText(file)};
const years=[...new Set(__PAPERS.map(p=>p.y))].sort((a,b)=>b-a);years.forEach(y=>$('#year-filter').add(new Option(y+' 年',y)));$('#year-filter').onchange=e=>{window.toyYear=e.target.value;showView('home')};
$('#continue-paper').onclick=()=>Exam.open(Store.get('lastPaper',__PAPERS[__PAPERS.length-1].id),0);
$('#target-date').onclick=()=>{const el=modal('target-modal','设置你的学习目标','<p class="dialog-message">选择计划完成复习的日期，首页将按此倒计时。</p><input id="target-input" type="date" value="'+esc(Store.get('targetDate','2026-12-12'))+'"><button class="dp-btn red" id="target-save">保存目标</button>');$('#target-save').onclick=()=>{const v=$('#target-input').value;if(!v)return;Store.set('targetDate',v);el.hidden=true;showView('home')}};
document.addEventListener('click',async e=>{const b=e.target.closest('[data-official]');if(!b)return;const activity=b.dataset.official==='activity';try{if(!activity&&await ToyPlatform.supported('navigate')){await toy.navigate({type:'video',id:'BV11eC8Y5E2U'});return}window.open(activity?'https://www.bilibili.com/opus/1267163116418891849':'https://www.bilibili.com/video/BV11eC8Y5E2U/','_blank','noopener')}catch(e){toast(ToyPlatform.error(e))}});
// Board 1 stores the number correct out of 55. Convert only for display.
function rankAccuracy(score) {
  return Math.round(Number(score) * 100 / 55) + '%';
}

async function rank(force) {
  if (rankBusy) return;
  const el = modal('rank-modal', '同学排行榜', '<p class="dialog-message">正在读取总榜…</p>');
  const body = el.querySelector('.custom-body');
  rankBusy = true;
  try {
    if (!await ToyPlatform.supported('getRankList')) {
      throw Error('请在 B站 Toy 内查看总榜。');
    }
    if (force || !rankCache) {
      rankCache = await toy.getRankList({...overallRank, limit:30});
    }
    const rows = rankCache.map(row => {
      const place = Number(row.rank);
      return '<li class="rank-entry" data-place="' + place + '">' +
        '<span class="rank-place" aria-label="第' + place + '名">' + place + '</span>' +
        '<span class="rank-name">' + esc(row.nickname || '同学') + '</span>' +
        '<strong class="rank-value">' + rankAccuracy(row.score) + '</strong></li>';
    }).join('');
    body.innerHTML = '<div class="rank-banner"><h3>总榜</h3><p>完整模拟考 · 客观题正确率</p></div>' +
      '<div class="rank-tools"><button class="dp-btn" id="rank-refresh">刷新</button>' +
      '<button class="dp-btn" id="rank-mine">我的排名</button></div>' +
      '<p id="rank-mine-result" role="status" hidden></p>' +
      (rows ? '<ol class="rank-list" aria-label="总榜排名">' + rows + '</ol>' :
        '<p class="dialog-message">暂时还没有同学上榜。答完一套模拟考即可参与。</p>');
    body.querySelector('#rank-refresh').onclick = () => rank(true);
    const mineButton = body.querySelector('#rank-mine');
    const mineResult = body.querySelector('#rank-mine-result');
    mineButton.onclick = async () => {
      mineButton.disabled = true;
      mineResult.hidden = false;
      mineResult.textContent = '正在查询我的排名…';
      try {
        const result = await toy.getMyRank(overallRank);
        mineResult.textContent = result.ranked
          ? '第 ' + result.rank + ' 名 · 客观题正确率 ' + rankAccuracy(result.score)
          : '你尚未上榜，答完一套模拟考即可参与。';
      } catch (error) {
        mineResult.textContent = ToyPlatform.error(error);
      } finally {
        mineButton.disabled = false;
      }
    };
  } catch (error) {
    body.innerHTML = '<p class="dialog-message">' + esc(ToyPlatform.error(error)) +
      '</p><button class="dp-btn" id="rank-retry">重试</button>';
    body.querySelector('#rank-retry').onclick = () => rank(true);
  } finally {
    rankBusy = false;
  }
}

$('#rank-open').onclick = () => rank();
$('#mobile-rank').onclick = () => rank();
window.addEventListener('toy-rank-changed', () => { rankCache = null; });
document.addEventListener('keydown',e=>{if(e.key==='Escape'){document.querySelectorAll('.modal-wrap:not([hidden])').forEach(x=>x.hidden=true);document.getElementById('sheet-drawer').classList.remove('open');document.getElementById('mask').hidden=true;return}if(e.target.closest('input,textarea,select,[contenteditable]')||document.querySelector('.modal-wrap:not([hidden])')||document.body.dataset.view!=='exam')return;if(/^[1-4]$/.test(e.key)){const cards=[...document.querySelectorAll('.q-card')];const card=cards.find(c=>{const r=c.getBoundingClientRect();return r.top>=70&&r.top<innerHeight-100});if(card){const opts=card.querySelectorAll('.opt');opts[Number(e.key)-1]?.click();e.preventDefault()}}});
const obs=new MutationObserver(()=>{if(!$('#ex-body .toolbar-hint')){const h=document.createElement('p');h.className='toolbar-hint';h.textContent='电脑：选中文字记笔记 · 按 1–4 选择首道可见题选项 · Esc 关闭弹层';$('#ex-body').prepend(h)}});obs.observe($('#ex-body'),{childList:true});
window.Memes.showDailyEncouragement();
})();
