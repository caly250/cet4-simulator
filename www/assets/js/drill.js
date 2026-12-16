/* 专项训练模块：按题型（作文 / 听力 / 阅读 / 翻译）分开练，作文与听力优先 */
(function () {
  'use strict';

  /* 已下载听力音频的套卷 id（WeHUSTER 仅第1、2套含听力） */
  var AUDIO_IDS = [
    '2026-06-1', '2026-06-2',
    '2025-12-1', '2025-12-2',
    '2025-06-1', '2025-06-2',
    '2024-12-1', '2024-12-2'
  ];
  window.__AUDIO = {};
  AUDIO_IDS.forEach(function (k) { window.__AUDIO[k] = 1; });

  /* 本地已收录真题 PDF 的套卷 id */
  var PDF_IDS = [
    '2026-06-1', '2026-06-2', '2026-06-3',
    '2025-12-1', '2025-12-2', '2025-12-3',
    '2025-06-1', '2025-06-2',
    '2024-12-1', '2024-12-2'
  ];
  var PDF_MAP = {};
  PDF_IDS.forEach(function (k) { PDF_MAP[k] = 1; });
  window.__PDF_MAP = PDF_MAP;

  var TYPES = [
    { id: 'writing', label: '作文', icon: '✍', sub: '真题作文 · 限时写作 · 参考范文', tone: 'w' },
    { id: 'listen',  label: '听力', icon: '🎧', sub: '真题听力 · 原音播放 · 交卷批改', tone: 'l' },
    { id: 'read',    label: '阅读', icon: '📖', sub: '选词填空 / 段落匹配 / 仔细阅读', tone: 'r' },
    { id: 'trans',   label: '翻译', icon: '译', sub: '真题翻译 · 参考译文', tone: 't' }
  ];

  var activeTimer = null;
  var currentAudioId = null;
  var lastType = 'writing';

  /* 听力断点续听进度（专项与整套刷题共享同一进度） */
  function fmtTime(sec) {
    sec = Math.max(0, Math.floor(sec || 0));
    var m = Math.floor(sec / 60), s = sec % 60;
    return (m < 10 ? '0' : '') + m + ':' + (s < 10 ? '0' : '') + s;
  }
  function getAudioPos(id) {
    try {
      var raw = localStorage.getItem('cet4.laudio.' + id);
      return raw ? JSON.parse(raw) : null;
    } catch (e) { return null; }
  }
  function saveAudioPos(id, t, d) {
    if (!id || !(t >= 2)) return;
    try {
      localStorage.setItem('cet4.laudio.' + id, JSON.stringify({
        t: Math.floor(t * 10) / 10,
        d: Math.floor((d || 0) * 10) / 10,
        u: Date.now()
      }));
    } catch (e) {}
  }
  function clearAudioPos(id) {
    if (!id) return;
    try { localStorage.removeItem('cet4.laudio.' + id); } catch (e) {}
  }
  window.Cet4AudioProgress = {
    get: getAudioPos,
    save: saveAudioPos,
    clear: clearAudioPos,
    fmt: fmtTime
  };

  function flushActiveAudio() {
    var aud = document.getElementById('l-audio');
    if (aud && currentAudioId && aud.currentTime >= 2 && (!aud.duration || aud.currentTime < aud.duration - 2)) {
      saveAudioPos(currentAudioId, aud.currentTime, aud.duration);
    }
  }

  function clearActiveTimer() {
    if (activeTimer) {
      clearInterval(activeTimer);
      activeTimer = null;
    }
    flushActiveAudio();
    if (window.Dict && Dict.enabled()) Dict.setEnabled(false);
  }

  function papers() { return window.__PAPERS || []; }
  function pid(p) { return p.y + '-' + String(p.m).padStart(2, '0') + '-' + p.s; }
  function sessionName(m) { return m === 7 ? '6月加考' : m === 9 ? '9月延考' : (m + '月'); }
  function ptitle(p) { return p.y + '年' + sessionName(p.m) + ' · 第' + p.s + '套'; }
  function esc(s) {
    return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;')
      .replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  }
  function tokenizeWords(text, qn, k) {
    var parts = String(text || '').split(/([A-Za-z0-9']+)/);
    var out = '', wi = 0;
    for (var i = 0; i < parts.length; i++) {
      var seg = parts[i];
      if (!seg) continue;
      if (/^[A-Za-z0-9']+$/.test(seg)) {
        out += '<span class="hl-w" data-w="' + qn + ':' + k + ':' + (wi++) + '">' + esc(seg) + '</span>';
      } else {
        out += esc(seg);
      }
    }
    return out;
  }
  function body() { return document.getElementById('drill-body'); }
  function answerOf(id) { return (window.__ANSWERS || {})[id] || {}; }
  function transOf(id) { return (window.__TRANS || {})[id] || {}; }
  function audioSrc(p) { return './audio/cet4_' + p.y + '_' + (p.m < 10 ? '0' + p.m : p.m) + '_' + p.s + '.mp3'; }
  function pdfUrl(p) {
    var fname = 'cet4_' + p.y + '_' + (p.m < 10 ? '0' + p.m : p.m) + '_' + p.s + '.pdf';
    if (location.hostname === 'cet4.app') return 'https://cet4.pdf/' + fname;
    return './pdf/' + fname;
  }
  function ansPdfUrl(p) {
    var fname = 'cet4_' + p.y + '_' + (p.m < 10 ? '0' + p.m : p.m) + '_' + p.s + '_ans.pdf';
    if (location.hostname === 'cet4.app') return 'https://cet4.pdf/' + fname;
    return './pdf/' + fname;
  }
  function pdfButtonHTML(id) {
    if (!PDF_MAP[id]) return '';
    return '<div class="dp-pdf-btns">' +
      '<button type="button" class="mini-btn" id="drill-pdf-btn">📄 原卷PDF</button>' +
      '<button type="button" class="mini-btn primary-mini" id="drill-ans-pdf-btn">📖 答案解析PDF</button>' +
    '</div>';
  }
  function bindPdfButton(p) {
    var btn = document.getElementById('drill-pdf-btn');
    if (btn) btn.addEventListener('click', function () { window.open(pdfUrl(p), '_blank', 'noopener'); });
    var ansBtn = document.getElementById('drill-ans-pdf-btn');
    if (ansBtn) ansBtn.addEventListener('click', function () { window.open(ansPdfUrl(p), '_blank', 'noopener'); });
  }
  function copyText(txt, okMsg) {
    function fallback() {
      var ta = document.createElement('textarea');
      ta.value = txt;
      ta.style.position = 'fixed';
      ta.style.opacity = '0';
      document.body.appendChild(ta);
      ta.select();
      try { document.execCommand('copy'); } catch (e) {}
      document.body.removeChild(ta);
      if (window.toast) toast(okMsg);
    }
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(txt).then(function () {
        if (window.toast) toast(okMsg);
      }, fallback);
    } else {
      fallback();
    }
  }

  /* 本地保存（专项练习自己的进度，不污染原版错题本） */
  function dget(k, def) { try { var v = localStorage.getItem('cet4.drill.' + k); return v == null ? def : JSON.parse(v); } catch (e) { return def; } }
  function dset(k, v) { try { localStorage.setItem('cet4.drill.' + k, JSON.stringify(v)); } catch (e) {} }

  /* ============ 入口：题型选择 + 各题型清单 ============ */
  function render() { viewPicker(); }

  function viewPicker(initialType) {
    clearActiveTimer();
    currentAudioId = null;
    window.scrollTo(0, 0);
    var box = body();
    if (!box) return;
    var cards = TYPES.map(function (t) {
      return '<button class="drill-card tone-' + t.tone + '" data-type="' + t.id + '">' +
        '<span class="dc-ic">' + t.icon + '</span>' +
        '<span class="dc-tx"><b>' + t.label + '</b><i>' + esc(t.sub) + '</i></span>' +
        '<span class="dc-go">›</span></button>';
    }).join('');

    box.innerHTML =
      '<div class="drill-hero">' +
        '<div class="dh-1">专项训练 · 按题型拆开练</div>' +
        '<div class="dh-2">考前别贪多。按题型逐个击破，独立舒展排版不挤眼。</div>' +
      '</div>' +
      '<div class="drill-cards">' + cards + '</div>' +
      '<div id="drill-panel"></div>';

    box.querySelectorAll('[data-type]').forEach(function (b) {
      b.addEventListener('click', function () { showType(b.dataset.type); });
    });
    showType(initialType || lastType || 'writing');
  }

  function showType(type) {
    lastType = type;
    var panel = document.getElementById('drill-panel');
    if (!panel) return;
    body().querySelectorAll('[data-type]').forEach(function (b) {
      b.classList.toggle('on', b.dataset.type === type);
    });
    if (type === 'writing') panel.innerHTML = listHTML('writing');
    else if (type === 'listen') panel.innerHTML = listHTML('listen');
    else if (type === 'trans') panel.innerHTML = listHTML('trans');
    else if (type === 'read') panel.innerHTML = listHTML('read');
    bindList();
    panel.scrollIntoView({ block: 'nearest' });
  }

  var READ_RANGES = {
    readA: { from: 26, to: 35, total: 10 },
    readB: { from: 36, to: 45, total: 10 },
    readC: { from: 46, to: 55, total: 10 }
  };

  function getReadAns(id, kind) {
    var r = READ_RANGES[kind];
    var merged = {};
    if (r && window.Store) {
      var full = Store.answers(id) || {};
      for (var qn = r.from; qn <= r.to; qn++) {
        if (full[qn]) merged[qn] = full[qn];
      }
    }
    var drill = dget('rans.' + id + '.' + kind, {});
    if (drill && typeof drill === 'object') {
      Object.keys(drill).forEach(function (k) {
        if (drill[k]) merged[k] = drill[k];
      });
    }
    return merged;
  }

  function saveReadAns(id, kind, ans) {
    dset('rans.' + id + '.' + kind, ans || {});
    var r = READ_RANGES[kind];
    if (r && window.Store) {
      var full = Store.answers(id) || {};
      for (var qn = r.from; qn <= r.to; qn++) {
        if (ans && ans[qn]) full[qn] = ans[qn];
        else delete full[qn];
      }
      Store.setAnswers(id, full);
    }
  }

  function listenRowBadge(id) {
    var g = dget('lgrade.' + id, null);
    if (g && g.score != null) return '<i class="dpr-done">' + g.score + '分 · ' + g.right + '/' + g.total + '</i>';
    var lans = dget('lans.' + id, {}) || {};
    var full = window.Store ? (Store.answers(id) || {}) : {};
    var done = 0;
    for (var qn = 1; qn <= 25; qn++) {
      if (lans[qn] || full[qn]) done++;
    }
    return done > 0 ? ('<i class="dpr-pos">已答 ' + done + '/25</i>') : '';
  }
  function listenPosBadge(id) {
    var pos = getAudioPos(id);
    if (!pos || !(pos.t >= 2)) return '';
    var txt = pos.d > 0 ? ('⏱ 听到 ' + fmtTime(pos.t) + ' / ' + fmtTime(pos.d)) : ('⏱ 听到 ' + fmtTime(pos.t));
    return '<i class="dpr-pos">' + txt + '</i>';
  }
  function readBtnState(id, kind) {
    var r = READ_RANGES[kind] || { from: 26, to: 35, total: 10 };
    var ans = getReadAns(id, kind);
    var done = 0;
    for (var qn = r.from; qn <= r.to; qn++) {
      if (ans[qn]) done++;
    }
    var g = dget('rgrade.' + id + '.' + kind, null);
    if (done === 0) return { done: 0, total: r.total, cls: '', badgeHTML: '' };
    if (g && g.right != null) {
      var txt = (g.evalTotal === r.total) ? ('✓ ' + g.right + '/' + r.total) : (done + '/' + r.total + ' · 对' + g.right);
      return { done: done, total: r.total, cls: ' rd-btn-graded', badgeHTML: ' <i class="rd-mini-badge ok">' + txt + '</i>' };
    }
    return { done: done, total: r.total, cls: ' rd-btn-doing', badgeHTML: ' <i class="rd-mini-badge doing">' + done + '/' + r.total + '</i>' };
  }
  function readRowSummary(id) {
    var sum = readBtnState(id, 'readA').done + readBtnState(id, 'readB').done + readBtnState(id, 'readC').done;
    if (sum >= 30) return '<i class="dpr-done">已完成 30/30</i>';
    if (sum > 0) return '<i class="dpr-pos">已做 ' + sum + '/30 题</i>';
    return '';
  }

  function listHTML(type) {
    var ps = papers().slice().sort(function (a, b) { return (b.y - a.y) || (b.m - a.m) || (a.s - b.s); });
    if (type === 'writing') {
      return '<div class="dp-head">作文 · 真题题目（' + ps.length + ' 套）</div>' +
        '<div class="dp-tip">先按题目限时写，写完点「参考范文」对照，或一键复制题目与作答。</div>' +
        '<div class="dp-grid">' + ps.map(function (p) {
          var id = pid(p);
          var draft = dget('w.' + id, '') || (window.Store ? (Store.get('comp.' + id, {}).w || '') : '');
          var done = draft && draft.trim().length > 20;
          return '<button class="dp-row" data-open="writing" data-pid="' + id + '">' +
            '<span class="dpr-t">' + ptitle(p) + (done ? '<i class="dpr-done">已练</i>' : '') + '</span>' +
            '<span class="dpr-s">' + esc((p.writing && p.writing.p || '').slice(0, 46)) + '…</span>' +
            '<span class="dpr-go">写 ›</span></button>';
        }).join('') + '</div>';
    }
    if (type === 'listen') {
      var withAudio = ps.filter(function (p) { return window.__AUDIO[pid(p)]; });
      var noAudio = ps.filter(function (p) { return !window.__AUDIO[pid(p)]; });
      var rowA = withAudio.map(function (p) {
        var id = pid(p);
        return '<button class="dp-row" data-open="listen" data-pid="' + id + '">' +
          '<span class="dpr-t">' + ptitle(p) + '<i class="dpr-audio">🎧 有音频</i>' + listenPosBadge(id) + listenRowBadge(id) + '</span>' +
          '<span class="dpr-s">25 题 · 断点续听 · 交卷自动批改</span>' +
          '<span class="dpr-go">听 ›</span></button>';
      }).join('');
      var moreHTML = '';
      if (noAudio.length) {
        var rowN = noAudio.map(function (p) {
          var id = pid(p);
          return '<button class="dp-row dim" data-open="listen" data-pid="' + id + '">' +
            '<span class="dpr-t">' + ptitle(p) + listenRowBadge(id) + '</span>' +
            '<span class="dpr-s">25 题 · 无音频</span><span class="dpr-go">›</span></button>';
        }).join('');
        moreHTML = '<details class="dp-more"><summary class="dp-head dp-head2">展开其余 ' + noAudio.length + ' 套 · 暂无音频（可作看题刷题）</summary>' +
          '<div class="dp-grid">' + rowN + '</div></details>';
      }
      return '<div class="dp-head">听力 · 有原音（' + withAudio.length + ' 套）</div>' +
        '<div class="dp-tip">点开自动续听上次进度；支持荧光笔划词（H）、右键划掉排除与交卷批改（满分 248.5）。</div>' +
        '<div class="dp-grid">' + rowA + '</div>' + moreHTML;
    }
    if (type === 'trans') {
      return '<div class="dp-head">翻译 · 真题（' + ps.length + ' 套）</div>' +
        '<div class="dp-tip">先自己译，再点「参考译文」对照，或一键复制题目与作答。</div>' +
        '<div class="dp-grid">' + ps.map(function (p) {
          var id = pid(p);
          var draft = dget('t.' + id, '') || (window.Store ? (Store.get('comp.' + id, {}).t || '') : '');
          var done = draft && draft.trim().length > 20;
          return '<button class="dp-row" data-open="trans" data-pid="' + id + '">' +
            '<span class="dpr-t">' + ptitle(p) + (done ? '<i class="dpr-done">已练</i>' : '') + '</span>' +
            '<span class="dpr-s">' + esc((p.trans || '').slice(0, 40)) + '…</span>' +
            '<span class="dpr-go">译 ›</span></button>';
        }).join('') + '</div>';
    }
    return '<div class="dp-head">阅读 · 三类专项（' + ps.length + ' 套）</div>' +
      '<div class="dp-tip">独立专项做题空间 · 舒展排版不挤眼 · 已做进度与整套刷题实时同步。</div>' +
      '<div class="dp-grid">' + ps.map(function (p) {
        var id = pid(p);
        var sA = readBtnState(id, 'readA');
        var sB = readBtnState(id, 'readB');
        var sC = readBtnState(id, 'readC');
        return '<div class="dp-row readonly">' +
          '<span class="dpr-t">' + ptitle(p) + readRowSummary(id) + '</span>' +
          '<span class="dpr-btns">' +
            '<button class="mini-btn' + sA.cls + '" data-read="readA" data-pid="' + id + '">选词' + sA.badgeHTML + '</button>' +
            '<button class="mini-btn' + sB.cls + '" data-read="readB" data-pid="' + id + '">匹配' + sB.badgeHTML + '</button>' +
            '<button class="mini-btn' + sC.cls + '" data-read="readC" data-pid="' + id + '">仔细' + sC.badgeHTML + '</button>' +
          '</span></div>';
      }).join('') + '</div>';
  }

  function bindList() {
    var panel = document.getElementById('drill-panel');
    if (!panel) return;
    panel.querySelectorAll('[data-open]').forEach(function (b) {
      b.addEventListener('click', function () {
        var p = papers().filter(function (x) { return pid(x) === b.dataset.pid; })[0];
        if (!p) return;
        if (b.dataset.open === 'writing') openWriting(p);
        else if (b.dataset.open === 'listen') openListen(p);
        else if (b.dataset.open === 'trans') openTrans(p);
      });
    });
    panel.querySelectorAll('[data-read]').forEach(function (b) {
      b.addEventListener('click', function () {
        var p = papers().filter(function (x) { return pid(x) === b.dataset.pid; })[0];
        if (!p) return;
        openRead(p, b.dataset.read);
      });
    });
  }

  /* 返回按钮 */
  function backBtn() { return '<button class="tb-btn drill-back" id="drill-back">‹ 返回专项</button>'; }
  function bindBack() {
    var b = document.getElementById('drill-back');
    if (b) b.addEventListener('click', function () { viewPicker(lastType); });
  }

  /* ============ 作文 ============ */
  function openWriting(p) {
    clearActiveTimer();
    currentAudioId = null;
    window.scrollTo(0, 0);
    var id = pid(p);
    var draft = dget('w.' + id, '');
    var w = p.writing || {};
    var T = transOf(id);
    var hasPromptTrans = !!T.w;

    body().innerHTML =
      backBtn() +
      '<div class="drill-page">' +
        '<div class="dp-head-row"><div class="dp-title">' + ptitle(p) + ' · 作文</div>' + pdfButtonHTML(id) + '</div>' +
        '<div class="w-card">' +
          '<div class="w-label">Part I Writing（30 minutes）</div>' +
          '<div class="w-dir">' + esc(w.d || '') + '</div>' +
          '<div class="w-prompt">' + esc(w.p || '') + '</div>' +
          '<div id="w-ptrans" class="w-ptrans" hidden></div>' +
        '</div>' +
        '<div class="w-timer-row"><span id="w-clock">30:00</span>' +
          '<button class="mini-btn" id="w-start">开始计时</button>' +
          '<span class="w-hint">建议 30 分钟 · 120–180 词</span></div>' +
        '<textarea class="w-editor" id="w-editor" placeholder="在此输入你的作文…">' + esc(draft) + '</textarea>' +
        '<div class="w-foot"><span id="w-count">0 词</span>' +
          '<div class="w-foot-btns">' +
            '<button class="mini-btn" id="w-copy">📋 复制题目+作答</button>' +
            (hasPromptTrans ? '<button class="mini-btn" id="w-ptbtn">题目译文</button>' : '') +
            '<button class="mini-btn primary-mini" id="w-ref">参考范文</button>' +
          '</div></div>' +
        '<div id="w-refbox" class="ref-box" hidden></div>' +
      '</div>';
    bindBack();
    bindPdfButton(p);

    var ed = document.getElementById('w-editor');
    var cnt = document.getElementById('w-count');
    var upd = function () {
      var words = (ed.value.match(/\b[A-Za-z][A-Za-z'-]*\b/g) || []).length;
      cnt.textContent = words + ' 词' + (words >= 120 && words <= 180 ? ' ✓' : '');
      dset('w.' + id, ed.value);
    };
    ed.addEventListener('input', upd); upd();

    document.getElementById('w-copy').addEventListener('click', function () {
      var text = '【四级作文批改】' + ptitle(p) + '\n题目要求：' + (w.d || '') + '\n题目：' + (w.p || '') +
        '\n\n我的作文：\n' + (ed.value.trim() || '（尚未作答）');
      copyText(text, '已复制题目与作答，可直接粘贴去批改');
    });

    var remain = 30 * 60;
    document.getElementById('w-start').addEventListener('click', function () {
      var btn = this;
      if (activeTimer) { clearActiveTimer(); btn.textContent = '继续计时'; return; }
      btn.textContent = '暂停';
      activeTimer = setInterval(function () {
        var clk = document.getElementById('w-clock');
        if (!clk) { clearActiveTimer(); return; }
        remain--;
        var m = Math.floor(remain / 60), s = remain % 60;
        clk.textContent = (m < 10 ? '0' : '') + m + ':' + (s < 10 ? '0' : '') + s;
        if (remain <= 0) { clearActiveTimer(); clk.textContent = '时间到'; }
      }, 1000);
    });

    var ptBtn = document.getElementById('w-ptbtn');
    if (ptBtn) {
      ptBtn.addEventListener('click', function () {
        var box = document.getElementById('w-ptrans');
        if (!box.hidden) { box.hidden = true; return; }
        box.textContent = T.w;
        box.hidden = false;
      });
    }

    document.getElementById('w-ref').addEventListener('click', function () {
      var box = document.getElementById('w-refbox');
      if (!box.hidden) { box.hidden = true; return; }
      var ref = T.wo || ((answerOf(id)._writing || {}).ref) || '';
      box.innerHTML = ref
        ? '<div class="ref-h">参考范文</div><div class="ref-body">' + esc(ref).replace(/\n/g, '<br>') + '</div>'
        : '<div class="ref-h">参考范文</div><p class="ref-empty">该套暂无参考范文数据。可对照题目结构自检：①是否点题 ②是否有明确论点/通知要素 ③字数是否 120–180。</p>';
      box.hidden = false;
    });
  }

  /* ============ 翻译 ============ */
  function openTrans(p) {
    clearActiveTimer();
    currentAudioId = null;
    window.scrollTo(0, 0);
    var id = pid(p);
    var draft = dget('t.' + id, '');
    body().innerHTML =
      backBtn() +
      '<div class="drill-page">' +
        '<div class="dp-head-row"><div class="dp-title">' + ptitle(p) + ' · 翻译</div>' + pdfButtonHTML(id) + '</div>' +
        '<div class="w-card">' +
          '<div class="w-label">Part IV Translation（30 minutes）</div>' +
          '<div class="w-prompt trans-src">' + esc(p.trans || '') + '</div>' +
        '</div>' +
        '<textarea class="w-editor" id="t-editor" placeholder="在此输入你的英文译文…">' + esc(draft) + '</textarea>' +
        '<div class="w-foot"><span id="t-count">0 词</span>' +
          '<div class="w-foot-btns">' +
            '<button class="mini-btn" id="t-copy">📋 复制题目+作答</button>' +
            '<button class="mini-btn primary-mini" id="t-ref">参考译文</button>' +
          '</div></div>' +
        '<div id="t-refbox" class="ref-box" hidden></div>' +
      '</div>';
    bindBack();
    bindPdfButton(p);

    var ed = document.getElementById('t-editor');
    var cnt = document.getElementById('t-count');
    var upd = function () {
      var words = (ed.value.match(/\b[A-Za-z][A-Za-z'-]*\b/g) || []).length;
      cnt.textContent = words + ' 词';
      dset('t.' + id, ed.value);
    };
    ed.addEventListener('input', upd); upd();

    document.getElementById('t-copy').addEventListener('click', function () {
      var text = '【四级翻译批改】' + ptitle(p) + '\n中文原文：\n' + (p.trans || '') +
        '\n\n我的英文译文：\n' + (ed.value.trim() || '（尚未作答）');
      copyText(text, '已复制题目与作答，可直接粘贴去批改');
    });

    document.getElementById('t-ref').addEventListener('click', function () {
      var box = document.getElementById('t-refbox');
      if (!box.hidden) { box.hidden = true; return; }
      var T = transOf(id);
      var ref = T.wt || ((answerOf(id)._trans || {}).ref) || '';
      box.innerHTML = ref
        ? '<div class="ref-h">参考译文</div><div class="ref-body">' + esc(ref).replace(/\n/g, '<br>') + '</div>'
        : '<div class="ref-h">参考译文</div><p class="ref-empty">该套暂无参考译文数据。</p>';
      box.hidden = false;
    });
  }

  /* ============ 听力（断点续听 + 荧光笔 + 右键排除 + 自动批改） ============ */
  function openListen(p) {
    clearActiveTimer();
    window.scrollTo(0, 0);
    var id = pid(p);
    var hasAudio = !!window.__AUDIO[id];
    currentAudioId = hasAudio ? id : null;
    var A = answerOf(id);
    var T = transOf(id);
    var lTrans = T.l || {};
    var hasOptTrans = Object.keys(lTrans).length > 0;
    var ans = dget('lans.' + id, {});
    var marks = dget('lmark.' + id, { w: {}, x: {} });
    if (!marks || typeof marks !== 'object') marks = { w: {}, x: {} };
    if (!marks.w) marks.w = {};
    if (!marks.x) marks.x = {};
    var secNames = { A: 'Section A · 新闻报道（1–7）', B: 'Section B · 长对话（8–15）', C: 'Section C · 短文（16–25）' };

    var audioHTML = hasAudio
      ? '<div class="la-box"><div class="la-t">🎧 本套听力原音</div>' +
        '<audio id="l-audio" controls preload="metadata" src="' + audioSrc(p) + '"></audio>' +
        '<div class="la-resume" id="l-resume" hidden></div>' +
        '<div class="la-ctrl">' +
          '<button type="button" class="mini-btn la-play-btn" id="l-play-toggle">▶ 播放</button>' +
          '<button type="button" class="mini-btn" data-seek="-5">↺ -5s</button>' +
          '<button type="button" class="mini-btn" data-seek="5">+5s ↻</button>' +
        '</div>' +
        '<div class="la-ctrl">' +
          '<span class="la-sp">倍速</span>' +
          '<button type="button" class="mini-btn spd-btn" data-rate="0.85">0.85x</button>' +
          '<button type="button" class="mini-btn spd-btn on" data-rate="1">1.0x</button>' +
          '<button type="button" class="mini-btn spd-btn" data-rate="1.2">1.2x</button>' +
        '</div>' +
        '<div class="la-tip">空格暂停/继续 · 自动记忆听到位置，下次打开直接续听。</div></div>'
      : '<div class="la-box dim"><div class="la-t">本套暂无听力音频</div>' +
        '<div class="la-tip">可用作「看题作答 / 阅读式」练习，荧光笔与交卷批改均可用。</div></div>';

    var LISTEN_GROUPS = {
      1:  { tag: '新闻 1', sub: 'Questions 1–2 · 2 题',   en: 'Questions 1 and 2 are based on the news report you have just heard.' },
      3:  { tag: '新闻 2', sub: 'Questions 3–4 · 2 题',   en: 'Questions 3 and 4 are based on the news report you have just heard.' },
      5:  { tag: '新闻 3', sub: 'Questions 5–7 · 3 题',   en: 'Questions 5 to 7 are based on the news report you have just heard.' },
      8:  { tag: '长对话 1', sub: 'Questions 8–11 · 4 题',  en: 'Questions 8 to 11 are based on the conversation you have just heard.' },
      12: { tag: '长对话 2', sub: 'Questions 12–15 · 4 题', en: 'Questions 12 to 15 are based on the conversation you have just heard.' },
      16: { tag: '短文 1', sub: 'Questions 16–18 · 3 题', en: 'Questions 16 to 18 are based on the passage you have just heard.' },
      19: { tag: '短文 2', sub: 'Questions 19–21 · 3 题', en: 'Questions 19 to 21 are based on the passage you have just heard.' },
      22: { tag: '短文 3', sub: 'Questions 22–25 · 4 题', en: 'Questions 22 to 25 are based on the passage you have just heard.' }
    };

    var jumpBtns = Object.keys(LISTEN_GROUPS).map(function (qn) {
      var g = LISTEN_GROUPS[qn];
      return '<button type="button" class="lj-btn" data-ljump="' + qn + '">' + g.tag + '<small>' + qn + '题起</small></button>';
    }).join('');

    var groups = (p.listen || []).map(function (sec) {
      var qs = (sec.qs || []).map(function (q) {
        var qn = q[0], opts = q[1] || [];
        var grp = LISTEN_GROUPS[qn];
        var grpHTML = grp
          ? '<div class="l-subhead"><span class="ls-tag">' + grp.tag + '</span><span class="ls-sub">' + grp.sub + '</span><span class="ls-en">' + grp.en + '</span></div>'
          : '';
        var trArr = lTrans[String(qn)] || [];
        var optsHTML = ['A', 'B', 'C', 'D'].map(function (k, i) {
          var tr = trArr[i] ? '<span class="l-tr" hidden>' + esc(trArr[i]) + '</span>' : '';
          return '<button class="l-opt" data-q="' + qn + '" data-k="' + k + '">' +
            '<span class="lk">' + k + '</span><span class="lt">' + tokenizeWords(opts[i] || '', qn, k) + tr + '</span></button>';
        }).join('');
        return grpHTML + '<div class="l-q" id="lq-' + qn + '"><div class="lq-stem"><span class="lq-n">' + qn + '</span><span class="lq-res" hidden></span></div>' +
          '<div class="l-opts">' + optsHTML + '</div></div>';
      }).join('');
      return '<div class="l-sec"><div class="l-sec-t">' + (secNames[sec.sec] || ('Section ' + sec.sec)) + '</div>' +
        (sec.d ? '<div class="l-sec-d">' + esc(sec.d) + '</div>' : '') + qs + '</div>';
    }).join('');

    body().innerHTML =
      backBtn() +
      '<div class="drill-page listen-page">' +
        '<div class="dp-head-row"><div class="dp-title">' + ptitle(p) + ' · 听力</div>' + pdfButtonHTML(id) + '</div>' +
        '<div class="listen-layout" id="l-layout">' +
          '<div class="listen-main">' +
            '<div id="l-report" class="grade-card" hidden></div>' +
            groups +
          '</div>' +
          '<aside class="listen-side">' +
            audioHTML +
            '<div class="l-side-actions">' +
              '<div class="l-score" id="l-score"></div>' +
              '<div class="l-side-btns">' +
                '<button class="mini-btn primary-mini" id="l-grade">交卷批改</button>' +
                (hasOptTrans ? '<button class="mini-btn" id="l-tr-btn">选项译文</button>' : '') +
                '<button class="mini-btn" id="l-hl-btn">🖍 荧光笔 (H)</button>' +
                '<button class="mini-btn" id="l-hl-clear">清除标记</button>' +
                '<button class="mini-btn" id="l-reset">重做本题</button>' +
              '</div>' +
              '<div class="l-mark-tip">开荧光笔可点/扫词高亮 · 点字母照常选答案 · 右键划掉排除</div>' +
            '</div>' +
            '<div class="l-jump-card">' +
              '<div class="lj-t">小篇快跳</div>' +
              '<div class="l-jump-grid">' + jumpBtns + '</div>' +
            '</div>' +
          '</aside>' +
        '</div>' +
      '</div>';
    bindBack();
    bindPdfButton(p);

    var aud = document.getElementById('l-audio');
    if (aud) {
      var resumeEl = document.getElementById('l-resume');
      var resumeApplied = false;
      var lastSavedAt = 0;

      var applyResume = function () {
        if (resumeApplied) return;
        var saved = getAudioPos(id);
        if (saved && saved.t >= 2 && aud.duration && saved.t < aud.duration - 3) {
          resumeApplied = true;
          aud.currentTime = saved.t;
          if (resumeEl) {
            resumeEl.innerHTML = '<span>🔖 上次听到 <b>' + fmtTime(saved.t) + '</b>（已自动定位）</span>' +
              '<button type="button" class="la-from0" id="l-from0">从头听</button>';
            resumeEl.hidden = false;
            var f0 = document.getElementById('l-from0');
            if (f0) f0.addEventListener('click', function () {
              aud.currentTime = 0;
              clearAudioPos(id);
              resumeEl.hidden = true;
            });
          }
        }
      };
      if (aud.readyState >= 1 && aud.duration > 0) applyResume();
      else aud.addEventListener('loadedmetadata', applyResume, { once: true });

      aud.addEventListener('timeupdate', function () {
        var now = Date.now();
        if (now - lastSavedAt >= 2000 && aud.currentTime >= 2) {
          lastSavedAt = now;
          saveAudioPos(id, aud.currentTime, aud.duration);
        }
      });
      aud.addEventListener('pause', function () {
        if (aud.currentTime >= 2 && (!aud.duration || aud.currentTime < aud.duration - 2)) {
          saveAudioPos(id, aud.currentTime, aud.duration);
        }
      });
      aud.addEventListener('seeked', function () {
        if (aud.currentTime >= 2) saveAudioPos(id, aud.currentTime, aud.duration);
        else if (aud.currentTime < 2) clearAudioPos(id);
      });
      aud.addEventListener('ended', function () {
        clearAudioPos(id);
        if (resumeEl) resumeEl.hidden = true;
      });

      var playBtn = document.getElementById('l-play-toggle');
      var syncPlayBtn = function () {
        if (!playBtn) return;
        playBtn.textContent = aud.paused ? '▶ 播放' : '⏸ 暂停';
        playBtn.classList.toggle('playing', !aud.paused);
      };
      if (playBtn) {
        playBtn.addEventListener('click', function () {
          if (aud.paused) aud.play(); else aud.pause();
        });
        aud.addEventListener('play', syncPlayBtn);
        aud.addEventListener('pause', syncPlayBtn);
        aud.addEventListener('ended', syncPlayBtn);
      }
      body().querySelectorAll('[data-seek]').forEach(function (btn) {
        btn.addEventListener('click', function () {
          var d = parseFloat(btn.dataset.seek) || 0;
          aud.currentTime = Math.max(0, Math.min(aud.duration || 1e9, (aud.currentTime || 0) + d));
        });
      });
      body().querySelectorAll('[data-rate]').forEach(function (btn) {
        btn.addEventListener('click', function () {
          aud.playbackRate = parseFloat(btn.dataset.rate) || 1;
          body().querySelectorAll('[data-rate]').forEach(function (x) { x.classList.toggle('on', x === btn); });
        });
      });
    }

    body().querySelectorAll('[data-ljump]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        var card = document.getElementById('lq-' + btn.dataset.ljump);
        if (!card) return;
        card.scrollIntoView({ behavior: 'smooth', block: 'center' });
        card.style.outline = '2px solid #2f6f8f';
        card.style.outlineOffset = '3px';
        setTimeout(function () { card.style.outline = 'none'; }, 1000);
      });
    });

    /* 荧光笔 & 右键排除 */
    var layoutEl = document.getElementById('l-layout');
    var hlBtn = document.getElementById('l-hl-btn');
    var hlOn = false;
    var painting = false, paintVal = true;

    function saveMarks() { dset('lmark.' + id, marks); }
    function setWordMark(el, val) {
      var k = el.dataset.w;
      if (!k) return;
      el.classList.toggle('hl-on', val);
      if (val) marks.w[k] = 1; else delete marks.w[k];
    }

    Object.keys(marks.w).forEach(function (wk) {
      var el = body().querySelector('.hl-w[data-w="' + wk + '"]');
      if (el) el.classList.add('hl-on');
    });
    Object.keys(marks.x).forEach(function (xk) {
      var p2 = xk.split(':');
      if (p2.length !== 2) return;
      var opt = body().querySelector('.l-opt[data-q="' + p2[0] + '"][data-k="' + p2[1] + '"]');
      if (opt) opt.classList.add('struck');
    });

    hlBtn.addEventListener('click', function () {
      hlOn = !hlOn;
      hlBtn.classList.toggle('on', hlOn);
      if (layoutEl) layoutEl.classList.toggle('hl-mode', hlOn);
    });

    var mainCol = layoutEl.querySelector('.listen-main');
    mainCol.addEventListener('pointerdown', function (ev) {
      if (!hlOn || ev.button !== 0) return;
      var w = ev.target.closest('.hl-w');
      if (!w) return;
      ev.preventDefault();
      painting = true;
      paintVal = !w.classList.contains('hl-on');
      setWordMark(w, paintVal);
      saveMarks();
    });
    mainCol.addEventListener('pointerover', function (ev) {
      if (!painting || !hlOn) return;
      var w = ev.target.closest('.hl-w');
      if (!w) return;
      setWordMark(w, paintVal);
      saveMarks();
    });
    var stopPaint = function () { painting = false; };
    window.addEventListener('pointerup', stopPaint);
    window.addEventListener('pointercancel', stopPaint);

    mainCol.addEventListener('contextmenu', function (ev) {
      var opt = ev.target.closest('.l-opt');
      if (!opt) return;
      ev.preventDefault();
      var xk = opt.dataset.q + ':' + opt.dataset.k;
      var next = !opt.classList.contains('struck');
      opt.classList.toggle('struck', next);
      if (next) marks.x[xk] = 1; else delete marks.x[xk];
      saveMarks();
    });

    document.getElementById('l-hl-clear').addEventListener('click', function () {
      marks = { w: {}, x: {} };
      saveMarks();
      body().querySelectorAll('.hl-w.hl-on').forEach(function (el) { el.classList.remove('hl-on'); });
      body().querySelectorAll('.l-opt.struck').forEach(function (el) { el.classList.remove('struck'); });
      if (window.toast) toast('已清除本套荧光笔与排除标记');
    });

    var graded = false;
    function updateProgress() {
      var done = 0;
      for (var qn = 1; qn <= 25; qn++) if (ans[qn]) done++;
      document.getElementById('l-score').textContent = '已答 ' + done + ' / 25 题';
    }

    function computeAndRenderGrade() {
      var totalRight = 0, totalWrong = 0, totalMiss = 0, score = 0;
      var sec = { A: { r: 0, t: 7 }, B: { r: 0, t: 8 }, C: { r: 0, t: 10 } };
      var wrongList = [];

      for (var qn = 1; qn <= 25; qn++) {
        var key = A[qn];
        var mine = ans[qn] || '';
        var weight = qn >= 16 ? 14.2 : 7.1;
        var card = document.getElementById('lq-' + qn);
        var resEl = card ? card.querySelector('.lq-res') : null;

        if (card) {
          card.querySelectorAll('.l-opt').forEach(function (o) {
            o.classList.remove('right', 'wrong');
            if (graded && key) {
              if (o.dataset.k === key) o.classList.add('right');
              else if (o.dataset.k === mine) o.classList.add('wrong');
            }
          });
        }

        if (!key) {
          if (resEl) resEl.hidden = true;
          continue;
        }
        if (mine === key) {
          totalRight++;
          score += weight;
          if (qn <= 7) sec.A.r++;
          else if (qn <= 15) sec.B.r++;
          else sec.C.r++;
          if (resEl) {
            resEl.hidden = !graded;
            resEl.className = 'lq-res ok';
            resEl.textContent = '✓ 答对';
          }
        } else if (mine) {
          totalWrong++;
          wrongList.push({ qn: qn, mine: mine, key: key });
          if (resEl) {
            resEl.hidden = !graded;
            resEl.className = 'lq-res no';
            resEl.textContent = '✗ 你选 ' + mine + ' · 正解 ' + key;
          }
        } else {
          totalMiss++;
          wrongList.push({ qn: qn, mine: '', key: key });
          if (resEl) {
            resEl.hidden = !graded;
            resEl.className = 'lq-res miss';
            resEl.textContent = '未答 · 正解 ' + key;
          }
        }
      }

      var report = document.getElementById('l-report');
      if (!graded) {
        report.hidden = true;
        return;
      }

      var finalScore = Math.round(score * 10) / 10;
      dset('lgrade.' + id, { score: finalScore, right: totalRight, total: 25 });

      var chips = wrongList.map(function (w) {
        var label = w.mine ? ('第' + w.qn + '题 选' + w.mine + '→' + w.key) : ('第' + w.qn + '题 未答→' + w.key);
        return '<button type="button" class="gc-chip" data-jump="' + w.qn + '">' + label + '</button>';
      }).join('');

      report.innerHTML =
        '<div class="gc-top">' +
          '<div><div class="gc-score">' + finalScore.toFixed(1) + '<small> / 248.5</small></div>' +
          '<div class="gc-meta">答对 <b>' + totalRight + '</b> / 25 · 答错 ' + totalWrong + ' · 未答 ' + totalMiss + '</div></div>' +
          '<div class="gc-actions">' +
            (PDF_MAP[id] ? '<button type="button" class="mini-btn" id="l-report-ans-pdf">📖 对照答案/听力原文PDF</button>' : '') +
            (wrongList.length ? '<button type="button" class="mini-btn primary-mini" id="l-sync-wrong">收录错题到错题回炉</button>' : '<span class="gc-perfect">全部答对！</span>') +
          '</div>' +
        '</div>' +
        '<div class="gc-grid">' +
          '<div class="gc-cell"><b>' + sec.A.r + ' / 7</b><span>新闻 (7.1分/题)</span></div>' +
          '<div class="gc-cell"><b>' + sec.B.r + ' / 8</b><span>长对话 (7.1分/题)</span></div>' +
          '<div class="gc-cell"><b>' + sec.C.r + ' / 10</b><span>短文 (14.2分/题)</span></div>' +
        '</div>' +
        (wrongList.length ? '<div class="gc-wrongs"><div class="gc-wt">错题与未答题（点击跳转）：</div><div class="gc-chips">' + chips + '</div></div>' : '');
      report.hidden = false;

      var repAnsBtn = document.getElementById('l-report-ans-pdf');
      if (repAnsBtn) {
        repAnsBtn.addEventListener('click', function () { window.open(ansPdfUrl(p), '_blank', 'noopener'); });
      }

      report.querySelectorAll('[data-jump]').forEach(function (btn) {
        btn.addEventListener('click', function () {
          var target = document.getElementById('lq-' + btn.dataset.jump);
          if (!target) return;
          target.scrollIntoView({ behavior: 'smooth', block: 'center' });
          target.style.outline = '2.5px solid var(--red)';
          target.style.outlineOffset = '3px';
          setTimeout(function () { target.style.outline = 'none'; }, 1200);
        });
      });

      var syncBtn = document.getElementById('l-sync-wrong');
      if (syncBtn) {
        syncBtn.addEventListener('click', function () {
          if (!window.Store) return;
          var wrong = Store.wrong();
          if (!wrong[id]) wrong[id] = {};
          var added = 0;
          wrongList.forEach(function (w) {
            wrong[id][w.qn] = w.mine || '未答';
            added++;
          });
          Store.set('wrong', wrong);
          syncBtn.textContent = '✓ 已收录 ' + added + ' 题';
          syncBtn.disabled = true;
          if (window.toast) toast('已将 ' + added + ' 道错题收录到「错题回炉」');
        });
      }
    }

    // 选项点击（开荧光笔时点词不触发选答案，点字母框 .lk 依然可选）
    body().querySelectorAll('.l-opt').forEach(function (b) {
      b.addEventListener('click', function (ev) {
        if (hlOn && ev.target.closest('.hl-w') && !ev.target.closest('.lk')) return;
        var qn = b.dataset.q, k = b.dataset.k;
        ans[qn] = (ans[qn] === k) ? undefined : k;
        dset('lans.' + id, ans);
        body().querySelectorAll('.l-opt[data-q="' + qn + '"]').forEach(function (o) { o.classList.remove('sel'); });
        if (ans[qn]) b.classList.add('sel');
        updateProgress();
        if (graded) computeAndRenderGrade();
      });
    });
    // 恢复已选
    Object.keys(ans).forEach(function (qn) {
      if (!ans[qn]) return;
      var b = body().querySelector('.l-opt[data-q="' + qn + '"][data-k="' + ans[qn] + '"]');
      if (b) b.classList.add('sel');
    });
    updateProgress();

    document.getElementById('l-grade').addEventListener('click', function () {
      if (!Object.keys(A).length) {
        if (window.toast) toast('本套暂无标准答案数据');
        return;
      }
      graded = !graded;
      this.textContent = graded ? '收起批改' : '交卷批改';
      computeAndRenderGrade();
    });

    document.getElementById('l-reset').addEventListener('click', function () {
      ans = {};
      dset('lans.' + id, {});
      marks = { w: {}, x: {} };
      saveMarks();
      clearAudioPos(id);
      if (aud) aud.currentTime = 0;
      var rEl = document.getElementById('l-resume');
      if (rEl) rEl.hidden = true;
      graded = false;
      document.getElementById('l-grade').textContent = '交卷批改';
      body().querySelectorAll('.l-opt').forEach(function (o) { o.classList.remove('sel', 'right', 'wrong', 'struck'); });
      body().querySelectorAll('.hl-w.hl-on').forEach(function (el) { el.classList.remove('hl-on'); });
      body().querySelectorAll('.lq-res').forEach(function (r) { r.hidden = true; });
      document.getElementById('l-report').hidden = true;
      updateProgress();
      if (window.toast) toast('已清空本套听力作答、标记与播放进度');
    });

    var trBtn = document.getElementById('l-tr-btn');
    if (trBtn) {
      var trOn = false;
      trBtn.addEventListener('click', function () {
        trOn = !trOn;
        trBtn.classList.toggle('on', trOn);
        trBtn.textContent = trOn ? '隐藏译文' : '选项译文';
        body().querySelectorAll('.l-tr').forEach(function (el) { el.hidden = !trOn; });
      });
    }
  }

  /* ============ 阅读专项（选词 / 匹配 / 仔细） ============ */
  function splitReadCSentences(text) {
    var s = String(text || '').replace(/\s+/g, ' ').trim();
    if (!s) return [];
    s = s.replace(/([.!?]["'”’)\]]*)(?=[A-Z“"‘'])/g, '$1 ');
    return s.replace(/([.!?]["'”’)\]]*)\s+/g, '$1\u0000').split('\u0000')
      .map(function (x) { return x.trim(); }).filter(Boolean);
  }

  function formatReadCParagraphs(rawText) {
    var src = String(rawText || '').trim();
    if (!src) return [];
    if (src.indexOf('\n') >= 0) {
      return src.split(/\n+/).map(function (para) {
        return { sents: splitReadCSentences(para) };
      }).filter(function (g) { return g.sents.length > 0; });
    }
    var allSents = splitReadCSentences(src);
    var paras = [];
    for (var i = 0; i < allSents.length; i += 3) {
      paras.push({ sents: allSents.slice(i, i + 3) });
    }
    return paras;
  }

  function cleanDisplayText(s) {
    return String(s || '')
      .replace(/([,;:])([A-Za-z])/g, '$1 $2')
      .replace(/([A-Za-z])([“])/g, '$1 $2')
      .replace(/([”])([A-Za-z])/g, '$1 $2');
  }

  function tokenizeReadText(text, prefix) {
    var parts = String(text || '').split(/([A-Za-z0-9']+)/);
    var out = '', wi = 0;
    for (var i = 0; i < parts.length; i++) {
      var seg = parts[i];
      if (!seg) continue;
      if (/^[A-Za-z0-9']+$/.test(seg)) {
        out += '<span class="hl-w" data-w="' + prefix + ':' + (wi++) + '">' + esc(seg) + '</span>';
      } else {
        out += esc(seg);
      }
    }
    return out;
  }

  function openRead(p, kind) {
    clearActiveTimer();
    currentAudioId = null;
    lastType = 'read';
    window.scrollTo(0, 0);

    var id = pid(p);
    var A = answerOf(id);
    var T = transOf(id);
    var KIND_META = {
      readA: { label: '选词填空', range: '26–35题', from: 26, to: 35, weight: 3.55 },
      readB: { label: '段落匹配', range: '36–45题', from: 36, to: 45, weight: 7.1 },
      readC: { label: '仔细阅读', range: '46–55题', from: 46, to: 55, weight: 14.2 }
    };
    var meta = KIND_META[kind] || KIND_META.readA;
    var prefs = dget('rprefs', { size: 'md', layout: 'split' });
    if (!prefs || typeof prefs !== 'object') prefs = { size: 'md', layout: 'split' };
    if (!prefs.size) prefs.size = 'md';
    if (!prefs.layout) prefs.layout = 'split';

    var ans = getReadAns(id, kind);
    if (!ans || typeof ans !== 'object') ans = {};
    var marks = dget('rmark.' + id + '.' + kind, { w: {}, x: {} });
    if (!marks || typeof marks !== 'object') marks = { w: {}, x: {} };
    if (!marks.w) marks.w = {};
    if (!marks.x) marks.x = {};

    var secData = p[kind];
    var kindTabsHTML = ['readA', 'readB', 'readC'].map(function (k) {
      var m = KIND_META[k];
      return '<button type="button" class="mini-btn rd-kind-btn' + (k === kind ? ' on' : '') + '" data-rkind="' + k + '">' +
        m.label + ' <small>' + m.range + '</small></button>';
    }).join('');

    if (!secData || (kind === 'readC' && (!secData.length))) {
      body().innerHTML =
        backBtn() +
        '<div class="drill-page read-page">' +
          '<div class="dp-head-row read-head-row">' +
            '<div class="dp-title">' + ptitle(p) + ' · ' + meta.label + '</div>' +
            '<div class="rd-kind-tabs">' + kindTabsHTML + '</div>' +
            pdfButtonHTML(id) +
          '</div>' +
          '<div class="empty-tip"><span class="big">缺</span>本套' + meta.label + '数据暂缺</div>' +
        '</div>';
      bindBack();
      bindPdfButton(p);
      body().querySelectorAll('[data-rkind]').forEach(function (btn) {
        btn.addEventListener('click', function () {
          if (btn.dataset.rkind !== kind) openRead(p, btn.dataset.rkind);
        });
      });
      return;
    }

    var hasTrans = false;
    if (kind === 'readA') hasTrans = !!(T.ra && T.ra.s && Object.keys(T.ra.s).length);
    else if (kind === 'readB') hasTrans = !!(T.rb && ((T.rb.p && Object.keys(T.rb.p).length) || (T.rb.s && Object.keys(T.rb.s).length)));
    else if (kind === 'readC') hasTrans = !!(T.rc && T.rc.length);

    var qns = [];
    if (kind === 'readA') qns = (secData.qs || []).map(function (q) { return q[0]; });
    else if (kind === 'readB') qns = (secData.qs || []).map(function (q) { return q[0]; });
    else (secData || []).forEach(function (pa) { (pa.qs || []).forEach(function (q) { qns.push(q[0]); }); });

    var totalQ = qns.length || 10;
    var activeBlank = qns[0] || 26;
    for (var ai = 0; ai < qns.length; ai++) {
      if (!ans[qns[ai]]) { activeBlank = qns[ai]; break; }
    }
    var openPickerQn = null;
    var activePassageIdx = 0;
    var trOn = false;
    var hlOn = false;
    var gradeMode = null;
    var graded = false;
    var painting = false, paintVal = true;

    function wordAtReadA(k) {
      if (!k || !secData || !secData.words) return '';
      return secData.words[k.charCodeAt(0) - 65] || '';
    }

    function buildContentHTML() {
      if (kind === 'readA') {
        var sentCards = (secData.qs || []).map(function (q) {
          var qn = q[0], text = q[1] || '';
          var trTxt = (T.ra && T.ra.s && T.ra.s[String(qn)]) ? T.ra.s[String(qn)] : '';
          var parts = String(text).split(/_{2,}/);
          var stemHTML = '';
          if (parts.length > 1) {
            stemHTML = tokenizeReadText(parts[0], 'ra' + qn + 'a') +
              '<button type="button" class="rd-blank" data-blank="' + qn + '">____</button>' +
              tokenizeReadText(parts.slice(1).join('____'), 'ra' + qn + 'b');
          } else {
            stemHTML = tokenizeReadText(text, 'ra' + qn) +
              ' <button type="button" class="rd-blank" data-blank="' + qn + '">____</button>';
          }
          return '<div class="rd-qcard ra-qcard" id="rq-' + qn + '" data-qn="' + qn + '">' +
            '<div class="rd-qhead"><span class="lq-n">' + qn + '</span><span class="rd-qhint">点击空白处选中并填词</span><span class="lq-res" hidden></span></div>' +
            '<div class="rd-stem">' + stemHTML + '</div>' +
            (trTxt ? '<div class="r-tr" hidden>' + esc(trTxt) + '</div>' : '') +
          '</div>';
        }).join('');

        var bankChips = (secData.words || []).map(function (w, i) {
          if (!w || !String(w).trim()) return '';
          var L = String.fromCharCode(65 + i);
          return '<button type="button" class="ra-chip" data-bank="' + L + '">' +
            '<span class="ra-k">' + L + '</span>' +
            '<span class="ra-w">' + esc(w) + '</span>' +
            '<span class="ra-used-qn"></span>' +
          '</button>';
        }).join('');

        return (secData.d ? '<div class="dir-box rd-dir">' + esc(secData.d) + '</div>' : '') +
          '<div class="ra-layout">' +
            '<div class="ra-questions">' + sentCards +
              '<div class="q-foot-grade">' +
                '<span class="q-fg-tip">做完可直接批量批改</span>' +
                '<button type="button" class="mini-btn" data-rfgrade="answered">批改已答题</button>' +
                '<button type="button" class="mini-btn primary-mini" data-rfgrade="all">批改全部</button>' +
              '</div>' +
            '</div>' +
            '<aside class="ra-bank-side">' +
              '<div class="ra-bank-head"><b>备选词库（15选10）</b><span id="ra-active-tip">当前填入：第 ' + activeBlank + ' 题</span></div>' +
              '<div class="ra-bank-grid">' + bankChips + '</div>' +
              '<div class="ra-bank-tip">先点左侧空位（或直接点词），即可填入；再点已填词可清除。</div>' +
            '</aside>' +
          '</div>';
      }

      if (kind === 'readB') {
        var parasHTML = (secData.paras || []).map(function (pa) {
          var letter = pa[0], text = pa[1] || '';
          var trTxt = (T.rb && T.rb.p && T.rb.p[letter]) ? T.rb.p[letter] : '';
          return '<div class="rb-para-card" id="rb-para-' + esc(letter) + '">' +
            '<div class="rb-para-head"><span class="rb-badge">' + esc(letter) + ' 段</span></div>' +
            '<div class="rb-para-text">' + tokenizeReadText(cleanDisplayText(text), 'rbp' + letter) + '</div>' +
            (trTxt ? '<div class="r-tr" hidden>' + esc(trTxt) + '</div>' : '') +
          '</div>';
        }).join('');

        var paraLetters = (secData.paras || []).map(function (pa) { return pa[0]; });
        var qCards = (secData.qs || []).map(function (q) {
          var qn = q[0], text = q[1] || '';
          var trTxt = (T.rb && T.rb.s && T.rb.s[String(qn)]) ? T.rb.s[String(qn)] : '';
          var letterBtns = paraLetters.map(function (L) {
            return '<button type="button" class="rb-letter-btn" data-rbq="' + qn + '" data-rbl="' + esc(L) + '">' + esc(L) + '</button>';
          }).join('');
          return '<div class="rd-qcard rb-qcard" id="rq-' + qn + '">' +
            '<div class="rd-qhead"><span class="lq-n">' + qn + '</span><span class="lq-res" hidden></span></div>' +
            '<div class="rd-stem">' + tokenizeReadText(text, 'rbs' + qn) + '</div>' +
            (trTxt ? '<div class="r-tr" hidden>' + esc(trTxt) + '</div>' : '') +
            '<div class="rb-qbar">' +
              '<button type="button" class="mini-btn rb-pick-btn" data-rbpick="' + qn + '">选择段落 ▾</button>' +
              '<button type="button" class="mini-btn rb-loc-btn" data-rbloc="' + qn + '" hidden>定位段落</button>' +
            '</div>' +
            '<div class="rb-picker-grid" data-rbgrid="' + qn + '" hidden>' + letterBtns + '</div>' +
          '</div>';
        }).join('');

        return (secData.d ? '<div class="dir-box rd-dir">' + esc(secData.d) + '</div>' : '') +
          '<div class="read-split">' +
            '<div class="read-pane" id="rb-pane">' + parasHTML + '</div>' +
            '<div class="read-questions">' + qCards +
              '<div class="q-foot-grade">' +
                '<span class="q-fg-tip">做完可直接批量批改</span>' +
                '<button type="button" class="mini-btn" data-rfgrade="answered">批改已答题</button>' +
                '<button type="button" class="mini-btn primary-mini" data-rfgrade="all">批改全部</button>' +
              '</div>' +
            '</div>' +
          '</div>';
      }

      /* readC */
      var subTabsHTML = (secData || []).map(function (pa, pi) {
        var firstQ = (pa.qs && pa.qs[0]) ? pa.qs[0][0] : (46 + pi * 5);
        var lastQ = (pa.qs && pa.qs.length) ? pa.qs[pa.qs.length - 1][0] : (firstQ + 4);
        return '<button type="button" class="rd-subtab' + (pi === activePassageIdx ? ' on' : '') + '" data-rcidx="' + pi + '">' +
          'Passage ' + (pi + 1) + '（' + firstQ + '–' + lastQ + '题）<span class="rd-subcnt" data-rccnt="' + pi + '"></span></button>';
      }).join('');

      var passagesHTML = (secData || []).map(function (pa, pi) {
        var paras = formatReadCParagraphs(pa.p);
        var rcT = (T.rc && T.rc[pi]) ? T.rc[pi] : null;
        var totalSents = paras.reduce(function (acc, g) { return acc + g.sents.length; }, 0);
        var wholeMode = !!(rcT && Array.isArray(rcT.s) && rcT.s.length && rcT.s.length < totalSents * 0.5);
        var si = 0;

        var passageBody = paras.map(function (g, gi) {
          var sentsHTML = g.sents.map(function (s) {
            var curIdx = si++;
            var trS = (!wholeMode && rcT && rcT.s && rcT.s[curIdx]) ? '<span class="r-tr rc-sent-tr" hidden>' + esc(rcT.s[curIdx]) + '</span>' : '';
            return '<span class="rc-sent">' + tokenizeReadText(cleanDisplayText(s), 'rc' + pi + 's' + curIdx) + '</span>' + trS;
          }).join(' ');
          return '<p class="rc-para" data-rcp="' + pi + '-' + gi + '">' + sentsHTML + '</p>';
        }).join('');

        if (wholeMode) {
          passageBody += '<div class="r-tr rc-whole-tr" hidden><b>整篇译文：</b>' + esc(rcT.s.join('')) + '</div>';
        }

        var qsHTML = (pa.qs || []).map(function (q, qi) {
          var qn = q[0], opts = q[1] || [];
          var stem = (pa.q && pa.q[qi]) ? pa.q[qi] : '';
          var stemTr = (rcT && rcT.q && rcT.q[qi]) ? rcT.q[qi] : '';
          var optTrs = (rcT && rcT.o && rcT.o[String(qn)]) ? rcT.o[String(qn)] : [];
          var optsHTML = ['A', 'B', 'C', 'D'].map(function (k, oi) {
            var otr = optTrs[oi] ? '<span class="r-tr l-tr" hidden>' + esc(optTrs[oi]) + '</span>' : '';
            return '<button type="button" class="l-opt" data-q="' + qn + '" data-k="' + k + '">' +
              '<span class="lk">' + k + '</span>' +
              '<span class="lt">' + tokenizeReadText(opts[oi] || '', 'rco' + qn + k) + otr + '</span>' +
            '</button>';
          }).join('');

          return '<div class="rd-qcard rc-qcard" id="rq-' + qn + '">' +
            '<div class="rd-qhead"><span class="lq-n">' + qn + '</span><span class="lq-res" hidden></span></div>' +
            (stem ? '<div class="rd-stem">' + tokenizeReadText(stem, 'rcq' + qn) + '</div>' : '') +
            (stemTr ? '<div class="r-tr" hidden>' + esc(stemTr) + '</div>' : '') +
            '<div class="l-opts">' + optsHTML + '</div>' +
          '</div>';
        }).join('');

        return '<div class="rc-passage-wrap" data-rcwrap="' + pi + '"' + (pi !== activePassageIdx ? ' hidden' : '') + '>' +
          '<div class="read-split">' +
            '<div class="read-pane">' +
              '<div class="rc-pane-head">Passage ' + (pi + 1) + '</div>' +
              passageBody +
            '</div>' +
            '<div class="read-questions">' + qsHTML +
              '<div class="q-foot-grade">' +
                '<span class="q-fg-tip">做完本篇可直接批改</span>' +
                '<button type="button" class="mini-btn" data-rfgrade="answered">批改已答题</button>' +
                '<button type="button" class="mini-btn primary-mini" data-rfgrade="passage">批改本篇</button>' +
              '</div>' +
            '</div>' +
          '</div>' +
        '</div>';
      }).join('');

      return '<div class="rd-subtabs">' + subTabsHTML + '</div>' + passagesHTML;
    }

    var pageClass = 'drill-page read-page rd-sz-' + prefs.size + (prefs.layout === 'stack' ? ' rd-stack' : '');
    body().innerHTML =
      backBtn() +
      '<div class="' + pageClass + '" id="read-page">' +
        '<div class="dp-head-row read-head-row">' +
          '<div class="dp-title">' + ptitle(p) + ' · ' + meta.label + '</div>' +
          '<div class="rd-kind-tabs">' + kindTabsHTML + '</div>' +
          pdfButtonHTML(id) +
        '</div>' +
        '<div class="read-toolbar" id="read-toolbar">' +
          '<span class="rd-prog" id="r-prog">已答 0 / ' + totalQ + '</span>' +
          '<div class="rd-tb-group" aria-label="字号">' +
            '<span class="rd-tb-lbl">字号</span>' +
            '<button type="button" class="mini-btn' + (prefs.size === 'sm' ? ' on' : '') + '" data-rsize="sm">小</button>' +
            '<button type="button" class="mini-btn' + (prefs.size === 'md' ? ' on' : '') + '" data-rsize="md">中</button>' +
            '<button type="button" class="mini-btn' + (prefs.size === 'lg' ? ' on' : '') + '" data-rsize="lg">大</button>' +
          '</div>' +
          (kind !== 'readA'
            ? '<button type="button" class="mini-btn" id="r-layout-btn">' + (prefs.layout === 'stack' ? '上下舒展' : '双栏对照') + '</button>'
            : '') +
          '<button type="button" class="mini-btn" id="r-dict-btn">🔍 查词</button>' +
          (hasTrans ? '<button type="button" class="mini-btn" id="r-tr-btn">译 译文</button>' : '') +
          '<button type="button" class="mini-btn" id="r-hl-btn">🖍 荧光笔 (H)</button>' +
          '<button type="button" class="mini-btn" id="r-hl-clear">清除标记</button>' +
          '<span class="rd-tb-sp"></span>' +
          '<button type="button" class="mini-btn" id="r-grade-ans">批改已答题</button>' +
          (kind === 'readC' ? '<button type="button" class="mini-btn" id="r-grade-pass">批改本篇</button>' : '') +
          '<button type="button" class="mini-btn primary-mini" id="r-grade">批改全部</button>' +
          '<button type="button" class="mini-btn" id="r-reset">重做本节</button>' +
        '</div>' +
        '<div id="r-report" class="grade-card" hidden></div>' +
        buildContentHTML() +
      '</div>';

    bindBack();
    bindPdfButton(p);

    var pageEl = document.getElementById('read-page');

    pageEl.querySelectorAll('[data-rkind]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        if (btn.dataset.rkind !== kind) openRead(p, btn.dataset.rkind);
      });
    });

    pageEl.querySelectorAll('[data-rsize]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        prefs.size = btn.dataset.rsize;
        dset('rprefs', prefs);
        pageEl.classList.remove('rd-sz-sm', 'rd-sz-md', 'rd-sz-lg');
        pageEl.classList.add('rd-sz-' + prefs.size);
        pageEl.querySelectorAll('[data-rsize]').forEach(function (b) { b.classList.toggle('on', b === btn); });
      });
    });

    var layoutBtn = document.getElementById('r-layout-btn');
    if (layoutBtn) {
      layoutBtn.addEventListener('click', function () {
        prefs.layout = (prefs.layout === 'stack') ? 'split' : 'stack';
        dset('rprefs', prefs);
        pageEl.classList.toggle('rd-stack', prefs.layout === 'stack');
        layoutBtn.textContent = prefs.layout === 'stack' ? '上下舒展' : '双栏对照';
      });
    }

    var dictBtn = document.getElementById('r-dict-btn');
    if (dictBtn) {
      dictBtn.addEventListener('click', function () {
        if (!window.Dict) return;
        Dict.setEnabled(!Dict.enabled());
        dictBtn.classList.toggle('on', Dict.enabled());
        if (window.toast) toast(Dict.enabled() ? '查词模式：点击文章或题目中的英文单词即可查词' : '查词模式已关闭');
      });
    }

    var trBtn = document.getElementById('r-tr-btn');
    if (trBtn) {
      trBtn.addEventListener('click', function () {
        trOn = !trOn;
        trBtn.classList.toggle('on', trOn);
        trBtn.textContent = trOn ? '隐藏译文' : '译 译文';
        pageEl.querySelectorAll('.r-tr').forEach(function (el) { el.hidden = !trOn; });
      });
    }

    function saveMarks() { dset('rmark.' + id + '.' + kind, marks); }
    function setWordMark(el, val) {
      var k = el.dataset.w;
      if (!k) return;
      el.classList.toggle('hl-on', val);
      if (val) marks.w[k] = 1; else delete marks.w[k];
    }

    Object.keys(marks.w).forEach(function (wk) {
      var el = pageEl.querySelector('.hl-w[data-w="' + wk + '"]');
      if (el) el.classList.add('hl-on');
    });
    Object.keys(marks.x).forEach(function (xk) {
      var p2 = xk.split(':');
      if (p2.length !== 2) return;
      var opt = pageEl.querySelector('.l-opt[data-q="' + p2[0] + '"][data-k="' + p2[1] + '"]');
      if (opt) opt.classList.add('struck');
    });

    var hlBtn = document.getElementById('r-hl-btn');
    hlBtn.addEventListener('click', function () {
      hlOn = !hlOn;
      hlBtn.classList.toggle('on', hlOn);
      pageEl.classList.toggle('hl-mode', hlOn);
    });

    pageEl.addEventListener('pointerdown', function (ev) {
      if (!hlOn || ev.button !== 0) return;
      var w = ev.target.closest('.hl-w');
      if (!w) return;
      ev.preventDefault();
      painting = true;
      paintVal = !w.classList.contains('hl-on');
      setWordMark(w, paintVal);
      saveMarks();
    });
    pageEl.addEventListener('pointerover', function (ev) {
      if (!painting || !hlOn) return;
      var w = ev.target.closest('.hl-w');
      if (!w) return;
      setWordMark(w, paintVal);
      saveMarks();
    });
    var stopPaint = function () { painting = false; };
    window.addEventListener('pointerup', stopPaint);
    window.addEventListener('pointercancel', stopPaint);

    pageEl.addEventListener('contextmenu', function (ev) {
      var opt = ev.target.closest('.l-opt');
      if (!opt) return;
      ev.preventDefault();
      var xk = opt.dataset.q + ':' + opt.dataset.k;
      var next = !opt.classList.contains('struck');
      opt.classList.toggle('struck', next);
      if (next) marks.x[xk] = 1; else delete marks.x[xk];
      saveMarks();
    });

    document.getElementById('r-hl-clear').addEventListener('click', function () {
      marks = { w: {}, x: {} };
      saveMarks();
      pageEl.querySelectorAll('.hl-w.hl-on').forEach(function (el) { el.classList.remove('hl-on'); });
      pageEl.querySelectorAll('.l-opt.struck').forEach(function (el) { el.classList.remove('struck'); });
      if (window.toast) toast('已清除本节荧光笔与排除标记');
    });

    function syncReadUI() {
      var done = 0;
      qns.forEach(function (qn) { if (ans[qn]) done++; });
      var progEl = document.getElementById('r-prog');
      if (progEl) progEl.textContent = '已答 ' + done + ' / ' + totalQ;

      if (kind === 'readA') {
        var usedBy = {};
        qns.forEach(function (qn) { if (ans[qn]) usedBy[ans[qn]] = qn; });
        pageEl.querySelectorAll('.ra-qcard').forEach(function (card) {
          var qn = +card.dataset.qn;
          card.classList.toggle('active', qn === activeBlank);
          var bl = card.querySelector('.rd-blank');
          if (bl) {
            var k = ans[qn];
            bl.textContent = k ? (k + '. ' + wordAtReadA(k)) : '____';
            bl.classList.toggle('filled', !!k);
          }
        });
        pageEl.querySelectorAll('.ra-chip').forEach(function (chip) {
          var k = chip.dataset.bank;
          var uq = usedBy[k];
          chip.classList.toggle('used', !!uq);
          var tag = chip.querySelector('.ra-used-qn');
          if (tag) tag.textContent = uq ? ('第' + uq + '题') : '';
        });
        var tip = document.getElementById('ra-active-tip');
        if (tip) tip.textContent = activeBlank ? ('当前填入：第 ' + activeBlank + ' 题') : '请点击左侧空位';
      } else if (kind === 'readB') {
        pageEl.querySelectorAll('.rb-qcard').forEach(function (card) {
          var qn = +card.id.replace('rq-', '');
          var sel = ans[qn] || '';
          var pBtn = card.querySelector('.rb-pick-btn');
          var locBtn = card.querySelector('.rb-loc-btn');
          var grid = card.querySelector('.rb-picker-grid');
          if (pBtn) {
            pBtn.textContent = sel ? ('已选 ' + sel + ' 段 ▾') : '选择段落 ▾';
            pBtn.classList.toggle('on', !!sel);
          }
          if (locBtn) {
            locBtn.hidden = !sel;
            if (sel) locBtn.textContent = '定位 ' + sel + ' 段';
          }
          if (grid) {
            grid.hidden = (openPickerQn !== qn);
            grid.querySelectorAll('.rb-letter-btn').forEach(function (lb) {
              lb.classList.toggle('on', lb.dataset.rbl === sel);
            });
          }
        });
      } else if (kind === 'readC') {
        (secData || []).forEach(function (pa, pi) {
          var pDone = 0, pTot = (pa.qs || []).length;
          (pa.qs || []).forEach(function (q) { if (ans[q[0]]) pDone++; });
          var cntEl = pageEl.querySelector('[data-rccnt="' + pi + '"]');
          if (cntEl) cntEl.textContent = pDone + '/' + pTot;
        });
        pageEl.querySelectorAll('.l-opt').forEach(function (o) {
          o.classList.toggle('sel', ans[o.dataset.q] === o.dataset.k);
        });
      }
    }

    function switchPassage(pi) {
      activePassageIdx = pi;
      pageEl.querySelectorAll('[data-rcidx]').forEach(function (b) {
        b.classList.toggle('on', +b.dataset.rcidx === pi);
      });
      pageEl.querySelectorAll('[data-rcwrap]').forEach(function (w) {
        w.hidden = (+w.dataset.rcwrap !== pi);
      });
    }

    /* 交互绑定 */
    if (kind === 'readA') {
      pageEl.querySelectorAll('.ra-qcard').forEach(function (card) {
        card.addEventListener('click', function (ev) {
          if (window.Dict && Dict.enabled()) return;
          if (hlOn && ev.target.closest('.hl-w')) return;
          var qn = +card.dataset.qn;
          var bl = ev.target.closest('.rd-blank');
          if (bl && ans[qn]) {
            delete ans[qn];
            saveReadAns(id, kind, ans);
            activeBlank = qn;
            syncReadUI();
            if (graded) computeAndRenderGrade();
            return;
          }
          activeBlank = qn;
          syncReadUI();
        });
      });
      pageEl.querySelectorAll('.ra-chip').forEach(function (chip) {
        chip.addEventListener('click', function () {
          var k = chip.dataset.bank;
          var targetQn = activeBlank || qns[0];
          if (!targetQn) return;
          ans[targetQn] = k;
          saveReadAns(id, kind, ans);
          /* 自动跳到下一道未填题 */
          var idx = qns.indexOf(targetQn);
          var nextQn = null;
          for (var i = 1; i <= qns.length; i++) {
            var cand = qns[(idx + i) % qns.length];
            if (!ans[cand]) { nextQn = cand; break; }
          }
          if (nextQn) activeBlank = nextQn;
          syncReadUI();
          if (graded) computeAndRenderGrade();
        });
      });
    } else if (kind === 'readB') {
      pageEl.querySelectorAll('[data-rbpick]').forEach(function (btn) {
        btn.addEventListener('click', function () {
          var qn = +btn.dataset.rbpick;
          openPickerQn = (openPickerQn === qn) ? null : qn;
          syncReadUI();
        });
      });
      pageEl.querySelectorAll('.rb-letter-btn').forEach(function (btn) {
        btn.addEventListener('click', function () {
          var qn = +btn.dataset.rbq, L = btn.dataset.rbl;
          ans[qn] = (ans[qn] === L) ? undefined : L;
          if (!ans[qn]) delete ans[qn];
          saveReadAns(id, kind, ans);
          openPickerQn = null;
          syncReadUI();
          if (graded) computeAndRenderGrade();
        });
      });
      pageEl.querySelectorAll('[data-rbloc]').forEach(function (btn) {
        btn.addEventListener('click', function () {
          var qn = +btn.dataset.rbloc;
          var L = ans[qn];
          if (!L) return;
          var para = document.getElementById('rb-para-' + L);
          if (!para) return;
          para.scrollIntoView({ behavior: 'smooth', block: 'center' });
          para.style.outline = '2.5px solid var(--red)';
          para.style.outlineOffset = '3px';
          setTimeout(function () { para.style.outline = 'none'; }, 1200);
        });
      });
    } else if (kind === 'readC') {
      pageEl.querySelectorAll('[data-rcidx]').forEach(function (btn) {
        btn.addEventListener('click', function () {
          switchPassage(+btn.dataset.rcidx);
        });
      });
      pageEl.querySelectorAll('.l-opt').forEach(function (btn) {
        btn.addEventListener('click', function (ev) {
          if (window.Dict && Dict.enabled() && !ev.target.closest('.lk')) return;
          if (hlOn && ev.target.closest('.hl-w') && !ev.target.closest('.lk')) return;
          var qn = btn.dataset.q, k = btn.dataset.k;
          if (ans[qn] === k) delete ans[qn]; else ans[qn] = k;
          saveReadAns(id, kind, ans);
          syncReadUI();
          if (graded) computeAndRenderGrade();
        });
      });
    }

    function syncReadGradeBtns() {
      var bAns = document.getElementById('r-grade-ans');
      var bPass = document.getElementById('r-grade-pass');
      var bAll = document.getElementById('r-grade');
      if (bAns) {
        bAns.classList.toggle('on', gradeMode === 'answered');
        bAns.textContent = gradeMode === 'answered' ? '收起批改' : '批改已答题';
      }
      if (bPass) {
        bPass.classList.toggle('on', gradeMode === 'passage');
        bPass.textContent = gradeMode === 'passage' ? '收起批改' : '批改本篇';
      }
      if (bAll) {
        bAll.textContent = gradeMode === 'all' ? '收起批改' : '批改全部';
      }
    }

    function triggerReadGrade(mode) {
      if (!Object.keys(A).length) {
        if (window.toast) toast('本套暂无标准答案数据');
        return;
      }
      gradeMode = (gradeMode === mode) ? null : mode;
      graded = !!gradeMode;
      syncReadGradeBtns();
      computeAndRenderGrade();
    }

    function computeAndRenderGrade() {
      var report = document.getElementById('r-report');
      qns.forEach(function (qn) {
        var card = document.getElementById('rq-' + qn);
        if (!card) return;
        var resEl = card.querySelector('.lq-res');
        if (resEl) resEl.hidden = true;
        if (kind === 'readC') {
          card.querySelectorAll('.l-opt').forEach(function (o) { o.classList.remove('right', 'wrong'); });
        }
      });

      if (!graded || !gradeMode) {
        report.hidden = true;
        return;
      }

      var targetQns = qns.slice();
      if (gradeMode === 'passage' && kind === 'readC' && Array.isArray(secData) && secData[activePassageIdx]) {
        targetQns = (secData[activePassageIdx].qs || []).map(function (q) { return q[0]; });
      }
      if (gradeMode === 'answered') {
        targetQns = targetQns.filter(function (qn) { return !!ans[qn]; });
        if (!targetQns.length) {
          if (window.toast) toast('请先作答至少 1 题');
          gradeMode = null;
          graded = false;
          syncReadGradeBtns();
          report.hidden = true;
          return;
        }
      }

      var totalRight = 0, totalWrong = 0, totalMiss = 0, score = 0;
      var evalTotal = targetQns.length;
      var maxScore = Math.round(evalTotal * meta.weight * 10) / 10;
      var wrongList = [];

      targetQns.forEach(function (qn) {
        var key = A[qn];
        var mine = ans[qn] || '';
        var card = document.getElementById('rq-' + qn);
        var resEl = card ? card.querySelector('.lq-res') : null;

        if (card && kind === 'readC') {
          card.querySelectorAll('.l-opt').forEach(function (o) {
            if (key) {
              if (o.dataset.k === key) o.classList.add('right');
              else if (o.dataset.k === mine) o.classList.add('wrong');
            }
          });
        }

        if (!key) {
          if (resEl) resEl.hidden = true;
          return;
        }
        if (mine === key) {
          totalRight++;
          score += meta.weight;
          if (resEl) {
            resEl.hidden = false;
            resEl.className = 'lq-res ok';
            resEl.textContent = '✓ 答对';
          }
        } else if (mine) {
          totalWrong++;
          wrongList.push({ qn: qn, mine: mine, key: key });
          if (resEl) {
            resEl.hidden = false;
            resEl.className = 'lq-res no';
            var keyTxt = (kind === 'readA') ? (key + '.' + wordAtReadA(key)) : key;
            resEl.textContent = '✗ 你选 ' + mine + ' · 正解 ' + keyTxt;
          }
        } else {
          totalMiss++;
          wrongList.push({ qn: qn, mine: '', key: key });
          if (resEl) {
            resEl.hidden = false;
            resEl.className = 'lq-res miss';
            var keyTxt2 = (kind === 'readA') ? (key + '.' + wordAtReadA(key)) : key;
            resEl.textContent = '未答 · 正解 ' + keyTxt2;
          }
        }
      });

      var finalScore = Math.round(score * 10) / 10;
      dset('rgrade.' + id + '.' + kind, { score: finalScore, right: totalRight, total: totalQ, evalTotal: evalTotal });
      var scopeLabel = gradeMode === 'answered'
        ? (meta.label + '（已作答 ' + evalTotal + ' 题）')
        : (gradeMode === 'passage' ? ('Passage ' + (activePassageIdx + 1)) : meta.label);

      var chips = wrongList.map(function (w) {
        var label = w.mine ? ('第' + w.qn + '题 选' + w.mine + '→' + w.key) : ('第' + w.qn + '题 未答→' + w.key);
        return '<button type="button" class="gc-chip" data-rjump="' + w.qn + '">' + label + '</button>';
      }).join('');

      report.innerHTML =
        '<div class="gc-top">' +
          '<div><div class="gc-score">' + finalScore.toFixed(1) + '<small> / ' + maxScore.toFixed(1) + '</small></div>' +
          '<div class="gc-meta">' + scopeLabel + '：答对 <b>' + totalRight + '</b> / ' + evalTotal + ' · 答错 ' + totalWrong + ' · 未答 ' + totalMiss + '</div></div>' +
          '<div class="gc-actions">' +
            (PDF_MAP[id] ? '<button type="button" class="mini-btn" id="r-report-ans-pdf">📖 对照答案解析PDF</button>' : '') +
            (wrongList.length ? '<button type="button" class="mini-btn primary-mini" id="r-sync-wrong">收录错题到错题回炉</button>' : '<span class="gc-perfect">本节全对！</span>') +
          '</div>' +
        '</div>' +
        (wrongList.length ? '<div class="gc-wrongs"><div class="gc-wt">错题与未答题（点击定位）：</div><div class="gc-chips">' + chips + '</div></div>' : '');
      report.hidden = false;

      var repAnsBtn = document.getElementById('r-report-ans-pdf');
      if (repAnsBtn) {
        repAnsBtn.addEventListener('click', function () { window.open(ansPdfUrl(p), '_blank', 'noopener'); });
      }

      report.querySelectorAll('[data-rjump]').forEach(function (btn) {
        btn.addEventListener('click', function () {
          var qn = +btn.dataset.rjump;
          if (kind === 'readC' && Array.isArray(secData)) {
            secData.forEach(function (pa, pi) {
              if ((pa.qs || []).some(function (q) { return q[0] === qn; })) switchPassage(pi);
            });
          }
          var target = document.getElementById('rq-' + qn);
          if (!target) return;
          target.scrollIntoView({ behavior: 'smooth', block: 'center' });
          target.style.outline = '2.5px solid var(--red)';
          target.style.outlineOffset = '3px';
          setTimeout(function () { target.style.outline = 'none'; }, 1200);
        });
      });

      var syncBtn = document.getElementById('r-sync-wrong');
      if (syncBtn) {
        syncBtn.addEventListener('click', function () {
          if (!window.Store) return;
          var wrong = Store.wrong();
          if (!wrong[id]) wrong[id] = {};
          var added = 0;
          wrongList.forEach(function (w) {
            wrong[id][w.qn] = w.mine || '未答';
            added++;
          });
          Store.set('wrong', wrong);
          syncBtn.textContent = '✓ 已收录 ' + added + ' 题';
          syncBtn.disabled = true;
          if (window.toast) toast('已将 ' + added + ' 道错题收录到「错题回炉」');
        });
      }
    }

    document.getElementById('r-grade-ans').addEventListener('click', function () {
      triggerReadGrade('answered');
    });
    var rPassBtn = document.getElementById('r-grade-pass');
    if (rPassBtn) {
      rPassBtn.addEventListener('click', function () {
        triggerReadGrade('passage');
      });
    }
    document.getElementById('r-grade').addEventListener('click', function () {
      triggerReadGrade('all');
    });
    pageEl.querySelectorAll('[data-rfgrade]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        triggerReadGrade(btn.dataset.rfgrade);
      });
    });

    document.getElementById('r-reset').addEventListener('click', function () {
      ans = {};
      saveReadAns(id, kind, {});
      dset('rgrade.' + id + '.' + kind, null);
      marks = { w: {}, x: {} };
      saveMarks();
      gradeMode = null;
      graded = false;
      openPickerQn = null;
      activeBlank = qns[0] || 26;
      syncReadGradeBtns();
      pageEl.querySelectorAll('.l-opt').forEach(function (o) { o.classList.remove('sel', 'right', 'wrong', 'struck'); });
      pageEl.querySelectorAll('.hl-w.hl-on').forEach(function (el) { el.classList.remove('hl-on'); });
      pageEl.querySelectorAll('.lq-res').forEach(function (r) { r.hidden = true; });
      document.getElementById('r-report').hidden = true;
      syncReadUI();
      if (window.toast) toast('已清空本节作答与标记');
    });

    syncReadUI();
  }

  document.addEventListener('click', function (ev) {
    var nav = ev.target.closest('[data-nav]');
    if (nav && nav.getAttribute('data-nav') !== 'drill') clearActiveTimer();
  });

  window.addEventListener('pagehide', flushActiveAudio);
  document.addEventListener('visibilitychange', function () {
    if (document.hidden) flushActiveAudio();
  });

  document.addEventListener('keydown', function (ev) {
    if (ev.ctrlKey || ev.metaKey || ev.altKey) return;
    if (document.body.dataset.view !== 'drill') return;
    if (ev.target && ev.target.closest && ev.target.closest('input,textarea,select,button,[contenteditable]')) return;
    if (ev.code === 'Space') {
      var aud = document.getElementById('l-audio');
      if (!aud) return;
      ev.preventDefault();
      if (aud.paused) aud.play(); else aud.pause();
    } else if (ev.key === 'h' || ev.key === 'H') {
      var hb = document.getElementById('l-hl-btn') || document.getElementById('r-hl-btn');
      if (!hb) return;
      ev.preventDefault();
      hb.click();
    }
  });

  window.Drill = { render: render };
})();
