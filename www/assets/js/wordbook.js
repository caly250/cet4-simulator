/* 单词本：收藏 / 查词记录 / 闪卡复习 */
(function () {
  'use strict';

  var wbTab = 'fav';   // fav | hist
  var FL = null;       // 闪卡状态

  /* ---------- 数据 ---------- */
  function favs() { return Store.get('favs', []); }     // [{w,t}]
  function hist() { return Store.get('hist', []); }
  function setFavs(a) { Store.set('favs', a); }
  function setHist(a) { Store.set('hist', a.slice(0, 600)); }

  function isFav(w) {
    return favs().some(function (x) { return x.w === w; });
  }
  function addFav(w) {
    var a = favs();
    if (!a.some(function (x) { return x.w === w; })) {
      a.unshift({ w: w, t: Date.now() });
      setFavs(a);
    }
  }
  function removeFav(w) { setFavs(favs().filter(function (x) { return x.w !== w; })); }
  function pushHistory(w) {
    var a = hist().filter(function (x) { return x.w !== w; });
    a.unshift({ w: w, t: Date.now() });
    setHist(a);
  }
  function counts() { return { fav: favs().length, hist: hist().length }; }

  function entryOf(w) {
    var e = Dict.lookup(w);
    if (!e) e = { base: w, form: w, ph: '', tag: '', tr: '（未收录）' };
    return e;
  }

  /* ---------- 列表 ---------- */
  function render() {
    var box = document.getElementById('wb-list');
    document.querySelectorAll('#wb-seg .seg-i').forEach(function (s) {
      s.classList.toggle('on', s.getAttribute('data-wbtab') === wbTab);
    });
    var data = wbTab === 'fav' ? favs() : hist();
    box.innerHTML = '';
    if (!data.length) {
      box.innerHTML = wbTab === 'fav'
        ? '<div class="empty-tip"><span class="big">词</span>在真题页点右上角「查词」<br>点击生词即可收录到这里</div>'
        : '<div class="empty-tip"><span class="big">迹</span>查过的单词会自动留下痕迹</div>';
      return;
    }
    var card = mkel('div', 'card');
    data.forEach(function (item) {
      var e = entryOf(item.w);
      var row = mkel('button', 'word-row');
      row.innerHTML =
        '<span class="w" style="max-width:34%">' + esc(e.form && e.form !== e.base ? e.form + '→' + e.base : e.base) + '</span>' +
        '<span class="m">' + esc((e.ph ? '/' + e.ph + '/ ' : '') + (e.tr || '').split('\n')[0]) + '</span>';
      var star = mkel('span', 'star', isFav(item.w) ? '★' : '☆');
      if (isFav(item.w)) star.style.opacity = '1'; else star.style.opacity = '.45';
      star.addEventListener('click', function (ev) {
        ev.stopPropagation();
        if (isFav(item.w)) { removeFav(item.w); star.textContent = '☆'; star.style.opacity = '.45'; toast('已取消收藏'); }
        else { addFav(item.w); star.textContent = '★'; star.style.opacity = '1'; toast('已加入收藏'); }
      });
      row.appendChild(star);
      card.appendChild(row);
    });
    box.appendChild(card);
  }

  /* ---------- 闪卡 ---------- */
  function shuffle(a) {
    for (var i = a.length - 1; i > 0; i--) {
      var j = Math.floor(Math.random() * (i + 1));
      var t = a[i]; a[i] = a[j]; a[j] = t;
    }
    return a;
  }
  function startFlash(deckType) {
    var src = deckType === 'fav' ? favs() : hist();
    if (!src.length) { toast(deckType === 'fav' ? '还没有收藏的单词' : '还没有查词记录'); return; }
    var words = [];
    var seen = {};
    src.forEach(function (x) { if (!seen[x.w]) { seen[x.w] = 1; words.push(x.w); } });
    var cards = shuffle(words.map(entryOf));
    FL = { cards: cards, idx: 0, known: 0, againQ: [], type: deckType };
    document.getElementById('fl-title').textContent = deckType === 'fav' ? '背收藏' : '背查词';
    showView('flash');
    renderCard();
  }
  function renderCard() {
    var stage = document.getElementById('flash-stage');
    var n = FL.idx, total = FL.cards.length;
    document.getElementById('fl-count').textContent = (n + 1) + '/' + total;
    if (n >= total) {
      var againN = FL.againQ.length;
      stage.innerHTML = '<div class="flash-done">' +
        '<div class="n">' + FL.known + '</div>' +
        '<p style="color:var(--gray);margin:6px 0 18px;">本轮记住 / 共 ' + total + ' 词</p></div>' +
        '<div class="flash-btns">' +
        (againN ? '<button class="fb again" id="fl-more">再记 ' + againN + ' 词</button>' : '<button class="fb" id="fl-more">再来一轮</button>') +
        '<button class="fb know" id="fl-exit">完 成</button></div>';
      document.getElementById('fl-more').addEventListener('click', function () {
        if (againN) {
          var againWords = FL.againQ.map(entryOf);
          FL.cards = shuffle(againWords.concat(shuffle(FL.cards.filter(function (c) { return FL.againQ.indexOf(c.base) < 0; }))));
          // 简化：只重刷再记的
          FL.cards = shuffle(againWords);
          FL.idx = 0; FL.known = 0; FL.againQ = [];
          renderCard();
        } else {
          FL.cards = shuffle(FL.cards); FL.idx = 0; FL.known = 0; renderCard();
        }
      });
      document.getElementById('fl-exit').addEventListener('click', function () { showView('wordbook'); });
      return;
    }
    var c = FL.cards[n];
    stage.innerHTML =
      '<div class="flip-wrap"><div class="flip-card" id="flip-card">' +
      '<div class="flip-face"><div class="fc-word">' + esc(c.base) + '</div>' +
      '<div class="fc-hint">点击卡片看释义</div></div>' +
      '<div class="flip-face bk"><div class="fc-word" style="font-size:24px;">' + esc(c.form || c.base) + '</div>' +
      (c.ph ? '<div class="fc-ph">/' + esc(c.ph) + '/</div>' : '') +
      (c.tag ? '<div class="fc-tag">' + esc(c.tag) + '</div>' : '') +
      '<div class="fc-tr" style="margin-top:10px;"></div></div>' +
      '</div></div>' +
      '<div class="flash-btns"><button class="fb again" id="fb-again">再记</button>' +
      '<button class="fb know" id="fb-know">认识</button></div>';
    stage.querySelector('.fc-tr').textContent = c.tr || '';
    var fc = document.getElementById('flip-card');
    fc.addEventListener('click', function () { fc.classList.toggle('back'); });
    document.getElementById('fb-know').addEventListener('click', function () { FL.known++; FL.idx++; renderCard(); });
    document.getElementById('fb-again').addEventListener('click', function () {
      if (FL.againQ.indexOf(c.base) < 0) FL.againQ.push(c.base);
      FL.idx++; renderCard();
    });
  }

  /* ---------- 初始化 ---------- */
  function init() {
    document.getElementById('wb-seg').addEventListener('click', function (ev) {
      var b = ev.target.closest('.seg-i');
      if (b) { wbTab = b.getAttribute('data-wbtab'); render(); }
    });
    document.getElementById('wb-review-fav').addEventListener('click', function () { startFlash('fav'); });
    document.getElementById('wb-review-hist').addEventListener('click', function () { startFlash('hist'); });
    document.getElementById('fl-back').addEventListener('click', function () { showView('wordbook'); });
  }

  window.WB = {
    init: init, render: render,
    isFav: isFav, addFav: addFav, removeFav: removeFav,
    pushHistory: pushHistory, counts: counts,
    startFlash: startFlash
  };
})();
