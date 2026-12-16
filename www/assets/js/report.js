/* 成绩展示页：定格展示 / 生成分享图 / 保存相册 / 分享学习成果 */
(function () {
  'use strict';

  var CARD_W = 640, CARD_H = 800;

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
  function prevTotal(recs, idx) {
    for (var i = idx - 1; i >= 0; i--) if (recs[i] && recs[i].total != null) return recs[i].total;
    return null;
  }

  /* ---------- 成绩展示卡片（DOM） ---------- */
  function showCard(pid, rec, recs) {
    var body = document.getElementById('rp-body');
    var prev = prevTotal(recs, recs.length - 1);
    var diff = (prev != null) ? Math.round((rec.total - prev) * 10) / 10 : null;
    var now = { pid: pid, rec: rec, diff: diff };
    var h =
      '<div class="rp-card" id="rp-card">' +
        '<div class="rp-seal">b.</div>' +
        '<div class="rp-title">四级真题 · 成绩单</div>' +
        '<div class="rp-sub">' + esc(paperTitle(pid)) + ' · ' + fmtDate(rec.t2) + '</div>' +
        '<div class="rp-score"><b id="rp-total">0</b><span>/ 710</span></div>' +
        '<div class="rp-lines">' +
          row('客观题估算', rec.obj != null ? rec.obj : '—', '满分 497') +
          row('写作', rec.w, '满分 106.5') +
          row('翻译', rec.t, '满分 106.5') +
        '</div>' +
        (diff != null
          ? '<div class="rp-diff ' + (diff >= 0 ? 'up' : 'down') + '">较上次' + (diff >= 0 ? ' +' : ' ') + diff + ' 分</div>'
          : '<div class="rp-diff na">首次考试 · 下次再战可见趋势</div>') +
        '<div class="rp-ft">不回家自习室 · 你的努力有迹可循</div>' +
      '</div>' +
      '<div class="md-row">' +
        '<button class="dp-btn red" id="rp-save">保存到相册</button>' +
        '<button class="dp-btn" id="rp-share">分享 TOY</button>' +
      '</div>' +
      '<div class="md-meta" id="rp-meta"></div>';
    body.innerHTML = h;
    document.getElementById('report-modal').hidden = false;
    rollTotal(document.getElementById('rp-total'), rec.total, 900);
    document.getElementById('rp-save').addEventListener('click', function () { saveImage(now); });
    document.getElementById('rp-share').addEventListener('click', function () { shareNote(now); });
  }
  function row(k, v, hint) {
    return '<div class="rp-row"><span>' + k + '</span><b>' + v + '</b><small>' + hint + '</small></div>';
  }
  /* 得分滚动刷新后定格 */
  function rollTotal(el, target, ms) {
    var t0 = null, isDec = String(target).indexOf('.') >= 0;
    function step(ts) {
      if (!t0) t0 = ts;
      var p = Math.min(1, (ts - t0) / ms);
      var eased = 1 - Math.pow(1 - p, 3);
      var v = target * eased;
      el.textContent = isDec ? v.toFixed(1) : String(Math.round(v));
      if (p < 1) requestAnimationFrame(step);
    }
    requestAnimationFrame(step);
  }

  /* ---------- 画布生成分享图 ---------- */
  function drawCard(now) {
    var rec = now.rec, pid = now.pid;
    var c = document.createElement('canvas');
    c.width = CARD_W; c.height = CARD_H;
    var x = c.getContext('2d');
    var kai = '"Kaiti SC","STKaiti","KaiTi","Songti SC","SimSun",serif';
    var sans = '-apple-system,"PingFang SC","Hiragino Sans GB","Microsoft YaHei",sans-serif';
    x.clearRect(0, 0, CARD_W, CARD_H);
    /* 宣纸底 + 墨边框 */
    x.fillStyle = '#fff7f4';
    x.fillRect(0, 0, CARD_W, CARD_H);
    x.strokeStyle = '#1c1a17'; x.lineWidth = 5;
    x.strokeRect(14, 14, CARD_W - 28, CARD_H - 28);
    x.strokeStyle = 'rgba(28,26,23,.25)'; x.lineWidth = 1.5;
    x.strokeRect(26, 26, CARD_W - 52, CARD_H - 52);
    /* 右上印章 */
    x.save();
    x.translate(556, 76); x.rotate(0.1);
    x.strokeStyle = '#fb7299'; x.lineWidth = 3;
    x.strokeRect(-26, -26, 52, 52);
    x.strokeStyle = 'rgba(185,58,50,.5)'; x.lineWidth = 1.2;
    x.strokeRect(-21, -21, 42, 42);
    x.fillStyle = '#fb7299';
    x.font = '800 20px ' + kai;
    x.textAlign = 'center'; x.textBaseline = 'middle';
    x.fillText('b.', 0, 1);
    x.restore();
    /* 标题 */
    x.textAlign = 'center'; x.textBaseline = 'alphabetic';
    x.fillStyle = '#1c1a17';
    x.font = '900 46px ' + kai;
    x.fillText('四级真题 · 成绩单', CARD_W / 2, 98);
    x.font = '600 19px ' + kai;
    x.fillStyle = 'rgba(28,26,23,.6)';
    x.fillText(paperTitle(pid) + '  ·  ' + fmtDate(rec.t2), CARD_W / 2, 138);
    x.strokeStyle = '#1c1a17'; x.lineWidth = 3;
    x.beginPath(); x.moveTo(70, 172); x.lineTo(CARD_W - 70, 172); x.stroke();
    /* 总分 */
    x.fillStyle = '#fb7299';
    x.font = '900 98px ' + kai;
    x.fillText(String(rec.total), CARD_W / 2, 280);
    x.font = '700 17px ' + kai;
    x.fillStyle = 'rgba(28,26,23,.55)';
    x.fillText('总分（满分 710）', CARD_W / 2, 320);
    /* 明细行 */
    var rows = [
      ['客观题估算', rec.obj != null ? String(rec.obj) : '—', '满分 497'],
      ['写作', String(rec.w), '满分 106.5'],
      ['翻译', String(rec.t), '满分 106.5']
    ];
    var ry = 392;
    rows.forEach(function (r) {
      x.fillStyle = 'rgba(28,26,23,.05)';
      x.fillRect(70, ry - 42, CARD_W - 140, 54);
      x.strokeStyle = 'rgba(28,26,23,.18)'; x.lineWidth = 1.5;
      x.strokeRect(70, ry - 42, CARD_W - 140, 54);
      x.textAlign = 'left'; x.textBaseline = 'middle';
      x.font = '700 21px ' + sans;
      x.fillStyle = '#1c1a17';
      x.fillText(r[0], 96, ry);
      x.textAlign = 'right';
      x.font = '900 25px ' + kai;
      x.fillStyle = '#fb7299';
      x.fillText(r[1], CARD_W - 156, ry);
      x.font = '600 13px ' + sans;
      x.fillStyle = 'rgba(28,26,23,.5)';
      x.fillText(r[2], CARD_W - 96, ry);
      ry += 76;
    });
    /* 与上次对比 */
    x.textAlign = 'center';
    x.font = '600 19px ' + kai;
    if (now.diff != null) {
      x.fillStyle = now.diff >= 0 ? '#2f8f5b' : '#fb7299';
      x.fillText((now.diff >= 0 ? '较上次 +' : '较上次 ') + now.diff + ' 分', CARD_W / 2, ry + 20);
    } else {
      x.fillStyle = 'rgba(28,26,23,.5)';
      x.fillText('首次考试 · 下次再战可见趋势', CARD_W / 2, ry + 20);
    }
    /* 底部 */
    x.font = '700 16px ' + kai;
    x.fillStyle = 'rgba(28,26,23,.55)';
    x.fillText('不回家自习室 · 你的努力有迹可循', CARD_W / 2, CARD_H - 72);
    x.font = '600 13px ' + sans;
    x.fillStyle = 'rgba(28,26,23,.35)';
    x.fillText('2022–2026 · 四级真题练习 · 成绩为估算', CARD_W / 2, CARD_H - 46);
    return c;
  }

  function fallbackSave(url) {
    /* 无容器环境降级：展示成绩图浮层供长按/截图保存（支持时使用 Toy 相册能力，不走此分支） */
    var ov = document.getElementById('rp-preview');
    if (!ov) {
      ov = document.createElement('div');
      ov.id = 'rp-preview';
      ov.style.cssText = 'position:fixed;inset:0;z-index:95;background:rgba(28,26,23,.62);display:flex;flex-direction:column;align-items:center;justify-content:center;gap:14px;padding:20px;';
      ov.innerHTML = '<img style="max-width:82vw;max-height:72vh;border:3px solid #1c1a17;background:#fff7f4;box-shadow:6px 6px 0 rgba(0,0,0,.3);" alt="成绩图"/>' +
        '<div style="color:#fdfbf4;font-size:13px;letter-spacing:1px;">成绩图已生成 · 长按或截图保存</div>' +
        '<button id="rp-pv-close" style="padding:8px 22px;border:2px solid #fff7f4;background:none;color:#fff7f4;font-size:14px;">关闭</button>';
      document.body.appendChild(ov);
      ov.addEventListener('click', function (ev) {
        if (ev.target.closest('#rp-pv-close') || ev.target === ov) ov.hidden = true;
      });
    }
    ov.querySelector('img').src = url;
    ov.hidden = false;
    toast('成绩图已生成 · 长按或截图保存');
  }

  async function saveImage(now) {
    var url = drawCard(now).toDataURL('image/png');
    try {
      if (window.toy && await toy.isSupport('saveImageToAlbum')) { await toy.saveImageToAlbum({base64Data:url}); toast('成绩图已保存'); return; }
    } catch (e) { toast('可下载或长按保存成绩图'); }
    var a = document.createElement('a'); a.href=url; a.download='不回家自习室-成绩单.png'; a.click(); fallbackSave(url);
  }
  async function shareNote(now) {
    try {
      if(window.toy && await toy.isSupport('share')) { await toy.share({path:'index.html'}); return; }
      if(navigator.share) { await navigator.share({title:'不回家自习室 · 一起刷四级真题',url:location.href}); return; }
      if(navigator.clipboard) { await navigator.clipboard.writeText(location.href); toast('工具链接已复制'); return; }
    } catch(e) { if(e.name==='AbortError') return; }
    fallbackSave(drawCard(now).toDataURL('image/png'));
  }

  /* ---------- 初始化 ---------- */
  function init() {
    document.getElementById('rp-close').addEventListener('click', function () {
      document.getElementById('report-modal').hidden = true;
    });
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();

  window.Report = { showCard: showCard };
})();
