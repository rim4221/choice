/* 배정 계산기: 모든 순위와 1~4기를 한꺼번에 계산합니다. (교사 화면에서만 사용) */
(function (root) {
  // 순위별 점수: 1·2순위를 가장 우선, 그다음 3순위, 4~8순위 순. 희망 외 수업은 0점.
  var SCORE = [60, 54, 34, 24, 20, 16, 11, 9];

  function rng(seed) { // 추첨 번호가 같으면 같은 결과
    var a = seed >>> 0;
    return function () {
      a = (a + 0x6D2B79F5) | 0;
      var t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  // input: {students:[{key,r:[수업id…]}], courses:[{id,t:[1..4]}], terms, slack, seed}
  function build(p) {
    var N = p.students.length, K = p.terms, C = p.courses, rand = rng(p.seed || 1);
    var obj = [], vars = [], bySeat = {}, byPair = {}, byRoom = {};
    p.students.forEach(function (s, i) {
      C.forEach(function (c, j) {
        var rk = (s.r || []).indexOf(c.id), base = rk < 0 ? 0 : (SCORE[rk] || 5);
        var luck = rand() * 0.9; // 같은 순위끼리의 추첨
        c.t.forEach(function (k) {
          var v = 'x' + i + '_' + j + '_' + k;
          vars.push(v);
          obj.push((base + luck + rand() * 0.02).toFixed(4) + ' ' + v);
          (bySeat[i + '_' + k] = bySeat[i + '_' + k] || []).push(v);
          (byPair[i + '_' + j] = byPair[i + '_' + j] || []).push(v);
          (byRoom[j + '_' + k] = byRoom[j + '_' + k] || []).push(v);
        });
      });
    });
    var L = ['Maximize', ' obj: ' + wrap(obj), 'Subject To'], n = 0, limits = {};
    for (var q in bySeat) L.push(' s' + (n++) + ': ' + wrap(bySeat[q]) + ' = 1');
    for (q in byPair) if (byPair[q].length > 1) L.push(' p' + (n++) + ': ' + wrap(byPair[q]) + ' <= 1');
    for (var k = 1; k <= K; k++) {
      var open = C.filter(function (c) { return c.t.indexOf(k) >= 0; }).length;
      if (!open) throw new Error(k + '기에 열리는 수업이 없습니다.');
      limits[k] = [Math.max(0, Math.floor(N / open) - (p.slack || 0)), Math.ceil(N / open) + (p.slack || 0)];
    }
    for (q in byRoom) {
      var kk = +q.split('_')[1];
      L.push(' u' + (n++) + ': ' + wrap(byRoom[q]) + ' <= ' + limits[kk][1]);
      L.push(' l' + (n++) + ': ' + wrap(byRoom[q]) + ' >= ' + limits[kk][0]);
    }
    L.push('Binary');
    for (var z = 0; z < vars.length; z += 12) L.push(' ' + vars.slice(z, z + 12).join(' '));
    L.push('End');
    return { lp: L.join('\n'), limits: limits };
  }
  function wrap(a) { var o = []; for (var i = 0; i < a.length; i += 8) o.push(a.slice(i, i + 8).join(' + ')); return o.join('\n + '); }

  function read(p, sol) {
    var out = {};
    if (!sol || !sol.Columns || !/Optimal|Time limit/i.test(sol.Status)) return null;
    p.students.forEach(function (s) { out[s.key] = new Array(p.terms).fill(null); });
    for (var v in sol.Columns) if (sol.Columns[v].Primal > 0.5) {
      var m = v.slice(1).split('_');
      out[p.students[+m[0]].key][+m[2] - 1] = p.courses[+m[1]].id;
    }
    return out;
  }

  // 결과를 처음부터 다시 검사: 빈칸, 중복, 열리지 않는 기수, 인원
  function check(p, res, limits) {
    var bad = [], cnt = {}, C = {};
    p.courses.forEach(function (c) { C[c.id] = c; });
    p.students.forEach(function (s) {
      var a = res[s.key] || [], seen = {};
      for (var k = 1; k <= p.terms; k++) {
        var id = a[k - 1];
        if (!id) { bad.push({ key: s.key, k: k, why: 'empty' }); continue; }
        if (!C[id] || C[id].t.indexOf(k) < 0) bad.push({ key: s.key, k: k, why: 'closed' });
        if (seen[id]) bad.push({ key: s.key, k: k, why: 'dup' });
        seen[id] = 1; cnt[id + '_' + k] = (cnt[id + '_' + k] || 0) + 1;
      }
    });
    if (limits) p.courses.forEach(function (c) {
      c.t.forEach(function (k) { var n = cnt[c.id + '_' + k] || 0; if (n < limits[k][0] || n > limits[k][1]) bad.push({ course: c.id, k: k, why: 'count', n: n }); });
    });
    return { bad: bad, count: cnt };
  }
  root.ASSIGN = { build: build, read: read, check: check, SCORE: SCORE,
    options: { time_limit: 25, mip_rel_gap: 0.0005 } };
})(typeof self !== 'undefined' ? self : globalThis);
