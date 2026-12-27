/* 학생 신청 화면 */
(function () {
  var app = $('#app'), ev, me, pick = [], saved = null;
  var course = function (id) { return ev.courses.find(function (c) { return c.id === id; }); };

  Store.init().then(Store.getEvent).then(function (e) { ev = e; if (ev) document.title = ev.title; login(); })
    .catch(function (e) { app.innerHTML = '<div class="gate"><h1>연결하지 못했습니다</h1><p>' + esc(Store.errorText(e)) + '</p><button class="btn" onclick="location.reload()">다시 연결하기</button></div>'; });

  var STATE = {
    none: function () { return '아직 신청을 준비하고 있습니다.'; },
    before: function () { return ev.openAt ? when(ev.openAt) + '에 신청을 시작합니다.' : '신청 시작 시각이 아직 정해지지 않았습니다.'; },
    open: function () { return when(ev.closeAt) + '까지 신청할 수 있습니다.'; },
    closed: function () { return '신청이 끝났습니다. 배정 결과를 준비하고 있습니다.'; },
    result: function () { return '배정 결과가 나왔습니다. 로그인해서 확인하세요.'; }
  };

  function login() {
    me = null; pick = []; saved = null; window.onbeforeunload = null;
    var nums = function (n) { var o = '<option value="">선택</option>'; for (var i = 1; i <= n; i++) o += '<option>' + i + '</option>'; return o; };
    app.innerHTML = '<div class="gate"><h1>' + esc(ev ? ev.title : '수업 신청') + '</h1><p class="state">' + esc(STATE[phase(ev)]()) + '</p>' +
      '<form id="f" autocomplete="off"><div class="pair"><label>반<select name="b" required>' + nums(12) + '</select></label>' +
      '<label>번호<select name="n" required>' + nums(40) + '</select></label></div>' +
      '<label>비밀번호 6자리<input name="c" class="code" inputmode="numeric" pattern="[0-9]{6}" maxlength="6" required title="숫자 6자리" autocomplete="off"></label>' +
      '<p class="err" id="err" role="alert"></p><button class="btn big">들어가기</button></form>' +
      (Store.live ? '' : '<p class="demo">체험 모드입니다. 교사 화면(admin.html)에서 가상 학생을 넣으면 그 비밀번호로 들어올 수 있습니다.</p>') + '</div>';
    $('#f').onsubmit = function (e) {
      e.preventDefault(); var f = e.target, b = +f.b.value, n = +f.n.value, c = f.c.value.trim(); $('#err').textContent = '';
      busy($('button', f), '확인하는 중…', function () {
        return Store.getEvent().then(function (x) { ev = x; return Store.login(b, n, c); }).then(function (s) {
          if (!s) { $('#err').textContent = '반, 번호, 비밀번호가 맞는지 다시 확인하세요. 계속 안 되면 선생님께 말씀드리세요.'; return; }
          me = { key: Store.keyOf(b, n, c), b: s.b, n: s.n, name: s.name };
          return open();
        });
      });
    };
  }

  function open() {
    if (phase(ev) === 'none') { return shell('<p class="state">' + STATE.none() + '</p>'); }
    return Store.getPref(me.key).then(function (p) {
      saved = p; pick = p ? p.r.filter(course) : [];
      if (ev.published) return Store.getResult(me.key).then(result);
      render();
    });
  }

  function shell(html) {
    app.innerHTML = '<header class="top"><b>' + me.b + '반 ' + me.n + '번 ' + esc(me.name) + '</b><button class="btn ghost small" id="out">나가기</button></header>' + html;
    $('#out').onclick = function () {
      if (!dirty()) return login();
      ask({ title: '제출하지 않고 나갈까요?', body: '<p>고른 순위가 아직 제출되지 않았습니다.</p>', ok: '나가기', cancel: '계속 고르기', danger: true }).then(function (y) { if (y) login(); });
    };
  }
  function dirty() { return me && phase(ev) === 'open' && pick.join() !== (saved ? saved.r.join() : ''); }

  function render() {
    var can = phase(ev) === 'open', R = ev.ranks;
    var y = window.scrollY;
    var list = ev.courses.map(function (c) {
      var r = pick.indexOf(c.id);
      return '<li><button class="course' + (r >= 0 ? ' on' : '') + '" data-id="' + c.id + '" ' + (can ? '' : 'disabled') + ' aria-pressed="' + (r >= 0) + '">' +
        '<span class="no">' + (r >= 0 ? r + 1 : '') + '</span><span class="cbody"><b>' + esc(c.name) + '</b>' +
        '<small>' + esc([c.teacher && c.teacher + ' 선생님', c.place].filter(Boolean).join(', ')) + '</small>' +
        (c.desc ? '<span class="desc">' + esc(c.desc) + '</span>' : '') + '</span><span class="term' + (c.t.length < 4 ? ' part' : '') + '">' + termText(c) + '</span></button></li>';
    }).join('');
    var slots = '';
    for (var i = 0; i < R; i++) {
      var c = pick[i] && course(pick[i]);
      slots += '<li class="' + (c ? 'full' : 'empty') + '"><span class="no">' + (i + 1) + '</span>' + (c ? '<span class="sname">' + esc(c.name) + '</span>' +
        (can ? '<span class="move"><button data-up="' + i + '" aria-label="' + esc(c.name) + ' 순위 올리기"' + (i ? '' : ' disabled') + '>▲</button><button data-dn="' + i + '" aria-label="' + esc(c.name) + ' 순위 내리기"' + (i < pick.length - 1 ? '' : ' disabled') + '>▼</button><button data-x="' + i + '" aria-label="' + esc(c.name) + ' 빼기">✕</button></span>' : '')
        : '<span class="sname">' + (i === pick.length && can ? '수업을 누르면 여기에 들어갑니다' : '') + '</span>') + '</li>';
    }
    var first = pick.slice(0, 4).map(course), fit = fitTerms(first), warn = '';
    if (first.length > fit) warn = '<p class="warn">1~4순위 가운데 ' + fit + '개까지만 함께 들을 수 있습니다. ‘1·3기만’, ‘2·4기만’ 열리는 수업은 각각 2개까지 들을 수 있으니 순서를 바꾸는 것이 유리합니다.</p>';
    var note = saved ? (dirty() ? '<p class="warn">바꾼 내용이 아직 제출되지 않았습니다.</p>' : '<p class="done">' + when(saved.at) + '에 제출했습니다.' + (can ? ' 마감 전까지 고칠 수 있습니다.' : '') + '</p>') : '';
    shell('<section class="intro"><h1>' + esc(ev.title) + '</h1><p class="state">' + esc(STATE[phase(ev)]()) + '</p><p class="notice">' + esc(ev.notice) + '</p></section>' +
      '<div class="cols"><section><h2>수업 ' + ev.courses.length + '개</h2>' + (can ? '<p class="hint">듣고 싶은 순서대로 누르세요. 다시 누르면 빠집니다.</p>' : '') + '<ul class="courses">' + list + '</ul></section>' +
      '<section class="wish" id="wish"><h2>내 희망 순위</h2><ol>' + slots + '</ol>' + warn + note +
      (can ? '<button class="btn big" id="go"' + (pick.length === R && (dirty() || !saved) ? '' : ' disabled') + '>' + (pick.length < R ? (R - pick.length) + '개 더 골라야 제출할 수 있습니다' : saved && !dirty() ? '제출 완료' : saved ? '고친 순위 제출하기' : '제출하기') + '</button>' : '') + '</section></div>' +
      (can && (dirty() || !saved) ? '<a class="jump" href="#wish">' + pick.length + ' / ' + R + ' 골랐습니다. <b>순위 확인하고 제출하기</b></a>' : ''));
    window.scrollTo(0, y);
    window.onbeforeunload = dirty() ? function (e) { e.preventDefault(); return ''; } : null;
    if (!can) return;
    $$('.course').forEach(function (b) {
      b.onclick = function () {
        var i = pick.indexOf(b.dataset.id);
        if (i >= 0) pick.splice(i, 1); else if (pick.length < R) pick.push(b.dataset.id); else return toast(R + '개를 모두 골랐습니다. 바꾸려면 하나를 먼저 빼세요.', true);
        render(); var again = $('.course[data-id="' + b.dataset.id + '"]'); if (again) again.focus({ preventScroll: true });
      };
    });
    var swap = function (a, b) { var t = pick[a]; pick[a] = pick[b]; pick[b] = t; render(); };
    $$('[data-up]').forEach(function (b) { b.onclick = function () { swap(+b.dataset.up, +b.dataset.up - 1); }; });
    $$('[data-dn]').forEach(function (b) { b.onclick = function () { swap(+b.dataset.dn, +b.dataset.dn + 1); }; });
    $$('[data-x]').forEach(function (b) { b.onclick = function () { pick.splice(+b.dataset.x, 1); render(); }; });
    $('#go').onclick = submit;
  }

  function submit() {
    ask({ title: '이 순위로 제출할까요?', ok: '제출하기', cancel: '다시 고르기',
      body: '<ol class="confirm">' + pick.map(function (id) { return '<li>' + esc(course(id).name) + '</li>'; }).join('') + '</ol>' })
      .then(function (y) {
        if (!y) return;
        busy($('#go'), '제출하는 중…', function () {
          var r = pick.slice();
          return Store.savePref(me.key, r).then(function () { saved = { r: r, at: Date.now() }; toast('제출했습니다.'); setTimeout(render, 0); });
        });
      });
  }

  function result(res) {
    if (!res) return shell('<p class="state">배정 결과가 아직 등록되지 않았습니다. 선생님께 말씀드리세요.</p>');
    var r = saved ? saved.r : [];
    shell('<section class="intro"><h1>내 배정 결과</h1><p class="state">' + esc(ev.title) + '</p></section><div class="table4">' + res.a.map(function (id, k) {
      var c = course(id), i = r.indexOf(id), t = ev.terms[k];
      return '<div class="slot ' + rankClass(saved ? i : -1) + '"><span class="when"><b>' + (k + 1) + '기</b> ' + esc(t.p) + ' ' + esc(t.d) + '요일</span><strong>' + esc(c ? c.name : '미정') + '</strong>' +
        '<small>' + esc(c ? [c.teacher && c.teacher + ' 선생님', c.place].filter(Boolean).join(', ') : '') + '</small>' + (i >= 0 ? '<span class="tag">' + (i + 1) + '순위</span>' : '') + '</div>';
    }).join('') + '</div>');
  }
})();
