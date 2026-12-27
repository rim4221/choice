/* 교사 관리 화면 */
(function () {
  var app = $('#app'), ev, students = null, prefs = null, asg = null, pub = null;
  var tab = 'setup', view = { mode: 'class', ban: 0, course: '', q: '' }, rosterBan = 0;
  var TABS = [['setup', '수업과 기간'], ['roster', '학생 명단'], ['prefs', '신청 현황'], ['assign', '배정과 발표'], ['result', '결과 조회']];
  var course = function (id) { return ev.courses.find(function (c) { return c.id === id; }); };
  var cname = function (id) { var c = id && course(id); return c ? c.name : id ? '(없어진 수업)' : '미배정'; };
  var byNo = function (a, b) { return a.b - b.b || a.n - b.n; };
  var bans = function () { return students.map(function (s) { return s.b; }).filter(function (b, i, a) { return a.indexOf(b) === i; }).sort(function (a, b) { return a - b; }); };
  var rankOf = function (key, id) { var p = prefs[key]; return p ? p.r.indexOf(id) : -1; };
  var pct = function (a, b) { return b ? Math.round(a / b * 1000) / 10 + '%' : '-'; };

  Store.init(true).then(function () { Store.onAuth(function (u) { u ? start(u) : login(); }); })
    .catch(function (e) { app.innerHTML = '<div class="gate"><h1>연결하지 못했습니다</h1><p>' + esc(Store.errorText(e)) + '</p></div>'; });

  function login() {
    app.innerHTML = '<div class="gate"><h1>수업 신청 관리</h1><p class="state">선생님 계정으로 로그인하세요.</p><form id="f"><label>이메일<input name="m" type="email" required autocomplete="username"></label><label>비밀번호<input name="p" type="password" required autocomplete="current-password"></label><p class="err" id="err" role="alert"></p><button class="btn big">로그인</button></form></div>';
    $('#f').onsubmit = function (e) { e.preventDefault(); busy($('button', e.target), '확인하는 중…', function () { return Store.signIn(e.target.m.value, e.target.p.value).catch(function (x) { $('#err').textContent = Store.errorText(x); }); }); };
  }

  function start() {
    app.innerHTML = '<p class="wait">불러오는 중입니다…</p>';
    Promise.all([Store.getEvent(), Store.getPrivate('assign'), Store.getPrivate('published')]).then(function (r) {
      ev = r[0] || Store.blank(); asg = r[1]; pub = r[2] || {}; go(ev.courses.length ? tab : 'setup');
    }).catch(function (e) {
      app.innerHTML = '<div class="gate"><h1>자료를 불러오지 못했습니다</h1><p>' + esc(Store.errorText(e)) + '</p><button class="btn" id="bye">로그아웃</button></div>'; $('#bye').onclick = function () { Store.signOut(); };
    });
  }
  function need() { // 명단과 희망은 필요할 때 한 번만 읽음
    return Promise.all([students || Store.listStudents(), prefs || Store.listPrefs()]).then(function (r) { students = r[0].sort(byNo); prefs = r[1]; });
  }
  function reload(btn) { return busy(btn, '불러오는 중…', function () { students = prefs = null; return need().then(function () { go(tab); toast('최신 내용입니다.'); }); }); }

  function go(t) {
    tab = t;
    app.innerHTML = '<header class="abar"><b>' + esc(ev.title) + '</b><span class="ph">' + { none: '준비 중', before: '신청 시작 전', open: '신청 받는 중', closed: '신청 마감', result: '결과 발표됨' }[phase(ev)] + '</span>' +
      (Store.live ? '<button class="btn ghost small" id="bye">로그아웃</button>' : '') + '</header>' +
      (Store.live ? '' : '<div class="demo"><span>체험 모드입니다. 자료는 이 기기에만 저장됩니다.</span><button class="btn small" id="fill">가상 학생 280명 넣어 보기</button><button class="btn ghost small" id="wipe">모두 지우기</button></div>') +
      '<nav class="tabs">' + TABS.map(function (x) { return '<button data-t="' + x[0] + '"' + (x[0] === t ? ' aria-current="page"' : '') + '>' + x[1] + '</button>'; }).join('') + '</nav><section id="pane"><p class="wait">불러오는 중입니다…</p></section>';
    $$('.tabs button').forEach(function (b) { b.onclick = function () { go(b.dataset.t); }; });
    if ($('#bye')) $('#bye').onclick = function () { Store.signOut(); };
    if ($('#fill')) { $('#fill').onclick = demoFill; $('#wipe').onclick = function () { ask({ title: '체험 자료를 모두 지울까요?', ok: '모두 지우기', danger: true }).then(function (y) { if (y) { Store.reset(); students = prefs = null; start(); } }); }; }
    if (t === 'setup') return setup();
    need().then(function () { ({ roster: roster, prefs: wishes, assign: assign, result: results })[t](); }).catch(function (e) { $('#pane').innerHTML = '<p class="warn">' + esc(Store.errorText(e)) + '</p>'; });
  }

  /* ── 수업과 기간 ── */
  function local(ms) { if (!ms) return ''; var d = new Date(ms - new Date(ms).getTimezoneOffset() * 60000); return d.toISOString().slice(0, 16); }
  function setup() {
    var rows = ev.courses.length ? ev.courses.slice() : [{ t: [1, 2, 3, 4] }];
    $('#pane').innerHTML = '<form id="sf"><h2>신청 안내</h2><div class="grid2"><label class="wide">제목<input name="title" required value="' + esc(ev.title) + '"></label><label class="wide">학생 안내문<textarea name="notice" rows="4">' + esc(ev.notice) + '</textarea></label>' +
      '<label>신청 시작<input type="datetime-local" name="openAt" value="' + local(ev.openAt) + '"></label><label>신청 마감<input type="datetime-local" name="closeAt" value="' + local(ev.closeAt) + '"></label>' +
      '<label>희망 순위 개수<select name="ranks">' + [4, 5, 6, 7, 8].map(function (n) { return '<option' + (n === ev.ranks ? ' selected' : '') + '>' + n + '</option>'; }).join('') + '</select></label></div>' +
      '<h2>기수별 시기</h2><div class="terms">' + ev.terms.map(function (t, i) { return '<fieldset><legend>' + (i + 1) + '기</legend><label>기간<input name="p' + i + '" value="' + esc(t.p) + '"></label><label>요일<input name="d' + i + '" value="' + esc(t.d) + '"></label></fieldset>'; }).join('') + '</div>' +
      '<h2>수업</h2><p class="hint">같은 시간에 두 선생님이 번갈아 하는 수업은 각각 한 줄로 넣고, 열리는 기수만 표시하세요.</p><div class="scroll"><table class="edit"><thead><tr><th>수업 이름</th><th>선생님</th><th>장소</th><th>짧은 소개</th><th>1기</th><th>2기</th><th>3기</th><th>4기</th><th></th></tr></thead><tbody id="cr"></tbody></table></div>' +
      '<p><button type="button" class="btn ghost" id="add">수업 추가</button></p><p id="sum" class="sum"></p><div class="bar"><button class="btn">저장</button></div></form>' +
      (Store.live ? '<h2>보안 점검</h2><p class="hint">설치한 뒤 한 번, 보안 규칙을 바꾼 뒤 한 번 눌러 보세요. 학생 명단과 비밀번호가 다른 사람에게 보이지 않는지 확인합니다.</p><p><button class="btn ghost" id="audit">보안 점검하기</button></p><ul id="audits"></ul>' : '');
    var body = $('#cr');
    function add(c) {
      var tr = document.createElement('tr'); tr.dataset.id = c.id || '';
      tr.innerHTML = ['name', 'teacher', 'place', 'desc'].map(function (k) { return '<td><input class="' + k + '" aria-label="' + { name: '수업 이름', teacher: '선생님', place: '장소', desc: '짧은 소개' }[k] + '" value="' + esc(c[k] || '') + '"></td>'; }).join('') +
        [1, 2, 3, 4].map(function (k) { return '<td class="c"><input type="checkbox" value="' + k + '" aria-label="' + k + '기 개설"' + (c.t.indexOf(k) >= 0 ? ' checked' : '') + '></td>'; }).join('') + '<td><button type="button" class="btn ghost small">삭제</button></td>';
      $('button', tr).onclick = function () { tr.remove(); sum(); };
      body.appendChild(tr);
    }
    function read() {
      return $$('tr', body).map(function (tr) {
        var v = function (k) { return $('.' + k, tr).value.trim(); };
        return { id: tr.dataset.id, name: v('name'), teacher: v('teacher'), place: v('place'), desc: v('desc'), t: $$('input:checked', tr).map(function (x) { return +x.value; }) };
      }).filter(function (c) { return c.name || c.teacher || c.desc; });
    }
    function sum() {
      var c = read(), n = [1, 2, 3, 4].map(function (k) { return c.filter(function (x) { return x.t.indexOf(k) >= 0; }).length; });
      $('#sum').innerHTML = '전체 ' + c.length + '개. ' + n.map(function (x, i) { return (i + 1) + '기 <b>' + x + '개</b>'; }).join(', ') + (n.some(function (x) { return x !== n[0]; }) ? '<br><span class="warn-in">기수마다 열리는 수업 수가 다릅니다. 표시가 빠진 곳이 없는지 확인하세요.</span>' : '');
    }
    rows.forEach(add); sum(); body.oninput = sum; body.onchange = sum;
    $('#add').onclick = function () { if ($$('tr', body).length >= 20) return toast('수업은 20개까지 넣을 수 있습니다.', true); add({ t: [1, 2, 3, 4] }); sum(); $('tr:last-child .name', body).focus(); };
    $('#sf').onsubmit = function (e) {
      e.preventDefault(); var f = e.target, c = read(), o = f.openAt.value ? new Date(f.openAt.value).getTime() : 0, x = f.closeAt.value ? new Date(f.closeAt.value).getTime() : 0, bad = '';
      if (c.length < 4) bad = '수업을 4개 이상 넣으세요.';
      c.forEach(function (a, i) {
        if (!a.name) bad = '이름이 비어 있는 수업이 있습니다.'; else if (!a.t.length) bad = '‘' + a.name + '’이 열리는 기수를 표시하세요.';
        if (c.findIndex(function (b) { return b.name === a.name; }) !== i) bad = '‘' + a.name + '’이 두 번 있습니다. 이름을 다르게 적어 주세요.';
      });
      if (!bad && [1, 2, 3, 4].some(function (k) { return !c.some(function (a) { return a.t.indexOf(k) >= 0; }); })) bad = '열리는 수업이 없는 기수가 있습니다.';
      if (!bad && fitTerms(c) < 4) bad = '이 구성으로는 네 기수를 서로 다른 수업으로 채울 수 없습니다.';
      if (o && x && o >= x) bad = '마감이 시작보다 빠릅니다.';
      if (bad) return toast(bad, true);
      var gone = ev.courses.filter(function (a) { return !c.some(function (b) { return b.id === a.id; }); });
      var ranks = Math.min(+f.ranks.value, c.length);
      var ask1 = gone.length ? ask({ title: '수업을 없앨까요?', body: '<p>' + gone.map(function (g) { return '‘' + esc(g.name) + '’'; }).join(', ') + '을 목록에서 없앱니다. 이미 낸 희망 순위에서는 이 수업을 건너뛰고 배정합니다.</p>', ok: '없애고 저장', danger: true }) : Promise.resolve(true);
      ask1.then(function (y) {
        if (!y) return;
        busy($('.bar .btn'), '저장하는 중…', function () {
          var max = ev.courses.concat(c).reduce(function (m, a) { return Math.max(m, +(a.id || 'c0').slice(1)); }, 0);
          c.forEach(function (a) { if (!a.id) a.id = 'c' + (++max); });
          var nx = Object.assign({}, ev, { title: f.title.value.trim(), notice: f.notice.value.trim(), ranks: ranks, openAt: o, closeAt: x, courses: c, ids: c.map(function (a) { return a.id; }), terms: ev.terms.map(function (_, i) { return { p: f['p' + i].value.trim(), d: f['d' + i].value.trim() }; }) });
          return Store.saveEvent(nx).then(function () { ev = nx; go('setup'); toast(ranks < +f.ranks.value ? '저장했습니다. 수업이 ' + ranks + '개라서 희망도 ' + ranks + '순위까지 받습니다.' : '저장했습니다.'); });
        });
      });
    };
    if ($('#audit')) $('#audit').onclick = function () {
      busy($('#audit'), '점검하는 중…', function () { return Store.audit(ev.ids.slice(0, ev.ranks)).then(function (r) { $('#audits').innerHTML = r.map(function (a) { return '<li class="' + (a.ok ? 'done' : 'warn') + '">' + (a.ok ? '안전: ' : a.err ? '확인 못 함(' + esc(a.err) + '): ' : '위험: ') + esc(a.label) + '</li>'; }).join('') + (r.every(function (a) { return a.ok; }) ? '' : '<li class="warn">파이어베이스 콘솔의 규칙에 firestore.rules 내용을 그대로 붙여 넣고 ‘게시’했는지 확인하세요.</li>'); }); });
    };
  }

  /* ── 학생 명단 ── */
  function banPick(cur, id, all) { return '<label class="inline">반 <select id="' + id + '">' + (all ? '<option value="0">전체</option>' : '') + bans().map(function (b) { return '<option value="' + b + '"' + (b === cur ? ' selected' : '') + '>' + b + '반</option>'; }).join('') + '</select></label>'; }
  function cells(line) { return line.trim().split(/\t|,|\s{2,}/).map(function (x) { return x.trim(); }); }
  function parseRoster(text) {
    var ok = [], bad = [];
    text.split(/\r?\n/).forEach(function (l, i) {
      if (!l.trim()) return;
      var m = l.trim().match(/^(\d{1,2})\s*반?[\s,\-]+(\d{1,2})\s*번?[\s,\-]+(.+)$/);
      if (m && +m[1] >= 1 && +m[1] <= 12 && +m[2] >= 1 && +m[2] <= 40) ok.push({ b: +m[1], n: +m[2], name: m[3].replace(/\s+/g, ' ').trim().slice(0, 30) }); else if (!(i === 0 && /반|번호|이름/.test(l) && !/\d/.test(l))) bad.push(i + 1);
    });
    return { ok: ok, bad: bad };
  }
  function addStudents(list) {
    var have = {}, put = [], codes = {}; students.forEach(function (s) { have[s.b + '-' + s.n] = s; codes[s.code] = 1; });
    list.forEach(function (x) {
      var o = have[x.b + '-' + x.n];
      if (o) { if (o.name !== x.name) { o.name = x.name; if (put.indexOf(o) < 0) put.push(o); } return; }
      var c; do { c = Store.newCode(); } while (codes[c]); codes[c] = 1;
      var s = { key: Store.keyOf(x.b, x.n, c), b: x.b, n: x.n, name: x.name, code: c }; have[x.b + '-' + x.n] = s; put.push(s);
    });
    return Store.putStudents(put).then(function () { students = null; return need(); }).then(function () { return put.length; });
  }
  function roster() {
    var list = students.filter(function (s) { return !rosterBan || s.b === rosterBan; });
    $('#pane').innerHTML = '<h2>명단 넣기</h2><p class="hint">엑셀에서 반, 번호, 이름 세 칸을 복사해 붙여 넣으세요. 비밀번호는 자동으로 만들어집니다. 이미 있는 반·번호는 이름만 바뀌고 비밀번호는 그대로입니다.</p>' +
      '<textarea id="paste" rows="5" placeholder="1&#9;1&#9;홍길동&#10;1&#9;2&#9;성춘향"></textarea><p><button class="btn" id="add">명단에 넣기</button></p>' +
      '<h2>학생 ' + students.length + '명</h2>' + (students.length ? '<div class="tools">' + banPick(rosterBan, 'rb', true) + '<button class="btn" id="slip">비밀번호표 인쇄</button><button class="btn ghost" id="xl">엑셀로 저장</button><button class="btn ghost" id="delall">' + (rosterBan ? rosterBan + '반' : '전체') + ' 삭제</button></div>' +
        '<div class="scroll"><table class="list"><thead><tr><th>반</th><th>번호</th><th>이름</th><th>비밀번호</th><th></th></tr></thead><tbody>' + list.map(function (s) { return '<tr><td>' + s.b + '</td><td>' + s.n + '</td><td>' + esc(s.name) + '</td><td class="mono">' + s.code + '</td><td><button class="btn ghost small" data-re="' + s.key + '">새 비밀번호</button> <button class="btn ghost small" data-del="' + s.key + '">삭제</button></td></tr>'; }).join('') + '</tbody></table></div>' : '<p class="empty">아직 학생이 없습니다. 위에 명단을 붙여 넣으세요.</p>');
    $('#add').onclick = function () {
      var p = parseRoster($('#paste').value);
      if (p.bad.length) return toast(p.bad.slice(0, 5).join(', ') + '번째 줄을 읽지 못했습니다. 반, 번호, 이름 순서인지 확인하세요.', true);
      if (!p.ok.length) return toast('붙여 넣은 명단이 없습니다.', true);
      busy($('#add'), '저장하는 중…', function () { return addStudents(p.ok).then(function (n) { go('roster'); toast(n + '명을 저장했습니다.'); }); });
    };
    if (!students.length) return;
    $('#rb').onchange = function (e) { rosterBan = +e.target.value; roster(); };
    $('#slip').onclick = function () { slips(list); };
    $('#xl').onclick = function () { saveXlsx('학생 비밀번호', [{ name: '명단', freeze: 1, widths: [6, 6, 14, 12], rows: [['반', '번호', '이름', '비밀번호'].map(function (v) { return { v: v, s: 'head' }; })].concat(list.map(function (s) { return [s.b, s.n, s.name, s.code]; })) }]); };
    var remove = function (arr, title) {
      ask({ title: title, body: '<p>낸 희망 순위와 배정 결과도 함께 지워지고 되돌릴 수 없습니다.</p>', ok: '삭제', danger: true }).then(function (y) {
        if (!y) return; toast('삭제하는 중…');
        var keys = arr.map(function (s) { return s.key; });
        Store.removeStudents(keys).then(function () {
          keys.forEach(function (k) { if (asg) delete asg.res[k]; delete pub[k]; });
          return Promise.all([asg && Store.savePrivate('assign', asg), Store.savePrivate('published', pub)]);
        }).then(function () { students = prefs = null; rosterBan = 0; go('roster'); toast('삭제했습니다.'); }).catch(function (e) { toast(Store.errorText(e), true); });
      });
    };
    $('#delall').onclick = function () { remove(list, (rosterBan ? rosterBan + '반 ' : '전체 ') + list.length + '명을 삭제할까요?'); };
    $$('[data-del]').forEach(function (b) { b.onclick = function () { var s = students.find(function (x) { return x.key === b.dataset.del; }); remove([s], s.b + '반 ' + s.n + '번 ' + s.name + ' 학생을 삭제할까요?'); }; });
    $$('[data-re]').forEach(function (b) {
      b.onclick = function () {
        var s = students.find(function (x) { return x.key === b.dataset.re; });
        ask({ title: s.name + ' 학생의 비밀번호를 새로 만들까요?', body: '<p>지금 비밀번호로는 더 이상 들어올 수 없습니다. 낸 희망 순위와 배정 결과는 그대로 옮겨집니다.</p>', ok: '새로 만들기' }).then(function (y) {
          if (!y) return;
          busy(b, '바꾸는 중…', function () {
            var c = Store.newCode(), k = Store.keyOf(s.b, s.n, c), old = s.key, one = {}, res = {};
            return Store.putStudents([{ key: k, b: s.b, n: s.n, name: s.name, code: c }]).then(function () {
              if (prefs[old]) { one[k] = prefs[old].r; return Store.putPrefs(one); }
            }).then(function () {
              if (asg && asg.res[old]) { asg.res[k] = asg.res[old]; delete asg.res[old]; }
              if (pub[old]) { pub[k] = pub[old]; delete pub[old]; res[k] = pub[k]; return Store.putResults(res); }
            }).then(function () { return Promise.all([asg && Store.savePrivate('assign', asg), Store.savePrivate('published', pub)]); })
              .then(function () { return Store.removeStudents([old]); })
              .then(function () { students = prefs = null; go('roster'); toast('새 비밀번호는 ' + c + '입니다.'); });
          });
        });
      };
    });
  }
  function slips(list) {
    var url = location.href.replace(/admin\.html.*$/, ''), html = '';
    list.map(function (s) { return s.b; }).filter(function (b, i, a) { return a.indexOf(b) === i; }).forEach(function (b) {
      html += '<section class="page"><h1>' + b + '반 신청 비밀번호</h1><div class="slips">' + list.filter(function (s) { return s.b === b; }).map(function (s) {
        return '<div class="slip"><b>' + s.b + '반 ' + s.n + '번 ' + esc(s.name) + '</b><span class="pw">' + s.code + '</span><small>' + (Store.live ? esc(url) : '접속 주소') + '</small></div>';
      }).join('') + '</div></section>';
    });
    printOut(html);
  }
  function printOut(html) { $('#print').innerHTML = html; window.print(); }

  /* ── 신청 현황 ── */
  function wishes() {
    var done = students.filter(function (s) { return prefs[s.key]; }), ban = view.ban && bans().indexOf(view.ban) >= 0 ? view.ban : bans()[0], R = ev.ranks;
    if (!students.length) { $('#pane').innerHTML = '<p class="empty">학생 명단을 먼저 넣으세요.</p>'; return; }
    var dem = ev.courses.map(function (c) { var a = new Array(R).fill(0); done.forEach(function (s) { var i = rankOf(s.key, c.id); if (i >= 0 && i < R) a[i]++; }); return { c: c, a: a }; });
    var list = students.filter(function (s) { return s.b === ban; }), top = Math.max.apply(null, [1].concat(dem.map(function (d) { return d.a[0]; })));
    $('#pane').innerHTML = '<div class="tools"><h2>' + students.length + '명 가운데 ' + done.length + '명 제출</h2><button class="btn ghost" id="re">새로고침</button><button class="btn ghost" id="xl">엑셀로 저장</button></div>' +
      '<table class="list"><thead><tr><th>반</th><th>제출</th><th>아직 내지 않은 번호</th></tr></thead><tbody>' + bans().map(function (b) {
        var a = students.filter(function (s) { return s.b === b; }), no = a.filter(function (s) { return !prefs[s.key]; });
        return '<tr><td>' + b + '반</td><td>' + (a.length - no.length) + ' / ' + a.length + '</td><td>' + (no.length ? no.map(function (s) { return s.n; }).join(', ') : '모두 제출') + '</td></tr>';
      }).join('') + '</tbody></table>' +
      '<h2>수업별 희망 인원</h2><div class="scroll"><table class="list num"><thead><tr><th>수업</th><th>개설</th>' + new Array(R).fill(0).map(function (_, i) { return '<th>' + (i + 1) + '순위</th>'; }).join('') + '<th>합계</th></tr></thead><tbody>' + dem.map(function (d) {
        return '<tr><td>' + esc(d.c.name) + '</td><td>' + termText(d.c) + '</td>' + d.a.map(function (x, i) { return '<td' + (i === 0 ? ' class="heat" style="--w:' + Math.round(x / top * 100) + '%"' : '') + '>' + x + '</td>'; }).join('') + '<td><b>' + d.a.reduce(function (p, q) { return p + q; }, 0) + '</b></td></tr>';
      }).join('') + '</tbody></table></div>' +
      '<div class="tools"><h2>학생별 희망</h2>' + banPick(ban, 'wb') + '</div><p class="hint">학생이 직접 내기 어려우면 줄을 눌러 대신 입력할 수 있습니다.</p><div class="scroll"><table class="list tap"><thead><tr><th>번호</th><th>이름</th>' + new Array(R).fill(0).map(function (_, i) { return '<th>' + (i + 1) + '순위</th>'; }).join('') + '</tr></thead><tbody>' + list.map(function (s) {
        var p = prefs[s.key]; return '<tr tabindex="0" data-k="' + s.key + '"><td>' + s.n + '</td><td>' + esc(s.name) + '</td>' + (p ? new Array(R).fill(0).map(function (_, i) { return '<td>' + (p.r[i] ? esc(cname(p.r[i])) : '') + '</td>'; }).join('') : '<td colspan="' + R + '" class="none">아직 내지 않음</td>') + '</tr>';
      }).join('') + '</tbody></table></div>' +
      '<details><summary>구글설문으로 받은 희망 넣기</summary><p class="hint">설문 결과 시트에서 반, 번호, 1순위부터 ' + R + '순위까지의 칸을 복사해 붙여 넣으세요. 수업 이름은 여기 등록한 이름과 같아야 합니다.</p><textarea id="gp" rows="5"></textarea><p><button class="btn" id="gadd">희망 넣기</button></p></details>' +
      '<details><summary>희망 순위 모두 지우기</summary><p class="hint">새 학기에 처음부터 다시 받을 때 씁니다. 학생 명단은 남습니다.</p><p><button class="btn danger" id="clr">모두 지우기</button></p></details>';
    $('#re').onclick = function () { reload($('#re')); };
    $('#wb').onchange = function (e) { view.ban = +e.target.value; wishes(); };
    $('#xl').onclick = function () {
      var H = function (v) { return { v: v, s: 'head' }; };
      saveXlsx('희망 순위', [{ name: '학생별', freeze: 1, widths: [6, 6, 12].concat(new Array(R).fill(20)), rows: [['반', '번호', '이름'].concat(new Array(R).fill(0).map(function (_, i) { return (i + 1) + '순위'; })).map(H)].concat(students.map(function (s) { var p = prefs[s.key]; return [s.b, s.n, s.name].concat(p ? p.r.map(cname) : ['미제출']); })) },
        { name: '수업별', freeze: 1, widths: [24, 10].concat(new Array(R + 1).fill(8)), rows: [['수업', '개설'].concat(new Array(R).fill(0).map(function (_, i) { return (i + 1) + '순위'; }), '합계').map(H)].concat(dem.map(function (d) { return [d.c.name, termText(d.c)].concat(d.a, d.a.reduce(function (p, q) { return p + q; }, 0)); })) }]);
    };
    $$('[data-k]').forEach(function (tr) { tr.onclick = function () { proxy(students.find(function (s) { return s.key === tr.dataset.k; })); }; tr.onkeydown = function (e) { if (e.key === 'Enter') tr.onclick(); }; });
    $('#clr').onclick = function () { ask({ title: '낸 희망 순위를 모두 지울까요?', body: '<p>되돌릴 수 없습니다. 필요하면 먼저 엑셀로 저장하세요.</p>', ok: '모두 지우기', danger: true }).then(function (y) { if (y) busy($('#clr'), '지우는 중…', function () { return Store.clearPrefs().then(function () { prefs = {}; go('prefs'); toast('지웠습니다.'); }); }); }); };
    $('#gadd').onclick = function () {
      var map = {}, bad = [], norm = function (x) { return x.replace(/\s/g, ''); };
      $('#gp').value.split(/\r?\n/).forEach(function (l, i) {
        if (!l.trim()) return; var c = l.split('\t').map(function (x) { return x.trim(); }), b = parseInt(c[0], 10), n = parseInt(c[1], 10);
        if (i === 0 && isNaN(b)) return;
        var s = students.find(function (x) { return x.b === b && x.n === n; }), r = c.slice(2).filter(Boolean).slice(0, R).map(function (x) { var k = ev.courses.find(function (y) { return norm(y.name) === norm(x); }); return k && k.id; });
        if (!s || !r.length || r.some(function (x, j) { return !x || r.indexOf(x) !== j; })) bad.push(i + 1); else map[s.key] = r;
      });
      if (bad.length) return toast(bad.slice(0, 5).join(', ') + '번째 줄을 확인하세요. 명단에 없는 학생이거나, 수업 이름이 다르거나, 같은 수업이 두 번 있습니다.', true);
      if (!Object.keys(map).length) return toast('붙여 넣은 내용이 없습니다.', true);
      busy($('#gadd'), '저장하는 중…', function () { return Store.putPrefs(map).then(function () { prefs = null; go('prefs'); toast(Object.keys(map).length + '명의 희망을 넣었습니다.'); }); });
    };
  }
  function proxy(s) {
    var p = prefs[s.key], R = ev.ranks, r = p ? p.r : [];
    ask({ title: s.b + '반 ' + s.n + '번 ' + s.name, ok: '저장', body: '<div class="grid2">' + new Array(R).fill(0).map(function (_, i) { return '<label>' + (i + 1) + '순위<select>' + '<option value="">선택</option>' + ev.courses.map(function (c) { return '<option value="' + c.id + '"' + (r[i] === c.id ? ' selected' : '') + '>' + esc(c.name) + '</option>'; }).join('') + '</select></label>'; }).join('') + '</div><p class="err" role="alert"></p>',
      value: function (d) {
        var v = $$('select', d).map(function (x) { return x.value; });
        if (v.some(function (x) { return !x; })) { $('.err', d).textContent = R + '개를 모두 고르세요.'; return null; }
        if (v.some(function (x, i) { return v.indexOf(x) !== i; })) { $('.err', d).textContent = '같은 수업이 두 번 있습니다.'; return null; }
        return v;
      } }).then(function (v) { if (!v) return; var m = {}; m[s.key] = v; Store.putPrefs(m).then(function () { prefs[s.key] = { r: v, at: Date.now() }; wishes(); toast('저장했습니다.'); }).catch(function (e) { toast(Store.errorText(e), true); }); });
  }

  /* ── 배정과 발표 ── */
  function solve(input) {
    var b = ASSIGN.build(input);
    return new Promise(function (yes, no) {
      if (window.HIGHS_PACK) return yes(); var s = document.createElement('script'); s.src = 'lib/highs-pack.js'; s.onload = yes; s.onerror = function () { no(new Error('배정 계산 파일(lib/highs-pack.js)을 찾지 못했습니다. lib 폴더도 함께 올렸는지 확인하세요.')); }; document.head.appendChild(s);
    }).then(function () {
      var code = HIGHS_PACK.js + ';onmessage=async function(e){try{var u=Uint8Array.from(atob(e.data.wasm),function(c){return c.charCodeAt(0)});' +
        'var w=await new Response(new Blob([u]).stream().pipeThrough(new DecompressionStream("gzip"))).arrayBuffer();var h=await Module({instantiateWasm:function(i,ok){WebAssembly.instantiate(w,i).then(function(r){ok(r.instance)},function(x){postMessage({err:String(x)})})}});postMessage({sol:h.solve(e.data.lp,e.data.opt)})}catch(x){postMessage({err:String(x&&x.message||x)})}};';
      return new Promise(function (yes, no) {
        var w = new Worker(URL.createObjectURL(new Blob([code], { type: 'text/javascript' }))), t = setTimeout(function () { w.terminate(); no(new Error('계산이 너무 오래 걸려 멈췄습니다. 추첨 번호를 바꿔 다시 해 보세요.')); }, 90000);
        w.onmessage = function (e) { clearTimeout(t); w.terminate(); e.data.err ? no(new Error('배정 계산에 실패했습니다. 다른 브라우저(크롬)에서 다시 해 보세요. (' + e.data.err + ')')) : yes(e.data.sol); };
        w.onerror = function (e) { clearTimeout(t); w.terminate(); no(new Error('배정 계산에 실패했습니다. (' + e.message + ')')); };
        w.postMessage({ wasm: HIGHS_PACK.wasm, lp: b.lp, opt: ASSIGN.options });
      });
    }).then(function (sol) {
      var res = ASSIGN.read(input, sol);
      if (!res) throw new Error('이 조건으로는 모두를 배정할 수 없습니다. 인원 차이를 늘리거나 수업이 열리는 기수를 확인하세요.');
      if (ASSIGN.check(input, res, b.limits).bad.length) throw new Error('배정 결과 검사에서 문제가 발견되어 저장하지 않았습니다. 추첨 번호를 바꿔 다시 해 보세요.');
      return res;
    });
  }
  function wishOf(s) { var p = prefs[s.key]; return p ? p.r.filter(course) : []; }
  function stat() {
    var o = { n: 0, both: 0, all: 0, rk: new Array(9).fill(0), out: 0, less: 0, empty: 0, dup: 0 };
    students.forEach(function (s) {
      var a = asg.res[s.key] || [null, null, null, null], f = a.filter(Boolean);
      if (f.length < 4) o.empty++; if (f.some(function (x, i) { return f.indexOf(x) !== i; })) o.dup++;
      if (!prefs[s.key]) return; o.n++;
      var r = a.map(function (id) { return rankOf(s.key, id); }), hit = r.filter(function (x) { return x >= 0; }).length;
      r.forEach(function (x) { if (x >= 0) o.rk[x]++; else o.out++; });
      if (r.indexOf(0) >= 0 && r.indexOf(1) >= 0) o.both++; if (hit === 4) o.all++; if (hit <= 2) o.less++;
    });
    return o;
  }
  function counts() { var c = {}; students.forEach(function (s) { (asg.res[s.key] || []).forEach(function (id, k) { if (id) c[id + '_' + (k + 1)] = (c[id + '_' + (k + 1)] || 0) + 1; }); }); return c; }
  function changed() { // 발표한 내용과 달라진 학생
    var m = {}; if (!asg) return m;
    students.forEach(function (s) { var a = asg.res[s.key]; if ((a || []).join() !== (pub[s.key] || []).join()) m[s.key] = a && a.every(Boolean) ? a : null; });
    return m;
  }
  function countTable() {
    var c = counts();
    return '<div class="scroll"><table class="list num"><thead><tr><th>수업</th><th>1기</th><th>2기</th><th>3기</th><th>4기</th></tr></thead><tbody>' + ev.courses.map(function (x) { return '<tr><td>' + esc(x.name) + '</td>' + [1, 2, 3, 4].map(function (k) { return '<td>' + (x.t.indexOf(k) >= 0 ? (c[x.id + '_' + k] || 0) + '명' : '') + '</td>'; }).join('') + '</tr>'; }).join('') + '</tbody></table></div>';
  }
  function assign() {
    if (!students.length || ev.courses.length < 4) { $('#pane').innerHTML = '<p class="empty">수업과 학생 명단을 먼저 넣으세요.</p>'; return; }
    var done = students.filter(function (s) { return prefs[s.key]; }).length, st = asg && stat(), diff = Object.keys(changed()).length;
    var per = [1, 2, 3, 4].map(function (k) { var n = ev.courses.filter(function (c) { return c.t.indexOf(k) >= 0; }).length, a = Math.floor(students.length / n), b = Math.ceil(students.length / n); return a === b ? a + '명' : a + '~' + b + '명'; });
    $('#pane').innerHTML = '<div class="tools"><h2>배정하기</h2><button class="btn ghost" id="re">새로고침</button></div><p>제출 ' + done + '명, 미제출 ' + (students.length - done) + '명. 미제출 학생은 남는 자리에 겹치지 않게 배정합니다.' + (phase(ev) === 'open' ? ' <span class="warn-in">아직 신청을 받는 중입니다.</span>' : '') + '</p>' +
      '<div class="tools"><label class="inline">수업별 인원 <select id="slack"><option value="0">고르게 (' + (per.every(function (p) { return p === per[0]; }) ? per[0] : '기수마다 다름') + ')</option><option value="1">1명까지 더 차이 허용</option><option value="2">2명까지 더 차이 허용</option></select></label>' +
      '<label class="inline">추첨 번호 <input id="seed" type="number" min="1" max="999999" value="' + (asg ? asg.seed : 1 + Math.floor(Math.random() * 9999)) + '"></label><button class="btn" id="run">' + (asg ? '다시 배정하기' : '배정하기') + '</button></div><p class="hint">같은 순위끼리는 추첨 번호로 가립니다. 신청 내용과 추첨 번호가 같으면 언제 해도 결과가 같습니다.</p>' +
      (asg ? '<h2>배정 결과</h2><p>' + when(asg.at) + ' 배정, 추첨 번호 ' + asg.seed + (asg.edits ? ', 직접 고친 횟수 ' + asg.edits + '번' : '') + '</p>' +
        (st.empty || st.dup ? '<p class="warn">' + (st.empty ? '배정되지 않은 칸이 있는 학생이 ' + st.empty + '명 있습니다. ' : '') + (st.dup ? '같은 수업이 두 번 들어간 학생이 ' + st.dup + '명 있습니다. ' : '') + '결과 조회에서 고치세요.</p>' : '') +
        '<ul class="facts"><li><b>' + pct(st.rk[0], st.n) + '</b>1순위 반영</li><li><b>' + pct(st.both, st.n) + '</b>1·2순위 모두 반영</li><li><b>' + pct(st.rk[2], st.n) + '</b>3순위 반영</li><li><b>' + pct(st.all, st.n) + '</b>4개 모두 희망 수업</li><li><b>' + st.less + '명</b>희망 수업 2개 이하</li></ul>' +
        '<h3>수업별 인원</h3>' + countTable() +
        '<h2>발표</h2><p>' + (ev.published ? (diff ? '학생들은 이전에 발표한 결과를 보고 있습니다. 바뀐 학생이 ' + diff + '명 있습니다.' : '학생들이 지금 결과를 볼 수 있습니다.') : '학생들은 아직 결과를 볼 수 없습니다.') + '</p><p>' +
        (!ev.published || diff ? '<button class="btn" id="pub">' + (ev.published ? '바뀐 내용 발표하기' : '학생에게 발표하기') + '</button> ' : '') + (ev.published ? '<button class="btn ghost" id="hide">발표 취소</button>' : '') + '</p>' : '');
    $('#re').onclick = function () { reload($('#re')); };
    $('#run').onclick = function () {
      var seed = Math.max(1, Math.floor(+$('#seed').value || 1)), slack = +$('#slack').value;
      (asg ? ask({ title: '다시 배정할까요?', body: '<p>지금 결과' + (asg.edits ? '와 직접 고친 내용' : '') + '이 새 결과로 바뀝니다.</p>', ok: '다시 배정하기', danger: true }) : Promise.resolve(true)).then(function (y) {
        if (!y) return;
        busy($('#run'), '계산하는 중… (최대 1분)', function () {
          students = prefs = null; // 마지막 순간의 제출까지 반영
          return need().then(function () { return solve({ terms: 4, slack: slack, seed: seed, courses: ev.courses.map(function (c) { return { id: c.id, t: c.t }; }), students: students.map(function (s) { return { key: s.key, r: wishOf(s) }; }) }); })
            .then(function (res) { var a = { res: res, seed: seed, slack: slack, at: Date.now(), edits: 0 }; return Store.savePrivate('assign', a).then(function () { asg = a; go('assign'); toast('배정했습니다.'); }); });
        });
      });
    };
    if ($('#pub')) $('#pub').onclick = function () {
      ask({ title: '학생에게 발표할까요?', body: '<p>학생들이 로그인하면 자기 배정 결과를 볼 수 있습니다.</p>' + (st.empty || st.dup ? '<p class="warn">아직 고칠 곳이 있는 학생이 있습니다.</p>' : ''), ok: '발표하기' }).then(function (y) {
        if (!y) return;
        busy($('#pub'), '발표하는 중…', function () {
          var m = changed(), next = {}; students.forEach(function (s) { var a = asg.res[s.key]; if (a && a.every(Boolean)) next[s.key] = a; });
          var nx = Object.assign({}, ev, { published: true });
          return Store.putResults(m).then(function () { return Store.savePrivate('published', next); }).then(function () { pub = next; return Store.saveEvent(nx); }).then(function () { ev = nx; go('assign'); toast('발표했습니다.'); });
        });
      });
    };
    if ($('#hide')) $('#hide').onclick = function () { busy($('#hide'), '취소하는 중…', function () { var nx = Object.assign({}, ev, { published: false }); return Store.saveEvent(nx).then(function () { ev = nx; go('assign'); toast('발표를 취소했습니다.'); }); }); };
  }

  /* ── 결과 조회 ── */
  function mark(s, id) { if (!id) return 'r0'; return prefs[s.key] ? rankClass(rankOf(s.key, id)) : 'rx'; }
  function rankText(s, id) { var i = rankOf(s.key, id); return !id ? '' : !prefs[s.key] ? '' : i >= 0 ? (i + 1) : '외'; }
  function termHead(k) { var t = ev.terms[k]; return '<th>' + (k + 1) + '기<small>' + esc(t.p + ' ' + t.d) + '</small></th>'; }
  function classTable(list, tap) {
    return '<table class="res"><thead><tr><th>반</th><th>번호</th><th>이름</th>' + [0, 1, 2, 3].map(termHead).join('') + '</tr></thead><tbody>' + list.map(function (s) {
      var a = asg.res[s.key] || [null, null, null, null];
      return '<tr><td>' + s.b + '</td><td>' + s.n + '</td><td>' + esc(s.name) + '</td>' + a.map(function (id, k) { var in_ = '<span>' + esc(cname(id)) + '</span><i>' + rankText(s, id) + '</i>'; return '<td class="cell ' + mark(s, id) + '">' + (tap ? '<button data-k="' + s.key + '" data-t="' + k + '">' + in_ + '</button>' : '<div>' + in_ + '</div>') + '</td>'; }).join('') + '</tr>';
    }).join('') + '</tbody></table>';
  }
  function members(id, k) { return students.filter(function (s) { return (asg.res[s.key] || [])[k] === id; }); }
  function courseBlock(c) {
    var cols = [0, 1, 2, 3].filter(function (k) { return c.t.indexOf(k + 1) >= 0; });
    return '<h3>' + esc(c.name) + (c.teacher ? ' <small>' + esc(c.teacher) + ' 선생님' + (c.place ? ', ' + esc(c.place) : '') + '</small>' : '') + '</h3><div class="ccols">' + cols.map(function (k) {
      var m = members(c.id, k), t = ev.terms[k];
      return '<div class="ccol"><h4>' + (k + 1) + '기 <small>' + esc(t.p + ' ' + t.d) + '</small> <span>' + m.length + '명</span></h4><ol>' + m.map(function (s) { return '<li class="' + mark(s, c.id) + '"><span>' + s.b + '반 ' + s.n + '번</span> ' + esc(s.name) + '<i>' + rankText(s, c.id) + '</i></li>'; }).join('') + '</ol></div>';
    }).join('') + '</div>';
  }
  var LEGEND = '<p class="legend"><span class="r1">1순위</span><span class="r2">2순위</span><span class="r3">3순위</span><span class="r4">4순위부터</span><span class="r0">희망 외</span><span class="rx">미제출</span></p>';
  function results() {
    if (!asg) { $('#pane').innerHTML = '<p class="empty">아직 배정하지 않았습니다. ‘배정과 발표’에서 배정하세요.</p>'; return; }
    var cls = view.mode === 'class', cs = ev.courses.filter(function (c) { return !view.course || c.id === view.course; });
    var list = students.filter(function (s) { return (!view.ban || s.b === view.ban) && (!view.q || s.name.indexOf(view.q) >= 0); });
    $('#pane').innerHTML = '<div class="tools"><div class="seg"><button data-m="class"' + (cls ? ' aria-pressed="true"' : '') + '>반별로 보기</button><button data-m="course"' + (cls ? '' : ' aria-pressed="true"') + '>수업별로 보기</button></div>' +
      (cls ? banPick(view.ban, 'vb', true) + '<label class="inline">이름 <input id="vq" type="search" value="' + esc(view.q) + '" size="8"></label>' : '<label class="inline">수업 <select id="vc"><option value="">전체</option>' + ev.courses.map(function (c) { return '<option value="' + c.id + '"' + (c.id === view.course ? ' selected' : '') + '>' + esc(c.name) + '</option>'; }).join('') + '</select></label>') +
      '<button class="btn ghost" id="pr">인쇄</button><button class="btn ghost" id="xl">엑셀로 저장</button></div>' + LEGEND +
      (cls ? '<p class="hint">수업 칸을 누르면 다른 수업으로 옮기거나 다른 학생과 맞바꿀 수 있습니다.</p><div class="scroll" id="tb">' + classTable(list, true) + '</div>' : cs.map(courseBlock).join(''));
    $$('.seg button').forEach(function (b) { b.onclick = function () { view.mode = b.dataset.m; results(); }; });
    if ($('#vb')) $('#vb').onchange = function (e) { view.ban = +e.target.value; results(); };
    if ($('#vc')) $('#vc').onchange = function (e) { view.course = e.target.value; results(); };
    if ($('#vq')) $('#vq').onchange = function (e) { view.q = e.target.value.trim(); results(); };
    $('#pr').onclick = function () {
      printOut(cls ? bans().filter(function (b) { return list.some(function (s) { return s.b === b; }); }).map(function (b) { return '<section class="page"><h1>' + esc(ev.title) + ' 배정 결과: ' + b + '반</h1>' + LEGEND + classTable(list.filter(function (s) { return s.b === b; })) + '</section>'; }).join('') : cs.map(function (c) { return '<section class="page">' + courseBlock(c) + '</section>'; }).join(''));
    };
    $('#xl').onclick = excel;
    $$('.cell button').forEach(function (b) { b.onclick = function () { edit(students.find(function (s) { return s.key === b.dataset.k; }), +b.dataset.t); }; });
  }
  function excel() {
    var H = function (v) { return { v: v, s: 'head' }; }, S = function (s, id) { var m = mark(s, id); return m === 'rx' ? 'r4' : m; };
    var T = ev.terms.map(function (t, k) { return (k + 1) + '기 (' + t.p + ' ' + t.d + ')'; });
    var sheets = [{ name: '반별 결과', freeze: 1, widths: [6, 6, 12, 26, 26, 26, 26, 10, 10, 10, 10], rows: [['반', '번호', '이름'].concat(T, ['1기 순위', '2기 순위', '3기 순위', '4기 순위']).map(H)].concat(students.map(function (s) {
      var a = asg.res[s.key] || [null, null, null, null]; return [s.b, s.n, s.name].concat(a.map(function (id) { return { v: cname(id), s: S(s, id) }; }), a.map(function (id) { return !prefs[s.key] ? '미제출' : rankText(s, id) === '외' ? '희망 외' : rankText(s, id); }));
    })) }];
    ev.courses.forEach(function (c) {
      var cols = [0, 1, 2, 3].filter(function (k) { return c.t.indexOf(k + 1) >= 0; }), m = cols.map(function (k) { return members(c.id, k); }), rows = [[{ v: c.name + (c.teacher ? ' (' + c.teacher + ')' : ''), s: 'title' }], [], [], []], w = [];
      cols.forEach(function (k, i) { rows[1].push(T[k] + ' ' + m[i].length + '명', '', '', ''); rows[2].push(H('반'), H('번호'), H('이름'), ''); w.push(6, 6, 14, 3); });
      rows.length = 3;
      for (var i = 0; i < Math.max.apply(null, m.map(function (x) { return x.length; })); i++) { var r = []; m.forEach(function (x) { var s = x[i]; if (s) r.push(s.b, s.n, { v: s.name, s: S(s, c.id) }, ''); else r.push('', '', '', ''); }); rows.push(r); }
      sheets.push({ name: c.name, freeze: 3, widths: w, rows: rows });
    });
    saveXlsx('주제선택 배정 결과', sheets);
  }
  function edit(s, k) {
    var a = (asg.res[s.key] || [null, null, null, null]).slice(), cur = a[k], cnt = counts();
    var opts = ev.courses.filter(function (c) { return c.t.indexOf(k + 1) >= 0 && c.id !== cur; }).map(function (c) {
      var other = a.indexOf(c.id), r = rankOf(s.key, c.id);
      return '<option value="' + c.id + '"' + (other >= 0 ? ' disabled' : '') + '>' + esc(c.name) + ' (' + (r >= 0 ? (r + 1) + '순위, ' : '') + '지금 ' + (cnt[c.id + '_' + (k + 1)] || 0) + '명' + (other >= 0 ? ', ' + (other + 1) + '기에 이미 들음' : '') + ')</option>';
    }).join('');
    ask({ title: s.b + '반 ' + s.n + '번 ' + s.name + ', ' + (k + 1) + '기', ok: '바꾸기', body: '<p>지금 수업: <b>' + esc(cname(cur)) + '</b></p><label>옮길 수업<select id="to"><option value="">선택</option>' + opts + '</select></label><label>방법<select id="how"><option value="">수업을 먼저 고르세요</option></select></label><p class="err" role="alert"></p>',
      onOpen: function (d) {
        $('#to', d).onchange = function (e) {
          var id = e.target.value; if (!id) return;
          var sw = cur ? members(id, k).filter(function (x) { return asg.res[x.key].indexOf(cur) < 0; }).map(function (x) { return { x: x, now: rankOf(x.key, id), nx: rankOf(x.key, cur) }; }) : [];
          var v = function (r) { return r < 0 ? 99 : r; }; sw.sort(function (p, q) { return (v(p.nx) - v(p.now)) - (v(q.nx) - v(q.now)); });
          var nm = function (r) { return r < 0 ? '희망 외' : (r + 1) + '순위'; };
          $('#how', d).innerHTML = sw.map(function (o) { return '<option value="' + o.x.key + '">맞바꾸기: ' + o.x.b + '반 ' + o.x.n + '번 ' + esc(o.x.name) + ' (' + (prefs[o.x.key] ? nm(o.now) + '에서 ' + nm(o.nx) + '로' : '미제출 학생') + ')</option>'; }).join('') + '<option value="move">이 학생만 옮기기 (수업 인원이 달라짐)</option>';
        };
      },
      value: function (d) { var id = $('#to', d).value; if (!id) { $('.err', d).textContent = '옮길 수업을 고르세요.'; return null; } return { id: id, how: $('#how', d).value }; }
    }).then(function (v) {
      if (!v) return;
      var next = JSON.parse(JSON.stringify(asg)); a[k] = v.id; next.res[s.key] = a; if (v.how !== 'move') next.res[v.how][k] = cur; next.edits = (next.edits || 0) + 1;
      Store.savePrivate('assign', next).then(function () { asg = next; var y = scrollY; results(); scrollTo(0, y); toast(ev.published ? '바꿨습니다. 학생에게 보이려면 ‘배정과 발표’에서 바뀐 내용을 발표하세요.' : '바꿨습니다.'); }).catch(function (e) { toast(Store.errorText(e), true); });
    });
  }

  /* ── 체험용 가상 자료 ── */
  function demoFill() {
    ask({ title: '가상 자료를 넣을까요?', body: '<p>수업 12개, 8개 반 학생 280명, 희망 순위가 만들어집니다. 10명은 일부러 제출하지 않은 것으로 둡니다. 지금 체험 자료는 지워집니다.</p>', ok: '넣기' }).then(function (y) {
      if (!y) return;
      var A = [1, 2, 3, 4], O = [1, 3], E = [2, 4];
      var c = [['보드게임 수학', '가', '1-1', '전략 게임으로 배우는 확률과 추론', A], ['영화로 읽는 세계', '나', '1-2', '영화를 보고 역사와 문화를 이야기합니다', A], ['생활 속 과학 실험', '다', '과학실', '집에서도 할 수 있는 실험을 직접 해 봅니다', A], ['웹툰 그리기', '라', '미술실', '4컷 만화부터 짧은 웹툰까지', A], ['코딩 첫걸음', '마', '컴퓨터실', '블록 코딩으로 게임 만들기', O], ['디지털 드로잉', '바', '컴퓨터실', '태블릿으로 그림 그리기', E], ['영어 팝송', '사', '1-5', '노래로 배우는 영어 표현', O], ['연극 놀이', '아', '강당', '몸으로 표현하고 짧은 극 만들기', E], ['우리 동네 탐구', '자', '1-7', '지도를 들고 동네를 조사합니다', O], ['독서 토론', '차', '도서실', '단편을 읽고 생각을 나눕니다', E], ['손글씨와 캘리그래피', '카', '1-8', '펜과 붓으로 글씨 꾸미기', O], ['생태 텃밭', '타', '텃밭', '씨앗부터 수확까지 기록합니다', E]]
        .map(function (x, i) { return { id: 'c' + (i + 1), name: x[0], teacher: x[1], place: x[2], desc: x[3], t: x[4] }; });
      var t = Date.now(), e = Object.assign(Store.blank(), { courses: c, ids: c.map(function (x) { return x.id; }), openAt: t - 864e5, closeAt: t + 864e5 * 3 });
      var st = [], pf = {}, w = [9, 7, 6, 10, 9, 8, 4, 4, 2, 2.5, 3, 3];
      for (var b = 1; b <= 8; b++) for (var n = 1; n <= 35; n++) { var code = Store.newCode(), k = Store.keyOf(b, n, code); st.push({ key: k, b: b, n: n, name: '학생' + b + ('0' + n).slice(-2), code: code });
        if ((b * 35 + n) % 28 !== 5) pf[k] = c.map(function (x, i) { return [-Math.log(Math.random()) / w[i], x.id]; }).sort(function (p, q) { return p[0] - q[0]; }).slice(0, 8).map(function (p) { return p[1]; }); }
      Store.reset(); Store.saveEvent(e); Store.putStudents(st); Store.putPrefs(pf); students = prefs = null; tab = 'prefs'; start(); toast('가상 자료를 넣었습니다.');
    });
  }
})();
