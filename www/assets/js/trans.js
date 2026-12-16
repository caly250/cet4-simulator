/* 翻译模块：点句显译 / 全文对照 / 原译高亮配对 */
(function () {
  'use strict';
  var on = false, full = false;
  var pop = null, curPid = null;

  function available(pid) { return !!(window.__TRANS && window.__TRANS[pid]); }
  function enabled() { return on && !window.ExamMode.active; }

  function tOf(pid, tid) {
    var T = window.__TRANS && window.__TRANS[pid];
    if (!T) return null;
    var seg = tid.split(':');
    try {
      if (seg[0] === 'w') return T.w || null;
      if (seg[0] === 'ra') return (T.ra && T.ra.s && T.ra.s[seg[1]]) || null;
      if (seg[0] === 'rbp') return (T.rb && T.rb.p && T.rb.p[seg[1]]) || null;
      if (seg[0] === 'rbs') return (T.rb && T.rb.s && T.rb.s[seg[1]]) || null;
      if (seg[0] === 'rc') { var a = T.rc && T.rc[+seg[1]]; return a && a.s && a.s[+seg[2]] || null; }
      if (seg[0] === 'rcq') { var b = T.rc && T.rc[+seg[1]]; return b && b.q && b.q[+seg[2]] || null; }
      if (seg[0] === 'rco') {
        var c = T.rc && T.rc[+seg[1]];
        if (!c || !c.o || !c.o[seg[2]]) return null;
        return 'A. ' + c.o[seg[2]][0] + '\nB. ' + c.o[seg[2]][1] + '\nC. ' + c.o[seg[2]][2] + '\nD. ' + c.o[seg[2]][3];
      }
      if (seg[0] === 'l') {
        var d = T.l && T.l[seg[1]];
        if (!d) return null;
        return 'A. ' + d[0] + '\nB. ' + d[1] + '\nC. ' + d[2] + '\nD. ' + d[3];
      }
    } catch (e) { return null; }
    return null;
  }

  /* ---------- 点句浮层 ---------- */
  function hidePop() { if (pop) pop.hidden = true; document.removeEventListener('click', popOutside, true); }
  function popOutside(ev) { if (pop && !pop.hidden && !pop.contains(ev.target)) hidePop(); }
  function showPop(text, x, y) {
    if (!pop) pop = document.getElementById('trans-pop');
    pop.textContent = text;
    pop.hidden = false;
    var pw = Math.min(pop.offsetWidth || 300, window.innerWidth - 20);
    var px = Math.max(10, Math.min(x - pw / 2, window.innerWidth - pw - 10));
    var py = y + 14;
    if (py + pop.offsetHeight > window.innerHeight - 12) py = Math.max(10, y - pop.offsetHeight - 14);
    pop.style.left = px + 'px'; pop.style.top = py + 'px';
    setTimeout(function () { document.addEventListener('click', popOutside, true); }, 0);
  }

  /* ---------- 全文对照渲染 ---------- */
  function clearDecor(body) {
    body.querySelectorAll('.tr-line').forEach(function (n) { n.remove(); });
    body.querySelectorAll('.sent.hl,.tr-line.hl').forEach(function (n) { n.classList.remove('hl'); });
  }
  function decorate(body, pid) {
    curPid = pid;
    body.classList.toggle('trans-on', enabled());
    clearDecor(body);
    if (!enabled() || !available(pid)) return;
    if (!full) return;
    // 全文模式：在每个标注单元后插入译文行；阅读C文章重建为「原句/译句」块
    // 先识别未逐句对齐的阅读C篇（rc.s 条数 != 运行时句数）→ 整段对照
    var wholeInfo = {};
    body.querySelectorAll('.passage[data-rc]').forEach(function (p) {
      var idx = p.getAttribute('data-rc');
      var rc = (window.__TRANS && window.__TRANS[pid] && window.__TRANS[pid].rc) ? window.__TRANS[pid].rc[+idx] : null;
      var n = p.querySelectorAll('span.sent').length;
      // 仅当该篇译文缺失过半（整篇合并/严重欠切分）才整段降级，边缘差1-2句保留逐句对照
      if (rc && Array.isArray(rc.s) && rc.s.length && rc.s.length < n * 0.5) wholeInfo[idx] = rc.s.join('');
    });
    body.querySelectorAll('[data-t]').forEach(function (el) {
      var tid = el.getAttribute('data-t');
      if (el.classList.contains('q-opts')) { // 选项组：逐选项下插小字译文
        var txt = tOf(pid, tid);
        if (!txt) return;
        var lines = txt.split('\n');
        var opts = el.querySelectorAll('.opt');
        opts.forEach(function (o, i) {
          if (!lines[i]) return;
          var tr = document.createElement('div');
          tr.className = 'tr-opt';
          tr.textContent = '↳ ' + lines[i];
          o.parentNode.insertBefore(tr, o.nextSibling);
        });
        return;
      }
      if (tid.indexOf('rc:') === 0) {
        var m = tid.split(':');
        if (wholeInfo[m[1]] !== undefined) return; // 该篇整段对照，跳过逐句
      }
      var t = tOf(pid, tid);
      if (!t) return;
      var line = document.createElement('div');
      line.className = 'tr-line';
      line.setAttribute('data-t', tid);
      line.textContent = t;
      el.parentNode.insertBefore(line, el.nextSibling);
    });
    // 追加整段译文块到各降级篇末尾
    Object.keys(wholeInfo).forEach(function (idx) {
      var p = body.querySelector('.passage[data-rc="' + idx + '"]');
      if (!p) return;
      var wline = document.createElement('div');
      wline.className = 'tr-line tr-whole';
      wline.setAttribute('data-t', 'rc:' + idx + ':whole');
      wline.textContent = wholeInfo[idx];
      p.appendChild(wline);
    });
  }

  /* ---------- 交互 ---------- */
  function onTap(ev) {
    if (!enabled() || !available(curPid)) return;
    if (ev.target.closest('#trans-pop') || ev.target.closest('.topbar') || ev.target.closest('.drawer')) return;
    var hlTarget = ev.target.closest('.sent[data-t],.tr-line[data-t]');
    if (full && hlTarget) {
      var tid = hlTarget.getAttribute('data-t');
      var wasHl = hlTarget.classList.contains('hl');
      document.querySelectorAll('.sent.hl,.tr-line.hl').forEach(function (n) { n.classList.remove('hl'); });
      if (!wasHl) document.querySelectorAll('[data-t="' + tid + '"]').forEach(function (n) { n.classList.add('hl'); });
      return;
    }
    if (full) return; // 全文模式下不弹浮层（对照已在原文旁）
    var unit = ev.target.closest('[data-t]');
    if (!unit || unit.classList.contains('q-opts')) return;
    var tid = unit.getAttribute('data-t');
    var t = tOf(curPid, tid);
    if (!t && tid.indexOf('rc:') === 0) {
      // 降级：未逐句对齐的阅读C篇，点任意句显示整段译文
      var seg = tid.split(':');
      var pass = ev.target.closest('[data-rc]');
      var rcT = (window.__TRANS && window.__TRANS[curPid] && window.__TRANS[curPid].rc) ? window.__TRANS[curPid].rc[+seg[1]] : null;
      if (rcT && Array.isArray(rcT.s) && rcT.s.length) {
        var runN = pass ? pass.querySelectorAll('.sent').length : -1;
        if (runN >= 0 && rcT.s.length < runN * 0.5) t = rcT.s.join('');
      }
    }
    if (!t) return;
    ev.stopPropagation();
    showPop(t, ev.clientX, ev.clientY);
  }

  function setEnabled(v) {
    on = !!v;
    if (!on) { setFull(false); hidePop(); }
    var fb = document.getElementById('ex-full');
    if (fb) fb.hidden = !on;
    syncUI();
  }
  function setFull(v) { full = !!v; syncUI(); }
  function syncUI() {
    var d = document.getElementById('ex-dict'), t = document.getElementById('ex-trans'), f = document.getElementById('ex-full');
    if (t) t.classList.toggle('on', on);
    if (f) { f.classList.toggle('on', full); f.hidden = !on; }
    if (on && full && d) Dict.setEnabled(false); // 全文对照与查词互斥，避免点击冲突
    if (window.Exam && Exam.rerender) Exam.rerender();
  }

  function init() {
    document.getElementById('ex-body').addEventListener('click', onTap, false);
    document.getElementById('ex-trans').addEventListener('click', function () {
      if (window.ExamMode.active) return;
      if (!available(window.Exam.currentId())) { toast('本套双语数据未收录'); return; }
      setEnabled(!on);
      toast(on ? (full ? '全文对照模式' : '翻译模式：点击句子看译文') : '翻译模式已关闭');
    });
    document.getElementById('ex-full').addEventListener('click', function () {
      setFull(!full);
      toast(full ? '全文对照：点击原文或译文可高亮配对' : '已切回点句翻译');
    });
  }

  window.Trans = {
    init: init, decorate: decorate, available: available,
    enabled: enabled, setEnabled: setEnabled, setFull: setFull, full: function(){return full;},
    hidePop: hidePop
  };
})();
