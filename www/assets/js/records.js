/* 考试记录：历史得分 / 同套多次考试得分趋势 / 对错差异 */
(function () {
  'use strict';

  var detailPid = null;

  function p2(n) { return (n < 10 ? '0' : '') + n; }
  function fmtDate(ts) {
    var d = new Date(ts);
    return d.getFullYear() + '-' + p2(d.getMonth() + 1) + '-' + p2(d.getDate()) +
      ' ' + p2(d.getHours()) + ':' + p2(d.getMinutes());
  }
  function paperTitle(pid) {
    var p = window.Exam && window.Exam.paperById(pid);
    if (!p) return pid;
    return p.y + '年' + (window.Exam.sessionName ? window.Exam.sessionName(p.m) : (p.m + '月')) + ' · 第' + p.s + '套';
  }
  function qMeta(pid, qn) {
    var p = window.Exam && window.Exam.paperById(pid);
    if (p && window.Exam.qMeta) return window.Exam.qMeta(p, qn);
    return { label: '第' + qn + '题' };
  }
  function collect() {
    var out = [], i, pid;
    for (i = 0; i < (window.__PAPERS || []).length; i++) {
      pid = window.__PAPERS[i].id;
      var recs = Store.get('records.' + pid, []);
      if (recs.length) out.push({ pid: pid, recs: recs.slice().sort(function (a, b) { return a.t2 - b.t2; }) });
    }
    out.sort(function (a, b) {
      return b.recs[b.recs.length - 1].t2 - a.recs[a.recs.length - 1].t2;
    });
    return out;
  }

  /* ---------- 趋势图 ---------- */
  function trendSVG(recs) {
    var w = 560, h = 150, pad = 28;
    var vals = recs.map(function (r) { return r.total; });
    var lo = Math.max(0, Math.floor(Math.min.apply(null, vals) - 20));
    var hi = Math.min(710, Math.ceil(Math.max.apply(null, vals) + 20));
    var span = (hi - lo) || 1;
    function X(i) { return recs.length === 1 ? w / 2 : pad + i * (w - pad * 2) / (recs.length - 1); }
    function Y(v) { return h - pad - (v - lo) / span * (h - pad * 2); }
    var grid = '';
    for (var g = 0; g <= 3; g++) {
      var gy = pad + g * (h - pad * 2) / 3;
      var gv = Math.round(hi - g * (hi - lo) / 3);
      grid += '<line x1="' + pad + '" y1="' + gy + '" x2="' + (w - pad) + '" y2="' + gy + '" stroke="rgba(28,26,23,.14)" stroke-width="1"/>' +
        '<text x="4" y="' + (gy + 4) + '" font-size="11" fill="rgba(28,26,23,.5)">' + gv + '</text>';
    }
    var pts = recs.map(function (r, i) { return X(i).toFixed(1) + ',' + Y(r.total).toFixed(1); });
    var area = pad + ',' + (h - pad) + ' ' + pts.join(' ') + ' ' + X(recs.length - 1).toFixed(1) + ',' + (h - pad);
    var dots = recs.map(function (r, i) {
      return '<circle cx="' + X(i).toFixed(1) + '" cy="' + Y(r.total).toFixed(1) + '" r="4.5" fill="#fdfbf4" stroke="#b93a32" stroke-width="2.5"/>';
    }).join('');
    var labels = recs.map(function (r, i) {
      return '<text x="' + X(i).toFixed(1) + '" y="' + (h - 8) + '" font-size="11" fill="rgba(28,26,23,.6)" text-anchor="middle">第' + (i + 1) + '次</text>';
    }).join('');
    return '<svg viewBox="0 0 ' + w + ' ' + h + '" class="rc-trend">' + grid +
      '<polygon points="' + area + '" fill="rgba(185,58,50,.08)"/>' +
      '<polyline points="' + pts.join(' ') + '" fill="none" stroke="#1c1a17" stroke-width="2.6"/>' +
      dots + labels + '</svg>';
  }
  function sparkSVG(recs) {
    var w = 300, h = 56, pad = 4;
    var vals = recs.map(function (r) { return r.total; });
    if (recs.length === 1) {
      return '<svg viewBox="0 0 ' + w + ' ' + h + '" preserveAspectRatio="none" class="rc-spark">' +
        '<circle cx="' + (w / 2) + '" cy="' + (h / 2) + '" r="3.4" fill="#b93a32"/></svg>';
    }
    var min = Math.min.apply(null, vals), max = Math.max.apply(null, vals);
    var span = (max - min) || 1;
    function pt(i) {
      var px = pad + i * (w - pad * 2) / (recs.length - 1);
      var py = h - pad - (vals[i] - min) / span * (h - pad * 2);
      return px.toFixed(1) + ',' + py.toFixed(1);
    }
    var pts = vals.map(function (_, i) { return pt(i); });
    var dots = vals.map(function (_, i) {
      var p = pt(i).split(',');
      return '<circle cx="' + p[0] + '" cy="' + p[1] + '" r="3.4" fill="#b93a32"/>';
    }).join('');
    return '<svg viewBox="0 0 ' + w + ' ' + h + '" preserveAspectRatio="none" class="rc-spark">' +
      '<polyline points="' + pts.join(' ') + '" fill="none" stroke="#1c1a17" stroke-width="2.4"/>' + dots + '</svg>';
  }

  /* ---------- 对错差异 ---------- */
  function diffWrong(prev, cur) {
    var p = (prev.wrong || []).slice(), c = (cur.wrong || []).slice();
    var both = [], fresh = [], fixed = [];
    c.forEach(function (qn) { if (p.indexOf(qn) >= 0) both.push(qn); else fresh.push(qn); });
    p.forEach(function (qn) { if (c.indexOf(qn) < 0) fixed.push(qn); });
    function byQn(arr) { return arr.sort(function (a, b) { return a - b; }); }
    return { both: byQn(both), fresh: byQn(fresh), fixed: byQn(fixed) };
  }
  function diffGroup(kind, list, label) {
    var icon = kind === 'fixed' ? '✓' : '✗';
    var cls = kind === 'fixed' ? 'gok' : 'gno';
    var inner = list.length
      ? list.map(function (qn) {
          var m = qMeta(detailPid, qn);
          return '<button class="rc-chip" data-gq="' + qn + '" title="' + esc(m.label) + '">第' + qn + '题</button>';
        }).join('')
      : '<span class="rc-none">无</span>';
    return '<div class="rc-diffrow"><span class="rc-dicon ' + cls + '">' + icon + '</span>' +
      '<div class="rc-dmain"><div class="rc-dlabel">' + label + '</div><div class="rc-dlist">' + inner + '</div></div></div>';
  }

  /* ---------- 列表 ---------- */
  function render() {
    var box = document.getElementById('rc-list');
    var items = collect();
    if (!items.length) {
      box.innerHTML = '<div class="empty-tip"><span class="big">史</span>还没有考试记录<br>交卷判分并保存成绩后会记录在这里</div>';
      return;
    }
    box.innerHTML = '';
    items.forEach(function (it) {
      var recs = it.recs, last = recs[recs.length - 1];
      var diff = recs.length > 1 ? Math.round((last.total - recs[recs.length - 2].total) * 10) / 10 : null;
      box.appendChild(mkel('div', 'yr-head', paperTitle(it.pid)));
      var card = mkel('div', 'card rc-card');
      card.innerHTML =
        '<div class="rc-top"><div class="rc-big"><b>' + last.total + '</b><span>分</span>' +
        (diff != null ? '<span class="rc-diff ' + (diff >= 0 ? 'up' : 'down') + '">' + (diff >= 0 ? '+' : '') + diff + '</span>' : '') +
        '</div><div class="rc-meta">共 ' + recs.length + ' 次 · ' + fmtDate(last.t2) + '</div></div>' +
        sparkSVG(recs) +
        '<div class="rc-actions"><button class="mini-btn" data-detail="' + it.pid + '">查看详情 · 趋势与对错</button></div>';
      box.appendChild(card);
    });
  }

  /* ---------- 详情 ---------- */
  function openDetail(pid) {
    var items = collect(), it = null;
    for (var i = 0; i < items.length; i++) if (items[i].pid === pid) { it = items[i]; break; }
    if (!it) return;
    detailPid = pid;
    var recs = it.recs, last = recs[recs.length - 1];
    document.getElementById('rc-title').textContent = paperTitle(pid);
    var h = '<div class="rc-sec">得分趋势</div>' +
      '<div class="rc-chart">' + trendSVG(recs) + '</div>' +
      '<div class="rc-sec">历史得分</div>';
    recs.forEach(function (r, idx) {
      var diff = idx > 0 ? Math.round((r.total - recs[idx - 1].total) * 10) / 10 : null;
      h += '<div class="rc-rec">' +
        '<span class="rc-date">' + fmtDate(r.t2) + '</span>' +
        '<b>' + r.total + '</b>' +
        '<span class="rc-det">' + (r.obj != null ? '客观 ' + r.obj : '—') + ' · 写 ' + r.w + ' · 译 ' + r.t + '</span>' +
        (diff != null ? '<span class="rc-diff ' + (diff >= 0 ? 'up' : 'down') + '">' + (diff >= 0 ? '+' : '') + diff + '</span>' : '') +
        '</div>';
    });
    h += '<div class="rc-sec">对错差异（上次 vs 这次）</div>';
    if (recs.length < 2) {
      h += '<p class="rm-tip" style="padding:4px 2px">再考一次同一套卷，即可对比错题变化。</p>';
    } else {
      var d = diffWrong(recs[recs.length - 2], recs[recs.length - 1]);
      h += diffGroup('both', d.both, '上次错 · 这次还错') +
        diffGroup('fresh', d.fresh, '上次对 · 这次错') +
        diffGroup('fixed', d.fixed, '上次错 · 这次对');
    }
    h += '<p class="rm-tip" style="padding:6px 2px">客观答对 ' + last.correct + ' / ' + last.answered + '（已答），点击题号可跳转回顾。</p>';
    document.getElementById('rc-body').innerHTML = h;
    document.getElementById('rec-modal').hidden = false;
  }

  /* ---------- 初始化 ---------- */
  function init() {
    document.getElementById('rc-close').addEventListener('click', function () {
      document.getElementById('rec-modal').hidden = true;
    });
    document.getElementById('rc-clear').addEventListener('click', function () {
      if (!window.confirm('清空全部考试记录？')) return;
      var items = collect();
      items.forEach(function (it) { Store.set('records.' + it.pid, []); });
      render();
      toast('已清空考试记录');
    });
    document.getElementById('rc-list').addEventListener('click', function (ev) {
      var b = ev.target.closest('[data-detail]');
      if (b) openDetail(b.getAttribute('data-detail'));
    });
    document.getElementById('rc-body').addEventListener('click', function (ev) {
      var ch = ev.target.closest('.rc-chip');
      if (ch && detailPid) {
        document.getElementById('rec-modal').hidden = true;
        showView('exam');
        Exam.open(detailPid, +ch.getAttribute('data-gq'));
      }
    });
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();

  window.Records = { render: render };
})();
