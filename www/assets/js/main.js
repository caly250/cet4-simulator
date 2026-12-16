/* 四级真题·水墨刷题 — 主模块：存储 / 路由 / 首页 / 错题集 / 笔记 */
(function () {
  'use strict';

  /* ---------- 存储 ---------- */
  var KEY = 'cet4.';
  var mem = {};
  var Store = {
    get: function (k, def) {
      try { var v = localStorage.getItem(KEY + k); return v == null ? def : JSON.parse(v); }
      catch (e) { return k in mem ? mem[k] : def; }
    },
    set: function (k, v) {
      try { localStorage.setItem(KEY + k, JSON.stringify(v)); }
      catch (e) { mem[k] = v; }
      mem[k] = v;
      if (window.ToyPlatform) ToyPlatform.changed(k);
    },
    answers: function (pid) { return Store.get('ans.' + pid, {}); },
    setAnswers: function (pid, obj) { Store.set('ans.' + pid, obj); },
    wrong: function () { return Store.get('wrong', {}); }
  };
  window.Store = Store;

  /* ---------- Toast ---------- */
  var toastEl = null, toastTimer = null;
  function toast(msg) {
    if (!toastEl) toastEl = document.getElementById('toast');
    toastEl.textContent = msg;
    toastEl.hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { toastEl.hidden = true; }, 1600);
  }
  window.toast = toast;

  /* ---------- 路由 ---------- */
  var Views = ['home', 'drill', 'exam', 'wordbook', 'flash', 'wrongbook', 'notes', 'records'];
  function showView(name) {
    if (window.ExamMode && ExamMode.active && name !== 'exam') { toast('模拟考进行中，请先交卷或从返回按钮退出'); return; }
    if (window.ToyPlatform) ToyPlatform.flush();
    document.body.dataset.view = name;
    document.querySelectorAll('.side-nav [data-nav]').forEach(function(b){ b.classList.toggle('on', b.dataset.nav === name); });
    Views.forEach(function (v) {
      var el = document.getElementById('view-' + v);
      if (el) el.hidden = (v !== name);
    });
    if (name === 'home') renderHome();
    if (name === 'drill' && window.Drill) Drill.render();
    if (name === 'wordbook') WB.render();
    if (name === 'wrongbook') renderWrong();
    if (name === 'notes') Notes.render();
    if (name === 'records') Records.render();
    window.scrollTo(0, 0);
  }
  window.showView = showView;

  /* ---------- 工具 ---------- */
  function el(tag, cls, html) {
    var e = document.createElement(tag);
    if (cls) e.className = cls;
    if (html != null) e.innerHTML = html;
    return e;
  }
  window.mkel = el;
  function esc(s) {
    return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;')
      .replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  }
  window.esc = esc;

  function papers() { return window.__PAPERS || []; }
  function paperById(pid) {
    var ps = papers();
    for (var i = 0; i < ps.length; i++) if (ps[i].id === pid) return ps[i];
    return null;
  }

  /* ---------- 首页 ---------- */
  function sessionName(m) {
    return m === 7 ? '6月加考' : m === 9 ? '9月延考' : (m + '月');
  }
  function renderHome() {
    var done = 0;
    papers().forEach(function (p) {
      var a = Store.answers(p.id); for (var q in a) if (a[q]) done++;
    });
    document.getElementById('stat-papers').textContent = papers().length;
    document.getElementById('stat-done').textContent = done;
    document.getElementById('stat-words').textContent = (WB.counts().fav + WB.counts().hist);
    document.getElementById('stat-notes').textContent = (Notes && Notes.counts ? Notes.counts() : 0);
    /* 考试倒计时：以 2026-12-12 为考试日 */
    var daysEl = document.getElementById('stat-days');
    if (daysEl) {
      var left = Math.ceil((new Date(Store.get('targetDate', '2026-12-12') + 'T00:00:00+08:00').getTime() - Date.now()) / 86400000);
      daysEl.textContent = left > 0 ? left : 0;
    }

    var list = document.getElementById('home-list');
    list.innerHTML = '';
    var byYear = {};
    papers().forEach(function (p) { (byYear[p.y] = byYear[p.y] || []).push(p); });
    Object.keys(byYear).sort(function (a, b) { return b - a; }).forEach(function (y) {
      if (window.toyYear && window.toyYear !== 'all' && String(y) !== window.toyYear) return;
      list.appendChild(el('div', 'yr-head', y + ' 年'));
      var card = el('div', 'card paper-grid');
      byYear[y].sort(function (a, b) { return (b.m - a.m) || (a.s - b.s); }).forEach(function (p) {
        if (window.toyYear && window.toyYear !== 'all' && String(p.y) !== window.toyYear) return;
        var ans = Store.answers(p.id);
        var total = 55, cnt = 0;
        for (var q in ans) if (ans[q]) cnt++;
        var pct = Math.round(cnt / total * 100);
        var row = el('button', 'paper-row');
        row.innerHTML =
          '<span class="pr-name">' + sessionName(p.m) + ' · 第' + p.s + '套' +
          '<small>' + (p.m === 7 ? '2020疫情加考卷' : p.m === 9 ? '2020疫情延考卷' : '听力25 · 阅读30 · 写译各1') + '</small></span>' +
          (cnt > 0 && pct < 100 ? '<span class="pr-tag">进行中</span>' : pct >= 100 ? '<span class="pr-tag" style="border-color:#8a867c;color:#8a867c">已完成</span>' : '') +
          '<span class="pr-prog"><i style="width:' + pct + '%"></i></span>' +
          '<span class="pr-pct">' + pct + '%</span>';
        row.addEventListener('click', function () { Store.set('lastPaper', p.id); Exam.open(p.id, 0); });
        card.appendChild(row);
      });
      list.appendChild(card);
    });
    if (!papers().length) {
      list.appendChild(el('div', 'empty-tip', '<span class="big">卷</span>真题数据加载中…'));
    }
  }

  /* ---------- 错题集 ---------- */
  function renderWrong() {
    var box = document.getElementById('wr-list');
    box.innerHTML = '';
    var wrong = Store.wrong();
    var pids = Object.keys(wrong).filter(function (pid) {
      return Object.keys(wrong[pid]).length > 0 && paperById(pid);
    }).sort(function (a, b) { return b > a ? 1 : -1; });

    if (!pids.length) {
      box.innerHTML = '<div class="empty-tip"><span class="big">墨</span>错题会自动收录在这里<br>（导入答案数据后生效）</div>';
      return;
    }
    pids.forEach(function (pid) {
      var p = paperById(pid);
      var head = el('div', 'yr-head', p.y + '年' + sessionName(p.m) + ' · 第' + p.s + '套');
      box.appendChild(head);
      var card = el('div', 'card');
      Object.keys(wrong[pid]).map(Number).sort(function (a, b) { return a - b; })
        .forEach(function (qn) {
          var meta = Exam.qMeta(p, qn);
          var row = el('button', 'word-row');
          row.innerHTML = '<span class="w">第' + qn + '题</span>' +
            '<span class="m">' + esc(meta.label) + '</span>' +
            '<span class="star">›</span>';
          row.addEventListener('click', function () { Exam.open(pid, qn); });
          card.appendChild(row);
        });
      box.appendChild(card);
    });
  }

  /* ---------- 全局事件 ---------- */
  document.addEventListener('click', function (ev) {
    var t = ev.target.closest('[data-nav]');
    if (t) showView(t.getAttribute('data-nav'));
  });

  /* ---------- 启动 ---------- */
  function boot() {
    Dict.init();
    Trans.init();
    Exam.init();
    WB.init();
    Notes.init();
    showView('home');
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();
})();