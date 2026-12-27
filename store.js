/* 저장소: firebase-config.js가 채워져 있으면 파이어베이스, 비어 있으면 이 기기(체험 모드) */
(function () {
  var EV = 'topic', VER = '11.10.0', cfg = window.FIREBASE_CONFIG || {};
  var live = !!cfg.apiKey, ready = null, db, auth;

  var S = window.Store = { live: live };
  S.keyOf = function (b, n, code) { return b + '-' + n + '-' + code; };
  S.newCode = function () {
    var a = new Uint32Array(1);
    do { crypto.getRandomValues(a); } while (a[0] >= 4294800000);
    return String(100000 + a[0] % 900000);
  };
  S.blank = function () {
    return {
      title: '1학년 주제선택 수업 신청', notice: '희망 순위를 최대한 반영해 4개 수업을 배정합니다. 선착순이 아니니 기간 안에만 제출하면 됩니다. 수업별 인원을 맞춰야 해서 1~2개는 희망하지 않은 수업에 배정될 수 있고, 몇 기에 듣는지는 고를 수 없습니다.',
      ranks: 8, openAt: 0, closeAt: 0, published: false, courses: [], ids: [],
      terms: [{ d: '화', p: '3~5월' }, { d: '목', p: '3~5월' }, { d: '화', p: '5~7월' }, { d: '목', p: '5~7월' }]
    };
  };

  S.errorText = function (e) {
    var c = (e && e.code) || '';
    if (/invalid-credential|wrong-password|user-not-found|invalid-email|invalid-login/.test(c)) return '이메일이나 비밀번호가 맞지 않습니다.';
    if (/too-many-requests/.test(c)) return '로그인 시도가 너무 많았습니다. 몇 분 뒤에 다시 해 보세요.';
    if (/permission-denied/.test(c)) return '권한이 없어 처리되지 않았습니다. 신청 기간이 지났거나, 보안 규칙에 선생님 이메일이 빠졌을 수 있습니다.';
    if (/resource-exhausted/.test(c)) return '오늘의 무료 사용량을 모두 썼습니다. 내일 다시 이용할 수 있습니다.';
    if (/unavailable|network|timeout/.test(c)) return '인터넷 연결이 확인되지 않아 처리하지 못했습니다. 연결을 확인하고 다시 해 보세요.';
    return (e && e.message) || '처리하지 못했습니다. 다시 해 보세요.';
  };
  function limit(p) {
    return Promise.race([p, new Promise(function (_, no) { setTimeout(function () { no({ code: 'timeout' }); }, 20000); })]);
  }

  /* ───────── 체험 모드 ───────── */
  if (!live) {
    var K = 'signup-demo-v1', mem = null;
    var load = function () {
      try { return JSON.parse(localStorage.getItem(K)) || mem || {}; } catch (e) { return mem || {}; }
    };
    var save = function (d) { mem = d; try { localStorage.setItem(K, JSON.stringify(d)); } catch (e) { } };
    var get = function () { var d = load(); d.students = d.students || {}; d.prefs = d.prefs || {}; d.results = d.results || {}; return d; };
    var ok = function (v) { return Promise.resolve(v === undefined ? null : v); };
    S.init = function () { return ok(); };
    S.getEvent = function () { return ok(get().event); };
    S.login = function (b, n, code) { return ok(get().students[S.keyOf(b, n, code)]); };
    S.getPref = function (k) { return ok(get().prefs[k]); };
    S.savePref = function (k, r) {
      var d = get(), t = Date.now(), e = d.event || {};
      if (!(t >= e.openAt && t < e.closeAt)) return Promise.reject({ code: 'permission-denied' });
      d.prefs[k] = { r: r, at: t }; save(d); return ok();
    };
    S.getResult = function (k) { var d = get(); return ok(d.event && d.event.published ? d.results[k] : null); };
    S.onAuth = function (cb) { cb({ email: '체험 모드' }); };
    S.signIn = S.signOut = function () { return ok(); };
    S.saveEvent = function (ev) { var d = get(); d.event = ev; save(d); return ok(); };
    S.listStudents = function () { var d = get().students; return ok(Object.keys(d).map(function (k) { return Object.assign({ key: k }, d[k]); })); };
    S.putStudents = function (a) { var d = get(); a.forEach(function (s) { d.students[s.key] = { b: s.b, n: s.n, name: s.name, code: s.code }; }); save(d); return ok(); };
    S.removeStudents = function (keys) { var d = get(); keys.forEach(function (k) { delete d.students[k]; delete d.prefs[k]; delete d.results[k]; }); save(d); return ok(); };
    S.listPrefs = function () { return ok(get().prefs); };
    S.putPrefs = function (m) { var d = get(); for (var k in m) d.prefs[k] = { r: m[k], at: Date.now() }; save(d); return ok(); };
    S.clearPrefs = function () { var d = get(); d.prefs = {}; save(d); return ok(); };
    S.getPrivate = function (n) { return ok((get().priv || {})[n]); };
    S.savePrivate = function (n, v) { var d = get(); d.priv = d.priv || {}; d.priv[n] = v; save(d); return ok(); };
    S.putResults = function (m) { var d = get(); for (var k in m) { if (m[k]) d.results[k] = { a: m[k] }; else delete d.results[k]; } save(d); return ok(); };
    S.reset = function () { save({}); return ok(); };
    return;
  }

  /* ───────── 파이어베이스 ───────── */
  function script(name) {
    return new Promise(function (yes, no) {
      var s = document.createElement('script');
      s.src = 'https://www.gstatic.com/firebasejs/' + VER + '/' + name + '-compat.js';
      s.onload = yes; s.onerror = function () { no({ code: 'network' }); };
      document.head.appendChild(s);
    });
  }
  S.init = function (needAuth) {
    if (!ready) ready = script('firebase-app')
      .then(function () { return Promise.all([script('firebase-firestore'), needAuth ? script('firebase-auth') : null]); })
      .then(function () {
        firebase.initializeApp(cfg); db = firebase.firestore();
        if (needAuth) auth = firebase.auth();
      }).catch(function (e) { ready = null; throw e; });
    return ready;
  };
  var ev = function () { return db.collection('events').doc(EV); };
  var one = function (ref) { return limit(ref.get({ source: 'server' })).then(function (s) { return s.exists ? s.data() : null; }); };
  // 400개씩 나누어 한꺼번에 쓰기
  function bulk(ops) {
    var i = 0;
    return (function next() {
      if (i >= ops.length) return Promise.resolve();
      var b = db.batch(); ops.slice(i, i + 400).forEach(function (f) { f(b); }); i += 400;
      return limit(b.commit()).then(next);
    })();
  }
  var ms = function (t) { return t && t.toMillis ? t.toMillis() : t; };
  S.getEvent = function () { return one(ev()); };
  S.login = function (b, n, code) { return one(db.collection('students').doc(S.keyOf(b, n, code))); };
  S.getPref = function (k) { return one(ev().collection('prefs').doc(k)).then(function (d) { return d && { r: d.r, at: ms(d.at) }; }); };
  S.savePref = function (k, r) { return limit(ev().collection('prefs').doc(k).set({ r: r, at: firebase.firestore.FieldValue.serverTimestamp() })); };
  S.getResult = function (k) { return one(ev().collection('results').doc(k)); };
  S.onAuth = function (cb) { auth.onAuthStateChanged(cb); };
  S.signIn = function (m, p) { return auth.signInWithEmailAndPassword(m, p); };
  S.signOut = function () { return auth.signOut(); };
  S.saveEvent = function (e) { return limit(ev().set(e)); };
  S.listStudents = function () { return limit(db.collection('students').get({ source: 'server' })).then(function (q) { return q.docs.map(function (d) { return Object.assign({ key: d.id }, d.data()); }); }); };
  S.putStudents = function (a) { return bulk(a.map(function (s) { return function (b) { b.set(db.collection('students').doc(s.key), { b: s.b, n: s.n, name: s.name, code: s.code }); }; })); };
  S.removeStudents = function (keys) {
    var ops = [];
    keys.forEach(function (k) {
      ops.push(function (b) { b.delete(db.collection('students').doc(k)); });
      ops.push(function (b) { b.delete(ev().collection('prefs').doc(k)); });
      ops.push(function (b) { b.delete(ev().collection('results').doc(k)); });
    });
    return bulk(ops);
  };
  S.listPrefs = function () { return limit(ev().collection('prefs').get({ source: 'server' })).then(function (q) { var o = {}; q.docs.forEach(function (d) { var v = d.data(); o[d.id] = { r: v.r, at: ms(v.at) }; }); return o; }); };
  S.putPrefs = function (m) { return bulk(Object.keys(m).map(function (k) { return function (b) { b.set(ev().collection('prefs').doc(k), { r: m[k], at: firebase.firestore.FieldValue.serverTimestamp() }); }; })); };
  S.clearPrefs = function () { return S.listPrefs().then(function (m) { return bulk(Object.keys(m).map(function (k) { return function (b) { b.delete(ev().collection('prefs').doc(k)); }; })); }); };
  S.getPrivate = function (n) { return one(ev().collection('private').doc(n)).then(function (d) { return d ? JSON.parse(d.json) : null; }); };
  S.savePrivate = function (n, v) { return limit(ev().collection('private').doc(n).set({ json: JSON.stringify(v) })); };
  S.putResults = function (m) { return bulk(Object.keys(m).map(function (k) { return function (b) { var r = ev().collection('results').doc(k); if (m[k]) b.set(r, { a: m[k] }); else b.delete(r); }; })); };

  // 보안 점검: 로그인하지 않은 사람 입장에서 막혀야 할 것이 실제로 막히는지 확인
  S.audit = function (sample) {
    var app = firebase.initializeApp(cfg, 'audit' + Date.now()), g = app.firestore(), e = g.collection('events').doc(EV);
    var denied = function (label, p) {
      return limit(p).then(function () { return { label: label, ok: false }; }, function (x) { return { label: label, ok: x.code === 'permission-denied', err: x.code }; });
    };
    var now = firebase.firestore.FieldValue.serverTimestamp();
    var jobs = [
      denied('다른 사람이 학생 명단과 비밀번호를 볼 수 없음', g.collection('students').limit(1).get({ source: 'server' })),
      denied('다른 사람이 전체 희망 순위를 볼 수 없음', e.collection('prefs').limit(1).get({ source: 'server' })),
      denied('발표 전 배정 결과를 볼 수 없음', e.collection('private').doc('assign').get({ source: 'server' })),
      denied('다른 사람이 학생을 추가할 수 없음', g.collection('students').doc('audit-test').set({ b: 0 })),
      denied('명단에 없는 사람이 신청할 수 없음', e.collection('prefs').doc('audit-test').set({ r: sample, at: now })),
      denied('다른 사람이 배정 결과를 바꿀 수 없음', e.collection('results').doc('audit-test').set({ a: [] }))
    ];
    return Promise.all(jobs).then(function (r) { app.delete(); return r; });
  };
})();
