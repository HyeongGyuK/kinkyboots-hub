(() => {
'use strict';
const C = window.HUB_CONFIG || {};
const $ = s => document.querySelector(s);
const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const safeUrl = u => /^https?:\/\//i.test(u || '') ? u : '';

// ---- 탭(섹션) 정의: 필드 = [키, 이름, 입력형식] ----
const S = {
  schedule: { label:'일정', sort:'date', fields:[['date','날짜','date'],['start','시작','time'],['end','종료','time'],['title','내용 (예: 7회차 연습)','text'],['place','장소','text'],['attend','참석 (예: 15/20)','text'],['numbers','진행 넘버','text'],['note','메모','textarea']] },
  score:    { label:'악보·음악', sort:'no', drive:true, fields:[['no','번호','text'],['title','곡 제목','text'],['drive','악보 드라이브 링크','url'],['audio','음원 드라이브 링크','url'],['note','메모','textarea']] },
  videos:   { label:'연습영상', sort:'date', desc:true, drive:true, fields:[['date','날짜','date'],['title','제목','text'],['url','영상 링크 (드라이브·유튜브)','url']] },
  staging:  { label:'동선·대본', custom:true, fields:[] },
  practice: { label:'대사 연습', custom:true, fields:[] },
  cast:     { label:'캐스팅', sort:'no', fields:[['no','순서','text'],['role','배역','text'],['a','A팀 (앙상블 B)','text'],['b','B팀 (앙상블 C)','text'],['c','C팀 (앙상블 A)','text'],['all','전 팀 공통 (팀 구분 없을 때)','text'],['note','비고','text']] },
  shows:    { label:'공연일정', sort:'date', table:true, fields:[['date','날짜','date'],['time','시간','time'],['venue','장소','text'],['note','메모','text']] },
  info:     { label:'정보·링크', sort:'label', drive:true, table:true, fields:[['label','항목','text'],['value','내용','text'],['url','링크','url']] },
};
const SETTINGS = { label:'기본 정보', fields:[['venue','연습실 이름','text'],['director','팀 · 연출','text'],['map','지도 링크','url'],['folder','팀 공용 드라이브 폴더 링크','url'],['m_label','D-day 항목 이름 (예: 중간 점검)','text'],['m_date','D-day 항목 날짜','date']] };
const PRIVATE  = { label:'비공개 정보 (팀원만 보임)', fields:[['door','연습실 비밀번호','text'],['memo','기타 메모','textarea']] };
const STAGING_V = 1;  // staging.html을 바꿔 올릴 때 숫자를 올려주세요
const PRACTICE_V = 15;
const MUSIC_V = 1;   // music.html을 바꿔 올릴 때 숫자를 올려주세요 // practice.html을 바꿔 올릴 때 숫자를 올려주세요
const TABS = [['home','홈'], ...Object.entries(S).map(([k,v]) => [k, v.label])];

let items = [], authed = true, pw = '';
const API = C.scriptUrl || '';
try { pw = sessionStorage.getItem('hub-pw') || ''; } catch (e) {}
// 여러 명이 동시에 저장해서 서버가 바쁘면("잠시 후 다시") 조금 기다렸다 자동으로 다시 보내요
async function api(body) {
  for (let n = 0; ; n++) {
    let j = null;
    try { const r = await fetch(API, { method: 'POST', body: JSON.stringify({ ...body, pw }) }); j = JSON.parse(await r.text()); }
    catch (e) { if (e instanceof TypeError || n >= 3) throw e; }   // 응답이 깨졌으면(서버 한도 초과) 다시
    if (j && !(j.error && j.retry)) { if (j.error) throw new Error(j.error); return j; }
    if (n >= 3) throw new Error(j?.error || '서버가 바빠요. 잠시 후 다시 시도해 주세요.');
    await new Promise(r => setTimeout(r, 1200 * 2 ** n + Math.random() * 1000));
  }
}

// ---- 날짜 ----
const DOW = '일월화수목금토';
const today = () => { const d = new Date(); return new Date(d.getFullYear(), d.getMonth(), d.getDate()); };
const pd = s => { const m = String(s || '').match(/^(\d{4})\s*[-./]\s*(\d{1,2})\s*[-./]\s*(\d{1,2})/); return m ? new Date(+m[1], m[2]-1, +m[3]) : null; };
const iso = s => { const d = pd(s); return d ? `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}` : s; };
const fmt = s => { const d = pd(s); return d ? `${d.getMonth()+1}.${d.getDate()}(${DOW[d.getDay()]})` : '--.--'; };
const dday = s => { const d = pd(s); if (!d) return 'D-?'; const n = Math.round((d - today()) / 864e5); return n > 0 ? 'D-'+n : n === 0 ? 'D-DAY' : 'D+'+(-n); };
const time = d => [d.start, d.end].filter(Boolean).join('~');

// ---- 데이터 ----
const of = sec => items.filter(i => i.section === sec);
const one = sec => of(sec)[0];
const sorted = sec => { const s = S[sec], k = s.sort, v = x => String((k === 'date' ? iso(x.data[k]) : x.data[k]) ?? ''); return of(sec).slice().sort((a,b) => v(a).localeCompare(v(b), 'ko', {numeric:true}) * (s.desc ? -1 : 1)); };
const upcoming = () => sorted('schedule').filter(x => { const d = pd(x.data.date); return d && d >= today(); });

function notice(msg) { const n = $('#notice'); n.textContent = msg || ''; n.classList.toggle('hidden', !msg); }

let loading = false;
async function load() {
  if (!API || loading) return render();
  loading = true;
  try {
    let j;
    for (let n = 0; ; n++) {
      try { j = await (await fetch(API + '?pw=' + encodeURIComponent(pw))).json(); break; }
      catch (e) { if (n >= 2) throw e; await new Promise(r => setTimeout(r, 1500 * (n + 1) + Math.random() * 1000)); }
    }
    items = j.items || [];
    try { localStorage.setItem('hub-cache', JSON.stringify(items.filter(i => i.section !== 'private'))); } catch (e) {}
    notice('');
  } catch (e) { notice('데이터를 불러오지 못했어요. 잠시 후 새로고침해 주세요.'); }
  loading = false;
  render();
}

// ---- 홈 ----
function renderHome() {
  const st = one('settings')?.data || {};
  const shows = sorted('shows').filter(x => pd(x.data.date));
  const marks = [[st.m_label || '중간 점검', st.m_date], ['첫공', shows[0]?.data.date], ['막공', shows.at(-1)?.data.date]];
  $('#ddays').innerHTML = marks.map(([n,d]) => `<div><span><b>${esc(n)}</b><small>${esc(fmt(d))}</small></span><span class="${pd(d)?'':'blank'}">${dday(d)}</span></div>`).join('');

  const up = upcoming(), nx = up[0]?.data, d = pd(nx?.date);
  $('#hero').innerHTML = `
    <div class="top"><span class="tag">NEXT CALL</span><span class="pill">예정</span>
      <span>${esc(nx ? time(nx) || '시간 미정' : '—')}</span><span>· ${esc(nx?.place || st.venue || '장소 미정')}</span>
      <span class="pill o">연습 ${nx ? dday(nx.date) : 'D-?'}</span></div>
    <div class="hrow">
      <div class="cal"><small>${d ? d.getMonth()+1+'월' : '—'}</small><strong>${d ? d.getDate() : '--'}</strong><small>${d ? DOW[d.getDay()]+'요일' : ''}</small></div>
      <div><h2>${nx ? esc(fmt(nx.date) + (nx.title ? ' · ' + nx.title : '')) : '<span class="blank" style="color:#8f8a80">다음 연습 일정 없음</span>'}</h2>
        <p>${nx ? esc([nx.attend && '참석 ' + nx.attend, nx.numbers && '진행 ' + nx.numbers, nx.note].filter(Boolean).join(' · ') || `이번 주 포함 ${up.length}회 남음`) : '일정 탭에서 연습을 추가해주세요'}</p></div>
      <div class="acts"><a class="btn" href="#score">▶ 넘버 재생</a><a class="btn w" href="#schedule">일정 열기 →</a></div>
    </div>`;

  $('#scoreMeta').textContent = '15곡 · AR · MR · 악보';
  $('#videoMeta').textContent = `${of('videos').length}개 · 날짜별 아카이브`;
  const idx = [['▦','연습 일정',`${up.length}회 예정`,'schedule'],['◫','동선 · 대본','10기 정리본 v3','staging'],['🎤','대사 연습','상대역 읽어주기 · 채점 · 녹음','practice'],['♙','캐스팅 표',`배역 ${of('cast').length}개 · A/B/C팀`,'cast'],['▤','공연 · 정기일정',shows.map(x=>fmt(x.data.date).replace(/\(.\)/,'')).join(' · ')||'—','shows'],['⚿','정보 · 링크',`${of('info').length}개`,'info']];
  $('#index').innerHTML = idx.map(([i,n,m,h],k) => `<a class="item${k===idx.length-1&&idx.length%2?' full':''}" href="#${h}"><span class="ic">${i}</span><b>${n}</b><small>${esc(m)}</small><small>→</small></a>`).join('');

  $('#venue').textContent = st.venue || '연습실 이름';
  $('#venue').classList.toggle('blank', !st.venue);
  $('#director').textContent = st.director || '팀 · 연출';
  const fo = safeUrl(st.folder); $('#folderBtn').href = fo || '#info'; $('#folderBtn').target = fo ? '_blank' : '';
  const map = safeUrl(st.map); $('#mapBtn').href = map || '#info'; $('#mapBtn').target = map ? '_blank' : '';
}

// ---- 섹션 페이지 ----
const acts = i => authed ? `<span class="acts2"><button class="mini" data-act="edit" data-id="${i.id}">편집</button><button class="mini del" data-act="del" data-id="${i.id}">삭제</button></span>` : '';
const driveId = u => (String(u || '').match(/drive\.google\.com\/(?:file\/d\/|open\?id=|uc\?(?:[^#]*&)?id=)([\w-]{10,})/) || [])[1];
const ytId = u => (String(u || '').match(/(?:youtu\.be\/|youtube\.com\/(?:watch\?v=|shorts\/|embed\/))([\w-]{11})/) || [])[1];
const previewSrc = u => { const d = driveId(u), y = ytId(u); return d ? `https://drive.google.com/file/d/${d}/preview` : y ? `https://www.youtube.com/embed/${y}` : ''; };
const link = (u, label) => {
  if (!safeUrl(u)) return '';
  const pv = previewSrc(u);
  return `<span class="links"><a class="file" href="${esc(u)}" target="_blank" rel="noopener">${driveId(u) ? '📎' : '↗'} ${esc(label || (driveId(u) ? '드라이브에서 열기' : '링크 열기'))}</a>${pv ? `<button class="file" data-act="preview" data-src="${esc(pv)}">▶ 미리보기</button>` : ''}</span>`;
};
const folderBtn = () => { const f = safeUrl(one('settings')?.data.folder); return f ? `<a class="pbtn l" href="${esc(f)}" target="_blank" rel="noopener">📁 공용 드라이브</a>` : ''; };

// 팀 구분 없는 배역: '전 팀 공통' 칸이 있거나, A·B·C 이름이 모두 같을 때
const common = d => d.all || (d.a && d.a === d.b && d.a === d.c ? d.a : '');
const TEAM = [['a','A팀','앙상블 B'],['b','B팀','앙상블 C'],['c','C팀','앙상블 A']];
let castTeam = 'all';
try { castTeam = localStorage.getItem('hub-team') || 'all'; } catch (e) {}
const RENDER = {
  cast: list => {
    const shown = castTeam === 'all' ? TEAM : TEAM.filter(t => t[0] === castTeam);
    const chips = [['all','전체 보기'], ...TEAM.map(t => [t[0], t[1]])].map(([k, l]) =>
      `<button class="team-chip t-${k}" data-act="team" data-team="${k}" aria-pressed="${castTeam === k}">${l}</button>`).join('');
    return `<div class="teams">${chips}<span class="blank">내 팀만 골라 볼 수 있어요</span></div>
    <table class="cast${castTeam === 'all' ? '' : ' one'}"><thead><tr><th>배역</th>${shown.map(t => `<th class="t-${t[0]}"><span class="dot"></span>${t[1]} <small>${t[2]}</small></th>`).join('')}<th>비고</th>${authed ? '<th></th>' : ''}</tr></thead><tbody>${
      list.map(i => `<tr><td class="c-role">${esc(i.data.role)}</td>${common(i.data) ? `<td class="team t-all" colspan="${shown.length}" data-l="전 팀">${esc(common(i.data))}</td>` : shown.map(t => `<td class="team t-${t[0]}" data-l="${t[1]}">${esc(i.data[t[0]])}</td>`).join('')}<td class="c-note" data-l="비고">${esc(i.data.note)}</td>${authed ? `<td class="c-act">${acts(i)}</td>` : ''}</tr>`).join('')
    }</tbody></table>`;
  },
  schedule: list => list.map(i => { const d = i.data, dt = pd(d.date); return `<div class="row${dt && dt < today() ? ' past' : ''}">
    <div class="cal"><small>${dt ? dt.getMonth()+1+'월' : '—'}</small><strong>${dt ? dt.getDate() : '--'}</strong><small>${dt ? DOW[dt.getDay()] : ''}</small></div>
    <div class="main"><b>${esc(d.title || '연습')} <span class="blank" style="font-weight:400">${esc(dday(d.date))}</span></b>
    <small>${esc([time(d), d.place, d.attend && '참석 ' + d.attend, d.numbers && '진행 ' + d.numbers].filter(Boolean).join(' · '))}${d.note ? '\n' + esc(d.note) : ''}</small></div>${acts(i)}</div>`; }).join(''),
  score: list => list.map(i => `<div class="row"><div class="ic">${esc(i.data.no || '♪')}</div><div class="main"><b>${esc(i.data.title || '제목 없음')}</b>${i.data.note ? `<small>${esc(i.data.note)}</small>` : ''}<div>${link(i.data.drive, '악보')} ${link(i.data.audio, '음원')}</div></div>${acts(i)}</div>`).join(''),
  videos: list => list.map(i => `<div class="row"><div class="main"><b>${esc(i.data.title || '연습 영상')}</b><small>${esc(fmt(i.data.date))}</small><div>${link(i.data.url)}</div></div>${acts(i)}</div>`).join(''),
};
function table(sec, list) {
  const f = S[sec].fields.filter(x => x[2] !== 'url' && x[0] !== 'no' || (sec === 'numbers' && x[0] === 'no'));
  const hasExtra = S[sec].fields.some(x => x[2] === 'url');
  return `<table class="stack"><thead><tr>${f.map(x => `<th>${esc(x[1])}</th>`).join('')}${hasExtra ? '<th>링크·파일</th>' : ''}${authed ? '<th></th>' : ''}</tr></thead><tbody>${
    list.map(i => `<tr>${f.map(x => `<td data-l="${esc(x[1])}">${esc(x[2] === 'date' ? (i.data[x[0]] ? fmt(i.data[x[0]]) : '') : i.data[x[0]])}</td>`).join('')}${hasExtra ? `<td data-l="링크">${link(i.data.url)}</td>` : ''}${authed ? `<td>${acts(i)}</td>` : ''}</tr>`).join('')
  }</tbody></table>`;
}

function body(sec, list) {
  if (sec !== 'schedule') return S[sec].table ? table(sec, list) : RENDER[sec](list);
  const t0 = today(), up = list.filter(x => !pd(x.data.date) || pd(x.data.date) >= t0), past = list.filter(x => { const d = pd(x.data.date); return d && d < t0; }).reverse();
  return (up.length ? RENDER.schedule(up) : '<div class="empty">남은 일정이 없어요.</div>') +
    (past.length ? `<details class="past-box"><summary>지난 일정 ${past.length}개</summary>${RENDER.schedule(past)}</details>` : '');
}
const EMBED = {
  staging: () => `
    <div class="page-hd"><h1>동선·대본<small>10기 정리본 v3 (연습대본 기준)</small></h1>
      <a class="pbtn l" href="staging.html" target="_blank" rel="noopener">↗ 새 창으로 크게 보기</a></div>
    <p class="blank" style="font-size:12.5px;margin:6px 0 0">여기서 고친 내용은 내 브라우저에만 저장돼요. 모두에게 반영하려면 편집기에서 HTML로 저장한 파일을 저장소의 staging.html로 바꿔 올려주세요.</p>
    <iframe class="staging" data-sec="staging" src="staging.html?v=${STAGING_V}" title="동선·대본 정리본"></iframe>`,
  practice: () => `
    <div class="page-hd"><h1>대사 연습<small>정리본 대본으로 상대역과 맞춰보기</small></h1>
      <a class="pbtn l" href="practice.html" target="_blank" rel="noopener">↗ 새 창으로 크게 보기</a></div>
    <p class="blank" style="font-size:12.5px;margin:6px 0 0">마이크·녹음은 새 창에서 더 잘 돼요. 위장(ESC)은 연습 화면을 한 번 누른 뒤에 동작해요.</p>
    <iframe class="staging" data-sec="practice" src="practice.html?v=${PRACTICE_V}" title="대사 연습 파트너" allow="microphone; autoplay; display-capture"></iframe>`
};
function renderEmbed(sec) {
  if ($(`#page iframe[data-sec="${sec}"]`)) return;  // 이미 열려 있으면 다시 그리지 않아요 (보던 위치 유지)
  $('#page').innerHTML = EMBED[sec]();
}
function renderStaging() {
  if ($('#page iframe.staging')) return;
  $('#page').innerHTML = `
    <div class="page-hd"><h1>동선·대본<small>10기 정리본 v3 (연습대본 기준)</small></h1>
      <a class="pbtn l" href="staging.html" target="_blank" rel="noopener">↗ 새 창으로 크게 보기</a></div>
    <p class="blank" style="font-size:12.5px;margin:6px 0 0">여기서 고친 내용은 내 브라우저에만 저장돼요. 모두에게 반영하려면 편집기에서 HTML로 저장한 파일을 저장소의 staging.html로 바꿔 올려주세요.</p>
    <iframe class="staging" src="staging.html?v=${STAGING_V}" title="동선·대본 정리본"></iframe>`;
}
// 악보·음악: 드라이브의 AR·MR·악보(넘버별) 페이지 + 팀이 올린 링크 목록
function renderScore() {
  const list = sorted('score');
  const links = `<details class="past-box" ${list.length ? '' : 'open'}><summary>📎 팀이 올린 악보·음원 링크 ${list.length}개</summary>
      <div class="page-hd" style="margin-top:8px">${folderBtn()}${authed ? `<button class="pbtn" data-act="add" data-sec="score">+ 추가</button>` : ''}</div>
      <div class="list">${list.length ? body('score', list) : '<div class="empty">아직 내용이 없어요.</div>'}</div></details>`;
  if ($('#page iframe[data-sec="score"]')) { $('#scoreLinks').innerHTML = links; return; }
  $('#page').innerHTML = `
    <div class="page-hd"><h1>악보·음악<small>넘버별 AR · MR · 악보</small></h1>
      <a class="pbtn l" href="music.html" target="_blank" rel="noopener">↗ 새 창으로 크게 보기</a></div>
    <iframe class="staging" data-sec="score" src="music.html?v=${MUSIC_V}" title="악보·음악" allow="autoplay"></iframe>
    <div id="scoreLinks">${links}</div>`;
}
function renderPage(sec) {
  if (sec === 'score') return renderScore();
  if (S[sec].custom) return renderEmbed(sec);
  const s = S[sec], list = sorted(sec);
  const extra = sec === 'info' ? '<button class="pbtn l" data-act="settings">기본 정보 편집</button>' : '';
  const priv = '';
  $('#page').innerHTML = `
    <div class="page-hd"><h1>${esc(s.label)}<small>${list.length}개</small></h1>${s.drive ? folderBtn() : ''}${extra}
      ${authed && safeUrl(C.sheetUrl) ? `<a class="pbtn l" href="${esc(C.sheetUrl)}" target="_blank" rel="noopener">📊 시트에서 편집</a>` : ''}${authed ? `<button class="pbtn" data-act="add" data-sec="${sec}">+ 추가</button>` : '<button class="pbtn l" data-act="login">🔒 편집하려면 잠금 해제</button>'}</div>
    ${priv}
    <div class="list">${list.length ? body(sec, list) : '<div class="empty">아직 내용이 없어요.</div>'}</div>`;
}

// ---- 라우팅 ----
function render() {
  const id = location.hash.slice(1);
  const cur = S[id] ? id : 'home';
  $('#tabs').querySelectorAll('button').forEach(b => b.setAttribute('aria-selected', b.dataset.id === cur));
  $('#home').classList.toggle('hidden', cur !== 'home');
  $('#page').classList.toggle('hidden', cur === 'home');
  if (cur === 'home') renderHome(); else renderPage(cur);
}

// ---- 대화상자 ----
const dlg = $('#dlg'), form = $('#dlgForm');
function openDialog(html, onSubmit) {
  form.innerHTML = html + '<p class="err" id="err"></p>';
  form.onsubmit = async e => {
    e.preventDefault();
    if (e.submitter?.value === 'cancel') return dlg.close();
    const btns = form.querySelectorAll('button'); btns.forEach(b => b.disabled = true);
    try { await onSubmit(new FormData(form)); dlg.close(); }
    catch (err) { $('#err').textContent = err.message || String(err); }
    finally { btns.forEach(b => b.disabled = false); }
  };
  dlg.showModal();
  form.querySelector('input,textarea')?.focus();
}
const buttons = ok => `<div class="dlg-acts"><button class="mini" value="cancel" formnovalidate>취소</button><button class="pbtn" value="ok">${ok}</button></div>`;

function loginDialog() {
  if (!API) return notice('config.js에 구글 시트 연결 주소(scriptUrl)를 먼저 넣어주세요.');
  openDialog(`<h2>편집 잠금 해제</h2><label>팀 비밀번호<input type="password" name="pw" required autocomplete="current-password"></label>${buttons('해제')}`,
    async fd => {
      const prev = pw; pw = fd.get('pw');
      try { await api({ action: 'login' }); } catch (e) { pw = prev; throw e; }
      try { sessionStorage.setItem('hub-pw', pw); } catch (e) {}
      await load();
    });
}

function editDialog(sec, item, def) {
  const s = def || S[sec], d = item?.data || {};
  const fields = s.fields.map(([k, l, type]) => type === 'textarea'
    ? `<label>${esc(l)}<textarea name="${k}">${esc(d[k])}</textarea></label>`
    : `<label>${esc(l)}<input type="${type}" name="${k}" value="${esc(type === 'date' ? iso(d[k]) : d[k])}"></label>`).join('');
  openDialog(`<h2>${esc(s.label)} ${item ? '편집' : '추가'}</h2>${fields}${s.drive ? '<p class="blank" style="font-size:12px;margin:0">파일은 팀 공용 드라이브에 올린 뒤 “링크 복사”한 주소를 붙여넣어 주세요.</p>' : ''}${buttons('저장')}`, async fd => {
    const data = {}; s.fields.forEach(([k]) => { const v = (fd.get(k) || '').trim(); if (v) data[k] = v; });
    await api({ action: 'save', section: sec, id: item?.id, data });
    await load();
  });
}

function deleteDialog(item) {
  openDialog(`<h2>삭제할까요?</h2><p>“${esc(item.data.title || item.data.name || item.data.label || item.data.role || '이 항목')}” 항목이 지워져요. 되돌릴 수 없어요. (드라이브의 파일은 그대로 남아요.)</p>${buttons('삭제')}`, async () => {
    await api({ action: 'delete', section: item.section, id: item.id });
    await load();
  });
}

// ---- 이벤트 ----
$('#tabs').innerHTML = TABS.map(([id, l]) => `<button role="tab" data-id="${id}">${l}</button>`).join('');
$('#tabs').addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return; if (b.dataset.id === 'home') { history.pushState(null, '', location.pathname); render(); } else location.hash = b.dataset.id; });
window.addEventListener('hashchange', render);
window.addEventListener('popstate', render);
document.addEventListener('click', e => {
  const b = e.target.closest('[data-act]'); if (!b) return;
  const it = items.find(x => x.id === b.dataset.id), sec = location.hash.slice(1);
  ({ team: () => { castTeam = b.dataset.team; try { localStorage.setItem('hub-team', castTeam); } catch (e) {} render(); }, preview: () => { const box = b.closest('.row, tr')?.querySelector('.pv'); if (box) return box.remove(); const f = document.createElement('div'); f.className = 'pv'; f.innerHTML = `<iframe src="${esc(b.dataset.src)}" allow="autoplay; fullscreen" allowfullscreen></iframe>`; (b.closest('.main, td') || b.parentNode).appendChild(f); }, add: () => editDialog(b.dataset.sec), edit: () => editDialog(it.section, it), del: () => deleteDialog(it), login: loginDialog,
     settings: () => editDialog('settings', one('settings'), SETTINGS)})[b.dataset.act]?.();
});

// ---- 새 버전 자동 반영 ----
// 휴대폰 브라우저가 예전 index.html을 붙잡고 있어도, 서버에 새 버전이 있으면 한 번 새로고침해요.
async function checkUpdate() {
  try {
    const mine = (document.querySelector('script[src*="app.js"]')?.getAttribute('src').match(/v=(\d+)/) || [])[1];
    const html = await fetch('index.html', { cache: 'no-cache' }).then(r => r.text());
    const live = (html.match(/app\.js\?v=(\d+)/) || [])[1];
    if (!mine || !live || mine === live) return;
    if (sessionStorage.getItem('hub-reloaded') === live) return;  // 같은 버전으로 두 번 새로고침하지 않게
    sessionStorage.setItem('hub-reloaded', live);
    await fetch('app.js?v=' + live, { cache: 'reload' });
    await fetch('config.js?v=' + live, { cache: 'reload' });
    location.reload();
  } catch (e) {}
}
checkUpdate();
document.addEventListener('visibilitychange', () => { if (!document.hidden) checkUpdate(); });

// ---- 시작 ----
$('#show').textContent = C.show || 'KINKY BOOTS';
$('#troupe').textContent = C.troupe || '';
$('#logo').textContent = C.logo || 'IF';
document.title = `${C.show || ''} — ${C.troupe || ''} 공유 허브`;

if (API) {
  try { items = JSON.parse(localStorage.getItem('hub-cache') || '[]'); } catch (e) { items = []; }
  if (!items.length) notice('불러오는 중이에요…');
  render();
  load();
  // 다른 사람이 고친 내용 반영: 1분마다, 그리고 탭으로 돌아올 때
  setInterval(() => { if (!document.hidden && !dlg.open) load(); }, 60000);
  document.addEventListener('visibilitychange', () => { if (!document.hidden && !dlg.open) load(); });
} else {
  notice('config.js에 구글 시트 연결 주소(scriptUrl)를 넣으면 내용이 보여요. (README 참고)');
  render();
}
})();
