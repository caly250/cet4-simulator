/* 查词模块：点词取义 / 浮层卡片 / 收藏联动 */
(function () {
  'use strict';

  var on = false;
  var pop = null;

  function enabled() { return on; }

  /* ---------- 词典查询（与构建端同源的归一化规则） ---------- */
  function ruleCands(w) {
    var out = [];
    if (w.slice(-3) === "n't") out.push(w.slice(0, -3));
    if (w.slice(-3) === 'ies') out.push(w.slice(0, -3) + 'y');
    if (w.slice(-2) === 'es') out.push(w.slice(0, -2));
    if (w.slice(-1) === 's' && w.slice(-2) !== 'ss') out.push(w.slice(0, -1));
    if (w.slice(-3) === 'ied') out.push(w.slice(0, -3) + 'y');
    if (w.slice(-2) === 'ed') { out.push(w.slice(0, -1)); out.push(w.slice(0, -2)); }
    if (w.slice(-3) === 'ing') { out.push(w.slice(0, -3)); out.push(w.slice(0, -3) + 'e'); }
    if (w.slice(-2) === 'er') { out.push(w.slice(0, -2)); out.push(w.slice(0, -1)); }
    if (w.slice(-3) === 'est') { out.push(w.slice(0, -3)); out.push(w.slice(0, -2)); }
    if (w.slice(-2) === 'ly') out.push(w.slice(0, -2));
    return out;
  }
  function entryOf(base) {
    var D = window.__DICT || {};
    var v = D[base];
    if (!v) return null;
    var parts = v.split('|');
    return { base: base, ph: parts[0] || '', tag: parts[1] || '', tr: parts[2] || '' };
  }
  function lookup(surface) {
    var w = String(surface || '').toLowerCase().replace(/[^a-z'\-]/g, '');
    w = w.replace(/['’]s$/, '').replace(/['’]$/, '');
    if (!w) return null;
    // 连字符复合词：整词→各部件
    if (w.indexOf('-') >= 0) {
      var segs = w.split('-').filter(function (s) { return s.length >= 2; });
      var defs = [];
      for (var i = 0; i < segs.length && defs.length < 3; i++) {
        var e = deep(segs[i]);
        if (e) defs.push(segs[i] + ': ' + e.tr);
      }
      if (defs.length) {
        var e0 = deep(segs[0]);
        return { base: w, ph: e0 ? e0.ph : '', tag: '', tr: defs.join('\n') };
      }
      return null;
    }
    var hit = deep(w);
    if (hit) return hit;
    return null;
  }
  function deep(w) {
    var IR = window.__IRREG || {};
    var chain = [w];
    if (IR[w]) chain.push(IR[w]);
    chain = chain.concat(ruleCands(w));
    if (IR[w]) chain.push.apply(chain, ruleCands(IR[w]));
    for (var i = 0; i < chain.length; i++) {
      var e = entryOf(chain[i]);
      if (e) { e.form = w; return e; }
    }
    return null;
  }

  /* ---------- 点词提取 ---------- */
  function wordAt(x, y) {
    var range = null;
    if (document.caretRangeFromPoint) {
      range = document.caretRangeFromPoint(x, y);
    } else if (document.caretPositionFromPoint) {
      var pos = document.caretPositionFromPoint(x, y);
      if (pos) {
        range = document.createRange();
        range.setStart(pos.offsetNode, pos.offset);
        range.setEnd(pos.offsetNode, pos.offset);
      }
    }
    if (!range || !range.startContainer) return null;
    var node = range.startContainer;
    if (node.nodeType !== 3) return null;
    var text = node.nodeValue, idx = range.startOffset;
    var L = idx, R = idx;
    function isW(c) { return /[A-Za-z'\u2019-]/.test(c); }
    while (L > 0 && isW(text[L - 1])) L--;
    while (R < text.length && isW(text[R])) R++;
    var word = text.slice(L, R);
    return /^[A-Za-z][A-Za-z'\u2019-]*$/.test(word) ? word : null;
  }

  /* ---------- 浮层 ---------- */
  function hidePop() {
    if (pop) { pop.hidden = true; }
    document.removeEventListener('click', popOutside, true);
  }
  function popOutside(ev) {
    if (pop && !pop.hidden && !pop.contains(ev.target)) hidePop();
  }
  function showPop(word, x, y) {
    if (!pop) pop = document.getElementById('dict-pop');
    var e = lookup(word);
    if (!e) {
      pop.innerHTML = '<div class="dp-w">' + esc(word) + '</div><div class="dp-miss">词典暂未收录该词</div>';
    } else {
      var fav = WB.isFav(e.base);
      WB.pushHistory(e.base); // 查词记录自动收录
      pop.innerHTML =
        '<div class="dp-w">' + esc(e.form !== e.base ? e.form + ' → ' + e.base : e.base) +
        (e.tag ? '<span class="dp-tag">' + esc(e.tag) + '</span>' : '') + '</div>' +
        (e.ph ? '<div class="dp-ph">/' + esc(e.ph) + '/</div>' : '') +
        '<div class="dp-tr"></div>' +
        '<div class="dp-row"><button class="dp-btn red" data-dpact="fav">' + (fav ? '★ 已收藏' : '☆ 收藏') + '</button>' +
        '<button class="dp-btn" data-dpact="close">关闭</button></div>';
      pop.querySelector('.dp-tr').textContent = e.tr;
      pop.dataset.base = e.base || '';
    }
    pop.hidden = false;
    // 定位：优先点击处下方，防出屏
    var pw = Math.min(pop.offsetWidth || 300, window.innerWidth - 20);
    var px = Math.max(10, Math.min(x - pw / 2, window.innerWidth - pw - 10));
    var py = y + 14;
    if (py + pop.offsetHeight > window.innerHeight - 12) py = Math.max(10, y - pop.offsetHeight - 14);
    pop.style.left = px + 'px';
    pop.style.top = py + 'px';
    setTimeout(function () { document.addEventListener('click', popOutside, true); }, 0);

    pop.onclick = function (ev) {
      var b = ev.target.closest('[data-dpact]');
      if (!b) return;
      var act = b.getAttribute('data-dpact');
      if (act === 'close') hidePop();
      if (act === 'fav') {
        var base = pop.dataset.base;
        if (base) {
          if (WB.isFav(base)) { WB.removeFav(base); b.textContent = '☆ 收藏'; toast('已取消收藏'); }
          else { WB.addFav(base); b.textContent = '★ 已收藏'; toast('已加入单词本'); }
        }
      }
    };
  }

  /* ---------- 全局点按（查词模式） ---------- */
  function onTap(ev) {
    if (!on) return;
    if (ev.target.closest('#dict-pop')) return;
    if (ev.target.closest('.topbar') || ev.target.closest('.drawer') || ev.target.closest('.sec-tabs') || ev.target.closest('.tabbar') || ev.target.closest('.read-toolbar') || ev.target.closest('.drill-back') || ev.target.closest('.rd-subtabs')) return;
    var word = wordAt(ev.clientX, ev.clientY);
    if (!word) return;
    ev.preventDefault();
    // 命中单词：阻断同节点后续捕获监听（如 popOutside），否则刚弹出的卡片会被立即关闭
    ev.stopImmediatePropagation();
    showPop(word, ev.clientX, ev.clientY);
  }

  function setEnabled(v) {
    on = !!v;
    document.body.classList.toggle('dict-mode', on);
    if (!on) hidePop();
  }

  function init() {
    document.addEventListener('click', onTap, true);
  }

  window.Dict = {
    init: init, enabled: enabled, setEnabled: setEnabled,
    lookup: lookup
  };
})();
