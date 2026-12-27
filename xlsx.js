/* 엑셀(.xlsx) 파일 만들기. 칸 값: 문자열/숫자 또는 {v:값, s:'r1'} (s = 칸 색) */
(function () {
  var STYLE = { '': 0, head: 1, r1: 2, r2: 3, r3: 4, r4: 5, r0: 6, title: 7 };
  var T = (function () { var t = [], n, k, c; for (n = 0; n < 256; n++) { c = n; for (k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; } return t; })();
  function crc(b) { var c = 0xFFFFFFFF; for (var i = 0; i < b.length; i++) c = T[(c ^ b[i]) & 255] ^ (c >>> 8); return (c ^ 0xFFFFFFFF) >>> 0; }
  function zip(files) {
    var enc = new TextEncoder(), parts = [], cen = [], off = 0;
    function le() { var a = []; for (var i = 0; i < arguments.length; i += 2) for (var j = 0; j < arguments[i + 1]; j++) a.push((arguments[i] >>> (8 * j)) & 255); return new Uint8Array(a); }
    files.forEach(function (f) {
      var n = enc.encode(f[0]), d = enc.encode(f[1]), c = crc(d);
      parts.push(le(0x04034b50, 4, 20, 2, 0x800, 2, 0, 2, 0, 2, 0x21, 2, c, 4, d.length, 4, d.length, 4, n.length, 2, 0, 2), n, d);
      cen.push(le(0x02014b50, 4, 20, 2, 20, 2, 0x800, 2, 0, 2, 0, 2, 0x21, 2, c, 4, d.length, 4, d.length, 4, n.length, 2, 0, 2, 0, 2, 0, 2, 0, 2, 0, 4, off, 4), n);
      off += 30 + n.length + d.length;
    });
    var size = cen.reduce(function (s, x) { return s + x.length; }, 0);
    return new Blob(parts.concat(cen, [le(0x06054b50, 4, 0, 2, 0, 2, files.length, 2, files.length, 2, size, 4, off, 4, 0, 2)]), { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
  }
  function x(s) { return String(s).replace(/[\x00-\x08\x0b\x0c\x0e-\x1f]/g, '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;'); }
  function col(i) { var s = ''; i++; while (i) { s = String.fromCharCode(65 + (i - 1) % 26) + s; i = Math.floor((i - 1) / 26); } return s; }
  function sheet(s) {
    var rows = s.rows.map(function (r, i) {
      return '<row r="' + (i + 1) + '">' + r.map(function (c, j) {
        var o = c && typeof c === 'object' ? c : { v: c }, st = ' s="' + (STYLE[o.s || ''] || 0) + '"', at = col(j) + (i + 1);
        if (o.v === '' || o.v == null) return o.s ? '<c r="' + at + '"' + st + '/>' : '';
        return typeof o.v === 'number' ? '<c r="' + at + '"' + st + '><v>' + o.v + '</v></c>' : '<c r="' + at + '"' + st + ' t="inlineStr"><is><t xml:space="preserve">' + x(o.v) + '</t></is></c>';
      }).join('') + '</row>';
    }).join('');
    var f = s.freeze ? '<sheetViews><sheetView workbookViewId="0"><pane ySplit="' + s.freeze + '" topLeftCell="A' + (s.freeze + 1) + '" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews>' : '';
    return '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">' + f + '<cols>' +
      s.widths.map(function (w, i) { return '<col min="' + (i + 1) + '" max="' + (i + 1) + '" width="' + w + '" customWidth="1"/>'; }).join('') + '</cols><sheetData>' + rows + '</sheetData></worksheet>';
  }
  var fill = function (c) { return '<fill><patternFill patternType="solid"><fgColor rgb="FF' + c + '"/><bgColor indexed="64"/></patternFill></fill>'; };
  var CSS = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><fonts count="4"><font><sz val="11"/><name val="맑은 고딕"/></font><font><b/><sz val="11"/><name val="맑은 고딕"/></font><font><b/><sz val="11"/><color rgb="FFFFFFFF"/><name val="맑은 고딕"/></font><font><b/><sz val="14"/><name val="맑은 고딕"/></font></fonts>' +
    '<fills count="8"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill>' + fill('DDE8E2') + fill('D62F2F') + fill('F79A2E') + fill('FFE04A') + fill('FFFFFF') + fill('E3E6E5') + '</fills>' +
    '<borders count="2"><border><left/><right/><top/><bottom/><diagonal/></border><border>' + ['left', 'right', 'top', 'bottom'].map(function (b) { return '<' + b + ' style="thin"><color rgb="FFB5BFBA"/></' + b + '>'; }).join('') + '<diagonal/></border></borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="8">' +
    [[0, 0, 0], [1, 2, 1], [2, 3, 1], [1, 4, 1], [1, 5, 1], [0, 6, 1], [0, 7, 1], [3, 0, 0]].map(function (a) { return '<xf numFmtId="0" fontId="' + a[0] + '" fillId="' + a[1] + '" borderId="' + a[2] + '" xfId="0" applyFont="1" applyFill="1" applyBorder="1"/>'; }).join('') + '</cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>';
  // sheets: [{name, widths:[], rows:[[]], freeze}]
  window.makeXlsx = function (sheets) {
    var used = {}, names = sheets.map(function (s) {
      var n = s.name.replace(/[\\\/\?\*\[\]:']/g, ' ').trim().slice(0, 28) || '시트', b = n, i = 2;
      while (used[n.toLowerCase()]) n = b.slice(0, 25) + ' ' + i++; used[n.toLowerCase()] = 1; return n;
    });
    var R = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships', P = 'http://schemas.openxmlformats.org/package/2006/', H = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>', M = 'application/vnd.openxmlformats-officedocument.spreadsheetml.';
    return zip([
      ['[Content_Types].xml', H + '<Types xmlns="' + P + 'content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="' + M + 'sheet.main+xml"/><Override PartName="/xl/styles.xml" ContentType="' + M + 'styles+xml"/>' + names.map(function (_, i) { return '<Override PartName="/xl/worksheets/sheet' + (i + 1) + '.xml" ContentType="' + M + 'worksheet+xml"/>'; }).join('') + '</Types>'],
      ['_rels/.rels', H + '<Relationships xmlns="' + P + 'relationships"><Relationship Id="rId1" Type="' + R + '/officeDocument" Target="xl/workbook.xml"/></Relationships>'],
      ['xl/workbook.xml', H + '<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="' + R + '"><sheets>' + names.map(function (n, i) { return '<sheet name="' + x(n) + '" sheetId="' + (i + 1) + '" r:id="rId' + (i + 1) + '"/>'; }).join('') + '</sheets></workbook>'],
      ['xl/_rels/workbook.xml.rels', H + '<Relationships xmlns="' + P + 'relationships">' + names.map(function (_, i) { return '<Relationship Id="rId' + (i + 1) + '" Type="' + R + '/worksheet" Target="worksheets/sheet' + (i + 1) + '.xml"/>'; }).join('') + '<Relationship Id="rIdS" Type="' + R + '/styles" Target="styles.xml"/></Relationships>'],
      ['xl/styles.xml', CSS]
    ].concat(sheets.map(function (s, i) { return ['xl/worksheets/sheet' + (i + 1) + '.xml', sheet(s)]; })));
  };
  window.saveXlsx = function (name, sheets) {
    var a = document.createElement('a'); a.href = URL.createObjectURL(makeXlsx(sheets)); a.download = name + '.xlsx';
    document.body.appendChild(a); a.click(); a.remove(); setTimeout(function () { URL.revokeObjectURL(a.href); }, 5000);
  };
})();
