/**
 * KINKY BOOTS 공유 허브 — 구글 시트 연결 코드
 *
 * 시트에서 [확장 프로그램 → Apps Script]를 열고 이 파일 내용을 통째로 붙여넣으세요.
 * 비밀번호 없이 사이트 링크를 아는 누구나 추가·편집·삭제할 수 있어요.
 * '비공개' 탭은 사이트에 보내지 않아요. 자세한 순서는 README.md에 있어요.
 *
 * 대사 연습 녹음은 이 계정의 구글 드라이브 "킹키부츠 녹음" 폴더에 저장되고,
 * 목록은 이 시트의 "녹음" 탭에 쌓여요. 처음 한 번은 편집기에서 setupVoice 를 실행해서 권한을 승인해 주세요.
 * AR·MR 음원은 드라이브의 "킹키부츠 음원" 폴더(안에 AR 폴더, MR 폴더)에 두면 대사 연습에서 틀 수 있어요.
 */

// 사이트 탭 이름 → 시트 탭 이름
const TABS = {
  schedule: '일정', score: '악보·음악', videos: '연습영상', numbers: '넘버맵',
  cast: '캐스팅', shows: '공연일정', info: '정보·링크', settings: '기본정보', private: '비공개',
  notes: '연습노트', showday: '공연당일'
};
// 새로 생긴 탭: 시트에 없으면 처음 저장할 때 이 머리글로 만들어요
const NEW_TAB_HEAD = {
  notes: ['날짜 (date)', '제목 (title)', '내용 (body)', '쓴 사람 (who)', '공지 고정 (pin)', '쓴 시각 (at)'],
  showday: ['구분 (kind)', '날짜 (date)', '시간 (time)', '내용 (title)', '배역·담당 (who)', '메모 (note)', '순서 (no)']
};
const TRASH_TAB = '휴지통';
const TRASH_HEAD = ['trashId', 'section', 'itemId', 'data', 'deletedAt', 'title'];
const TRASH_DAYS = 30;
const BACKUP_FOLDER = '킹키부츠 백업';
const BACKUP_KEEP = 8;
const PRIVATE_TABS = ['private'];

const VOICE_TAB = '녹음';
const VOICE_FOLDER = '킹키부츠 녹음';
const VOICE_HEAD = ['key', 'who', 'team', 'role', 'text', 'scene', 'fileId', 'mime', 'at', 'size', 'textKey'];

function doGet(e) {
  const p = e.parameter || {};
  if (p.action === 'voiceList') return out_(voiceList_());
  if (p.action === 'voiceGet') return out_(voiceGet_(p.id));
  if (p.action === 'tracks') return out_(trackList_(p.fresh === '1'));
  if (p.action === 'trackGet') return out_(trackGet_(p.id));
  if (p.action === 'syncList') return out_(syncList_());
  if (p.action === 'trash') return out_(trashList_());
  return out_(listAll_());
}

function doPost(e) {
  let req;
  try { req = JSON.parse(e.postData.contents); } catch (err) { return out_({ error: '요청 형식이 잘못됐어요.' }); }
  if (req.action === 'login') return out_({ ok: true });
  // 녹음 파일 올리기(오래 걸림)는 잠금 없이 하고, 시트에 한 줄 쓸 때만 잠가요
  if (req.action === 'voiceSave') {
    let file;
    try { file = voiceUpload_(req); } catch (err) { return out_({ error: '드라이브 저장 중 문제가 생겼어요: ' + err.message, retry: true }); }
    if (file.error) return out_(file);
    return withLock_(function () { return voiceIndex_(req, file); }, function () { try { file.file.setTrashed(true); } catch (e) {} });
  }
  if (req.action === 'voiceDelete') return withLock_(function () { return voiceDelete_(req.key, req.who); });
  if (req.action === 'syncSave') return withLock_(function () { return syncSave_(req); });
  if (req.action === 'restore') return withLock_(function () { return restore_(req.trashId); });
  if (PRIVATE_TABS.indexOf(req.section) >= 0) return out_({ error: '비공개 탭은 시트에서만 고칠 수 있어요.' });

  if (!TABS[req.section]) return out_({ error: '알 수 없는 탭이에요.' });
  return withLock_(function () {
    if (req.action === 'save') return save_(req.section, req.id, req.data || {});
    if (req.action === 'delete') return remove_(req.section, req.id);
    return { error: '알 수 없는 요청이에요.' };
  });
}

// 여러 명이 동시에 저장할 때 차례로 처리해요. 너무 오래 기다리면 "잠시 후 다시"를 돌려줘서 화면이 자동으로 다시 시도해요.
function withLock_(fn, onBusy) {
  const lock = LockService.getScriptLock();
  if (!lock.tryLock(25000)) { if (onBusy) onBusy(); return out_({ error: '지금 저장하는 사람이 많아요. 잠시 후 다시 시도해요.', retry: true }); }
  try { return out_(fn()); }
  catch (err) { return out_({ error: '저장 중 문제가 생겼어요: ' + err.message, retry: true }); }
  finally { lock.releaseLock(); }
}

// ---------- 내부 함수 ----------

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

function listAll_() {
  const items = [];
  Object.keys(TABS).forEach(function (sec) {
    if (PRIVATE_TABS.indexOf(sec) >= 0) return;
    read_(sec).rows.forEach(function (r) { items.push({ id: r.id, section: sec, data: r.data }); });
  });
  return { items: items, authed: true };
}

function save_(section, id, data) {
  let t = read_(section);
  if (!t.sh && NEW_TAB_HEAD[section]) {
    const sh = SpreadsheetApp.getActiveSpreadsheet().insertSheet(TABS[section]);
    sh.getRange(1, 1, 1, NEW_TAB_HEAD[section].length + 1).setValues([NEW_TAB_HEAD[section].concat(['id'])]);
    sh.setFrozenRows(1);
    t = read_(section);
  }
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
  // 바로 지우지 않고 "휴지통" 탭에 30일 동안 보관해요 (사이트에서 되돌리기 가능)
  const d = found.data;
  trashSheet_().appendRow([Utilities.getUuid().slice(0, 8), section, found.rowId, JSON.stringify(d), String(Date.now()),
    String(d.title || d.name || d.label || d.role || d.date || '').slice(0, 80)]);
  t.sh.deleteRow(found.row);
  return { ok: true };
}

// ---------- 휴지통 ----------
function trashSheet_() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  let sh = ss.getSheetByName(TRASH_TAB);
  if (!sh) { sh = ss.insertSheet(TRASH_TAB); sh.getRange(1, 1, 1, TRASH_HEAD.length).setValues([TRASH_HEAD]); sh.setFrozenRows(1); }
  return sh;
}
function trashRows_() {
  const sh = trashSheet_(), v = sh.getDataRange().getDisplayValues(), rows = [];
  for (let i = 1; i < v.length; i++) if (v[i][0]) rows.push({ row: i + 1, trashId: v[i][0], section: v[i][1], itemId: v[i][2], data: v[i][3], at: Number(v[i][4]) || 0, title: v[i][5] });
  return { sh: sh, rows: rows };
}
function trashList_() {
  const t = trashRows_(), limit = Date.now() - TRASH_DAYS * 864e5;
  // 30일 지난 건 정리해요 (아래 행부터 지워야 번호가 안 밀려요)
  t.rows.filter(function (r) { return r.at && r.at < limit; }).sort(function (a, b) { return b.row - a.row; })
    .forEach(function (r) { try { t.sh.deleteRow(r.row); } catch (e) {} });
  return {
    trash: t.rows.filter(function (r) { return !r.at || r.at >= limit; }).map(function (r) {
      let data = {}; try { data = JSON.parse(r.data); } catch (e) {}
      return { trashId: r.trashId, section: r.section, label: TABS[r.section] || r.section, data: data, at: r.at, title: r.title };
    }).reverse()
  };
}
function restore_(trashId) {
  const t = trashRows_(), r = t.rows.filter(function (x) { return x.trashId === trashId; })[0];
  if (!r) return { error: '휴지통에서 찾지 못했어요. 이미 되돌렸을 수 있어요.' };
  let data = {}; try { data = JSON.parse(r.data); } catch (e) {}
  const res = save_(r.section, r.section + ':' + r.itemId, data);
  if (res.error) return res;
  t.sh.deleteRow(r.row);
  return { ok: true, id: res.id };
}

// ---------- 시트 자동 백업 ----------
// 편집기에서 setupBackup 을 한 번 실행하면, 매주 일요일 새벽에 이 시트의 사본을 드라이브 "킹키부츠 백업" 폴더에 만들어요 (최근 8개 보관).
function setupBackup() {
  ScriptApp.getProjectTriggers().forEach(function (tr) { if (tr.getHandlerFunction() === 'backupNow') ScriptApp.deleteTrigger(tr); });
  ScriptApp.newTrigger('backupNow').timeBased().onWeekDay(ScriptApp.WeekDay.SUNDAY).atHour(4).create();
  backupNow();
  Logger.log('매주 일요일 새벽 4시에 백업해요. 지금 첫 백업도 만들었어요.');
}
function backupNow() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const it = DriveApp.getFoldersByName(BACKUP_FOLDER);
  const folder = it.hasNext() ? it.next() : DriveApp.createFolder(BACKUP_FOLDER);
  const name = ss.getName() + ' 백업 ' + Utilities.formatDate(new Date(), 'Asia/Seoul', 'yyyy-MM-dd HHmm');
  DriveApp.getFileById(ss.getId()).makeCopy(name, folder);
  const files = [], fi = folder.getFiles();
  while (fi.hasNext()) { const f = fi.next(); if (f.getName().indexOf(ss.getName() + ' 백업') === 0) files.push(f); }
  files.sort(function (a, b) { return b.getDateCreated() - a.getDateCreated(); });
  files.slice(BACKUP_KEEP).forEach(function (f) { f.setTrashed(true); });
}

// ---------- 대사 연습 녹음 (구글 드라이브) ----------

// 편집기에서 한 번 실행하면 폴더·탭을 만들고 드라이브 권한을 승인받아요.
function setupVoice() {
  voiceSheet_();
  const f = voiceFolder_();
  Logger.log('녹음 폴더: ' + f.getUrl());
}

function voiceSheet_() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  let sh = ss.getSheetByName(VOICE_TAB);
  if (!sh) {
    sh = ss.insertSheet(VOICE_TAB);
    sh.getRange(1, 1, 1, VOICE_HEAD.length).setValues([VOICE_HEAD]);
    sh.setFrozenRows(1);
  }
  return sh;
}

function voiceFolder_() {
  const props = PropertiesService.getScriptProperties();
  const id = props.getProperty('VOICE_FOLDER_ID');
  if (id) { try { const f = DriveApp.getFolderById(id); if (!f.isTrashed()) return f; } catch (e) {} }
  const it = DriveApp.getFoldersByName(VOICE_FOLDER);
  const f = it.hasNext() ? it.next() : DriveApp.createFolder(VOICE_FOLDER);
  props.setProperty('VOICE_FOLDER_ID', f.getId());
  return f;
}

function voiceRows_() {
  const sh = voiceSheet_();
  const v = sh.getDataRange().getDisplayValues();
  const head = v[0];
  const rows = [];
  for (let i = 1; i < v.length; i++) {
    if (!v[i][0]) continue;
    const o = {};
    head.forEach(function (k, j) { o[k] = v[i][j]; });
    rows.push({ row: i + 1, o: o });
  }
  return { sh: sh, rows: rows };
}

function voiceList_() {
  return {
    voices: voiceRows_().rows.map(function (r) {
      const o = r.o;
      return { key: o.key, who: o.who, team: o.team, role: o.role, textKey: o.textKey, scene: o.scene, id: o.fileId, mime: o.mime, at: Number(o.at) || 0, size: Number(o.size) || 0 };
    })
  };
}

function safeName_(s) { return String(s || '').replace(/[\\/:*?"<>|\s]+/g, '').slice(0, 20) || 'x'; }

// 1단계(잠금 없이): 드라이브에 파일 만들기
function voiceUpload_(q) {
  if (!q.who || !q.role || !q.textKey || !q.data) return { error: '녹음 정보가 부족해요.' };
  if (String(q.data).length > 10 * 1024 * 1024) return { error: '녹음이 너무 길어요 (한 줄에 7MB까지).' };
  const mime = /^audio\/[\w.+-]+(;.*)?$/.test(q.mime || '') ? q.mime : 'audio/webm';
  const bytes = Utilities.base64Decode(q.data);
  const ext = /mp4|aac/.test(mime) ? 'm4a' : /ogg/.test(mime) ? 'ogg' : 'webm';
  const name = safeName_(q.who) + '_' + safeName_(q.role) + '_' + Utilities.getUuid().slice(0, 8) + '.' + ext;
  const file = voiceFolder_().createFile(Utilities.newBlob(bytes, mime.split(';')[0], name));
  file.setDescription(String(q.text || '').slice(0, 500));
  return { file: file, mime: mime, size: bytes.length };
}
// 2단계(잠금 안에서): "녹음" 탭에 한 줄 쓰기
function voiceIndex_(q, up) {
  const file = up.file, mime = up.mime, bytes = { length: up.size };
  const key = [q.who, q.role, q.textKey].join('|');
  const t = voiceRows_();
  const found = t.rows.filter(function (r) { return r.o.key === key; })[0];
  const line = [key, q.who, q.team || '', q.role, String(q.text || '').slice(0, 1000), q.scene || '', file.getId(), mime, String(q.at || Date.now()), String(bytes.length), q.textKey];
  const target = found ? found.row : t.sh.getLastRow() + 1;
  const range = t.sh.getRange(target, 1, 1, line.length);
  range.setNumberFormat('@');
  range.setValues([line]);
  if (found && found.o.fileId) { try { DriveApp.getFileById(found.o.fileId).setTrashed(true); } catch (e) {} }
  return { ok: true, key: key, id: file.getId() };
}

function voiceSave_(q) { const up = voiceUpload_(q); return up.error ? up : voiceIndex_(q, up); }

// 목록("녹음" 탭)에 있는 파일만 내보내요. 다른 드라이브 파일은 절대 읽지 않아요.
function voiceGet_(id) {
  const r = voiceRows_().rows.filter(function (x) { return x.o.fileId === id; })[0];
  if (!r) return { error: '녹음을 찾지 못했어요.' };
  const blob = DriveApp.getFileById(id).getBlob();
  return { mime: r.o.mime, data: Utilities.base64Encode(blob.getBytes()) };
}

function voiceDelete_(key, who) {
  const t = voiceRows_();
  const found = t.rows.filter(function (r) { return r.o.key === key; })[0];
  if (!found) return { ok: true };
  if (who && found.o.who !== who) return { error: '내 녹음만 지울 수 있어요.' };
  try { DriveApp.getFileById(found.o.fileId).setTrashed(true); } catch (e) {}
  t.sh.deleteRow(found.row);
  return { ok: true };
}

// ---------- AR · MR 음원 (구글 드라이브 "킹키부츠 음원" 폴더) ----------
const TRACK_FOLDER = '킹키부츠 음원';

function trackFolder_() {
  const props = PropertiesService.getScriptProperties();
  const id = props.getProperty('TRACK_FOLDER_ID');
  if (id) { try { const f = DriveApp.getFolderById(id); if (!f.isTrashed()) return f; } catch (e) {} }
  const it = DriveApp.getFoldersByName(TRACK_FOLDER);
  if (!it.hasNext()) return null;
  const f = it.next();
  props.setProperty('TRACK_FOLDER_ID', f.getId());
  return f;
}

// 폴더·파일 이름에 mr / ar 이 있으면 그걸로 구분해요 (예: "킹키mr", "TalkFile_킹키ar")
function trackKind_(path) {
  if (/\.pdf$/i.test(path)) return 'score';   // 악보
  if (/(^|[^a-z])mr([^a-z]|$)/i.test(path)) return 'mr';
  if (/(^|[^a-z])ar([^a-z]|$)/i.test(path)) return 'ar';
  return '';
}

function trackList_(fresh) {
  const cache = CacheService.getScriptCache();
  if (!fresh) { const c = cache.get('tracks'); if (c) return JSON.parse(c); }
  const root = trackFolder_();
  if (!root) return { tracks: [], error: '드라이브에 "' + TRACK_FOLDER + '" 폴더가 없어요.' };
  const out = [];
  (function walk(folder, path, depth) {
    const files = folder.getFiles();
    while (files.hasNext()) {
      const f = files.next();
      const name = f.getName();
      if (!/\.(mp3|m4a|wav|aac|ogg|pdf)$/i.test(name) && !/^audio\//.test(f.getMimeType())) continue;
      out.push({ id: f.getId(), name: name, folder: path, size: f.getSize(), kind: trackKind_(path + '/' + name) });
    }
    if (depth > 3) return;
    const subs = folder.getFolders();
    while (subs.hasNext()) { const sub = subs.next(); walk(sub, path ? path + '/' + sub.getName() : sub.getName(), depth + 1); }
  })(root, '', 0);
  const res = { tracks: out };
  try { cache.put('tracks', JSON.stringify(res), 600); } catch (e) {}
  return res;
}

// "킹키부츠 음원" 폴더 안의 파일(음원·악보 PDF)만 내보내요.
function trackGet_(id) {
  let list = trackList_(false).tracks;
  if (!list.some(function (t) { return t.id === id; })) list = trackList_(true).tracks;
  const t = list.filter(function (x) { return x.id === id; })[0];
  if (!t) return { error: '음원을 찾지 못했어요.' };
  const blob = DriveApp.getFileById(id).getBlob();
  const mime = /\.pdf$/i.test(t.name) ? 'application/pdf' : (blob.getContentType() || 'audio/mpeg');
  return { mime: mime, name: t.name, data: Utilities.base64Encode(blob.getBytes()) };
}


// ---------- 노래 가사 싱크 ("싱크" 탭) ----------
// 음원(trackId)마다, 그 노래 구간(segKey)의 각 가사 줄이 몇 초에 시작하는지 저장해요.
// times = [[줄번호(구간 안에서 0부터), 초], ...]  — 한 사람이 탭해서 맞춰두면 모두가 써요.
const SYNC_TAB = '싱크';
const SYNC_HEAD = ['key', 'trackId', 'segKey', 'times', 'who', 'at', 'prevTimes', 'prevWho', 'history'];
const SYNC_KEEP = 10;   // 예전 싱크를 몇 개까지 남길지

function syncSheet_() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  let sh = ss.getSheetByName(SYNC_TAB);
  if (!sh) {
    sh = ss.insertSheet(SYNC_TAB);
    sh.getRange(1, 1, 1, SYNC_HEAD.length).setValues([SYNC_HEAD]);
    sh.setFrozenRows(1);
  } else if (sh.getLastColumn() < SYNC_HEAD.length) {
    sh.getRange(1, 1, 1, SYNC_HEAD.length).setValues([SYNC_HEAD]);   // 예전 탭에 새 칸(이전 싱크·기록) 추가
  }
  return sh;
}

function syncRows_() {
  const sh = syncSheet_();
  const v = sh.getDataRange().getDisplayValues();
  const head = v[0], rows = [];
  for (let i = 1; i < v.length; i++) {
    if (!v[i][0]) continue;
    const o = {};
    head.forEach(function (k, j) { o[k] = v[i][j]; });
    rows.push({ row: i + 1, o: o });
  }
  return { sh: sh, rows: rows };
}

function syncList_() {
  return {
    syncs: syncRows_().rows.map(function (r) {
      let times = [];
      try { times = JSON.parse(r.o.times); } catch (e) {}
      const history = syncHistory_(r.o);
      return { key: r.o.key, trackId: r.o.trackId, segKey: r.o.segKey, times: times, who: r.o.who, at: Number(r.o.at) || 0,
        prev: history[0] ? history[0].times : null, prevWho: history[0] ? history[0].who : '', history: history };
    })
  };
}

function syncSave_(q) {
  if (!q.trackId || !q.segKey || !Array.isArray(q.times)) return { error: '싱크 정보가 부족해요.' };
  const times = q.times.filter(function (x) { return Array.isArray(x) && x.length === 2 && isFinite(x[0]) && isFinite(x[1]); })
    .slice(0, 400).map(function (x) { return [Math.round(x[0]), Math.round(x[1] * 100) / 100]; });
  const json = JSON.stringify(times);
  if (json.length > 40000) return { error: '싱크가 너무 길어요.' };
  const key = String(q.trackId).slice(0, 80) + '|' + String(q.segKey).slice(0, 120);
  const t = syncRows_();
  const found = t.rows.filter(function (r) { return r.o.key === key; })[0];
  // 덮어쓰기 전 싱크는 기록(history)에 남겨서, 나중에 골라서 되돌릴 수 있게 해요 (최근 SYNC_KEEP개)
  let history = found ? syncHistory_(found.o) : [];
  if (found && found.o.times && found.o.times !== json) {
    let cur = []; try { cur = JSON.parse(found.o.times); } catch (e) {}
    history.unshift({ times: cur, who: found.o.who || '', at: Number(found.o.at) || 0 });
  }
  history = history.filter(function (h) { return JSON.stringify(h.times) !== json; });   // 지금 것과 같은 건 빼요
  const seen = {};
  history = history.filter(function (h) { const k = JSON.stringify(h.times); if (seen[k]) return false; seen[k] = 1; return true; }).slice(0, SYNC_KEEP);
  let hjson = JSON.stringify(history);
  while (hjson.length > 45000 && history.length) { history.pop(); hjson = JSON.stringify(history); }
  const prevTimes = history[0] ? JSON.stringify(history[0].times) : '', prevWho = history[0] ? history[0].who : '';
  const line = [key, String(q.trackId).slice(0, 80), String(q.segKey).slice(0, 120), json, String(q.who || '').slice(0, 20), String(Date.now()), prevTimes, prevWho, hjson];
  const target = found ? found.row : t.sh.getLastRow() + 1;
  const range = t.sh.getRange(target, 1, 1, line.length);
  range.setNumberFormat('@');
  range.setValues([line]);
  return { ok: true, key: key };
}

// 기록 칸(history)을 읽어요. 예전 방식(prevTimes 하나만 있음)도 기록 1개로 바꿔서 돌려줘요.
function syncHistory_(o) {
  let h = [];
  try { h = o.history ? JSON.parse(o.history) : []; } catch (e) { h = []; }
  if (!h.length && o.prevTimes) { try { h = [{ times: JSON.parse(o.prevTimes), who: o.prevWho || '', at: 0 }]; } catch (e) {} }
  return h.filter(function (x) { return x && Array.isArray(x.times); });
}
