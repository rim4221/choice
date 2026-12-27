/* 학생·교사 화면이 함께 쓰는 도구 */
function $(q, el) { return (el || document).querySelector(q); }
function $$(q, el) { return Array.prototype.slice.call((el || document).querySelectorAll(q)); }
function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
function when(ms) {
  if (!ms) return '미정';
  var d = new Date(ms), p = function (n) { return ('0' + n).slice(-2); };
  return (d.getMonth() + 1) + '월 ' + d.getDate() + '일(' + '일월화수목금토'[d.getDay()] + ') ' + p(d.getHours()) + ':' + p(d.getMinutes());
}
function phase(ev) { // 준비 전 / 시작 전 / 신청 중 / 마감 / 발표
  if (!ev || !ev.courses || !ev.courses.length) return 'none';
  if (ev.published) return 'result';
  var t = Date.now();
  if (!ev.openAt || !ev.closeAt || t < ev.openAt) return 'before';
  return t < ev.closeAt ? 'open' : 'closed';
}
function termText(c) { return c.t.length === 4 ? '1~4기' : c.t.join('·') + '기만'; }
function toast(msg, bad) {
  var t = $('#toast'); if (!t) { t = document.createElement('div'); t.id = 'toast'; t.setAttribute('role', 'status'); document.body.appendChild(t); }
  t.textContent = msg; t.className = 'on' + (bad ? ' bad' : ''); clearTimeout(t._t); t._t = setTimeout(function () { t.className = ''; }, bad ? 6000 : 3000);
}
// 확인 창. opts: {title, body(html), ok, cancel, danger, onOpen(dlg)} → 확인이면 true
function ask(opts) {
  return new Promise(function (done) {
    var d = document.createElement('dialog');
    d.innerHTML = '<form method="dialog"><h2>' + esc(opts.title) + '</h2><div class="dbody">' + (opts.body || '') + '</div><div class="dbtn">' +
      (opts.cancel === false ? '' : '<button type="button" class="btn ghost" data-no>' + esc(opts.cancel || '취소') + '</button>') +
      '<button type="submit" class="btn' + (opts.danger ? ' danger' : '') + '" data-ok>' + esc(opts.ok || '확인') + '</button></div></form>';
    document.body.appendChild(d);
    var val = false, end = function () { d.remove(); done(val); };
    $('form', d).addEventListener('submit', function (e) {
      e.preventDefault(); val = opts.value ? opts.value(d) : true;
      if (val === null) return; d.close();
    });
    var no = $('[data-no]', d); if (no) no.onclick = function () { val = false; d.close(); };
    d.addEventListener('cancel', function () { val = false; });
    d.addEventListener('close', end);
    d.showModal(); if (opts.onOpen) opts.onOpen(d, function (v) { val = v; d.close(); });
  });
}
// 처리하는 동안 화면을 잠가 중복 클릭과 화면 이동을 막고, 실패하면 이유를 알려 줌
function busy(btn, label, fn) {
  var old = btn.innerHTML; btn.disabled = true; btn.textContent = label; $('#app').inert = true;
  return Promise.resolve().then(fn).catch(function (e) { console.error(e); toast(Store.errorText(e), true); })
    .then(function (v) { btn.disabled = false; btn.innerHTML = old; $('#app').inert = false; return v; });
}
// 앞 순위 수업들을 서로 다른 기수에 몇 개까지 함께 넣을 수 있는지
function fitTerms(list) {
  var slot = {};
  function put(i, seen) {
    return list[i].t.some(function (k) {
      if (seen[k]) return false; seen[k] = 1;
      if (slot[k] === undefined || put(slot[k], seen)) { slot[k] = i; return true; }
      return false;
    });
  }
  return list.reduce(function (n, _, i) { return n + (put(i, {}) ? 1 : 0); }, 0);
}
function rankClass(r) { return r === 0 ? 'r1' : r === 1 ? 'r2' : r === 2 ? 'r3' : r > 2 ? 'r4' : 'r0'; }
