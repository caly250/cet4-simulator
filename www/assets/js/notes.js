/* 笔记模块：长按滑动选中句子/段落 → 添加备注；首页查看/修改/追加（带时间） */
(function () {
  'use strict';

  var pop = null, modal = null;
  var editingId = null;   // null=新增
  var selTimer = null;

  function list() { return Store.get('notes', []); }
  function saveList(a) { Store.set('notes', a); }
  function byId(id) { return list().find(function (n) { return n.id === id; }); }

  function fmt(ts) {
    var d = new Date(ts);
    var p = function (x) { return (x < 10 ? '0' : '') + x; };
    return d.getFullYear() + '-' + p(d.getMonth() + 1) + '-' + p(d.getDate()) + ' ' + p(d.getHours()) + ':' + p(d.getMinutes());
  }

  /* ---------- 选区气泡 ---------- */
  function onHide() { if (pop) pop.hidden = true; }
  function onSelChange() {
    clearTimeout(selTimer);
    selTimer = setTimeout(function () {
      if (!pop) pop = document.getElementById('note-pop');
      if (window.ExamMode.active || Dict.enabled()) { onHide(); return; }
      var sel = window.getSelection && window.getSelection();
      if (!sel || sel.isCollapsed || !sel.anchorNode) { onHide(); return; }
      var bodyEl = document.getElementById('ex-body');
      if (!bodyEl || !bodyEl.contains(sel.anchorNode)) { onHide(); return; }
      var text = sel.toString().replace(/\s+/g, ' ').trim();
      if (text.length < 2) { onHide(); return; }
      var rect;
      try { rect = sel.getRangeAt(0).getBoundingClientRect(); } catch (e) { onHide(); return; }
      if (!rect || (!rect.width && !rect.height)) { onHide(); return; }
      pop.hidden = false;
      var px = Math.max(10, Math.min(rect.left + rect.width / 2 - 50, window.innerWidth - 120));
      var py = rect.top - 46;
      if (py < 60) py = rect.bottom + 10;
      pop.style.left = px + 'px';
      pop.style.top = py + 'px';
    }, 260);
  }

  /* ---------- 编辑弹窗 ---------- */
  function openModal(note, ctx) {
    editingId = note ? note.id : null;
    document.getElementById('nm-title').textContent = note ? '编辑笔记' : '添加笔记';
    document.getElementById('nm-quote').textContent = note ? note.quote : ctx.quote;
    document.getElementById('nm-text').value = note ? note.text : '';
    var del = document.getElementById('nm-del');
    if (del) del.hidden = !note;
    var app = document.getElementById('nm-append');
    if (app) app.hidden = !note;
    var meta = document.getElementById('nm-meta');
    if (note) {
      meta.textContent = '创建于 ' + fmt(note.t) + (note.up && note.up !== note.t ? ' · 最近修改 ' + fmt(note.up) : '');
    } else {
      meta.textContent = '';
    }
    modal.hidden = false;
    setTimeout(function () { document.getElementById('nm-text').focus(); }, 80);
  }
  function closeModal() {
    modal.hidden = true;
    editingId = null;
    try { window.getSelection().removeAllRanges(); } catch (e) { }
    if (window.showView && !document.getElementById('view-notes').hidden) Notes.render();
  }
  function saveFromModal() {
    var txt = document.getElementById('nm-text').value.trim();
    if (!txt) { toast('笔记内容为空'); return; }
    var a = list();
    if (editingId) {
      var n = null;
      for (var i = 0; i < a.length; i++) if (a[i].id === editingId) n = a[i];
      if (!n) return;
      n.log = (n.log || []).concat([{ text: n.text, t: n.up || n.t }]).slice(-5);
      n.text = txt;
      n.up = Date.now();
    } else {
      var ctx = Exam.getContext() || {};
      a.unshift({
        id: 'n' + Date.now(), pid: ctx.pid || '', tab: ctx.tab || '',
        quote: document.getElementById('nm-quote').textContent.slice(0, 300),
        text: txt, t: Date.now(), up: Date.now(), log: []
      });
    }
    saveList(a);
    var wasEdit = !!editingId;
    closeModal();
    toast(wasEdit ? '笔记已更新' : '笔记已保存');
  }

  /* ---------- 笔记列表页 ---------- */
  function render() {
    var box = document.getElementById('nt-list');
    box.innerHTML = '';
    var a = list();
    if (!a.length) {
      box.innerHTML = '<div class="empty-tip"><span class="big">记</span>在真题里长按滑动选中句子或段落<br>即可添加备注</div>';
      return;
    }
    a.forEach(function (n) {
      var p = (window.Exam && window.Exam.paperById) ? window.Exam.paperById(n.pid) : null;
      var pt = (p && window.Exam && window.Exam.paperTitle) ? window.Exam.paperTitle(p) : '';
      var card = mkel('div', 'note-card');
      card.innerHTML =
        '<div class="nk-quote">' + esc(n.quote) + '</div>' +
        '<div class="nk-text">' + esc(n.text) + '</div>' +
        '<div class="nk-meta"><span>' + fmt(n.t) + (n.up !== n.t ? ' · 修改于 ' + fmt(n.up) : '') + '</span><span class="sp"></span></div>';
      var src = mkel('button', 'mini-btn nk-src', p && pt ? pt : '来源缺失');
      if (p) src.addEventListener('click', function (ev) {
        ev.stopPropagation();
        Exam.open(n.pid, 0);
        if (n.tab && n.tab !== 'writing') {
          setTimeout(function () {
            var t = document.querySelector('.sec-tab[data-tab="' + n.tab + '"]');
            if (t) t.click();
          }, 100);
        }
      });
      card.querySelector('.nk-meta').appendChild(src);
      var edit = mkel('button', 'mini-btn', '编辑 / 追加');
      edit.addEventListener('click', function (ev) {
        ev.stopPropagation();
        openModal(n);
      });
      card.querySelector('.nk-meta').appendChild(edit);
      card.addEventListener('click', function () { openModal(n); });
      box.appendChild(card);
    });
  }

  /* ---------- 初始化 ---------- */
  function init() {
    pop = document.getElementById('note-pop');
    modal = document.getElementById('note-modal');
    document.addEventListener('selectionchange', onSelChange);
    document.addEventListener('click', function (ev) {
      if (!pop.hidden && !pop.contains(ev.target)) onHide();
    }, true);
    document.getElementById('note-pop-btn').addEventListener('click', function () {
      var sel = window.getSelection();
      var quote = sel ? sel.toString().replace(/\s+/g, ' ').trim().slice(0, 300) : '';
      onHide();
      if (!quote) return;
      openModal(null, { quote: quote });
    });
    document.getElementById('nm-close').addEventListener('click', closeModal);
    document.getElementById('nm-del').addEventListener('click', function () {
      if (!editingId) return;
      if (!window.confirm('删除这条笔记？')) return;
      saveList(list().filter(function (n) { return n.id !== editingId; }));
      closeModal();
      toast('笔记已删除');
    });
    document.getElementById('nm-save').addEventListener('click', function () { saveFromModal(false); });
    document.getElementById('nm-append') && null; // 占位：追加通过在文末输入实现
    document.getElementById('nt-clear').addEventListener('click', function () {
      if (!list().length) { toast('暂无笔记'); return; }
      if (window.confirm('清空全部笔记？')) { saveList([]); render(); toast('已清空'); }
    });
  }

  window.Notes = {
    init: init, render: render,
    hidePop: onHide,
    counts: function () { return list().length; }
  };
})();
