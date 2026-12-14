/**
 * KINKY BOOTS 공유 허브 — 구글 시트 연결 코드
 *
 * 시트에서 [확장 프로그램 → Apps Script]를 열고 이 파일 내용을 통째로 붙여넣으세요.
 * 팀 비밀번호는 코드에 적지 말고 [프로젝트 설정 → 스크립트 속성]에
 *   TEAM_PASSWORD = (팀 비밀번호)
 * 로 넣으세요. 자세한 순서는 README.md에 있어요.
 */

// 사이트 탭 이름 → 시트 탭 이름
const TABS = {
  schedule: '일정', score: '악보·음악', videos: '연습영상', numbers: '넘버맵',
  cast: '캐스팅', shows: '공연일정', info: '정보·링크', settings: '기본정보', private: '비공개'
};
const PRIVATE_TABS = ['private'];

function doGet(e) {
  return out_(listAll_(checkPw_(e.parameter.pw)));
}

function doPost(e) {
  let req;
  try { req = JSON.parse(e.postData.contents); } catch (err) { return out_({ error: '요청 형식이 잘못됐어요.' }); }
  if (!checkPw_(req.pw)) return out_({ error: '비밀번호가 맞지 않아요.' });
  if (req.action === 'login') return out_({ ok: true });

  const lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    if (!TABS[req.section]) return out_({ error: '알 수 없는 탭이에요.' });
    if (req.action === 'save') return out_(save_(req.section, req.id, req.data || {}));
    if (req.action === 'delete') return out_(remove_(req.section, req.id));
    return out_({ error: '알 수 없는 요청이에요.' });
  } finally {
    lock.releaseLock();
  }
}

// ---------- 내부 함수 ----------

function checkPw_(pw) {
  const real = PropertiesService.getScriptProperties().getProperty('TEAM_PASSWORD');
  return !!real && typeof pw === 'string' && pw === real;
}

function out_(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON);
}

// 머리글 "날짜 (date)" → "date"
function keyOf_(h) {
  const m = String(h).match(/\(([a-z_]+)\)\s*$/);
  return m ? m[1] : String(h).trim();
}

function sheet_(section) {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  return ss.getSheetByName(TABS[section]);
}

// 시트를 읽어 {header 키 목록, 행 목록}을 돌려줘요. id가 비어 있는 행에는 id를 채워 넣어요.
function read_(section) {
  const sh = sheet_(section);
  if (!sh || sh.getLastRow() < 1) return { sh: sh, keys: [], rows: [] };
  const values = sh.getDataRange().getDisplayValues();
  const keys = values[0].map(keyOf_);
  let idCol = keys.indexOf('id');
  if (idCol < 0) {
    idCol = keys.length;
    sh.getRange(1, idCol + 1).setValue('id');
    keys.push('id');
  }
  const rows = [];
  for (let r = 1; r < values.length; r++) {
    const v = values[r];
    if (v.every(function (c) { return c === ''; })) continue;
    let id = v[idCol];
    if (!id) {
      id = Utilities.getUuid().slice(0, 8);
      sh.getRange(r + 1, idCol + 1).setValue(id);
    }
    const data = {};
    keys.forEach(function (k, i) { if (k !== 'id' && v[i] !== '' && v[i] !== undefined) data[k] = v[i]; });
    rows.push({ id: section + ':' + id, rowId: id, row: r + 1, data: data });
  }
  return { sh: sh, keys: keys, rows: rows };
}

function listAll_(authed) {
  const items = [];
  Object.keys(TABS).forEach(function (sec) {
    if (PRIVATE_TABS.indexOf(sec) >= 0 && !authed) return;
    read_(sec).rows.forEach(function (r) { items.push({ id: r.id, section: sec, data: r.data }); });
  });
  return { items: items, authed: authed };
}

function save_(section, id, data) {
  const t = read_(section);
  if (!t.sh) return { error: '시트에 "' + TABS[section] + '" 탭이 없어요.' };
  // 새 필드가 오면 머리글에 열을 추가해요.
  Object.keys(data).forEach(function (k) {
    if (t.keys.indexOf(k) < 0) { t.sh.getRange(1, t.keys.length + 1).setValue(k); t.keys.push(k); }
  });
  const rowId = id ? String(id).split(':').pop() : Utilities.getUuid().slice(0, 8);
  const found = t.rows.filter(function (r) { return r.rowId === rowId; })[0];
  const line = t.keys.map(function (k) { return k === 'id' ? rowId : (data[k] !== undefined ? String(data[k]) : ''); });
  const target = found ? found.row : t.sh.getLastRow() + 1;
  const range = t.sh.getRange(target, 1, 1, line.length);
  range.setNumberFormat('@');  // 날짜·시간이 자동 변환되지 않게 글자로 저장
  range.setValues([line]);
  return { ok: true, id: section + ':' + rowId };
}

function remove_(section, id) {
  const t = read_(section);
  const rowId = String(id || '').split(':').pop();
  const found = t.rows.filter(function (r) { return r.rowId === rowId; })[0];
  if (!found) return { error: '이미 지워졌거나 찾을 수 없어요.' };
  t.sh.deleteRow(found.row);
  return { ok: true };
}
