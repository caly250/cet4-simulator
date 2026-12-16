(function(){'use strict';
/* source kinds distinguish short verified quotes from original fan captions. */
const official='https://www.bilibili.com/video/BV11eC8Y5E2U/';
const quotes=[
{text:'回家吧，孩子！',kind:'官方视频标题',source:official,hint:'梗归梗，这题咱们再看看。',pose:1},
{text:'你既怕又何必想，既想又何必怕？',kind:'官方视频标题',source:'https://www.bilibili.com/video/BV1qVo5YSEMU/',hint:'从眼前这一题开始。',pose:2},
{text:'孩子，你这不是笨！',kind:'官方合集标题节选',source:'https://www.bilibili.com/video/BV1kxXsY2ELP/',hint:'回看原文，找一找线索。',pose:0},
{text:'野心大能力小？学！',kind:'官方合集标题',source:'https://www.bilibili.com/video/BV1kxXsY2ELP/',hint:'把目标拆成每天能做的小事。',pose:2},
{text:'你真的在学习吗？',kind:'官方合集标题',source:'https://www.bilibili.com/video/BV1kxXsY2ELP/',hint:'做完记得复盘一次。',pose:4},
{text:'少和别人比，多专注自己！',kind:'官方合集标题节选',source:'https://www.bilibili.com/video/BV1qVo5YSEMU/',hint:'今天比昨天多懂一点就好。',pose:0},
{text:'这题拿下，给你一键三连！',kind:'原创学习文案',hint:'答对的知识点也值得复习。',pose:0},
{text:'先别回家，再拿下一题。',kind:'原创学习文案',hint:'错题不是终点，是复习清单。',pose:1},
{text:'脑子：懂了。手：再练一遍。',kind:'原创学习文案',hint:'看懂之后，记得独立作答。',pose:4},
{text:'你负责努力，错题我来收。',kind:'原创学习文案',hint:'错题集会保留你的练习足迹。',pose:5},
{text:'别光收藏，今天就开刷。',kind:'原创学习文案',hint:'把“稍后再看”变成“现在就做”。',pose:4},
{text:'这波操作，有点东西。',kind:'原创学习文案',hint:'答对了！看看下一道。',pose:0},
{text:'弹幕护体，不如知识护体。',kind:'原创学习文案',hint:'把这次犯错，变成下次的分数。',pose:3},
{text:'今天的你，比昨天多会一道。',kind:'原创学习文案',hint:'小小进步，也值得认真记住。',pose:5},
{text:'回家之前，把错题带走。',kind:'原创学习文案',hint:'复习一下再出发。',pose:1},
{text:'这题我熟，这次真会了。',kind:'原创学习文案',hint:'再答对一次，让记忆更牢。',pose:0},
{text:'知识正在加载，请勿退出。',kind:'原创学习文案',hint:'慢一点，读清题目再选。',pose:3},
{text:'别急着蒙，原文有证据。',kind:'原创学习文案',hint:'试着定位题干关键词。',pose:4},
{text:'今天不当气氛组，当学习组。',kind:'原创学习文案',hint:'认真学习，也可以很有趣。',pose:2},
{text:'合掌许愿，不如动手一遍。',kind:'原创学习文案',hint:'翻开错题，给自己一次机会。',pose:5},
{text:'答案会忘，方法留下。',kind:'原创学习文案',hint:'用笔记记下这题的解法。',pose:2},
{text:'别让单词成为熟悉的陌生人。',kind:'原创学习文案',hint:'点词收藏，闪卡再见。',pose:4},
{text:'这一题，给努力的你加一分。',kind:'原创学习文案',hint:'慢慢来，比较快。',pose:0},
{text:'我不回家，我去看解析。',kind:'原创学习文案',hint:'把原因搞懂，再刷下一题。',pose:1}
];
let qi=0,timer;const real=[['meme-question.webp','疑惑：这题怎么想？'],['meme-home.webp','回家吧孩子回家吧'],['meme-hands.webp','先别急，停一下'],['meme-prayer.png','合掌：这题拜托了']];
function change(){const q=quotes[qi++%quotes.length];document.getElementById('daily-quote').textContent=q.text;document.getElementById('daily-context').textContent=q.hint+'（'+q.kind+'）';document.querySelector('.quote-card .sticker').className='sticker sticker-'+q.pose}
function gallery(){const el=toyModal('meme-modal','晓艳劝学 · 表情补给站','<p class="dialog-message" style="padding:14px">卡通为 AI 同人绘制。原梗图由你提供。带“原创学习文案”的句子不冒充老师原话。</p><div class="meme-grid">'+real.map((r,i)=>'<button class="meme-tile" data-real="'+i+'"><img src="./assets/images/'+r[0]+'" alt="'+esc(r[1])+'"><b>'+esc(r[1])+'</b><small>用户提供经典梗图 · 点击试用</small></button>').join('')+quotes.map((q,i)=>'<button class="meme-tile" data-quote="'+i+'"><div class="sticker sticker-'+q.pose+'"></div><b>'+esc(q.text)+'</b><small>'+q.kind+'</small></button>').join('')+'</div><p style="padding:16px;font-size:11px"><a href="'+official+'" target="_blank" rel="noopener">查看“回家吧，孩子！”官方出处 ↗</a></p>');el.querySelectorAll('[data-real]').forEach(b=>b.onclick=()=>{const r=real[Number(b.dataset.real)];feedback('<img class="real-meme" src="./assets/images/'+r[0]+'" alt="'+esc(r[1])+'">',r[1],'梗图预览','用户提供')});el.querySelectorAll('[data-quote]').forEach(b=>b.onclick=()=>{const q=quotes[Number(b.dataset.quote)];feedback('<div class="sticker sticker-'+q.pose+'"></div>',q.text,q.hint,q.kind)})}
function feedback(art,text,hint,credit){const pop=document.getElementById('judge-pop');clearTimeout(timer);pop.classList.remove('fade');pop.innerHTML='<div class="meme-feedback">'+art+'<div><strong>'+esc(text)+'</strong><small>'+esc(hint)+'</small><span class="meme-credit">'+esc(credit)+'</span></div></div>';pop.hidden=false;pop.classList.add('show');timer=setTimeout(()=>{pop.hidden=true;pop.classList.remove('show')},2400)}
function judge(ok,qn,key){if(!document.getElementById('meme-toggle').checked)return;const correct=['这波操作，有点东西。','这题拿下，给你一键三连！','今天的你，比昨天多会一道。'];const text=ok===true?correct[Math.floor(Math.random()*correct.length)]:(ok===false?'回家吧，孩子！':'孩子，先选一个答案。');feedback('<div class="sticker sticker-'+(ok===true?0:ok===false?1:4)+'"></div>',text,ok===false?'第 '+qn+' 题 · 正确答案 '+key+' · 看懂再走':ok===true?'第 '+qn+' 题 · 答对了':'选择后再核对',ok===false?'刘晓艳热梗 · 卡通同人':'原创学习文案 · 卡通同人')}
const encouragements = [
  { text: '四级一定能过！', hint: '今天做一篇阅读，再复盘一道错题。', pose: 2 },
  { text: '逢考必过，稳稳上岸！', hint: '把容易丢的分拿回来，考场上就会更从容。', pose: 5 },
  { text: '孩子，今天也能拿下一题！', hint: '读题干，找定位句，再选答案。一步一步来。', pose: 0 },
  { text: '练过的题，都算数！', hint: '再翻一遍错题本，把会做的题稳稳做对。', pose: 4 },
  { text: '做完这题再回家！', hint: '今天认真练一题，考场上多一份把握。', pose: 1 },
  { ...quotes[5], hint: '今天把一个薄弱点练明白。四级加油！' },
  { ...quotes[3], hint: '拿下今天的练习，四级一定能过！' }
];

let lastEncouragementDay;
function showDailyEncouragement() {
  // Date keys follow the exam's China Standard Time calendar.
  const day = new Date(Date.now() + 8 * 3600000).toISOString().slice(0, 10);
  if (day < '2026-11-23' || lastEncouragementDay === day) return;
  const storageKey = 'cet4-daily-encouragement';
  try {
    if (localStorage.getItem(storageKey) === day) return;
  } catch (error) { /* A blocked store still allows one greeting per page load. */ }

  const examDay = '2026-12-12';
  const daysLeft = (Date.parse(examDay) - Date.parse(day)) / 86400000;
  const dateLabel = daysLeft > 0
    ? '12 月 12 日四级考试 · 还有 ' + daysLeft + ' 天'
    : daysLeft === 0 ? '今天是四级考试日' : '今天也来练一道题';
  const message = encouragements[Math.floor(Math.random() * encouragements.length)];
  const credit = message.source
    ? '<a href="' + message.source + '" target="_blank" rel="noopener">金句出处</a> · 卡通同人'
    : '原创鼓励语 · 卡通同人';
  const dialog = toyModal('encouragement-modal', '晓艳老师来加油',
    '<div class="encouragement-card"><span class="encouragement-date">' + dateLabel + '</span>' +
    '<div class="sticker sticker-' + message.pose + '" aria-hidden="true"></div>' +
    '<h3>' + esc(message.text) + '</h3><p>' + esc(message.hint) + '</p>' +
    '<small>' + credit + '</small>' +
    '<button class="dp-btn red" id="encouragement-start">开始学习</button></div>');
  dialog.setAttribute('role', 'dialog');
  dialog.setAttribute('aria-modal', 'true');
  dialog.setAttribute('aria-label', '晓艳老师来加油');
  dialog.querySelector('#encouragement-start').onclick = () => dialog.querySelector('.md-x').click();
  lastEncouragementDay = day;
  try {
    localStorage.setItem(storageKey, day);
  } catch (error) { /* Keep the in-page guard when storage is unavailable. */ }
}

window.Memes={judge,quotes,showDailyEncouragement};document.getElementById('next-quote').onclick=change;document.getElementById('meme-open').onclick=gallery;const toggle=document.getElementById('meme-toggle');toggle.checked=Store.get('memeEnabled',true);toggle.onchange=()=>Store.set('memeEnabled',toggle.checked);
})();
