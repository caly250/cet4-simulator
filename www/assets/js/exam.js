/* 刷题模块：试卷渲染 / 水墨圈选(仅字母) / 拖拽填空 / 主观题 / 模拟考 */
(function () {
  'use strict';

  window.ExamMode = { active: false };

  var cur = null, curTab = 'writing', curQn = 0;
  var raIdx = 0, raCount = 0, raQns = [], raReq = null;
  var rcPassageIdx = 0;
  var secGradeMode = null;
  var readHlOn = false, readPainting = false, readPaintVal = true, readMarks = { w: {}, x: {} };

  function isReadTab(tab) {
    return tab === 'readA' || tab === 'readB' || tab === 'readC';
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
  function loadReadMarks() {
    if (!cur || !isReadTab(curTab)) { readMarks = { w: {}, x: {} }; return; }
    var m = Store.get('rmark.' + cur.id + '.' + curTab, { w: {}, x: {} });
    if (!m || typeof m !== 'object') m = { w: {}, x: {} };
    if (!m.w) m.w = {};
    if (!m.x) m.x = {};
    readMarks = m;
  }
  function saveReadMarks() {
    if (!cur || !isReadTab(curTab)) return;
    Store.set('rmark.' + cur.id + '.' + curTab, readMarks);
  }
  function setReadWordMark(el, val) {
    var k = el.dataset.w;
    if (!k) return;
    el.classList.toggle('hl-on', val);
    if (val) readMarks.w[k] = 1; else delete readMarks.w[k];
  }
  function applyReadMarksToDOM() {
    var b = body();
    if (!b || !isReadTab(curTab)) return;
    Object.keys(readMarks.w).forEach(function (wk) {
      var el = b.querySelector('.hl-w[data-w="' + wk + '"]');
      if (el) el.classList.add('hl-on');
    });
    Object.keys(readMarks.x).forEach(function (xk) {
      var p2 = xk.split(':');
      if (p2.length !== 2) return;
      var opt = b.querySelector('.opt[data-q="' + p2[0] + '"][data-k="' + p2[1] + '"]');
      if (opt) opt.classList.add('struck');
    });
  }

  function cleanDisplayText(s) {
    return String(s || '')
      .replace(/([,;:])([A-Za-z])/g, '$1 $2')
      .replace(/([A-Za-z])([“])/g, '$1 $2')
      .replace(/([”])([A-Za-z])/g, '$1 $2');
  }
  function getExReadPrefs() {
    var p = Store.get('exReadPrefs', { size: 'md', layout: 'split' });
    if (!p || typeof p !== 'object') p = { size: 'md', layout: 'split' };
    if (!p.size) p.size = 'md';
    if (!p.layout) p.layout = 'split';
    return p;
  }
  function applyExReadPrefs() {
    var b = body();
    if (!b) return;
    var p = getExReadPrefs();
    b.classList.remove('ex-sz-sm', 'ex-sz-md', 'ex-sz-lg', 'ex-stack');
    b.classList.add('ex-sz-' + p.size);
    if (p.layout === 'stack') b.classList.add('ex-stack');
  }
  var TABS = [
    { id: 'writing', label: '写作' },
    { id: 'listen',  label: '听力' },
    { id: 'readA',   label: '阅读A·选词' },
    { id: 'readB',   label: '阅读B·匹配' },
    { id: 'readC',   label: '阅读C·仔细' },
    { id: 'trans',   label: '翻译' }
  ];
  var CIRCLES = [
    'M9,25 C5.5,13 15,5.2 22.5,4.8 C32.5,4.3 40,10.5 39.6,21.5 C39.2,33 30.5,39.6 21.5,39.2 C11.5,38.8 5,32.5 5.6,23.5 C6,15.5 14,9.8 23,8.8',
    'M10,23 C8,12.5 17.5,4.6 24,4.2 C34,3.6 39.8,11 39.4,21 C39,32 29,39.4 20,39 C10.5,38.6 4.6,31 5.2,22 C5.8,13.5 15,8.2 24.5,7.4',
    'M8,26 C4.8,14.5 14,4.8 22,4.2 C33,3.4 41,9.8 40.4,22 C39.8,33.5 30,40.4 20,39.6 C10,38.8 4.2,30.5 5,22.5 C5.6,14.8 12.5,10 22,8.4'
  ];
  var EXAM_MS = 130 * 60 * 1000;
  var examT = null, examEnd = 0, judgeTimer = null;

  function papers() { return window.__PAPERS || []; }
  function paperById(pid) { for (var i = 0; i < papers().length; i++) if (papers()[i].id === pid) return papers()[i]; return null; }
  function body() { return document.getElementById('ex-body'); }
  function sessionName(m) { return m === 7 ? '6月加考' : m === 9 ? '9月延考' : (m + '月'); }
  function paperTitle(p) { return p.y + '年' + sessionName(p.m) + ' · 第' + p.s + '套'; }

  /* ---------- 题号定位 ---------- */
  var secRanges = [
    { tab: 'listen', from: 1,  to: 25, label: '听力' },
    { tab: 'readA',  from: 26, to: 35, label: '阅读A' },
    { tab: 'readB',  from: 36, to: 45, label: '阅读B' },
    { tab: 'readC',  from: 46, to: 55, label: '阅读C' }
  ];
  function qMeta(p, qn) {
    for (var i = 0; i < secRanges.length; i++) {
      var r = secRanges[i];
      if (qn >= r.from && qn <= r.to) return { label: r.label + ' · 第' + qn + '题', tab: r.tab };
    }
    return { label: '第' + qn + '题', tab: 'listen' };
  }
  function questionWeight(qn) {
    if (qn <= 15) return 7.1;
    if (qn <= 25) return 14.2;
    if (qn <= 35) return 3.55;
    if (qn <= 45) return 7.1;
    return 14.2;
  }
  function sectionRangeOf(tab) {
    for (var i = 0; i < secRanges.length; i++) {
      if (secRanges[i].tab === tab) return secRanges[i];
    }
    return null;
  }
  window.ExamQMeta = qMeta;

  /* ---------- 答案存取 ---------- */
  function getAns() { return Store.answers(cur.id); }
  function setAns(qn, k) {
    var a = getAns();
    if (k === null) delete a[qn]; else a[qn] = k;
    Store.setAnswers(cur.id, a);
    var key = window.__ANSWERS && window.__ANSWERS[cur.id];
    if (key) {
      var wrong = Store.wrong();
      if (!wrong[cur.id]) wrong[cur.id] = {};
      if (k && key[qn] && k !== key[qn]) wrong[cur.id][qn] = k;
      else if (k && key[qn] && k === key[qn]) delete wrong[cur.id][qn];
      Store.set('wrong', wrong);
    }
  }

  /* ---------- 水墨圈选（仅字母） ---------- */
  function drawCircle(opt, variant) {
    removeCircle(opt, true);
    var key = opt.querySelector('.opt-key');
    if (!key) return;
    var svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    svg.setAttribute('class', 'circle');
    svg.setAttribute('viewBox', '0 0 44 44');
    svg.setAttribute('preserveAspectRatio', 'none');
    var path = document.createElementNS('http://www.w3.org/2000/svg', 'path');
    path.setAttribute('d', CIRCLES[variant % CIRCLES.length]);
    svg.appendChild(path);
    key.appendChild(svg);
    try {
      var len = Math.ceil(path.getTotalLength()) + 4;
      path.style.setProperty('--len', len);
      path.style.strokeDasharray = len;
    } catch (e) { }
    opt.classList.add('sel');
  }
  function removeCircle(opt, instant) {
    var old = opt.querySelector('svg.circle');
    if (!old) return;
    if (instant) { old.remove(); return; }
    old.classList.add('bye');
    setTimeout(function () { old.remove(); }, 170);
  }
  function onOptionTap(ev) {
    if (Dict.enabled()) return;
    if (ev.target.closest('.blank') || ev.target.closest('.bank-chip')) return;
    if ((ev.target.closest('.listen-layout.hl-mode') || ev.target.closest('#ex-body.hl-mode')) && ev.target.closest('.hl-w') && !ev.target.closest('.opt-key')) return;
    var opt = ev.target.closest('.opt');
    if (!opt || !opt.dataset.q) return;
    var qn = +opt.dataset.q, k = opt.dataset.k;
    var a = getAns();
    if (a[qn] === k) {
      setAns(qn, null);
      opt.classList.remove('sel');
      removeCircle(opt);
      toast('已取消第' + qn + '题');
    } else {
      setAns(qn, k);
      var card = opt.closest('.q-opts');
      if (card) card.querySelectorAll('.opt[data-q="' + qn + '"]').forEach(function (o) {
        if (o !== opt) { o.classList.remove('sel'); removeCircle(o, true); }
      });
      drawCircle(opt, qn + k.charCodeAt(0));
    }
    refreshSheet();
    refreshSectionGradeUI();
    ev.preventDefault();
  }

  /* ---------- 核对答案（常规模式） ---------- */
  function checkBtnHTML(qn) {
    if (window.ExamMode.active) return '';
    return '<button class="q-check" data-q="' + qn + '" aria-label="核对第' + qn + '题答案">对答案</button>';
  }
  function checkAnswer(qn) {
    var A = (window.__ANSWERS || {})[cur.id] || {};
    var key = A[qn];
    if (!key) { toast('本题暂无标准答案'); return; }
    var ans = getAns();
    var mine = ans[qn];
    /* 清除上一次的绿色正确圈 */
    body().querySelectorAll('svg.circle.ok').forEach(function (s) { s.remove(); });
    var target = (curTab === 'readA')
      ? body().querySelector('.bank-chip[data-k="' + key + '"]')
      : body().querySelector('.opt[data-q="' + qn + '"][data-k="' + key + '"]');
    if (target) drawCorrectCircle(target, qn);
    if (mine === key) showJudge(true, qn);
    else if (!mine) showJudge(null, qn);
    else showJudge(false, qn);
  }
  function drawCorrectCircle(target, qn) {
    var host = curTab === 'readA' ? target.querySelector('b') : target.querySelector('.opt-key');
    if (!host) return;
    var svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    svg.setAttribute('class', 'circle ok');
    svg.setAttribute('viewBox', '0 0 44 44');
    svg.setAttribute('preserveAspectRatio', 'none');
    var path = document.createElementNS('http://www.w3.org/2000/svg', 'path');
    path.setAttribute('d', CIRCLES[qn % CIRCLES.length]);
    svg.appendChild(path);
    host.appendChild(svg);
    try {
      var len = Math.ceil(path.getTotalLength()) + 4;
      path.style.setProperty('--len', len);
      path.style.strokeDasharray = len;
    } catch (e) { }
  }
  function sealMark(kind) {
    if (kind === 'ok') return '<path class="j-mark" d="M36 62 L53 79 L86 40"/>';
    if (kind === 'na') return '<path class="j-mark" d="M38 60 L82 60"/>';
    return '<path class="j-mark" d="M40 40 L80 80 M80 40 L40 80"/>';
  }
  function showJudge(ok, qn) {
    if (window.Memes) { Memes.judge(ok, qn, ((window.__ANSWERS || {})[cur.id] || {})[qn]); return; }
    var kind = ok === true ? 'ok' : (ok === false ? 'no' : 'na');
    var label = ok === true ? '答对了' : (ok === false ? '答错了' : '未作答');
    var A = (window.__ANSWERS || {})[cur.id] || {};
    var key = A[qn];
    var extra = (ok === true || !key) ? '' : ('正确答案 ' + key);
    var pop = document.getElementById('judge-pop');
    if (!pop) return;
    pop.innerHTML = '<div class="j-badge"><svg class="j-seal ' + kind + '" viewBox="0 0 120 120" aria-hidden="true">' +
      '<rect class="j-fr" x="10" y="10" width="100" height="100" rx="14"/>' +
      '<rect class="j-fr2" x="19" y="19" width="82" height="82" rx="9"/>' +
      sealMark(kind) + '</svg>' +
      '<div class="j-label ' + kind + '">' + label + '</div>' +
      (extra ? '<div class="j-extra">' + extra + '</div>' : '') + '</div>';
    pop.hidden = false;
    pop.classList.remove('show');
    void pop.offsetWidth;
    pop.classList.add('show');
    clearTimeout(judgeTimer);
    judgeTimer = setTimeout(function () {
      pop.classList.add('fade');
      setTimeout(function () { pop.hidden = true; pop.classList.remove('show', 'fade'); }, 240);
    }, 800);
  }

  /* ---------- 选项渲染 ---------- */
  function renderOpts(qn, keys, labels) {
    var wrap = mkel('div', 'q-opts');
    wrap.dataset.qn = qn;
    var a = getAns();
    keys.forEach(function (k, i) {
      var opt = mkel('button', 'opt');
      opt.dataset.q = qn; opt.dataset.k = k;
      opt.innerHTML = '<span class="opt-key">' + esc(k) + '.</span><span class="opt-text">' + esc(labels[i]) + '</span>';
      if (a[qn] === k) drawCircle(opt, qn + k.charCodeAt(0));
      wrap.appendChild(opt);
    });
    return wrap;
  }
  function renderLetterGrid(qn, keys) {
    var wrap = mkel('div', 'q-opts');
    wrap.style.display = 'flex'; wrap.style.flexWrap = 'wrap'; wrap.style.gap = '6px';
    var a = getAns();
    keys.forEach(function (k) {
      var opt = mkel('button', 'opt');
      opt.style.cssText = 'flex:0 0 auto;width:44px;justify-content:center;padding:9px 0;';
      opt.dataset.q = qn; opt.dataset.k = k;
      opt.innerHTML = '<span class="opt-key">' + esc(k) + '</span>';
      if (a[qn] === k) drawCircle(opt, qn);
      wrap.appendChild(opt);
    });
    return wrap;
  }
  function dirBox(t) { return t ? '<div class="dir-box">' + esc(t) + '</div>' : ''; }

  /* ---------- 各章节 ---------- */
  function renderWriting(p) {
    var comp = Store.get('comp.' + p.id, {});
    var b = mkel('div');
    b.innerHTML = '<div class="q-card"><span class="q-num">作</span>' +
      '<div class="q-stem" style="font-family:var(--kai);font-weight:700;">Part I Writing（30 minutes）</div>' +
      '<div data-t="w">' + dirBox(p.writing.d) + '<div class="passage">' + esc(p.writing.p) + '</div></div>' +
      '<div class="free-box"><div class="free-title">答题区 · 120-180词</div>' +
      '<textarea class="paper-input" data-comp="w" placeholder="在此输入你的作文…">' + esc(comp.w || '') + '</textarea>' +
      compBar('w', 106.5) + '</div></div>';
    return b;
  }
  function compBar(kind, max) {
    if (window.ExamMode.active) return '';
    var sc = Store.get('selfscore.' + cur.id, {});
    return '<div class="comp-bar"><label>自评得分</label>' +
      '<input type="number" data-self="' + kind + '" min="0" max="' + max + '" step="0.5" value="' + (sc[kind] != null ? sc[kind] : '') + '" placeholder="0-' + max + '" />' +
      '<span class="sp"></span><button class="mini-btn" data-ans="' + kind + '">查看答案</button></div>';
  }
  function tokenizeListenText(text, qn, k) {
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
  function renderListen(p) {
    var b = mkel('div', 'listen-layout exam-listen-layout');
    var mainCol = mkel('div', 'listen-main');
    var sideCol = mkel('aside', 'listen-side');
    var hasAudio = !!(window.__AUDIO && window.__AUDIO[p.id]);
    var AP = window.Cet4AudioProgress;
    if (hasAudio) {
      var src = './audio/cet4_' + p.y + '_' + (p.m < 10 ? '0' + p.m : p.m) + '_' + p.s + '.mp3';
      sideCol.innerHTML = '<div class="la-box"><div class="la-t">🎧 本套听力原音</div>' +
        '<audio id="ex-l-audio" controls preload="metadata" src="' + src + '"></audio>' +
        '<div class="la-resume" id="ex-l-resume" hidden></div>' +
        '<div class="la-ctrl">' +
          '<button type="button" class="mini-btn la-play-btn" id="ex-l-play">▶ 播放</button>' +
          '<button type="button" class="mini-btn" data-seek="-5">↺ -5s</button>' +
          '<button type="button" class="mini-btn" data-seek="5">+5s ↻</button>' +
        '</div>' +
        '<div class="la-ctrl">' +
          '<span class="la-sp">倍速</span>' +
          '<button type="button" class="mini-btn spd-btn" data-rate="0.85">0.85x</button>' +
          '<button type="button" class="mini-btn spd-btn on" data-rate="1">1.0x</button>' +
          '<button type="button" class="mini-btn spd-btn" data-rate="1.2">1.2x</button>' +
        '</div>' +
        '<div class="la-tip">支持拖动进度、倍速与自动断点续听。</div></div>';
      var aud = sideCol.querySelector('#ex-l-audio');
      var resumeEl = sideCol.querySelector('#ex-l-resume');
      if (aud && AP) {
        var resumeApplied = false, lastSavedAt = 0;
        var applyResume = function () {
          if (resumeApplied) return;
          var saved = AP.get(p.id);
          if (saved && saved.t >= 2 && aud.duration && saved.t < aud.duration - 3) {
            resumeApplied = true;
            aud.currentTime = saved.t;
            if (resumeEl) {
              resumeEl.innerHTML = '<span>🔖 上次听到 <b>' + AP.fmt(saved.t) + '</b></span>' +
                '<button type="button" class="la-from0" id="ex-l-from0">从头听</button>';
              resumeEl.hidden = false;
              var f0 = resumeEl.querySelector('#ex-l-from0');
              if (f0) f0.addEventListener('click', function () {
                aud.currentTime = 0;
                AP.clear(p.id);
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
            AP.save(p.id, aud.currentTime, aud.duration);
          }
        });
        aud.addEventListener('pause', function () {
          if (aud.currentTime >= 2 && (!aud.duration || aud.currentTime < aud.duration - 2)) {
            AP.save(p.id, aud.currentTime, aud.duration);
          }
        });
        aud.addEventListener('seeked', function () {
          if (aud.currentTime >= 2) AP.save(p.id, aud.currentTime, aud.duration);
          else if (aud.currentTime < 2) AP.clear(p.id);
        });
        aud.addEventListener('ended', function () {
          AP.clear(p.id);
          if (resumeEl) resumeEl.hidden = true;
        });
      }
      var playBtn = sideCol.querySelector('#ex-l-play');
      var syncPlay = function () {
        if (!playBtn) return;
        playBtn.textContent = aud.paused ? '▶ 播放' : '⏸ 暂停';
        playBtn.classList.toggle('playing', !aud.paused);
      };
      if (playBtn && aud) {
        playBtn.addEventListener('click', function () { if (aud.paused) aud.play(); else aud.pause(); });
        aud.addEventListener('play', syncPlay);
        aud.addEventListener('pause', syncPlay);
        aud.addEventListener('ended', syncPlay);
      }
      sideCol.querySelectorAll('[data-seek]').forEach(function (btn) {
        btn.addEventListener('click', function () {
          if (!aud) return;
          var d = parseFloat(btn.dataset.seek) || 0;
          aud.currentTime = Math.max(0, Math.min(aud.duration || 1e9, (aud.currentTime || 0) + d));
        });
      });
      sideCol.querySelectorAll('[data-rate]').forEach(function (btn) {
        btn.addEventListener('click', function () {
          if (!aud) return;
          aud.playbackRate = parseFloat(btn.dataset.rate) || 1;
          sideCol.querySelectorAll('[data-rate]').forEach(function (x) { x.classList.toggle('on', x === btn); });
        });
      });
    } else {
      sideCol.innerHTML = '<div class="listen-note">本套暂无听力音频，点击选项可正常作答</div>';
    }

    var marks = Store.get('lmark.' + p.id, { w: {}, x: {} });
    if (!marks || typeof marks !== 'object') marks = { w: {}, x: {} };
    if (!marks.w) marks.w = {};
    if (!marks.x) marks.x = {};
    var hasPdf = !!(window.__PDF_MAP && window.__PDF_MAP[p.id]);
    var pdfLinksHTML = hasPdf
      ? '<div class="l-side-btns" style="margin-top:8px">' +
          '<button type="button" class="mini-btn" id="ex-l-pdf">📄 原卷PDF</button>' +
          '<button type="button" class="mini-btn primary-mini" id="ex-l-ans-pdf">📖 答案解析PDF</button>' +
        '</div>'
      : '';
    var markCard = mkel('div', 'l-mark-card',
      '<div class="l-side-btns">' +
        '<button type="button" class="mini-btn" id="ex-l-hl-btn">🖍 荧光笔 (H)</button>' +
        '<button type="button" class="mini-btn" id="ex-l-hl-clear">清除标记</button>' +
      '</div>' +
      pdfLinksHTML +
      '<div class="l-mark-tip">开荧光笔可点/扫词高亮 · 点字母照常选答案 · 右键划掉排除</div>');
    sideCol.appendChild(markCard);

    if (hasPdf) {
      var fnameBase = 'cet4_' + p.y + '_' + (p.m < 10 ? '0' + p.m : p.m) + '_' + p.s;
      var pdfBase = location.hostname === 'cet4.app' ? 'https://cet4.pdf/' : './pdf/';
      var pb1 = markCard.querySelector('#ex-l-pdf');
      var pb2 = markCard.querySelector('#ex-l-ans-pdf');
      if (pb1) pb1.addEventListener('click', function () { window.open(pdfBase + fnameBase + '.pdf', '_blank', 'noopener'); });
      if (pb2) pb2.addEventListener('click', function () { window.open(pdfBase + fnameBase + '_ans.pdf', '_blank', 'noopener'); });
    }

    var hlBtn = markCard.querySelector('#ex-l-hl-btn');
    var hlOn = false, painting = false, paintVal = true;
    function saveMarks() { Store.set('lmark.' + p.id, marks); }
    function setWordMark(el, val) {
      var k = el.dataset.w;
      if (!k) return;
      el.classList.toggle('hl-on', val);
      if (val) marks.w[k] = 1; else delete marks.w[k];
    }
    hlBtn.addEventListener('click', function () {
      hlOn = !hlOn;
      hlBtn.classList.toggle('on', hlOn);
      b.classList.toggle('hl-mode', hlOn);
    });
    markCard.querySelector('#ex-l-hl-clear').addEventListener('click', function () {
      marks = { w: {}, x: {} };
      saveMarks();
      mainCol.querySelectorAll('.hl-w.hl-on').forEach(function (el) { el.classList.remove('hl-on'); });
      mainCol.querySelectorAll('.opt.struck').forEach(function (el) { el.classList.remove('struck'); });
      toast('已清除本套听力标记');
    });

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
    var jumpCard = mkel('div', 'l-jump-card',
      '<div class="lj-t">小篇快跳</div><div class="l-jump-grid">' +
      Object.keys(LISTEN_GROUPS).map(function (qn) {
        return '<button type="button" class="lj-btn" data-ejump="' + qn + '">' + LISTEN_GROUPS[qn].tag + '<small>' + qn + '题起</small></button>';
      }).join('') + '</div>');
    jumpCard.querySelectorAll('[data-ejump]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        var t = document.getElementById('q-' + btn.dataset.ejump);
        if (!t) return;
        t.scrollIntoView({ behavior: 'smooth', block: 'center' });
        t.style.outline = '2px solid #2f6f8f';
        t.style.outlineOffset = '3px';
        setTimeout(function () { t.style.outline = 'none'; }, 1000);
      });
    });
    sideCol.appendChild(jumpCard);

    (p.listen || []).forEach(function (sec) {
      var names = { A: 'Section A · 新闻报道（1-7）', B: 'Section B · 长对话（8-15）', C: 'Section C · 短文（16-25）' };
      mainCol.appendChild(mkel('div', 'yr-head', names[sec.sec] || ('Section ' + sec.sec)));
      if (sec.d) mainCol.appendChild(mkel('div', 'dir-box', esc(sec.d)));
      sec.qs.forEach(function (q) {
        var grp = LISTEN_GROUPS[q[0]];
        if (grp) {
          mainCol.appendChild(mkel('div', 'l-subhead',
            '<span class="ls-tag">' + grp.tag + '</span>' +
            '<span class="ls-sub">' + grp.sub + '</span>' +
            '<span class="ls-en">' + grp.en + '</span>'));
        }
        var card = mkel('div', 'q-card');
        card.id = 'q-' + q[0];
        card.innerHTML = '<span class="q-num">' + q[0] + '</span>' + checkBtnHTML(q[0]);
        var g = renderOpts(q[0], ['A', 'B', 'C', 'D'], q[1]);
        g.setAttribute('data-t', 'l:' + q[0]);
        g.querySelectorAll('.opt').forEach(function (opt) {
          var ot = opt.querySelector('.opt-text');
          if (ot) ot.innerHTML = tokenizeListenText(ot.textContent || '', q[0], opt.dataset.k);
          if (marks.x[q[0] + ':' + opt.dataset.k]) opt.classList.add('struck');
        });
        card.appendChild(g);
        mainCol.appendChild(card);
      });
    });

    Object.keys(marks.w).forEach(function (wk) {
      var el = mainCol.querySelector('.hl-w[data-w="' + wk + '"]');
      if (el) el.classList.add('hl-on');
    });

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
      var opt = ev.target.closest('.opt');
      if (!opt) return;
      ev.preventDefault();
      var xk = opt.dataset.q + ':' + opt.dataset.k;
      var next = !opt.classList.contains('struck');
      opt.classList.toggle('struck', next);
      if (next) marks.x[xk] = 1; else delete marks.x[xk];
      saveMarks();
    });

    b.appendChild(mainCol);
    b.appendChild(sideCol);
    return b;
  }
  function renderReadA(p) {
    var b = mkel('div');
    b.innerHTML = dirBox(p.readA.d);
    var bank = mkel('div', 'bank-words');
    bank.id = 'ra-bank';
    p.readA.words.forEach(function (w, i) {
      if (!w || !String(w).trim()) return;
      var L = String.fromCharCode(65 + i);
      var chip = mkel('button', 'bank-chip');
      chip.dataset.k = L;
      chip.innerHTML = '<b>' + L + '.</b>' + esc(w);
      bank.appendChild(chip);
    });
    b.appendChild(bank);
    b.appendChild(mkel('div', 'tr-note', '点击或拖动词库选项填入当前空格 · 左右滑动切换题目 · 点击已填空格可清除'));

    /* 每页只显示一题，左右滑动切换 */
    raQns = [];
    raCount = 0;
    raIdx = 0;   // 打开该章节时始终从第 1 / N 题开始
    (p.readA.qs || []).forEach(function (q) {
      raQns.push(q[0]);
      raCount++;
    });
    var slider = mkel('div', 'ra-slider');
    slider.id = 'ra-slider';
    var track = mkel('div', 'ra-track');
    track.id = 'ra-track';
    p.readA.qs.forEach(function (q) {
      var slide = mkel('div', 'ra-slide');
      var card = mkel('div', 'q-card');
      card.id = 'q-' + q[0];
      var parts = String(q[1] || '').split(/_{2,}/);
      var stemHTML = parts.length > 1
        ? tokenizeReadText(parts[0], 'ra' + q[0] + 'a') + '<span class="blank" data-b="' + q[0] + '">____</span>' + tokenizeReadText(parts.slice(1).join('____'), 'ra' + q[0] + 'b')
        : tokenizeReadText(q[1] || '', 'ra' + q[0]);
      card.innerHTML = '<span class="q-num">' + q[0] + '</span>' + checkBtnHTML(q[0]) + '<div class="q-stem" data-t="ra:' + q[0] + '">' + stemHTML + '</div>';
      slide.appendChild(card);
      track.appendChild(slide);
    });
    slider.appendChild(track);

    var nav = mkel('div', 'ra-nav');
    var prev = mkel('button', 'ra-arrow', '‹');
    prev.id = 'ra-prev';
    prev.addEventListener('click', function (ev) { ev.stopPropagation(); raGo(raIdx - 1); });
    var cnt = mkel('span', 'ra-cnt', '');
    cnt.id = 'ra-cnt';
    var next = mkel('button', 'ra-arrow', '›');
    next.id = 'ra-next';
    next.addEventListener('click', function (ev) { ev.stopPropagation(); raGo(raIdx + 1); });
    nav.appendChild(prev); nav.appendChild(cnt); nav.appendChild(next);
    b.appendChild(slider);
    b.appendChild(nav);

    /* 左右滑动手势 */
    var sx = 0, sy = 0, swiping = false;
    slider.addEventListener('pointerdown', function (ev) { swiping = false; sx = ev.clientX; sy = ev.clientY; });
    slider.addEventListener('pointermove', function (ev) {
      if (!swiping && Math.abs(ev.clientX - sx) > 10) swiping = true;
    });
    slider.addEventListener('pointerup', function (ev) {
      if (!swiping) { raGo(raIdx); return; }
      var dx = ev.clientX - sx, dy = ev.clientY - sy;
      (Math.abs(dx) > 46 && Math.abs(dx) > Math.abs(dy))
        ? raGo(dx < 0 ? raIdx + 1 : raIdx - 1) : raGo(raIdx);
      swiping = false;
    });
    slider.addEventListener('pointercancel', function () { swiping = false; raGo(raIdx); });

    if (raReq) { var _i = raQns.indexOf(raReq); if (_i >= 0) raIdx = _i; raReq = null; }
    if (raIdx >= raCount) raIdx = raCount ? raCount - 1 : 0;
    refreshBankState(b);
    return b;
  }
  function raGo(i) {
    if (i < 0 || i >= raCount) return;
    raIdx = i;
    var tr = document.getElementById('ra-track');
    if (tr) tr.style.transform = 'translateX(' + (-raIdx * 100) + '%)';
    var c = document.getElementById('ra-cnt');
    if (c && raQns[raIdx] != null) c.textContent = (raIdx + 1) + ' / ' + raCount;
    ['ra-prev', 'ra-next'].forEach(function (id) {
      var b2 = document.getElementById(id);
      if (b2) b2.style.opacity = (id === 'ra-prev' && raIdx <= 0) || (id === 'ra-next' && raIdx >= raCount - 1) ? '.35' : '1';
    });
  }
  function renderReadB(p) {
    var b = mkel('div');
    b.innerHTML = dirBox(p.readB.d);
    var pc = mkel('div', 'q-card');
    p.readB.paras.forEach(function (pa) {
      pc.innerHTML += '<div class="passage rb-para-item" data-t="rbp:' + esc(pa[0]) + '"><span class="para-label">' + esc(pa[0]) + '</span>' + tokenizeReadText(cleanDisplayText(pa[1]), 'rbp' + pa[0]) + '</div>';
    });
    var split = mkel('div', 'reading-split');
    var questions = mkel('div', 'reading-questions');
    split.appendChild(pc); split.appendChild(questions); b.appendChild(split);
    var paraKeys = p.readB.paras.map(function (pa) { return pa[0]; });
    p.readB.qs.forEach(function (q) {
      var card = mkel('div', 'q-card');
      card.id = 'q-' + q[0];
      card.innerHTML = '<span class="q-num">' + q[0] + '</span>' + checkBtnHTML(q[0]) + '<div class="q-stem" data-t="rbs:' + q[0] + '">' + tokenizeReadText(q[1], 'rbs' + q[0]) + '</div>';
      card.appendChild(renderLetterGrid(q[0], paraKeys));
      questions.appendChild(card);
    });
    if (!window.ExamMode.active) {
      var fg = mkel('div', 'q-foot-grade',
        '<span class="q-fg-tip">做完可直接批量批改，不用逐题点「对答案」</span>' +
        '<button type="button" class="mini-btn" data-fgrade="answered">批改已答题</button>' +
        '<button type="button" class="mini-btn primary-mini" data-fgrade="all">批改全部</button>');
      fg.querySelectorAll('[data-fgrade]').forEach(function (btn) {
        btn.addEventListener('click', function () { triggerSectionGrade(btn.dataset.fgrade); });
      });
      questions.appendChild(fg);
    }
    return b;
  }
  function sentSplit(t) {
    var s = String(t || '').replace(/\s+/g, ' ').trim();
    if (!s) return [];
    s = s.replace(/([.!?]["'”’)\]]*)(?=[A-Z“"‘'])/g, '$1 ');
    return s.replace(/([.!?]["'”’)\]]*)\s+/g, '$1\u0000').split('\u0000')
      .map(function (x) { return x.trim(); }).filter(Boolean);
  }
  function renderReadC(p) {
    var b = mkel('div');
    var list = p.readC || [];
    if (rcPassageIdx >= list.length) rcPassageIdx = 0;
    var subTabs = mkel('div', 'rd-subtabs');
    list.forEach(function (pa, pi) {
      var firstQ = (pa.qs && pa.qs[0]) ? pa.qs[0][0] : (46 + pi * 5);
      var lastQ = (pa.qs && pa.qs.length) ? pa.qs[pa.qs.length - 1][0] : (firstQ + 4);
      var tb = mkel('button', 'rd-subtab' + (pi === rcPassageIdx ? ' on' : ''),
        'Passage ' + (pi + 1) + '（' + firstQ + '–' + lastQ + '题）<span class="rd-subcnt" data-exrccnt="' + pi + '"></span>');
      tb.type = 'button';
      tb.dataset.exrcidx = pi;
      tb.addEventListener('click', function () {
        rcPassageIdx = pi;
        b.querySelectorAll('[data-exrcidx]').forEach(function (x) { x.classList.toggle('on', +x.dataset.exrcidx === pi); });
        b.querySelectorAll('[data-exrcwrap]').forEach(function (w) { w.hidden = (+w.dataset.exrcwrap !== pi); });
      });
      subTabs.appendChild(tb);
    });
    b.appendChild(subTabs);

    list.forEach(function (pa, i) {
      var wrap = mkel('div', 'rc-passage-wrap');
      wrap.dataset.exrcwrap = i;
      wrap.hidden = (i !== rcPassageIdx);

      var pc = mkel('div', 'q-card passage');
      pc.setAttribute('data-rc', i);
      /* 按 \n 分段显示，无换行时每3句自动分段；句子全局序号连续以兼容翻译联动 */
      var _si = 0;
      var rawP = pa.p || '';
      if (rawP.indexOf('\n') >= 0) {
        pc.innerHTML = rawP.split('\n').map(function (para) {
          return sentSplit(para).map(function (s) {
            var idx = _si++;
            return '<span class="sent" data-t="rc:' + i + ':' + idx + '">' + tokenizeReadText(cleanDisplayText(s), 'rc' + i + 's' + idx) + '</span>';
          }).join(' ') + '<span class="para-br"></span>';
        }).join('');
      } else {
        var allSents = sentSplit(rawP);
        var chunks = [];
        for (var si0 = 0; si0 < allSents.length; si0 += 3) {
          chunks.push(allSents.slice(si0, si0 + 3).map(function (s) {
            var idx = _si++;
            return '<span class="sent" data-t="rc:' + i + ':' + idx + '">' + tokenizeReadText(cleanDisplayText(s), 'rc' + i + 's' + idx) + '</span>';
          }).join(' '));
        }
        pc.innerHTML = chunks.join('<span class="para-br"></span>');
      }
      var split = mkel('div', 'reading-split');
      var questions = mkel('div', 'reading-questions');
      split.appendChild(pc); split.appendChild(questions); wrap.appendChild(split); b.appendChild(wrap);
      pa.qs.forEach(function (q, qi) {
        var card = mkel('div', 'q-card');
        card.id = 'q-' + q[0];
        var stem = (pa.q && pa.q[qi]) ? '<div class="q-stem" data-t="rcq:' + i + ':' + qi + '">' + tokenizeReadText(pa.q[qi], 'rcq' + q[0]) + '</div>' : '';
        card.innerHTML = '<span class="q-num">' + q[0] + '</span>' + checkBtnHTML(q[0]) + stem;
        var g = renderOpts(q[0], ['A', 'B', 'C', 'D'], q[1]);
        g.setAttribute('data-t', 'rco:' + i + ':' + q[0]);
        g.querySelectorAll('.opt').forEach(function (opt) {
          var ot = opt.querySelector('.opt-text');
          if (ot) ot.innerHTML = tokenizeReadText(ot.textContent || '', 'rco' + q[0] + opt.dataset.k);
        });
        card.appendChild(g);
        questions.appendChild(card);
      });
      if (!window.ExamMode.active) {
        var fg = mkel('div', 'q-foot-grade',
          '<span class="q-fg-tip">做完本篇可直接批改，不用逐题点「对答案」</span>' +
          '<button type="button" class="mini-btn" data-fgrade="answered">批改已答题</button>' +
          '<button type="button" class="mini-btn primary-mini" data-fgrade="passage">批改本篇</button>');
        fg.querySelectorAll('[data-fgrade]').forEach(function (btn) {
          btn.addEventListener('click', function () { triggerSectionGrade(btn.dataset.fgrade); });
        });
        questions.appendChild(fg);
      }
    });
    return b;
  }
  function renderTrans(p) {
    var b = mkel('div');
    var cjk = (p.trans.match(/[\u4e00-\u9fff]/g) || []).length;
    if (cjk < 20) {
      b.innerHTML = '<div class="q-card"><span class="q-num">译</span>' +
        '<div class="q-stem" style="font-family:var(--kai);font-weight:700;">Part IV Translation（30 minutes）</div>' +
        '<div class="empty-tip"><span class="big">译</span>本套翻译原文在源文件中已损坏<br>待后续数据补充</div></div>';
      return b;
    }
    var comp = Store.get('comp.' + p.id, {});
    b.innerHTML = '<div class="q-card"><span class="q-num">译</span>' +
      '<div class="q-stem" style="font-family:var(--kai);font-weight:700;">Part IV Translation（30 minutes）</div>' +
      '<div class="passage" style="font-family:var(--kai);font-size:16px;">' + esc(p.trans) + '</div>' +
      '<div class="free-box"><div class="free-title">答题区 · 译为英文</div>' +
      '<textarea class="paper-input" data-comp="t" placeholder="在此输入你的译文…">' + esc(comp.t || '') + '</textarea>' +
      compBar('t', 106.5) + '</div></div>';
    return b;
  }

  /* ---------- 选词填空：拖拽 ---------- */
  var drag = null;
  function wordFor(k) {
    if (!cur || !cur.readA) return '';
    var i = k.charCodeAt(0) - 65;
    return cur.readA.words[i] || '';
  }
  function setBlank(qn, k) {
    setAns(qn, k);
    var bl = body().querySelector('.blank[data-b="' + qn + '"]');
    if (bl) { bl.textContent = k + '. ' + wordFor(k); bl.classList.add('filled'); }
    refreshBankState(body());
    refreshSheet();
    refreshSectionGradeUI();
  }
  function clearBlank(qn) {
    setAns(qn, null);
    var bl = body().querySelector('.blank[data-b="' + qn + '"]');
    if (bl) { bl.textContent = '____'; bl.classList.remove('filled'); }
    refreshBankState(body());
    refreshSheet();
    refreshSectionGradeUI();
  }
  function refreshBankState(scope) {
    var a = getAns();
    /* 仅统计选词题区间（26-35）的答案，避免听力/阅读C 的 A-D 答案误置灰词库选项 */
    var raMin = 26, raMax = 35;
    for (var _ri = 0; _ri < secRanges.length; _ri++) {
      if (secRanges[_ri].tab === 'readA') { raMin = secRanges[_ri].from; raMax = secRanges[_ri].to; }
    }
    var used = {};
    for (var q in a) {
      var _n = +q;
      if (a[q] && _n >= raMin && _n <= raMax) used[a[q]] = 1;
    }
    (scope || body()).querySelectorAll('.bank-chip').forEach(function (c) {
      c.classList.toggle('used', !!used[c.dataset.k]);
    });
    (scope || body()).querySelectorAll('.blank').forEach(function (bl) {
      var qn = bl.dataset.b;
      if (a[qn]) { bl.textContent = a[qn] + '. ' + wordFor(a[qn]); bl.classList.add('filled'); }
    });
  }
  function onPointerDown(ev) {
    var chip = ev.target.closest('.bank-chip');
    if (!chip) return;
    drag = { chip: chip, k: chip.dataset.k, sx: ev.clientX, sy: ev.clientY, moved: false, id: ev.pointerId };
  }
  function onPointerMove(ev) {
    if (!drag) return;
    if (!drag.moved && Math.hypot(ev.clientX - drag.sx, ev.clientY - drag.sy) > 6) {
      drag.moved = true;
      drag.chip.classList.add('dragging');
      var g = mkel('div'); g.id = 'drag-ghost'; g.textContent = drag.chip.textContent;
      document.body.appendChild(g);
    }
    if (drag.moved) {
      var g = document.getElementById('drag-ghost');
      if (g) { g.style.left = (ev.clientX + 12) + 'px'; g.style.top = (ev.clientY - 16) + 'px'; }
      document.querySelectorAll('.blank.over').forEach(function (n) { n.classList.remove('over'); });
      var el = document.elementFromPoint(ev.clientX, ev.clientY);
      var bl = el && el.closest ? el.closest('.blank') : null;
      if (bl) bl.classList.add('over');
    }
  }
  function onPointerUp(ev) {
    if (!drag) return;
    var d = drag; drag = null;
    var g = document.getElementById('drag-ghost'); if (g) g.remove();
    d.chip.classList.remove('dragging');
    document.querySelectorAll('.blank.over').forEach(function (n) { n.classList.remove('over'); });
    if (!d.moved) {
      if (curTab === 'readA' && !Dict.enabled() && raQns[raIdx] != null) {
        setBlank(raQns[raIdx], d.k);
      }
      return;
    }
    var el = document.elementFromPoint(ev.clientX, ev.clientY);
    var bl = el && el.closest ? el.closest('.blank') : null;
    if (bl) setBlank(+bl.dataset.b, d.k);
  }

  /* ---------- 章节切换 ---------- */
  function renderTabs() {
    var box = document.getElementById('sec-tabs');
    box.innerHTML = '';
    TABS.forEach(function (t) {
      var b = mkel('button', 'sec-tab' + (t.id === curTab ? ' on' : ''), t.label);
      b.dataset.tab = t.id;
      box.appendChild(b);
    });
  }
  var secGraded = false;

  function syncGradeButtons() {
    var bAns = document.getElementById('sec-grade-ans');
    var bPass = document.getElementById('sec-grade-pass');
    var bAll = document.getElementById('sec-grade-btn');
    if (bAns) {
      bAns.classList.toggle('on', secGradeMode === 'answered');
      bAns.textContent = secGradeMode === 'answered' ? '收起批改' : '批改已答题';
    }
    if (bPass) {
      bPass.classList.toggle('on', secGradeMode === 'passage');
      bPass.textContent = secGradeMode === 'passage' ? '收起批改' : '批改本篇';
    }
    if (bAll) {
      bAll.textContent = secGradeMode === 'all' ? '收起批改' : '批改全部';
    }
  }

  function triggerSectionGrade(mode) {
    var A = (window.__ANSWERS || {})[cur.id] || {};
    if (!Object.keys(A).length) { toast('本套暂无标准答案数据'); return; }
    secGradeMode = (secGradeMode === mode) ? null : mode;
    secGraded = !!secGradeMode;
    syncGradeButtons();
    applySectionGrading();
  }

  function renderSectionGradeBar() {
    var sr = sectionRangeOf(curTab);
    if (!sr || window.ExamMode.active) return null;
    var wrap = mkel('div');
    var prefs = getExReadPrefs();
    var readControls = (curTab === 'readB' || curTab === 'readC')
      ? '<div class="rd-tb-group">' +
          '<span class="rd-tb-lbl">字号</span>' +
          '<button type="button" class="mini-btn' + (prefs.size === 'sm' ? ' on' : '') + '" data-exsz="sm">小</button>' +
          '<button type="button" class="mini-btn' + (prefs.size === 'md' ? ' on' : '') + '" data-exsz="md">中</button>' +
          '<button type="button" class="mini-btn' + (prefs.size === 'lg' ? ' on' : '') + '" data-exsz="lg">大</button>' +
        '</div>' +
        '<button type="button" class="mini-btn" id="ex-layout-btn">' + (prefs.layout === 'stack' ? '上下舒展' : '双栏对照') + '</button>'
      : '';
    var passBtn = (curTab === 'readC')
      ? '<button type="button" class="mini-btn" id="sec-grade-pass">批改本篇</button>'
      : '';
    var hlBtns = isReadTab(curTab)
      ? '<button type="button" class="mini-btn" id="ex-r-hl-btn">🖍 荧光笔 (H)</button>' +
        '<button type="button" class="mini-btn" id="ex-r-hl-clear">清除标记</button>'
      : '';

    wrap.innerHTML =
      '<div class="sec-grade-bar">' +
        '<span class="sec-grade-prog" id="sec-grade-prog"></span>' +
        readControls +
        hlBtns +
        '<button type="button" class="mini-btn" id="sec-grade-ans">批改已答题</button>' +
        passBtn +
        '<button type="button" class="mini-btn primary-mini sec-grade-btn" id="sec-grade-btn">批改全部</button>' +
        '<button type="button" class="mini-btn sec-reset-btn" id="sec-reset-btn">重做本节</button>' +
      '</div>' +
      '<div class="sec-report" id="sec-report" hidden></div>';

    var rHlBtn = wrap.querySelector('#ex-r-hl-btn');
    if (rHlBtn) {
      rHlBtn.addEventListener('click', function () {
        readHlOn = !readHlOn;
        rHlBtn.classList.toggle('on', readHlOn);
        body().classList.toggle('hl-mode', readHlOn);
      });
    }
    var rHlClear = wrap.querySelector('#ex-r-hl-clear');
    if (rHlClear) {
      rHlClear.addEventListener('click', function () {
        readMarks = { w: {}, x: {} };
        saveReadMarks();
        body().querySelectorAll('.hl-w.hl-on').forEach(function (el) { el.classList.remove('hl-on'); });
        body().querySelectorAll('.opt.struck').forEach(function (el) { el.classList.remove('struck'); });
        toast('已清除本节荧光笔与排除标记');
      });
    }

    wrap.querySelectorAll('[data-exsz]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        var p = getExReadPrefs();
        p.size = btn.dataset.exsz;
        Store.set('exReadPrefs', p);
        applyExReadPrefs();
        wrap.querySelectorAll('[data-exsz]').forEach(function (x) { x.classList.toggle('on', x === btn); });
      });
    });
    var lBtn = wrap.querySelector('#ex-layout-btn');
    if (lBtn) {
      lBtn.addEventListener('click', function () {
        var p = getExReadPrefs();
        p.layout = (p.layout === 'stack') ? 'split' : 'stack';
        Store.set('exReadPrefs', p);
        applyExReadPrefs();
        lBtn.textContent = p.layout === 'stack' ? '上下舒展' : '双栏对照';
      });
    }
    wrap.querySelector('#sec-grade-ans').addEventListener('click', function () { triggerSectionGrade('answered'); });
    var pBtn = wrap.querySelector('#sec-grade-pass');
    if (pBtn) pBtn.addEventListener('click', function () { triggerSectionGrade('passage'); });
    wrap.querySelector('#sec-grade-btn').addEventListener('click', function () { triggerSectionGrade('all'); });
    wrap.querySelector('#sec-reset-btn').addEventListener('click', function () {
      var a = getAns();
      for (var qn = sr.from; qn <= sr.to; qn++) delete a[qn];
      Store.setAnswers(cur.id, a);
      secGradeMode = null;
      secGraded = false;
      renderBody();
      refreshSheet();
      toast('已清空' + sr.label + '作答');
    });
    return wrap;
  }

  function refreshSectionGradeUI() {
    if (!cur) return;
    var sr = sectionRangeOf(curTab);
    var prog = document.getElementById('sec-grade-prog');
    var a = getAns();
    if (sr && prog) {
      var done = 0, total = sr.to - sr.from + 1;
      for (var qn = sr.from; qn <= sr.to; qn++) if (a[qn]) done++;
      prog.textContent = sr.label + ' · 已答 ' + done + ' / ' + total;
    }
    if (curTab === 'readC' && cur.readC) {
      cur.readC.forEach(function (pa, pi) {
        var pDone = 0, pTot = (pa.qs || []).length;
        (pa.qs || []).forEach(function (q) { if (a[q[0]]) pDone++; });
        var el = body().querySelector('[data-exrccnt="' + pi + '"]');
        if (el) el.textContent = pDone + '/' + pTot;
      });
    }
    if (secGraded) applySectionGrading();
  }

  function applySectionGrading() {
    var sr = sectionRangeOf(curTab);
    var report = document.getElementById('sec-report');
    if (!sr || !report || !cur) return;
    var bd = body();

    bd.querySelectorAll('.opt').forEach(function (o) { o.classList.remove('grade-ok', 'grade-no'); });
    bd.querySelectorAll('.q-res-pill').forEach(function (p) { p.remove(); });

    if (!secGraded || !secGradeMode) {
      report.hidden = true;
      return;
    }

    var A = (window.__ANSWERS || {})[cur.id] || {};
    var a = getAns();
    var targetQns = [];
    if (secGradeMode === 'passage' && curTab === 'readC' && cur.readC && cur.readC[rcPassageIdx]) {
      targetQns = (cur.readC[rcPassageIdx].qs || []).map(function (q) { return q[0]; });
    } else {
      for (var q0 = sr.from; q0 <= sr.to; q0++) targetQns.push(q0);
    }

    if (secGradeMode === 'answered') {
      targetQns = targetQns.filter(function (qn) { return !!a[qn]; });
      if (!targetQns.length) {
        toast('请先作答至少 1 题');
        secGradeMode = null;
        secGraded = false;
        syncGradeButtons();
        report.hidden = true;
        return;
      }
    }

    var total = targetQns.length;
    var right = 0, wrong = 0, miss = 0, score = 0, maxScore = 0;
    var wrongList = [];
    var raRows = [];

    targetQns.forEach(function (qn) {
      var w = questionWeight(qn);
      maxScore += w;
      var key = A[qn];
      var mine = a[qn] || '';
      if (!key) return;

      var isRight = mine === key;
      if (isRight) { right++; score += w; }
      else if (mine) { wrong++; wrongList.push({ qn: qn, mine: mine, key: key }); }
      else { miss++; wrongList.push({ qn: qn, mine: '', key: key }); }

      if (curTab === 'readA') {
        var mineWord = mine ? (mine + '.' + wordFor(mine)) : '未填';
        var keyWord = key + '.' + wordFor(key);
        raRows.push('<div class="ra-key-item ' + (isRight ? 'ok' : 'no') + '"><b>第' + qn + '题</b>：' +
          (isRight ? ('✓ ' + esc(keyWord)) : ('你选 ' + esc(mineWord) + ' → 正解 <b>' + esc(keyWord) + '</b>')) + '</div>');
      }

      var card = document.getElementById('q-' + qn);
      if (card) {
        card.querySelectorAll('.opt[data-q="' + qn + '"]').forEach(function (o) {
          if (o.dataset.k === key) o.classList.add('grade-ok');
          else if (o.dataset.k === mine) o.classList.add('grade-no');
        });
        var pill = document.createElement('span');
        pill.className = 'q-res-pill ' + (isRight ? 'ok' : (mine ? 'no' : 'miss'));
        pill.textContent = isRight ? '✓ 答对' : (mine ? ('✗ 你选 ' + mine + ' · 正解 ' + key) : ('未答 · 正解 ' + key));
        var chk = card.querySelector('.q-check');
        if (chk && chk.nextSibling) card.insertBefore(pill, chk.nextSibling);
        else card.appendChild(pill);
      }
    });

    var finalScore = Math.round(score * 10) / 10;
    var finalMax = Math.round(maxScore * 10) / 10;
    var scopeTitle = secGradeMode === 'answered'
      ? (sr.label + '（已作答 ' + total + ' 题）')
      : (secGradeMode === 'passage' ? ('Passage ' + (rcPassageIdx + 1)) : sr.label);
    var chips = wrongList.map(function (it) {
      var txt = it.mine ? ('第' + it.qn + '题 选' + it.mine + '→' + it.key) : ('第' + it.qn + '题 未答→' + it.key);
      return '<button type="button" class="gc-chip" data-sjump="' + it.qn + '">' + txt + '</button>';
    }).join('');

    report.innerHTML =
      '<div class="gc-top">' +
        '<div><div class="gc-score">' + finalScore.toFixed(1) + '<small> / ' + finalMax + '</small></div>' +
        '<div class="gc-meta">' + scopeTitle + '：答对 <b>' + right + '</b> / ' + total + ' · 答错 ' + wrong + ' · 未答 ' + miss + '</div></div>' +
        (wrongList.length ? '<button type="button" class="mini-btn" id="sec-sync-miss">收录全部错/漏题到错题回炉</button>' : '<span class="gc-perfect">全部答对！</span>') +
      '</div>' +
      (raRows.length ? '<div class="ra-key-grid">' + raRows.join('') + '</div>' : '') +
      (chips ? '<div class="gc-wrongs"><div class="gc-wt">错题与未答题（点击定位）：</div><div class="gc-chips">' + chips + '</div></div>' : '');
    report.hidden = false;

    report.querySelectorAll('[data-sjump]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        var n = +btn.dataset.sjump;
        if (curTab === 'readA') {
          var j = raQns.indexOf(n);
          if (j >= 0) raGo(j);
          return;
        }
        if (curTab === 'readC' && cur.readC) {
          cur.readC.forEach(function (pa, pi) {
            if ((pa.qs || []).some(function (q) { return q[0] === n; })) {
              rcPassageIdx = pi;
              bd.querySelectorAll('[data-exrcidx]').forEach(function (x) { x.classList.toggle('on', +x.dataset.exrcidx === pi); });
              bd.querySelectorAll('[data-exrcwrap]').forEach(function (w) { w.hidden = (+w.dataset.exrcwrap !== pi); });
            }
          });
        }
        var target = document.getElementById('q-' + n);
        if (!target) return;
        target.scrollIntoView({ behavior: 'smooth', block: 'center' });
        target.style.outline = '2.5px solid var(--red)';
        target.style.outlineOffset = '3px';
        setTimeout(function () { target.style.outline = 'none'; }, 1200);
      });
    });

    var syncMiss = document.getElementById('sec-sync-miss');
    if (syncMiss) {
      syncMiss.addEventListener('click', function () {
        var wObj = Store.wrong();
        if (!wObj[cur.id]) wObj[cur.id] = {};
        wrongList.forEach(function (it) { wObj[cur.id][it.qn] = it.mine || '未答'; });
        Store.set('wrong', wObj);
        syncMiss.textContent = '✓ 已收录 ' + wrongList.length + ' 题';
        syncMiss.disabled = true;
        toast('已收录到「错题回炉」');
      });
    }
  }

  function renderBody() {
    secGradeMode = null;
    secGraded = false;
    readHlOn = false;
    var b = body();
    b.classList.remove('hl-mode');
    b.innerHTML = '';
    applyExReadPrefs();
    var map = { writing: renderWriting, listen: renderListen, readA: renderReadA, readB: renderReadB, readC: renderReadC, trans: renderTrans };
    var need = { readA: 'readA', readB: 'readB', readC: 'readC' };
    if (need[curTab] && !cur[need[curTab]]) {
      b.appendChild(mkel('div', 'empty-tip', '<span class="big">缺</span>本套此章节数据缺失（见解析报告）'));
      return;
    }
    var bar = renderSectionGradeBar();
    if (bar) b.appendChild(bar);
    b.appendChild(map[curTab](cur));
    if (curTab === 'readA') raGo(raIdx);
    Trans.decorate(b, cur.id);
    loadReadMarks();
    applyReadMarksToDOM();
    refreshSectionGradeUI();
    b.scrollTop = 0;
    window.scrollTo(0, 0);
  }
  function switchTab(id) { curTab = id; rcPassageIdx = 0; renderTabs(); renderBody(); }

  /* ---------- 答题卡 ---------- */
  function refreshSheet() {
    if (!cur) return;
    var a = getAns();
    var cnt = 0; for (var q in a) if (a[q]) cnt++;
    var prog = document.getElementById('dw-progress');
    if (prog) prog.textContent = '已答 ' + cnt + ' / 55';
    document.querySelectorAll('.sh-n').forEach(function (n) {
      n.classList.toggle('done', !!a[+n.dataset.q]);
    });
  }
  function buildSheet() {
    var box = document.getElementById('sheet-body');
    box.innerHTML = '';
    secRanges.forEach(function (r) {
      var g = mkel('div', 'sh-group', '<h4>' + r.label + '</h4>');
      var grid = mkel('div', 'sh-grid');
      var a = getAns();
      for (var qn = r.from; qn <= r.to; qn++) {
        (function (n) {
          var chip = mkel('button', 'sh-n' + (a[n] ? ' done' : '') + (n === curQn ? ' cur' : ''), String(n));
          chip.dataset.q = n;
          chip.addEventListener('click', function () {
            curQn = n;
            closeSheet();
            var meta = qMeta(cur, n);
            if (meta.tab !== curTab) {
              if (meta.tab === 'readA') raReq = n;
              switchTab(meta.tab);
            } else if (meta.tab === 'readA') {
              var _j = raQns.indexOf(n); if (_j >= 0) raGo(_j);
            }
            setTimeout(function () {
              var t = document.getElementById('q-' + n);
              if (t && meta.tab !== 'readA') {
                t.scrollIntoView({ behavior: 'smooth', block: 'center' });
                t.style.outline = '3px solid var(--red)'; t.style.outlineOffset = '4px';
                setTimeout(function () { t.style.outline = 'none'; }, 1200);
              }
            }, 80);
          });
          grid.appendChild(chip);
        })(qn);
      }
      g.appendChild(grid);
      box.appendChild(g);
    });
    box.appendChild(mkel('div', 'legend',
      '<span class="l-done"><i></i>已答</span><span><i></i>未答</span><span class="l-cur"><i></i>当前</span>'));
    refreshSheet();
  }
  function openSheet() {
    buildSheet();
    document.getElementById('mask').hidden = false;
    var d = document.getElementById('sheet-drawer');
    d.classList.add('open'); d.setAttribute('aria-hidden', 'false');
  }
  function closeSheet() {
    document.getElementById('mask').hidden = true;
    var d = document.getElementById('sheet-drawer');
    d.classList.remove('open'); d.setAttribute('aria-hidden', 'true');
  }

  /* ---------- 查看答案 ---------- */
  function showAnswer(kind) {
    var T = (window.__TRANS || {})[cur.id] || {};
    var A = (window.__ANSWERS || {})[cur.id] || {};
    var ref = kind === 'w' ? (T.wo || (A._writing && A._writing.ref)) : (T.wt || (A._trans && A._trans.ref));
    var sc = Store.get('selfscore.' + cur.id, {});
    var rm = document.getElementById('rm-body');
    rm.innerHTML = '<div class="rm-sec">' + (kind === 'w' ? '写作 · 参考范文' : '翻译 · 参考译文') + '</div>' +
      (ref ? '<div class="ans-ref">' + esc(ref) + '</div>' : '<p class="rm-tip">标准答案数据待导入</p>') +
      '<div class="rm-sec">自评得分（满分 106.5）</div>' +
      '<div class="rm-inputs"><div class="rm-in"><label>得分</label><input type="number" id="rm-self" min="0" max="106.5" step="0.5" value="' + (sc[kind] != null ? sc[kind] : '') + '"></div></div>' +
      '<div class="md-row"><button class="dp-btn red" id="rm-save">保存自评</button></div>';
    document.getElementById('result-modal').hidden = false;
    document.getElementById('rm-save').addEventListener('click', function () {
      var v = parseFloat(document.getElementById('rm-self').value);
      var s = Store.get('selfscore.' + cur.id, {});
      if (!isNaN(v)) s[kind] = v;
      Store.set('selfscore.' + cur.id, s);
      document.getElementById('result-modal').hidden = true;
      toast('已保存自评 ' + v + ' 分');
      renderBody();
    }, { once: true });
  }

  /* ---------- 模拟考试 ---------- */
  function fmt(sec) {
    var m = Math.floor(sec / 60), s = sec % 60;
    return (m < 10 ? '0' : '') + m + ':' + (s < 10 ? '0' : '') + s;
  }
  function setAuxHidden(hid) {
    ['ex-dict', 'ex-trans', 'ex-full'].forEach(function (id) {
      var b = document.getElementById(id);
      if (b) b.style.visibility = hid ? 'hidden' : 'visible';
    });
  }
  function startExam(pid) {
    var p = paperById(pid);
    if (!p) { toast('无此试卷'); return; }
    if (Object.keys(Store.answers(pid)).length && !confirm('正式开始本次模拟练习将清空此卷已选答案，历史成绩会保留。继续吗？')) return;
    Store.setAnswers(pid, {});
    window.ExamMode.active = true;
    examEnd = Date.now() + EXAM_MS;
    cur = p; curTab = 'writing'; curQn = 0;
    open(pid, 0);
    document.getElementById('exam-strip').hidden = false;
    setAuxHidden(true);
    Dict.setEnabled(false); Dict.hidePop && Dict.hidePop();
    Trans.setEnabled(false); Trans.hidePop();
    Notes && Notes.hidePop && Notes.hidePop();
    var timer = document.getElementById('ex-timer');
    timer.classList.remove('low');
    clearInterval(examT);
    function tick() {
      var left = Math.max(0, Math.round((examEnd - Date.now()) / 1000));
      timer.textContent = fmt(left);
      if (left <= 600) timer.classList.add('low');
      if (left <= 0) { window.ExamMode.auto = true; toast('时间到，自动交卷'); finishExam(); }
    }
    examT = setInterval(tick, 500);
    tick();
    toast('模拟考试开始 · 130 分钟');
  }
  function restoreAfterExam() {
    document.getElementById('exam-submit-modal').hidden = true;
    clearInterval(examT); examT = null;
    window.ExamMode.active = false;
    window.ExamMode.auto = false;
    document.getElementById('exam-strip').hidden = true;
    setAuxHidden(false);
    updateGradeFab();
  }
  function finishExam() {
    if (!window.ExamMode.active) return;
    var wasAuto = !!window.ExamMode.auto;
    restoreAfterExam();
    if (wasAuto) window.ExamMode.auto = true;
    showResults(true);
    if (cur) { renderTabs(); renderBody(); }
  }
  function abortExam() {
    restoreAfterExam();
    toast('本次模拟考已放弃');
    showView('home');
  }
  function showResults(timed) {
    var A = (window.__ANSWERS || {})[cur.id] || {};
    var ans = getAns();
    var hasKey = false, correct = 0, answered = 0, weightedSum = 0;
    var per = {
      '听力': { t: 0, c: 0, a: 0, s: 0 },
      '阅读A': { t: 0, c: 0, a: 0, s: 0 },
      '阅读B': { t: 0, c: 0, a: 0, s: 0 },
      '阅读C': { t: 0, c: 0, a: 0, s: 0 }
    };
    var wrongQns = [];
    secRanges.forEach(function (r) {
      var o = per[r.label];
      for (var qn = r.from; qn <= r.to; qn++) {
        o.t++;
        if (ans[qn]) { o.a++; answered++; }
        if (A[qn]) {
          hasKey = true;
          if (ans[qn] === A[qn]) {
            var w = questionWeight(qn);
            correct++; o.c++; o.s += w; weightedSum += w;
          } else if (ans[qn]) {
            wrongQns.push(qn);
          }
        }
      }
    });
    wrongQns.sort(function (a, b) { return a - b; });
    var T = (window.__TRANS || {})[cur.id] || {};
    var objScore = hasKey ? Math.round(weightedSum * 10) / 10 : null;
    var sc = Store.get('selfscore.' + cur.id, {});
    var rm = document.getElementById('rm-body');
    var h = '<div class="rm-big">' + (objScore != null ? objScore.toFixed(1) : '—') + '</div>' +
      '<p class="rm-tip" style="text-align:center">' + (hasKey ? '客观题四级加权估分（满分497）' : '答案未导入，暂不能判分') + ' · ' + paperTitle(cur) + (window.ExamMode.auto ? ' · 自动交卷' : '') + '</p>' +
      '<div class="rm-grid">';
    for (var name in per) h += '<div class="rm-cell"><b>' + per[name].c + '/' + per[name].t + ' · ' + (Math.round(per[name].s * 10) / 10) + '分</b><span>' + name + ' · 答对</span></div>';
    h += '</div>';
    h += '<p class="rm-tip" style="text-align:center">已答 ' + answered + ' / 55' + (hasKey ? ' · 答对 ' + correct + ' / 55' : '') + '</p>';
    if (hasKey && wrongQns.length) {
      h += '<p class="rm-tip" style="text-align:center;color:#b93a32">错题（已自动收录错题回炉）：第 ' + wrongQns.join('、') + ' 题</p>';
    }
    h += '<div class="rm-sec">主观题自评（写作/翻译各满分 106.5）</div>';
    h += '<div class="rm-inputs">' +
      '<div class="rm-in"><label>写作' + (T.wo ? ' · 范文见下' : '') + '</label><input type="number" id="rm-w" min="0" max="106.5" step="0.5" value="' + (sc.w != null ? sc.w : '') + '" placeholder="0-106.5"></div>' +
      '<div class="rm-in"><label>翻译' + (T.wt ? ' · 参考译文见下' : '') + '</label><input type="number" id="rm-t" min="0" max="106.5" step="0.5" value="' + (sc.t != null ? sc.t : '') + '" placeholder="0-106.5"></div></div>';
    if (T.wo) h += '<div class="rm-sec">写作参考范文</div><div class="ans-ref">' + esc(T.wo) + '</div>';
    if (T.wt) h += '<div class="rm-sec">翻译参考译文</div><div class="ans-ref">' + esc(T.wt) + '</div>';
    h += '<div class="md-row"><button class="dp-btn red" id="rm-save2">保存成绩并展示</button></div>';
    rm.innerHTML = h;
    document.getElementById('result-modal').hidden = false;
    document.getElementById('rm-save2').addEventListener('click', function () {
      var w = parseFloat(document.getElementById('rm-w').value);
      var t = parseFloat(document.getElementById('rm-t').value);
      if (!isNaN(w)) sc.w = w;
      if (!isNaN(t)) sc.t = t;
      Store.set('selfscore.' + cur.id, sc);
      var total = Math.round(((objScore != null ? objScore : 0) + (sc.w || 0) + (sc.t || 0)) * 10) / 10;
      var rec = {
        t2: Date.now(), obj: objScore, w: sc.w || 0, t: sc.t || 0, total: total,
        correct: correct, answered: answered, wrong: wrongQns, rankedExam: timed === true && answered === 55
      };
      Store.set('scores.' + cur.id, { obj: objScore, w: sc.w || 0, t: sc.t || 0, total: total, t2: rec.t2 });
      var recs = Store.get('records.' + cur.id, []);
      recs.push(rec);
      Store.set('records.' + cur.id, recs);
      document.getElementById('result-modal').hidden = true;
      toast('成绩已保存：' + total + ' 分');
      if (window.ToyPlatform) ToyPlatform.settlement(cur.id, rec);
      if (window.Report) Report.showCard(cur.id, rec, recs);
    }, { once: true });
  }
  function updateGradeFab() {
    var g = document.getElementById('ex-grade');
    if (g) g.hidden = !!window.ExamMode.active;
  }
  function buildPicker() {
    var list = document.getElementById('ep-list');
    list.innerHTML = '';
    papers().slice().sort(function (a, b) { return (b.y + '' + b.m).localeCompare(a.y + '' + a.m) || (a.s - b.s); })
      .forEach(function (p) {
        var row = mkel('button', 'ep-row');
        row.innerHTML = '<span>' + p.y + '年' + sessionName(p.m) + ' · 第' + p.s + '套</span><span class="sp"></span><small>' + (p.m === 7 ? '加考卷' : p.m === 9 ? '延考卷' : '130分钟') + '</small>';
        row.addEventListener('click', function () {
          document.getElementById('exam-picker').hidden = true;
          startExam(p.id);
        });
        list.appendChild(row);
      });
  }

  /* ---------- 打开试卷 ---------- */
  function open(pid, jumpQn) {
    var p = paperById(pid);
    if (!p) { toast('试卷数据尚未生成'); return; }
    cur = p;
    Store.set('lastPaper', pid);
    document.getElementById('ex-title').textContent = paperTitle(p);
    curTab = jumpQn ? qMeta(p, jumpQn).tab : 'writing';
    if (curTab === 'readA' && jumpQn) raReq = jumpQn;
    rcPassageIdx = (curTab === 'readC' && jumpQn && jumpQn >= 51) ? 1 : 0;
    renderTabs();
    renderBody();
    showView('exam');
    updateGradeFab();
    if (jumpQn && curTab !== 'readA') setTimeout(function () {
      var t = document.getElementById('q-' + jumpQn);
      if (t) t.scrollIntoView({ block: 'start' });
    }, 120);
  }
  function rerender() {
    if (cur) {
      /* 数据源被外部更新（如预览联动推送）时，用最新数据刷新当前试卷对象；引用相同则行为不变 */
      var np = paperById(cur.id);
      if (np && np !== cur) cur = np;
      renderTabs(); renderBody();
    }
  }

  /* ---------- 初始化 ---------- */
  function init() {
    document.getElementById('ex-back').addEventListener('click', function () {
      if (window.ExamMode.active) {
        if (window.confirm('模拟考进行中，退出将放弃本次考试。确定退出？')) abortExam();
        return;
      }
      showView('home');
    });
    document.getElementById('ex-sheet').addEventListener('click', openSheet);
    document.getElementById('mask').addEventListener('click', closeSheet);
    document.getElementById('ex-dict').addEventListener('click', function () {
      if (window.ExamMode.active) return;
      Dict.setEnabled(!Dict.enabled());
      this.classList.toggle('on', Dict.enabled());
      toast(Dict.enabled() ? '查词模式：点试卷里的单词即可查词' : '查词模式已关闭');
    });
    document.getElementById('sec-tabs').addEventListener('click', function (ev) {
      var t = ev.target.closest('.sec-tab');
      if (t) switchTab(t.dataset.tab);
    });
    var bd = body();
    bd.addEventListener('click', onOptionTap);
    bd.addEventListener('pointerdown', onPointerDown);
    bd.addEventListener('pointermove', onPointerMove);
    bd.addEventListener('pointerup', onPointerUp);
    bd.addEventListener('pointercancel', function () {
      if (!drag) return;
      var d = drag; drag = null;
      d.chip.classList.remove('dragging');
      var g = document.getElementById('drag-ghost'); if (g) g.remove();
    });
    bd.addEventListener('pointerdown', function (ev) {
      if (!readHlOn || !isReadTab(curTab) || ev.button !== 0) return;
      var w = ev.target.closest('.hl-w');
      if (!w) return;
      ev.preventDefault();
      readPainting = true;
      readPaintVal = !w.classList.contains('hl-on');
      setReadWordMark(w, readPaintVal);
      saveReadMarks();
    });
    bd.addEventListener('pointerover', function (ev) {
      if (!readPainting || !readHlOn || !isReadTab(curTab)) return;
      var w = ev.target.closest('.hl-w');
      if (!w) return;
      setReadWordMark(w, readPaintVal);
      saveReadMarks();
    });
    var stopReadPaint = function () { readPainting = false; };
    window.addEventListener('pointerup', stopReadPaint);
    window.addEventListener('pointercancel', stopReadPaint);
    bd.addEventListener('contextmenu', function (ev) {
      if (!isReadTab(curTab)) return;
      var opt = ev.target.closest('.opt');
      if (!opt || !opt.dataset.q) return;
      ev.preventDefault();
      var xk = opt.dataset.q + ':' + opt.dataset.k;
      var next = !opt.classList.contains('struck');
      opt.classList.toggle('struck', next);
      if (next) readMarks.x[xk] = 1; else delete readMarks.x[xk];
      saveReadMarks();
    });
    bd.addEventListener('click', function (ev) {
      // 核对答案 / 空格清除 / 查看答案 / 主观题自评
      var ck = ev.target.closest('.q-check');
      if (ck) { checkAnswer(+ck.dataset.q); ev.preventDefault(); return; }
      var bl = ev.target.closest('.blank.filled');
      if (bl && !Trans.enabled()) { clearBlank(+bl.dataset.b); return; }
      var an = ev.target.closest('[data-ans]');
      if (an) { showAnswer(an.getAttribute('data-ans')); return; }
    });
    bd.addEventListener('input', function (ev) {
      var t = ev.target;
      if (t.matches('[data-comp]')) {
        var c = Store.get('comp.' + cur.id, {});
        c[t.getAttribute('data-comp')] = t.value;
        Store.set('comp.' + cur.id, c);
      }
      if (t.matches('[data-self]')) {
        var v = parseFloat(t.value);
        var s = Store.get('selfscore.' + cur.id, {});
        if (!isNaN(v)) s[t.getAttribute('data-self')] = v;
        Store.set('selfscore.' + cur.id, s);
      }
    });
    var submitButton = document.getElementById('ex-submit');
    var submitModal = document.getElementById('exam-submit-modal');
    var cancelSubmit = document.getElementById('exam-submit-cancel');
    submitButton.addEventListener('click', function () {
      if (!window.ExamMode.active) return;
      submitModal.hidden = false;
      cancelSubmit.focus();
    });
    cancelSubmit.addEventListener('click', function () {
      submitModal.hidden = true;
      submitButton.focus();
    });
    document.getElementById('exam-submit-confirm').addEventListener('click', finishExam);
    document.getElementById('ex-grade').addEventListener('click', function () {
      showResults();
    });
    document.getElementById('btn-exam-go').addEventListener('click', function () {
      buildPicker();
      document.getElementById('exam-picker').hidden = false;
    });
    document.getElementById('ep-close').addEventListener('click', function () {
      document.getElementById('exam-picker').hidden = true;
    });
    document.getElementById('rm-close').addEventListener('click', function () {
      document.getElementById('result-modal').hidden = true;
    });
    document.addEventListener('keydown', function (ev) {
      if (ev.ctrlKey || ev.metaKey || ev.altKey) return;
      if (document.body.dataset.view !== 'exam') return;
      if (ev.target && ev.target.closest && ev.target.closest('input,textarea,select,button,[contenteditable]')) return;
      if (ev.key === 'h' || ev.key === 'H') {
        var hb = curTab === 'listen' ? document.getElementById('ex-l-hl-btn')
          : (isReadTab(curTab) ? document.getElementById('ex-r-hl-btn') : null);
        if (hb) { ev.preventDefault(); hb.click(); }
      }
    });
  }

  window.Exam = {
    init: init, open: open, closeSheet: closeSheet,
    qMeta: qMeta, paperById: paperById, paperTitle: paperTitle, sessionName: sessionName,
    rerender: rerender,
    currentId: function () { return cur ? cur.id : null; },
    getContext: function () { return cur ? { pid: cur.id, tab: curTab } : null; },
    startExam: startExam
  };
})();
