{
const $ = (s, el = document) => el.querySelector(s);
const esc = v => String(v ?? '').replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
const WX = { sunny: '맑음', cloudy: '흐림', rain: '비', snow: '눈' }, GD = { firm: '좋음', good: '조금 무거움', soft: '무거움', heavy: '매우 무거움' };
const EV = { late: '출발 늦음', struggle: '고전', event: '돌발 행동', jostle: '몸싸움', skill: '필살기', out: '이탈(실격)', storm: '필살기 대방출', spurt: '스퍼트', duel: '경합', climb: '언덕 오르막', tired: '지침', dash: '대시', bump: '부딪힘', turn: '방향 전환', flip: '결승선 바꾸기', coins: '배당 소나기', bear: '폭락 곰', bull: '급등 황소', halt: '서킷브레이커' };
const PROB = { S: .9, A: .75, B: .6, C: .45, D: .3, E: .15 }, GP = { S: 6, A: 5, B: 4, C: 3, D: 2, E: 1, F: 0 };
const MARKS = ['◎', '○', '▲', '△'], GOAL = 20000;
let races = [], updatedAt = 0, view = null, sort = 'gate', stopReplay = () => {};
const picksOn = Picks.on;
let marks = {}; try { marks = JSON.parse(localStorage.getItem('samrorong-marks')) || {}; } catch {}

/* ---------- 계산 ---------- */
const kst = ms => new Date(ms + 9 * 36e5), two = n => String(n).padStart(2, '0');
const time = r => { const d = kst(r.startAtMs); return `${two(d.getUTCHours())}:${two(d.getUTCMinutes())}`; };
const day = r => { const d = kst(r.startAtMs); return `${d.getUTCMonth() + 1}/${d.getUTCDate()}(${'일월화수목금토'[d.getUTCDay()]})`; };
const regular = r => r.regular === true; // server.mjs가 사암증권 기준으로 표시한다
const title = r => regular(r) ? '정규 경기' : '시범 경기';
const DIST = '2,000m'; // 사암증권 경기 규칙에 정해진 거리. 모든 경기가 같다 (경기 데이터에는 따로 없다)
const course = r => `${DIST} · ${WX[r.course?.weather] || '날씨 미정'} · 주로 ${GD[r.course?.ground] || '미정'}`;
const name = h => (HORSES[h.key] || [h.key])[0], style = h => (HORSES[h.key] || [])[1] || '';
// 돌발 행동 확률: 앞 절반과 뒤 절반에 한 번씩 굴린다. 경찰은 로켓이 있을 때만. 필살기는 컨디션으로 정해진다.
const act = h => h.ch && !['normal', 'black', 'white'].includes(h.key) && !h.calm ? 1 - (1 - (PROB[h.ch] || 0)) ** 2 : null;
const skillRate = c => [50, 60, 70, 80, 90][c - 1];
const done = r => r.status === 'settled' && r.result;
const state = r => r.status === 'cancelled' ? '취소' : done(r) ? '결과 확정' : Date.now() >= r.startAtMs ? '결과 대기' : Date.now() >= r.closeAtMs ? '마감' : '발주 전';
function prep(list) {
  const n = {};
  for (const r of list) {
    n[r.raceDate] = r.no = (n[r.raceDate] || 0) + 1;
    r.lineup.forEach((h, i) => { h.gate = i + 1; h.calm = h.key === 'police' && !r.lineup.some(x => x.key === 'rocket'); h.odds = h.oddsX100 / 100; h.cap = h.oddsX100 >= 1999; });
    // 인기는 단승 배당이 낮은 순서. 배당은 19.99배가 상한이라 거기 걸린 말끼리는 순위를 알 수 없어 '하위 인기'로 묶는다.
    const low = r.lineup.filter(h => h.cap), left = Math.max(0, 1 - r.lineup.reduce((a, h) => a + (h.cap ? 0 : .9 / h.odds), 0));
    r.lineup.forEach(h => { h.pop = h.cap ? null : 1 + r.lineup.filter(x => x.odds < h.odds).length; h.est = h.cap ? Math.min(4.5, left / low.length * 100) : 90 / h.odds; }); // est: 배당(환급률 90%)으로 되짚은 추정 승률(%)
    if (done(r)) r.lineup.forEach(h => { h.dq = r.result.dq.includes(h.id); h.rank = r.result.winners.includes(h.id) ? 1 : r.result.order.indexOf(h.id) + 1; h.sec = r.result.finish[h.id]; });
  }
  return list;
}
const power = h => (GP[h.sp] ?? 0) * 1.4 + (GP[h.st] ?? 0) + (act(h) ?? 0) * (EFFECT[h.key]?.[2] ?? 0) * 3 + h.cond * .6;
const byPop = (a, b) => a.odds - b.odds || a.gate - b.gate, popN = h => h.pop ? `${h.pop}번 인기` : '하위 인기', fave = r => [...r.lineup].sort(byPop)[0];
const boss = () => picksOn && Picks.admin.on(), estN = h => h.cap ? `<small>약</small> ${h.est.toFixed(1)}%<br><small>4.5% 이하</small>` : h.est.toFixed(1) + '%'; // 추정 승률은 관리자에게만
const TIPS = [
  { id: 'data', name: '승률박사', kind: '데이터파', key: 'office', how: '단승 배당이 낮은 순서로 고르고, 같으면 능력 점수를 봅니다.', f: h => power(h) / 1e4 - h.odds },
  { id: 'power', name: '등급감정사', kind: '능력파', key: 'veteran', how: '스피드 1.4배, 스태미나, 컨디션을 점수로 더하고, 돌발 행동이 이로우면 더하고 해로우면 뺍니다.', f: power },
  { id: 'cond', name: '조교요정', kind: '컨디션파', key: 'effort', how: '컨디션이 좋은 말부터 고르고, 같으면 능력 점수를 봅니다.', f: h => h.cond * 100 + power(h) },
  { id: 'upset', name: '한방인생', kind: '이변파', key: 'electric', how: '배당 8배 이상인 말 가운데 배당이 낮은 순서로 고르고, 같으면 능력 점수를 봅니다.', f: h => (h.odds >= 8 ? 1000 : 0) - h.odds + power(h) / 1e4 },
];
const picks = (t, r) => [...r.lineup].sort((a, b) => t.f(b) - t.f(a) || a.gate - b.gate).slice(0, 4);
const record = t => {
  const s = { n: 0, win: 0, top: 0, back: 0 };
  for (const r of races.filter(done)) { const h = picks(t, r)[0]; s.n++; if (h.rank === 1) { s.win++; s.back += h.odds; } if (h.rank <= 3 && !h.dq) s.top++; }
  return s;
};
const pct = (a, b) => b ? Math.round(a / b * 100) + '%' : '-';
const nextRace = () => races.find(r => !['cancelled', 'settled'].includes(r.status) && r.startAtMs > Date.now());
const latest = () => races.filter(done).at(-1);
const byGate = (r, n) => r.lineup.find(h => h.gate === n);
const winnerOf = r => r.lineup.find(h => h.rank === 1);

/* ---------- 조각 ---------- */
const badge = gate => { const [bg, fg] = FRAME[frameOf(gate) - 1]; return `<span class="f" style="background:${bg};color:${fg}">${gate}</span>`; };
const grade = g => `<span class="g g${esc(g || '')}">${esc(g || '-')}</span>`;
const cond = n => `<span class="cond" role="img" aria-label="컨디션 5점 중 ${+n}점"><b>${'●'.repeat(n)}</b>${'●'.repeat(5 - n)}</span>`;
const cell = h => `<td class="name"><a href="#horse-${esc(h.key)}">${horse(h.key, h.gate)}<span><b>${esc(name(h))}</b><small>${esc(style(h))}</small></span></a></td>`;
const ticket = list => `<div class="ticket">${list.map((h, i) => `<div>${MARKS[i]} <b>${h.gate}</b> ${esc(name(h))}</div>`).join('')}</div>`;
function scene(r) {
  const hs = [...r.lineup].sort(byPop).slice(0, 5);
  const pos = [[590, 176, 2], [400, 158, 1.8], [225, 180, 1.9], [745, 145, 1.5], [60, 150, 1.6]];
  const crowd = Array.from({ length: 150 }, (_, i) => `<circle cx="${(i % 50) * 18 + (i / 50 | 0) * 6 + 4}" cy="${92 + (i / 50 | 0) * 17 + (i * 7) % 5}" r="4" fill="${['#f7d9b8', '#e25b5b', '#fff', '#4b6fd1', '#ffd34d'][i * i % 7 % 5]}"/>`).join('');
  return `<svg viewBox="0 0 900 440" preserveAspectRatio="xMidYMid slice" aria-hidden="true"><defs><linearGradient id="sky" x2="0" y2="1"><stop stop-color="#5db7ea"/><stop offset="1" stop-color="#d5f0fb"/></linearGradient><linearGradient id="turf" x2="0" y2="1"><stop stop-color="#7cc05f"/><stop offset="1" stop-color="#3f8f3b"/></linearGradient></defs>
<rect width="900" height="200" fill="url(#sky)"/><path d="M0 40h900l-30-26H30z" fill="#e9eef5"/><path d="M0 40h900v10H0z" fill="#b8c3d3"/><rect y="78" width="900" height="70" fill="#56617a"/>${crowd}
<path d="M120 50v90M330 50v90M560 50v90M780 50v90" stroke="#dfe5ee" stroke-width="7"/><path d="M0 146h900v34H0z" fill="#2f7a3a"/><rect y="176" width="900" height="264" fill="url(#turf)"/>
<path d="M0 205h900M0 260h900M0 330h900" stroke="#ffffff22" stroke-width="16"/><path d="M0 184h900" stroke="#fff" stroke-width="6"/><path d="${Array.from({ length: 16 }, (_, i) => `M${i * 60 + 10} 184v22`).join('')}" stroke="#fff" stroke-width="4"/>
${hs.map((h, i) => [h, pos[i]]).sort((a, b) => a[1][1] - b[1][1]).map(([h, [x, y, s]]) => `<g transform="translate(${x} ${y}) scale(${s})"><ellipse cx="50" cy="66" rx="38" ry="5" fill="#1d4d2566"/>${horseBody(h.key, h.gate, true)}</g>`).join('')}</svg>`;
}
const raceLink = r => `<a href="#race-${r.id}" class="${state(r) === '취소' ? 'off' : ''} ${view?.id === r.id ? 'on' : ''}"><b>${r.no}R</b> ${time(r)}<small>${state(r)}</small></a>`;

/* ---------- 화면 ---------- */
function home() {
  const next = nextRace(), r = next || latest() || races.at(-1);
  if (!r) return '<p class="wrap load">아직 기록된 경기가 없어요.</p>';
  const last = latest(), fav = [...r.lineup].sort(byPop), others = races.filter(x => x !== r && state(x) === '발주 전').slice(0, 4);
  const mine = races.filter(x => done(x) && Object.values(marks[x.id] || {}).includes('◎')), mineHit = mine.filter(x => marks[x.id][winnerOf(x)?.gate] === '◎').length;
  const tips = TIPS.map(t => ({ t, s: record(t) }));
  const board = (head, val, order) => `<div><h3>${head}</h3><ol>${[...tips].sort((a, b) => order(b.s) - order(a.s)).slice(0, 3).map(({ t, s }) => `<li><a href="#tips"><i>${1 + tips.filter(x => order(x.s) > order(s)).length}</i><b>${t.name}</b><em>${val(s)}</em></a></li>`).join('')}</ol></div>`;
  return `<div class="heroband"><div class="wrap cols"><div>
<a class="hero" href="#race-${r.id}">${scene(r)}<div class="cap"><div><h1>${day(r)} ${r.no}R ${title(r)}</h1><p>${time(r)} 발주 · ${course(r)} · ${r.lineup.length}마리</p></div><div class="count">${next ? `<small>발주까지</small><span data-count="${r.startAtMs}"></span>` : `<small>경기 상태</small>${state(r)}`}</div></div></a>
${last ? `<div class="ticker"><b>결과 속보</b><a href="#race-${last.id}-result">${day(last)} ${last.no}R 1착 ${winnerOf(last).gate}번 ${esc(name(winnerOf(last)))}, 단승 ${winnerOf(last).odds.toFixed(1)}배</a></div>` : ''}</div>
<aside class="box"><a class="newbie" href="#guide">경마가 처음이세요? 입문 안내 보기 ›</a><h2>나의 예상 기록</h2><div>${picksOn ? `<label class="nick">내 닉네임<input id="my-name" maxlength="12" autocomplete="nickname" placeholder="한 번만 적으면 돼요" data-nick value="${esc(Picks.name())}"></label><p class="note" id="nick-msg" role="status">${Picks.name() ? '예상과 댓글에 자동으로 들어가요.' : '적어 두면 예상과 댓글에 자동으로 들어가요.'}</p>` : ''}<div class="row"><span>◎ 적중</span><span class="big">${mineHit}<small style="font-size:15px"> / ${mine.length}경기</small></span></div>
<div class="row"><span>인을 찍은 경기</span><b>${Object.values(marks).filter(m => Object.keys(m).length).length}경기</b></div>${picksOn ? '<div class="row"><span>이번 주 예상왕</span><a href="#tips"><b id="weekking">확인 중</b></a></div>' : ''}<p class="note">출마표에서 ◎○▲△를 찍으면 이 브라우저에 저장되고, 결과가 나오면 자동으로 채점돼요.</p><p style="margin-top:12px"><a class="btn b" href="#race-${r.id}" style="width:100%">${next ? '다음 경기 예상하기' : '경기 보기'}</a></p></div></aside></div></div>
<div class="wrap cols"><div>
<section><h2>주목 레이스</h2><div class="panel"><div class="feat"><div class="pic">${horse(fav[0].key, fav[0].gate)}<b>1번 인기 ${esc(name(fav[0]))}</b></div><div class="in"><h3>${r.no}R ${title(r)} 단승 배당</h3><table class="odds">${fav.slice(0, 4).map(h => `<tr><td>${popN(h)}</td><td><b>${esc(name(h))}</b></td><td>${h.odds.toFixed(1)}배</td></tr>`).join('')}</table>${picksOn ? '<p id="votetop"></p>' : ''}<p style="margin-top:10px"><a class="btn" href="#race-${r.id}-tips">예상가 4명의 예상 보기</a></p></div></div>
${others.length ? `<div class="mini">${others.map(x => `<a href="#race-${x.id}"><b>${x.no}R ${title(x)}</b><br>${day(x)} ${time(x)} · ${DIST}<br>${esc(name(fave(x)))} ${fave(x).odds.toFixed(1)}배</a>`).join('')}</div>` : ''}</div></section>
<section><h2>지난 레이스 적중 정보</h2><div class="panel">${races.filter(done).slice(-3).reverse().map(hitCard).join('') || '아직 끝난 경기가 없어요.'}</div></section>
</div><aside><section><h2>주목할 말</h2><div class="box">${fav.slice(0, 5).map(h => `<a class="row" style="padding-inline:12px" href="#horse-${esc(h.key)}">${horse(h.key, h.gate).replace('class="', 'style="width:62px" class="')}<span style="flex:1"><b>${esc(name(h))}</b><br><small>${esc(style(h))} · 컨디션 ${h.cond}</small></span><b class="hot" style="text-align:right">${h.odds.toFixed(1)}배${boss() ? `<br><small>승률 ${h.est.toFixed(1)}%</small>` : ''}</b></a>`).join('')}</div></section>
<section><h2>경기 일정</h2><div class="box"><div>${races.some(regular) ? '' : '<p class="note" style="margin:0 0 6px">지금은 시범 경기 기간이에요.</p>'}월·수·금·일요일<br><b class="big" style="font-size:24px">14:00, 18:00</b><p class="note">12마리가 달리고 명단은 전날 나와요. 마감은 발주 2분 전이에요.</p></div></div></section></aside></div>
<div class="wrap ${picksOn ? 'both' : ''}">${picksOn ? '<section><h2>사람들 예상</h2><div class="box" id="recent"><p class="note" style="padding:12px">예상을 불러오고 있어요.</p></div><p class="note"><a href="#tips">방문자 랭킹 보기</a></p></section>' : ''}<section><h2>예상가 랭킹</h2><div class="rank">${board('단승 회수율', s => pct(s.back, s.n), s => s.back / (s.n || 1))}${board('◎ 1착 적중', s => `${s.win} / ${s.n}`, s => s.win)}${board('◎ 3착 이내', s => `${s.top} / ${s.n}`, s => s.top)}</div><p class="note">끝난 ${races.filter(done).length}경기에 같은 계산식을 거꾸로 적용한 성적이에요. 경기 수가 적을 때는 참고만 하세요.</p></section></div>`;
}
function hitCard(r) {
  const w = winnerOf(r), hits = TIPS.filter(t => picks(t, r)[0] === w), t = hits[0] || TIPS.find(t => picks(t, r).includes(w)) || TIPS[0], p = picks(t, r);
  return `<div class="hit"><header><span class="r">${r.no}R</span><div style="flex:1"><b>${title(r)}</b><br><small>${day(r)} ${time(r)} · ${course(r)}</small></div><b class="hot">${hits.length ? `${hits.length}명 ◎ 적중` : '◎ 적중 없음'}</b></header><div class="in">${horse(w.key, w.gate)}<div><b class="first">1착 ${h1(w)}</b><br>${popN(w)} · 단승 <b class="hot">${w.odds.toFixed(1)}배</b><ul class="placed">${r.lineup.filter(h => h !== w && !h.dq && h.rank <= 3).sort((a, b) => a.rank - b.rank).map(h => `<li>${horse(h.key, h.gate)}<b>${h.rank}착</b> ${h1(h)} <small>${popN(h)}</small></li>`).join('')}</ul></div><div>${ticket(p)}<small>${t.name}의 예상${hits.includes(t) ? ' (적중)' : ''}</small></div><a class="btn g" href="#race-${r.id}-replay">리플레이</a></div></div>`;
}
function racesPage() {
  const days = [...new Set(races.map(r => r.raceDate))].reverse();
  return `<div class="wrap">${days.map(d => `<section><h2>${day(races.find(r => r.raceDate === d))}</h2><div class="scroll"><table class="tb"><tr><th>레이스</th><th>발주</th><th>구분</th><th>거리 · 마장</th><th>상태</th><th>1번 인기 / 1착</th><th></th></tr>${races.filter(r => r.raceDate === d).map(r => { const w = done(r) ? winnerOf(r) : fave(r); return `<tr><td><span class="r">${r.no}R</span></td><td><b>${time(r)}</b></td><td style="white-space:nowrap">${title(r)}</td><td style="white-space:nowrap">${course(r)}</td><td style="white-space:nowrap">${state(r)}</td><td style="white-space:nowrap">${r.status === 'cancelled' ? esc(r.cancelReason) : `${done(r) ? '1착 ' : ''}${w.gate}번 ${esc(name(w))} ${w.odds.toFixed(1)}배`}</td><td><a class="btn g" style="white-space:nowrap" href="#race-${r.id}${done(r) ? '-result' : ''}">${done(r) ? '결과' : '출마표'}</a></td></tr>`; }).join('')}</table></div></section>`).join('')}</div>`;
}
function racePage(r, tab) {
  const tabs = [['', '출마표'], ['tips', '예상'], ...(picksOn ? [['talk', '댓글']] : []), ...(done(r) ? [['result', '결과'], ['replay', '리플레이']] : [])];
  if (!tabs.some(t => t[0] === tab)) tab = '';
  const body = { '': entry, tips: tipsTab, result: resultTab, talk: () => '<section><h2>응원과 감상</h2><div id="talk" class="panel">댓글을 불러오고 있어요.</div></section>', replay: () => '<div id="replay"><p class="load">리플레이를 불러오고 있어요.</p></div>' }[tab](r);
  return `<div class="wrap"><div class="rh"><span class="r">${r.no}R</span><div><h1>${title(r)}</h1><p>${day(r)} ${time(r)} 발주 · ${course(r)} · ${r.lineup.length}마리</p></div><div class="count" style="margin-left:auto">${state(r) === '발주 전' || state(r) === '마감' ? `<small>발주까지</small><span data-count="${r.startAtMs}"></span>` : state(r)}</div></div>${r.cancelReason ? `<p class="note">취소 사유: ${esc(r.cancelReason)}</p>` : ''}
${newsBoard(r, tab)}
<div class="tabs">${tabs.map(([k, l]) => `<a class="${k === tab ? 'on' : ''}" href="#race-${r.id}${k && '-' + k}">${l}</a>`).join('')}</div>${body}</div>`;
}
function entry(r) {
  const S = { gate: ['마번순', (a, b) => a.gate - b.gate], pop: ['인기순', byPop], power: ['능력순', (a, b) => power(b) - power(a)], cond: ['컨디션순', (a, b) => b.cond - a.cond || byPop(a, b)] };
  const PS = popSums(entries()), m = marks[r.id] || {}, locked = !['발주 전'].includes(state(r));
  return `<div class="tools">${Object.entries(S).map(([k, [l]]) => `<button class="chip ${k === sort ? 'on' : ''}" data-sort="${k}">${l}</button>`).join('')}</div>
<div class="scroll"><table class="tb"><tr><th>마번</th><th class="name">말</th><th>내 예상</th><th>스피드</th><th>스태미나</th><th>돌발</th><th>컨디션</th>${boss() ? '<th>추정 승률<br><small>관리자만</small></th>' : ''}<th>단승</th><th>인기</th><th>인기별<br>실제 승률</th>${picksOn ? '<th>◎ 득표</th>' : ''}</tr>${[...r.lineup].sort(S[sort][1]).map(h => `<tr><td>${badge(h.gate)}</td>${cell(h)}<td>${locked ? m[h.gate] || '-' : `<select class="mk" id="mk-${r.id}-${h.gate}" data-mark="${h.gate}" aria-label="${esc(name(h))} 내 예상">${['', ...MARKS].map(x => `<option value="${x}" ${m[h.gate] === x ? 'selected' : ''}>${x || '-'}</option>`).join('')}</select>`}</td><td>${grade(h.sp)}</td><td>${grade(h.st)}</td><td>${act(h) == null ? '없음' : `<b class="${EFFECT[h.key]?.[2] > 0 ? 'good' : 'bad'}">${Math.round(act(h) * 100)}%</b>`}</td><td>${cond(h.cond)}</td>${boss() ? `<td>${estN(h)}</td>` : ''}<td class="${h.pop && h.pop <= 3 ? 'hot' : ''}">${h.odds.toFixed(1)}</td><td>${h.pop ?? '하위'}</td><td style="white-space:nowrap">${pct(PS[(h.pop || 13) - 1]?.w, PS[(h.pop || 13) - 1]?.n)} <small>(${PS[(h.pop || 13) - 1]?.w ?? 0}/${PS[(h.pop || 13) - 1]?.n ?? 0})</small></td>${picksOn ? `<td data-vote="${h.gate}"></td>` : ''}</tr>`).join('')}</table></div>
${picksOn ? '<p class="note"><b id="votesum"></b></p>' : ''}<p class="note">인기별 실제 승률은 지금까지 끝난 ${races.filter(done).length}경기에서 그 인기 순위의 말이 1착한 비율이에요. 괄호는 1착 수와 출주 수이고, 3착률은 <a href="#stats">분석</a>에 있어요. 하위는 배당이 상한인 20.0배라 서로 순위를 알 수 없는 말이에요.</p>${boss() ? '<p class="note">추정 승률은 관리자에게만 보여요. 사암증권이 준 값이 아니라 단승 배당으로 계산한 값이고, 배당이 상한인 말은 남은 확률을 똑같이 나눈 평균이에요.</p>' : ''}<p class="note">돌발은 돌발 행동이 나올 확률이에요. 파란색은 이로운 것, 빨간색은 해로운 것이고, 자세한 효과는 <a href="#skills">필살기 정리</a>에 있어요. 내 예상은 ◎부터 △까지 한 마리씩, 발주 2분 전까지 찍을 수 있어요.</p>`;
}
function tipsTab(r) {
  const groups = ['도주', '선행', '선입', '추입'].map(s => [s, r.lineup.filter(h => style(h) === s)]), pts = {};
  TIPS.forEach(t => picks(t, r).forEach((h, i) => pts[h.gate] = (pts[h.gate] || 0) + [5, 3, 2, 1][i]));
  const all = Object.entries(pts).sort((a, b) => b[1] - a[1]).slice(0, 5), lead = groups[0][1].length;
  return `<section><h2>예상가의 인</h2><div class="yoso">${TIPS.map(t => { const p = picks(t, r), s = record(t); return `<div><h3>${t.name}<small>${t.kind}</small></h3><p class="pt"><b>예상 포인트</b><br>${t.how} 이번 ◎는 ${h1(p[0])}예요.</p>${ticket(p)}<p class="note" style="margin:0 12px 12px">◎ 1착 ${s.win}/${s.n} · 단승 회수율 ${pct(s.back, s.n)}</p></div>`; }).join('')}</div></section>
${picksOn ? `<section id="crowd"><h2>방문자 예상</h2><div id="crowdbox" class="panel">방문자 예상을 불러오고 있어요.</div></section>` : ''}
<section><h2>종합 지지도</h2><div class="panel">${all.map(([g, p]) => { const h = byGate(r, +g); return `<div class="row"><span style="width:140px">${badge(h.gate)} <b>${esc(name(h))}</b></span><span style="flex:1;background:#dedcd3"><span style="display:block;height:18px;background:var(--red);width:${p / 20 * 100}%"></span></span><b>${p}점</b></div>`; }).join('')}<p class="note">◎ 5점, ○ 3점, ▲ 2점, △ 1점으로 더했어요. 만점은 20점이에요.</p></div></section>
${groundBox(r)}<section><h2>전개 예상</h2><div class="pace">${[...groups].reverse().map(([s, hs]) => `<div><b>${s}</b>${hs.map(h => `${horse(h.key, h.gate)}<p>${esc(name(h))}</p>`).join('')}</div>`).join('')}</div><p class="note">오른쪽이 앞이에요. 도주마가 ${lead}마리라 ${lead >= 4 ? '초반 선두 다툼이 치열할 수 있어요.' : lead <= 1 ? '앞이 느긋하게 흐를 수 있어요.' : '보통 흐름이 예상돼요.'} 각질만 보고 나눈 그림이에요.</p></section>`;
}
const h1 = h => `${h.gate}번 ${esc(name(h))}`;
function resultTab(r) {
  const hs = [...r.lineup].sort((a, b) => a.dq - b.dq || a.rank - b.rank), w = hs[0];
  return `<section><h2>전체 착순</h2><div class="scroll"><table class="tb"><tr><th>착순</th><th>마번</th><th class="name">말</th><th>타임</th><th>1착과 차이</th><th>인기</th><th>단승</th><th>컨디션</th><th>내 예상</th></tr>${hs.map(h => `<tr class="${h.dq ? '' : ['', 'top', 'top2', 'top3'][h.rank] || ''}"><td><b>${h.dq ? '실격' : h.rank}</b></td><td>${badge(h.gate)}</td>${cell(h)}<td>${h.sec == null ? '-' : h.sec.toFixed(3)}</td><td>${h.dq || h.sec == null || h === w ? '-' : '+' + (h.sec - w.sec).toFixed(3)}</td><td>${h.pop ?? '하위'}</td><td>${h.odds.toFixed(1)}</td><td>${h.cond}</td><td>${(marks[r.id] || {})[h.gate] || '-'}</td></tr>`).join('')}</table></div></section>
<section class="cols"><div class="box"><h2>배당과 적중</h2><div><div class="row"><span>단승 ${h1(w)}</span><b class="hot">${w.odds.toFixed(2)}배</b></div>${TIPS.map(t => { const p = picks(t, r), i = p.indexOf(w); return `<div class="row"><span>${t.name} ◎ ${h1(p[0])}</span><b>${i === 0 ? '<span class="hot">적중</span>' : i > 0 ? `1착 말에 ${MARKS[i]}` : '빗나감'}</b></div>`; }).join('')}</div></div>
<div class="box"><h2>결과 검증</h2><div><p>경기 전에 공개된 해시와 경기 후 공개된 시드를 맞춰 봐요.</p><p class="hash note">${esc(r.seedHash || '해시 없음')}</p><p style="margin-top:10px"><b id="verify" data-race="${r.id}">확인하는 중</b></p></div></div></section>`;
}
const tipsPage = () => `<div class="wrap"><section><h2>예상가 소개와 성적</h2><div class="yoso">${TIPS.map(t => { const s = record(t); return `<div><h3>${t.name}<small>${t.kind}</small></h3><div style="text-align:center;padding-top:10px">${horse(t.key, 0).replace('class="', 'style="width:130px" class="')}</div><p class="pt">${t.how}</p><div style="padding:0 14px 12px"><div class="row"><span>단승 회수율</span><b class="big">${pct(s.back, s.n)}</b></div><div class="row"><span>◎ 1착</span><b>${s.win} / ${s.n}</b></div><div class="row"><span>◎ 3착 이내</span><b>${s.top} / ${s.n}</b></div></div></div>`; }).join('')}</div><p class="note">회수율은 매 경기 ◎에 같은 금액을 걸었다고 치고, 표시된 단승 배당으로 계산했어요.</p></section>${picksOn ? '<section><h2>주간 예상왕</h2><div id="people" class="panel">랭킹을 계산하고 있어요.</div></section>' : ''}</div>`;
const runs = key => races.filter(done).flatMap(r => r.lineup.filter(h => h.key === key).map(h => ({ r, h }))).reverse();
const tally = key => { const a = runs(key); return { n: a.length, w: a.filter(x => x.h.rank === 1).length, t: a.filter(x => x.h.rank <= 3 && !x.h.dq).length, dq: a.filter(x => x.h.dq).length }; };
function horsesPage(q) {
  const list = Object.entries(HORSES).filter(([, v]) => !q || v.slice(0, 5).join(' ').includes(q));
  return `<div class="wrap"><section><h2>말 도감 ${q ? `“${esc(q)}” 검색 결과 ${list.length}마리` : '20마리'}</h2><div class="dex">${list.map(([k, v]) => { const t = tally(k); return `<a href="#horse-${k}">${horse(k, 0)}<b style="font-size:17px">${v[0]}</b><br><small>${v[1]} · ${t.n}전 ${t.w}승</small></a>`; }).join('') || '<p>찾는 말이 없어요. 이름이나 각질(도주, 선행, 선입, 추입)로 검색해 보세요.</p>'}</div></section></div>`;
}
function horsePage(k) {
  const v = HORSES[k], t = tally(k), [st, sp, ch] = v[2].split(','), up = races.filter(r => state(r) === '발주 전' && r.lineup.some(h => h.key === k));
  return `<div class="wrap"><div class="prof"><div class="pic">${horse(k, 0)}</div><div><h1 style="margin-bottom:10px">${v[0]}</h1><dl><dt>각질</dt><dd>${v[1]}</dd><dt>기본 등급</dt><dd>스피드 ${grade(sp)} 스태미나 ${grade(st)}</dd><dt>필살기</dt><dd><b>${v[3]}</b><br>${EFFECT[k][0]}</dd><dt>${['black', 'white'].includes(k) ? '특징' : '돌발 행동'}</dt><dd>${['black', 'white', 'normal'].includes(k) ? EFFECT[k][1] : `<b>${v[4]}</b> ${chance(ch)}%<br>${EFFECT[k][1]}`}</dd><dt>통산</dt><dd>${t.n}전 ${t.w}승 · 3착 이내 ${t.t}회 · 실격 ${t.dq}회</dd></dl></div></div>
${up.length ? `<section><h2>출주 예정</h2><div class="mini" style="margin:0">${up.map(r => { const h = r.lineup.find(h => h.key === k); return `<a href="#race-${r.id}"><b>${day(r)} ${time(r)} ${r.no}R</b><br>${DIST} · ${h.gate}번 · ${popN(h)} · ${h.odds.toFixed(1)}배</a>`; }).join('')}</div></section>` : ''}
${horseStats(k)}<section><h2>경기 기록</h2>${t.n ? `<div class="scroll"><table class="tb"><tr><th>경기</th><th>거리 · 마장</th><th>마번</th><th>착순</th><th>타임</th><th>인기</th><th>단승</th></tr>${runs(k).map(({ r, h }) => `<tr><td><a href="#race-${r.id}-result" style="color:var(--blue);font-weight:700;white-space:nowrap">${day(r)} ${r.no}R</a></td><td style="white-space:nowrap">${course(r)}</td><td>${badge(h.gate)}</td><td><b>${h.dq ? '실격' : h.rank}</b></td><td>${h.sec?.toFixed(3) ?? '-'}</td><td>${h.pop ?? '하위'}</td><td>${h.odds.toFixed(1)}</td></tr>`).join('')}</table></div>` : '<p>아직 완주 기록이 없어요.</p>'}</section></div>`;
}

/* ---------- 리플레이 ---------- */
async function replay(r) {
  const box = $('#replay'); let d;
  try { const res = await fetch(`data/replay/${r.id}.json`); if (!res.ok) throw 0; d = await res.json(); } catch { if (box.isConnected) box.innerHTML = '<p class="load">이 경기의 리플레이가 아직 저장되지 않았어요.</p>'; return; }
  if (!box.isConnected) return;
  const hs = r.lineup, by = Object.fromEntries(hs.map(h => [h.id, h])), end = (d.x.length - 1) * .2;
  const W = innerWidth < 600 ? 600 : 1000, outAt = {}; d.events.forEach(e => { if (e.k === 'out') outAt[e.id] = e.t / 10; });
  const text = e => { const h = by[e.id]; if (!h) return ''; const v = HORSES[h.key] || []; const more = e.k === 'skill' ? `, ${v[3]}` : e.k === 'event' && !['black', 'white', 'normal'].includes(h.key) ? `, ${v[4]}` : ''; const hit = (e.hit || []).map(i => by[i]).filter(Boolean).map(name).join(', '); return `${h.gate}번 ${name(h)} ${EV[e.k] || e.k}${more}${hit ? ` (상대: ${hit})` : ''}`; };
  box.innerHTML = `<div class="stage paused" id="stage" style="margin-top:12px"><svg viewBox="0 0 ${W} 400" role="img" aria-label="경주 리플레이"><rect width="1000" height="90" fill="#8fcdf0"/><path d="M0 90V62q120-34 250-8t260-6 250 4 240-6v44z" fill="#4f9560"/><rect y="86" width="1000" height="314" fill="#65ad55"/><g id="poles"></g><path d="M0 100h1000M0 388h1000" stroke="#fff" stroke-width="5"/><g id="pack"></g><g id="map"><rect x="60" y="14" width="${W - 120}" height="26" rx="13" fill="#17171acc"/>${hs.map(h => `<circle r="8" cy="27" id="dot${h.gate}" fill="${FRAME[frameOf(h.gate) - 1][0]}" stroke="#fff"/>`).join('')}<path d="M${W - 80} 14v26" stroke="#ffd52e" stroke-width="4"/></g></svg><p id="notice" role="status"></p></div>
<div class="ctl"><button class="btn" id="play">재생</button><input type="range" id="seek" aria-label="재생 위치" min="0" max="${end}" step="0.1" value="0"><span id="clock" style="font-variant-numeric:tabular-nums"></span>${[1, 2, 4].map(s => `<button class="chip ${s === 2 ? 'on' : ''}" data-speed="${s}">${s}배속</button>`).join('')}</div>
<div class="live"><div class="box"><h2>실시간 순위</h2><ol id="order"></ol></div><div class="box"><h2>경주 중계</h2><ol id="log"></ol></div></div>`;
  $('#pack').innerHTML = [...hs].sort((a, b) => d.y[60][a.gate - 1] - d.y[60][b.gate - 1]).map(h => `<g id="h${h.gate}"><ellipse cx="50" cy="66" rx="36" ry="4" fill="#1d4d2566"/>${horseBody(h.key, h.gate, true)}<text id="b${h.gate}" x="50" y="-26" text-anchor="middle" font-size="15" font-weight="900" fill="#1f2126" stroke="#fff" stroke-width="4" paint-order="stroke"></text></g>`).join('');
  const G = hs.map(h => ({ h, g: $(`#h${h.gate}`), b: $(`#b${h.gate}`), dot: $(`#dot${h.gate}`) }));
  let t = 0, on = false, speed = 2, prev = 0, raf = 0, spare = 0, shown = -1, ord = '';
  const flips = new Set(d.events.filter(e => e.k === 'flip').map(e => d.x.findIndex((a, i) => i && Math.abs(i * .2 - e.t / 10) < 2 && a.some((v, n) => Math.abs(v - d.x[i - 1][n]) > 200))));
  const NOTICE = { flip: '결승선 바꾸기! 순위가 뒤집혀요', halt: '서킷브레이커! 모두 잠깐 멈춰요', bear: '폭락 곰! 앞선 셋이 느려져요', bull: '급등 황소! 뒤처진 넷이 빨라져요', coins: '배당 소나기! 셋이 체력을 되찾아요', storm: '필살기 대방출! 다섯이 한꺼번에 써요' };
  const news = d.events.find(isNews); let lit = null;
  const draw = () => {
    const f = Math.min(t / .2, d.x.length - 1), i = Math.floor(f), j = Math.min(i + 1, d.x.length - 1), k = flips.has(j) ? 0 : f - i; // 결승선이 바뀌는 순간은 이어 그리지 않는다
    const X = hs.map((_, n) => d.x[i][n] + (d.x[j][n] - d.x[i][n]) * k), Y = hs.map((_, n) => d.y[i][n] + (d.y[j][n] - d.y[i][n]) * k);
    const gone = h => outAt[h.id] != null && t >= outAt[h.id], live = X.filter((_, n) => !gone(hs[n])), cam = Math.max(Math.min(Math.max(...(live.length ? live : X)), GOAL + 300) - W * 2, -500), px = x => (x - cam) * .38;
    G.forEach(({ h, g, b, dot }, n) => {
      g.setAttribute('transform', `translate(${px(X[n]) - 95} ${84 + Y[n] * 4}) scale(.95)`); g.style.opacity = gone(h) ? .35 : 1;
      dot.setAttribute('cx', 80 + Math.min(X[n], GOAL) / GOAL * (W - 160)); dot.style.opacity = gone(h) ? .3 : 1;
      const e = d.events.findLast(e => e.id === h.id && e.t / 10 <= t && t - e.t / 10 < 2); b.textContent = e ? EV[e.k] || e.k : '';
    });
    const nt = d.events.findLast(e => NOTICE[e.k] && e.t / 10 <= t && t - e.t / 10 < 4); $('#notice').textContent = nt ? NOTICE[nt.k] : '';
    const nw = !!news && t >= news.t / 10; if (nw !== lit) { lit = nw; light(r, nw ? news : null); }
    let p = ''; for (let m = Math.ceil(cam / 1000) * 1000; m < cam + 2700; m += 1000) p += m === GOAL ? `<path d="M${px(m)} 100v288" stroke="#fff" stroke-width="16"/><path d="M${px(m)} 100v288" stroke="#d2323a" stroke-width="16" stroke-dasharray="16"/>` : m >= 0 && m < GOAL ? `<path d="M${px(m)} 88v300" stroke="#ffffff30" stroke-width="5"/><text x="${px(m) + 8}" y="82" font-size="15" font-weight="700" fill="#fff">${m / GOAL * 100}%</text>` : '';
    $('#poles').innerHTML = p;
    const fin = h => h.sec != null && !h.dq && t >= h.sec, list = [...hs].sort((a, b) => gone(a) - gone(b) || fin(b) - fin(a) || (fin(a) ? a.sec - b.sec : X[b.gate - 1] - X[a.gate - 1]));
    const html = list.map((h, n) => `<li><b>${gone(h) ? '-' : n + 1}</b>${badge(h.gate)}<span>${esc(name(h))}</span><em>${gone(h) ? '이탈' : fin(h) ? h.sec.toFixed(2) : ''}</em></li>`).join(''); if (html !== ord) $('#order').innerHTML = ord = html;
    const c = d.events.filter(e => e.t / 10 <= t).length; if (c !== shown) { shown = c; $('#log').innerHTML = d.events.slice(0, c).reverse().map(e => `<li><b>${sec(e) || '속보'}</b>${esc(text(e))}</li>`).join('') || '<li>재생을 누르면 중계가 시작돼요.</li>'; }
    $('#clock').textContent = `${t.toFixed(1)} / ${end.toFixed(1)}초`; $('#seek').value = t;
  };
  // 첫 프레임의 시각은 누른 시각보다 이를 수 있어 음수를 막고, 탭을 떠났다 와도 건너뛰지 않게 한다
  const step = () => { if (!on) return; const now = performance.now(); cancelAnimationFrame(raf); t = Math.min(t + Math.min(Math.max(now - prev, 0), 250) / 1000 * speed, end); prev = now; draw(); if (t >= end) set(false); else raf = requestAnimationFrame(step); };
  const set = v => { on = v; $('#play').textContent = v ? '멈춤' : t >= end ? '다시 보기' : '재생'; $('#stage').classList.toggle('paused', !v); cancelAnimationFrame(raf); clearInterval(spare); if (v) { if (t >= end) t = 0; prev = performance.now(); raf = requestAnimationFrame(step); spare = setInterval(() => { if (!document.hidden && performance.now() - prev > 90) step(); }, 50); } }; // spare: 브라우저가 화면 갱신 신호를 주지 않을 때도 재생한다
  $('#play').onclick = () => set(!on);
  $('#seek').oninput = e => { t = +e.target.value; draw(); if (!on) set(false); };
  box.querySelectorAll('[data-speed]').forEach(b => b.onclick = () => { speed = +b.dataset.speed; box.querySelectorAll('[data-speed]').forEach(x => x.classList.toggle('on', x === b)); });
  stopReplay = () => { on = false; cancelAnimationFrame(raf); clearInterval(spare); };
  draw();
}
async function verify(r) {
  const el = $('#verify'); let msg = '아직 시드가 공개되지 않았어요.';
  if (r.seedSecret && r.seedHash) try { const b = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(r.seedSecret)); msg = [...new Uint8Array(b)].map(x => x.toString(16).padStart(2, '0')).join('') === r.seedHash ? '일치해요. 경기 전에 정해진 시드 그대로예요.' : '해시가 서로 달라요.'; } catch { msg = '이 브라우저에서는 확인할 수 없어요.'; }
  if (el?.isConnected) el.textContent = msg;
}

/* ---------- 방문자 예상 ---------- */
const when = ms => { const d = kst(ms); return `${d.getUTCMonth() + 1}/${d.getUTCDate()} ${two(d.getUTCHours())}:${two(d.getUTCMinutes())}`; };
// 마감 시각은 서버가 찍은 저장 시각(at)과 비교한다. 마감 뒤에 쓰거나 고친 예상은 보여주지 않는다.
const valid = (r, list) => list.filter(p => p.at < r.closeAtMs && p.picks.length && p.picks.every(g => byGate(r, g)));
const tallyVotes = list => { const v = {}; [...list].sort((a, b) => a.at - b.at).forEach(p => (v[p.picks[0]] ||= []).push(p.name)); return Object.entries(v).map(([g, who]) => ({ g: +g, n: who.length, who, p: Math.round(who.length / list.length * 100) })).sort((a, b) => b.n - a.n || a.g - b.g); };
// 누가 골랐는지 닉네임으로 보여준다. 많으면 앞의 몇 명만 보이고 누르면 모두 나온다
const voters = (who, max) => who.length <= max ? `<span class="who">${who.map(esc).join(', ')}</span>` : `<details class="who"><summary>${who.slice(0, max).map(esc).join(', ')} 외 ${who.length - max}명</summary>${who.slice(max).map(esc).join(', ')}</details>`;
async function showVotes(r) { // 출마표의 득표 칸과 홈의 한 줄을 채운다
  let v, total; try { const list = valid(r, await Picks.list(r.id, done(r))); v = tallyVotes(list); total = list.length; } catch { v = null; }
  document.querySelectorAll('[data-vote]').forEach(el => { const x = v?.find(x => x.g === +el.dataset.vote); el.innerHTML = !v ? '-' : x ? `<b>${x.n}표</b><br><small>${x.p}%</small><i class="vb"><i style="width:${x.p}%"></i></i>${voters(x.who, 2)}` : '<small>0표</small>'; });
  const sum = $('#votesum'); if (sum) sum.textContent = !v ? '방문자 득표를 불러오지 못했어요.' : total ? `방문자 ${total}명이 예상했어요.` : '아직 방문자 예상이 없어요. 예상 탭에서 첫 예상을 남겨 보세요.';
  const top = $('#votetop'); if (top && v?.length) { const ties = v.filter(x => x.n === v[0].n); top.innerHTML = `방문자 ◎ 1위 <b>${ties.slice(0, 3).map(x => esc(name(byGate(r, x.g)))).join(', ')}</b> · ${v[0].n}표 (${v[0].p}%)${ties.length === 1 ? voters(v[0].who, 3) : ''}`; }
}
async function crowd(r) {
  const box = $('#crowdbox'), open = state(r) === '발주 전'; let list, me = null;
  try { list = valid(r, await Picks.list(r.id)); me = Picks.uid(); } catch { if (box.isConnected) box.textContent = '방문자 예상을 불러오지 못했어요. 잠시 뒤 다시 열어 주세요.'; return; }
  if (!box.isConnected) return;
  const mine = list.find(p => p.uid === me), m = marks[r.id] || {}, start = mine?.picks || MARKS.map(k => +Object.keys(m).find(g => m[g] === k) || 0).filter(Boolean);
  const w = done(r) ? winnerOf(r).gate : 0;
  box.innerHTML = `${open ? `<form id="pf" class="pf"><label>닉네임<input id="pf-name" maxlength="12" required autocomplete="nickname" data-nick value="${esc(Picks.name() || mine?.name || '')}"></label>${MARKS.map((k, i) => `<label>${k}<select id="pf-${i}" ${i ? '' : 'required'}><option value="">${i ? '선택 안 함' : '1착 예상'}</option>${r.lineup.map(h => `<option value="${h.gate}" ${start[i] === h.gate ? 'selected' : ''}>${h1(h)}</option>`).join('')}</select></label>`).join('')}<label class="wide">한마디<input id="pf-note" maxlength="100" placeholder="이유나 응원을 적어 주세요 (선택)" value="${esc(mine?.note || '')}"></label><button class="btn">${mine ? '예상 고치기' : '예상 등록'}</button></form><p class="note" id="pf-msg" role="status">마감 전까지 몇 번이든 고칠 수 있어요. 닉네임과 한마디는 누구나 볼 수 있어요.</p>` : '<p class="note" style="margin:0 0 8px">예상이 마감됐어요.</p>'}
${list.length ? `<h3 style="margin-top:14px">말별 ◎ 득표 <small>(${list.length}명)</small></h3>` : ''}
${tallyVotes(list).map(({ g, n, p, who }) => `<div class="row vr"><span style="width:140px">${badge(+g)} <b>${esc(name(byGate(r, +g)))}</b></span><span style="flex:1;background:#dedcd3"><span style="display:block;height:18px;background:var(--blue);width:${p}%"></span></span><b>${n}표 (${p}%)</b>${voters(who, 5)}</div>`).join('')}
<ul class="says">${[...list].sort((a, b) => b.at - a.at).map(p => `<li><b>${esc(p.name)}</b>${p.uid === me ? ' <small>(나)</small>' : ''} ${w && p.picks[0] === w ? '<b class="hot">◎ 적중</b>' : ''}<small class="at">${when(p.at)}</small><div>${p.picks.map((g, i) => `<span>${MARKS[i]} ${h1(byGate(r, g))}</span>`).join('')}</div>${p.note ? `<p>${esc(p.note)}</p>` : ''}</li>`).join('') || '<li>아직 등록된 예상이 없어요.</li>'}</ul>`;
  $('#pf')?.addEventListener('submit', async e => {
    e.preventDefault();
    const msg = $('#pf-msg'), btn = $('#pf button'), picks = MARKS.map((_, i) => +$(`#pf-${i}`).value).filter(Boolean), nm = $('#pf-name').value.trim();
    if (state(r) !== '발주 전') return msg.textContent = '방금 마감돼서 등록할 수 없어요.';
    if (!nm) return msg.textContent = '닉네임을 적어 주세요.';
    if (new Set(picks).size !== picks.length) return msg.textContent = '같은 말을 두 번 고를 수 없어요.';
    btn.disabled = true; msg.textContent = '등록하고 있어요.';
    try { await Picks.save(r.id, nm, picks, $('#pf-note').value.trim()); await crowd(r); $('#pf-msg').textContent = '예상을 등록했어요.'; }
    catch { btn.disabled = false; msg.textContent = '등록하지 못했어요. 잠시 뒤 다시 눌러 주세요.'; }
  });
}
// 한 주는 월요일부터 일요일까지 (한국 시간)
const weekOf = ms => { const d = kst(ms); return Math.floor((ms + 9 * 36e5) / 864e5) - (d.getUTCDay() + 6) % 7; };
const weekName = w => { const f = n => { const d = new Date(n * 864e5); return `${d.getUTCMonth() + 1}/${d.getUTCDate()}`; }; return `${f(w)}~${f(w + 6)}`; };
let period = 'now';
async function board(rs) {
  const who = {};
  await Promise.all(rs.map(async r => { for (const p of valid(r, await Picks.list(r.id, true))) { const h = byGate(r, p.picks[0]), s = who[p.uid] ||= { n: 0, win: 0, back: 0, at: 0, log: [] }; s.n++; s.log.push({ r, h }); if (h.rank === 1) { s.win++; s.back += h.odds; } if (p.at > s.at) { s.at = p.at; s.name = p.name; } } }));
  const list = Object.values(who).sort((a, b) => b.win - a.win || b.back / b.n - a.back / a.n || b.n - a.n);
  list.forEach((s, i) => { const q = list[i - 1]; s.rank = q && q.win === s.win && q.back / q.n === s.back / s.n && q.n === s.n ? q.rank : i + 1; });
  return list;
}
const inWeek = back => { const w = weekOf(Date.now()) - back * 7; return races.filter(r => done(r) && weekOf(r.startAtMs) === w); };
// 한 사람이 ◎를 찍은 경기 목록. 적중한 것, 최근 것 순서로 세 개를 보이고 나머지는 접는다
function pickLog(log) {
  const li = [...log].sort((a, b) => (b.h.rank === 1) - (a.h.rank === 1) || b.r.startAtMs - a.r.startAtMs).map(({ r, h }) => `<li><b class="${h.rank === 1 ? 'hot' : 'miss'}">${h.rank === 1 ? '적중' : '빗나감'}</b> <a href="#race-${r.id}-result">${day(r)} ${time(r)} ${r.no}R</a> ◎ ${h1(h)}${h.rank === 1 ? ` ${h.odds.toFixed(1)}배` : ` (1착 ${h1(winnerOf(r))})`}</li>`);
  return `<ul class="plog">${li.slice(0, 3).join('')}</ul>${li.length > 3 ? `<details class="who"><summary>나머지 ${li.length - 3}경기 보기</summary><ul class="plog">${li.slice(3).join('')}</ul></details>` : ''}`;
}
async function people() {
  const box = $('#people'), rs = period === 'now' ? inWeek(0) : period === 'last' ? inWeek(1) : races.filter(done).slice(-30), w = weekOf(Date.now());
  const tabs = `<div class="tools" style="padding-top:0">${[['now', `이번 주 (${weekName(w)})`], ['last', `지난주 (${weekName(w - 7)})`], ['all', '최근 30경기']].map(([k, l]) => `<button class="chip ${k === period ? 'on' : ''}" data-period="${k}">${l}</button>`).join('')}</div>`;
  let top; const mine = period;
  try { top = await board(rs); } catch { if (box.isConnected) box.innerHTML = tabs + '랭킹을 불러오지 못했어요. 잠시 뒤 다시 열어 주세요.'; return; }
  if (!box.isConnected || mine !== period) return;
  const king = top.filter(s => s.rank === 1 && s.win);
  box.innerHTML = tabs + (king.length && period !== 'all' ? `<p class="king">${period === 'now' ? '현재 선두' : '지난주 예상왕'} <b>${king.slice(0, 3).map(s => esc(s.name)).join(', ')}</b></p>` : '') + (top.length ? `<table class="tb" style="background:#fff"><tr><th>순위</th><th class="name">닉네임</th><th>◎ 적중</th><th>단승 회수율</th></tr>${top.slice(0, 20).map(s => `<tr class="${s.rank === 1 && s.win ? 'top' : ''}"><td>${s.rank}</td><td class="name">${esc(s.name)}</td><td>${s.win} / ${s.n}</td><td>${pct(s.back, s.n)}</td></tr><tr class="sub"><td></td><td colspan="3">${pickLog(s.log)}</td></tr>`).join('')}</table>` : '<p>끝난 경기에 등록된 예상이 아직 없어요.</p>') + `<p class="note">끝난 ${rs.length}경기 기준이에요. ◎ 적중이 많은 순서이고, 같으면 회수율이 높은 쪽이 앞이에요. 매주 월요일에 새로 시작해요.</p>`;
}
// 홈: 아직 안 끝난 경기와 최근 끝난 10경기에서 방문자가 남긴 예상을 새것부터 보여준다
async function recent() {
  const box = $('#recent'), rs = [...races.filter(r => !done(r) && r.status !== 'cancelled'), ...races.filter(done).slice(-10)]; let all;
  try { all = (await Promise.all(rs.map(async r => valid(r, await Picks.list(r.id, done(r))).map(p => ({ r, p }))))).flat().sort((a, b) => b.p.at - a.p.at); } catch { if (box.isConnected) box.innerHTML = '<p class="note" style="padding:12px">예상을 불러오지 못했어요. 잠시 뒤 다시 열어 주세요.</p>'; return; }
  if (!box.isConnected) return;
  const row = ({ r, p }) => { const [h, ...rest] = p.picks.map(g => byGate(r, g)), res = !done(r) ? '<em>결과 전</em>' : h.rank === 1 ? '<em class="hot">적중</em>' : `<em>${h.dq ? '실격' : h.rank + '착'}</em>`; return `<li><a href="#race-${r.id}-tips">${horse(h.key, h.gate)}<span><b>${esc(p.name)}</b> <small>${day(r)} ${time(r)} ${r.no}R</small><br>◎ ${h1(h)}${rest.length ? `<br><small>${rest.map((x, i) => `${MARKS[i + 1]} ${esc(name(x))}`).join(' ')}</small>` : ''}</span>${res}</a></li>`; };
  box.innerHTML = all.length ? `<ul class="recent">${all.slice(0, 3).map(row).join('')}</ul>${all.length > 3 ? `<details class="who"><summary>예상 ${Math.min(all.length, 30) - 3}개 더 보기</summary><ul class="recent">${all.slice(3, 30).map(row).join('')}</ul></details>` : ''}` : '<p class="note" style="padding:12px">최근 경기에 남긴 예상이 아직 없어요. 경기의 예상 탭에서 첫 예상을 남겨 보세요.</p>';
}
async function weekKing() {
  const el = $('#weekking'); let t = '아직 적중한 방문자가 없어요.';
  try { const k = (await board(inWeek(0))).filter(s => s.rank === 1 && s.win); if (k.length) t = `${k.slice(0, 2).map(s => s.name).join(', ')} (${k[0].win}회 적중)`; } catch { t = '불러오지 못했어요.'; }
  if (el.isConnected) el.textContent = t;
}

/* ---------- 댓글 ---------- */
let talkTimer = 0;
async function talk(r) {
  const box = $('#talk'); let list, last = '';
  const draw = () => { const el = $('#msgs'); if (el) el.innerHTML = list.map(m => `<li><b>${esc(m.name)}</b>${m.uid === Picks.uid() ? ` <button class="del" data-del="${esc(m.id)}">지우기</button>` : ''}<small class="at">${when(Date.parse(m.at))}</small><p>${esc(m.text)}</p></li>`).join('') || '<li>아직 댓글이 없어요. 첫 응원을 남겨 보세요.</li>'; };
  try { list = await Picks.talk.list(r.id); } catch (e) { if (box.isConnected) box.textContent = e.message === '403' ? '댓글창은 준비 중이에요.' : '댓글을 불러오지 못했어요. 잠시 뒤 다시 열어 주세요.'; return; }
  if (!box.isConnected) return;
  last = list[0]?.at || '';
  box.innerHTML = `<form id="tf" class="pf"><label>닉네임<input id="tf-name" maxlength="12" required autocomplete="nickname" data-nick value="${esc(Picks.name())}"></label><label class="wide" style="grid-column:span 3">댓글<input id="tf-text" maxlength="200" required autocomplete="off" placeholder="응원이나 감상을 적어 주세요"></label><button class="btn">남기기</button></form><p class="note" id="tf-msg" role="status">누구나 볼 수 있어요. 30초에 하나씩 쓸 수 있고, 내 댓글은 지울 수 있어요.</p><ul class="says" id="msgs"></ul>`;
  draw();
  const more = async () => { const add = await Picks.talk.list(r.id, last || undefined), have = new Set(list.map(m => m.id)); list = [...add.filter(m => !have.has(m.id)), ...list].slice(0, 200); last = list[0]?.at || last; if (box.isConnected) draw(); };
  $('#tf').addEventListener('submit', async e => {
    e.preventDefault();
    const msg = $('#tf-msg'), btn = $('#tf button'), nm = $('#tf-name').value.trim(), tx = $('#tf-text').value.trim();
    if (!nm || !tx) return msg.textContent = '닉네임과 댓글을 모두 적어 주세요.';
    btn.disabled = true;
    try { await Picks.talk.add(r.id, nm, tx); $('#tf-text').value = ''; msg.textContent = '댓글을 남겼어요.'; await more(); }
    catch (x) { msg.textContent = x.message === '409' ? '30초에 하나씩 쓸 수 있어요. 잠시 뒤 다시 눌러 주세요.' : '남기지 못했어요. 컴퓨터 시계가 맞는지 확인하고 다시 눌러 주세요.'; }
    btn.disabled = false;
  });
  $('#msgs').addEventListener('click', async e => {
    const id = e.target.dataset.del; if (!id) return;
    e.target.disabled = true;
    try { await Picks.talk.del(r.id, id); list = list.filter(m => m.id !== id); draw(); } catch { e.target.disabled = false; $('#tf-msg').textContent = '지우지 못했어요. 잠시 뒤 다시 눌러 주세요.'; }
  });
  // 새 댓글만 30초마다 읽는다. 다른 탭을 보고 있으면 쉰다
  talkTimer = setInterval(() => { if (!box.isConnected) clearInterval(talkTimer); else if (!document.hidden) more().catch(() => {}); }, 30000);
}

/* ---------- 말 성적 분석 ---------- */
const cut = { weather: '', ground: '', cond: '' };
const sums = list => { const n = list.length, f = list.filter(x => !x.h.dq); return { n, w: list.filter(x => x.h.rank === 1).length, t: f.filter(x => x.h.rank <= 3).length, dq: n - f.length, avg: f.length ? f.reduce((a, x) => a + x.h.rank, 0) / f.length : null, odds: n ? list.reduce((a, x) => a + x.h.odds, 0) / n : null }; };
const entries = () => races.filter(done).flatMap(r => r.lineup.map(h => ({ r, h })));
const COND = [['up', '좋음 (4~5)', c => c >= 4], ['mid', '보통 (3)', c => c === 3], ['down', '나쁨 (1~2)', c => c <= 2]];
const statRow = (label, s) => `<tr><td class="name">${label}</td><td>${s.n}</td><td>${s.w}</td><td>${s.t}</td><td><b>${pct(s.w, s.n)}</b></td><td>${pct(s.t, s.n)}</td><td>${s.avg?.toFixed(1) ?? '-'}</td><td>${s.odds?.toFixed(1) ?? '-'}</td><td>${s.dq}</td></tr>`;
const statHead = first => `<tr><th class="name">${first}</th><th>출주</th><th>1착</th><th>3착 이내</th><th>승률</th><th>3착률</th><th>평균 착순</th><th>평균 배당</th><th>실격</th></tr>`;
/* ---------- 입문 안내 ---------- */
// 규칙은 사암증권의 공개된 경기 코드에서 확인. sim은 그 코드로 무작위 명단 4,320경기를 돌려 본 결과 (2027-01-01)
const STYLES = {
  도주: { where: '맨 앞', how: '초반이 가장 빨라요. 바람을 막아 줄 말이 없어 체력을 아끼지 못하고, 종반에는 가장 느려져요. 초반에 도주마끼리 나란히 붙으면 4초 동안 힘을 더 써요.', sim: [9.3, 29.0, 17] },
  선행: { where: '선두 3~7m 뒤', how: '앞 무리 바로 뒤에서 처음부터 끝까지 고르게 달려요. 필살기나 돌발 같은 변수가 없으면 가장 강하지만, 탈락하거나 뒤로 달리는 말이 많아요.', sim: [4.8, 16.2, 39] },
  선입: { where: '선두 7~12m 뒤', how: '가운데에서 체력을 아끼다가 뒤로 갈수록 빨라져요.', sim: [6.8, 23.6, 18] },
  추입: { where: '선두 12~18m 뒤', how: '초반에는 가장 느리지만 종반에는 가장 빨라요. 마지막 직선에서 역전하고, 중간에 탈락하는 일도 거의 없어요.', sim: [13.9, 33.3, 2] },
};
const GROUND = { firm: ['그대로', 79.8], good: ['1% 더', 80.0], soft: ['2.5% 더', 80.2], heavy: ['4% 더', 80.5] };
const COURSE = [[0, 400, '출발 직선', '140~260m에 첫 언덕'], [400, 800, '1곡선', '몸싸움'], [800, 1200, '뒷직선', '980m 전광판'], [1200, 1600, '2곡선', '몸싸움'], [1600, 2000, '마지막 직선', '1,740~1,860m 언덕']];
const styleRecord = st => { const a = races.filter(done).flatMap(r => r.lineup.filter(h => style(h) === st)); return { n: a.length, w: a.filter(h => h.rank === 1).length }; };
function groundBox(r) {
  const g = GROUND[r.course?.ground]; if (!g) return '';
  const wet = ['rain', 'snow'].includes(r.course.weather), cnt = Object.keys(STYLES).map(k => `${k} ${r.lineup.filter(h => style(h) === k).length}마리`).join(', ');
  return `<section><h2>마장 분석</h2><div class="panel"><div class="row"><span>거리</span><b>${DIST}</b></div><div class="row"><span>주로 ${GD[r.course.ground]}</span><b>${r.course.ground === 'firm' ? '체력을 더 쓰지 않아요' : `체력을 ${g[0]} 써요`}</b></div><div class="row"><span>평균 우승 시간</span><b>${g[1].toFixed(1)}초쯤</b></div><div class="row"><span>각질 구성</span><b style="text-align:right">${cnt}</b></div><p class="note">날씨(${WX[r.course.weather] || '미정'})는 ${wet ? '주로를 무겁게 만들 뿐이고' : '이번 주로에 이미 반영돼 있고'} 달리기에 따로 영향을 주지 않아요. 주로가 바뀌어도 유리한 각질은 거의 그대로예요. 처음이라면 <a href="#guide">입문 안내</a>를 봐 주세요.</p></div></section>`;
}
function guidePage() {
  const n = races.filter(done).length, who = st => Object.entries(HORSES).filter(([, v]) => v[1] === st);
  return `<div class="wrap"><section><h2>삼로롱 경마가 처음이세요?</h2><div class="panel"><ol class="steps"><li>도로롱 <b>12마리가 2,000m</b>를 달리고, 1착을 맞히는 경기예요. 1착은 80초쯤에 들어와요.</li><li>출마표에서 먼저 <b>단승 배당</b>을 보세요. 배당 3.5배는 맞히면 3.5배가 된다는 뜻이고, 낮을수록 이길 가능성이 높게 본 말이에요.</li><li>그다음 <b>컨디션</b>과 <b>돌발</b>을 보세요. 돌발이 빨간색이면 멈추거나 탈락할 수 있는 확률이에요.</li><li>마음에 드는 말을 골라 ◎(1착 예상), ○, ▲, △ 순서로 찍어 보세요.</li></ol></div></section>
<section><h2>각질: 어디에서 달리는 말인가</h2><p style="margin-bottom:12px">각질은 말이 달리는 방식이에요. 말마다 정해져 있고 바뀌지 않아요.</p><div class="six two">${Object.entries(STYLES).map(([k, v]) => { const a = styleRecord(k); return `<div class="box"><h2>${k} <small>${v.where}</small></h2><div><p>${v.how}</p><div class="faces">${who(k).map(([key, h]) => `<a href="#horse-${key}">${horse(key, 0)}<small>${h[0]}</small></a>`).join('')}</div><div class="row"><span>모의 경기 1착</span><b>${v.sim[0]}%</b></div><div class="row"><span>모의 경기 3착 이내</span><b>${v.sim[1].toFixed(1)}%</b></div><div class="row"><span>모의 경기 탈락</span><b>${v.sim[2]}%</b></div><div class="row"><span>실제 1착</span><b>${a.w} / ${a.n}번 출전</b></div></div></div>`; }).join('')}</div>
<p class="note">12마리가 똑같이 강하면 한 마리의 1착 확률은 8.3%예요. 각질보다 말마다 다른 능력의 영향이 커요. 추입 승률이 높은 건 노력가와 백로롱이 강해서이고, 선행이 낮은 건 얀데레와 참전용사가 자주 탈락해서예요.</p></section>
<section><h2>코스: 어디에서 무슨 일이 생기나</h2><div class="scroll"><div class="course">${COURSE.map(([a, b, t, d]) => `<div class="${t.includes('곡선') ? 'curve' : ''}"><small>${a.toLocaleString()}~${b.toLocaleString()}m</small><b>${t}</b><small>${d}</small></div>`).join('')}</div></div><ul class="tipsl"><li><b>곡선:</b> 바깥쪽을 돌면 더 멀리 달려요. 나란히 붙으면 몸싸움을 하고, 진 말은 바깥으로 밀리고 힘도 더 써요. 스태미나가 좋고 안쪽에 있을수록 유리해요.</li><li><b>언덕:</b> 느려지고 체력을 1.8배로 써요. 스태미나가 좋을수록 덜 느려지고, 수색대, 참전용사, 백로롱은 필살기를 쓰면 언덕에서 느려지지 않아요.</li><li><b>앞말 뒤:</b> 1,400m까지는 앞말의 10m 안에서 따라가면 체력을 15% 아껴요. 그래서 맨 앞 도주마가 가장 지치기 쉬워요.</li><li><b>980m:</b> 전광판 효과가 하나 나와요. <a href="#board">전광판 설명</a></li></ul></section>
<section><h2>마장: 날씨와 주로</h2><div class="scroll"><table class="tb"><tr><th>주로</th><th>체력 소모</th><th>평균 우승 시간</th><th>맑음, 흐림일 때</th><th>비, 눈일 때</th></tr>${[['firm', 70, 0], ['good', 30, 20], ['soft', 0, 40], ['heavy', 0, 40]].map(([k, a, b]) => `<tr><td><b>${GD[k]}</b></td><td>${GROUND[k][0]}</td><td>${GROUND[k][1].toFixed(1)}초</td><td>${a ? a + '%' : '-'}</td><td>${b ? b + '%' : '-'}</td></tr>`).join('')}</table></div><p class="note">오른쪽 두 칸은 그 날씨에 그 주로가 될 확률이에요. 날씨는 주로를 정할 때만 쓰이고, 달리는 동안에는 영향이 없어요.</p><p style="margin-top:8px"><b>주로는 승부를 거의 바꾸지 않아요.</b> 모의 경기에서 주로가 바뀌어도 각질별 1착 비율은 1%포인트 안팎만 달라졌어요. 실제 경마와 다른 점이에요.</p></section>
<section><h2>컨디션: 승부에 크게 영향을 줘요</h2><div class="scroll"><table class="tb"><tr><th>컨디션</th>${[1, 2, 3, 4, 5].map(c => `<th>${cond(c)}</th>`).join('')}</tr><tr><td><b>모의 경기 1착</b></td>${[3.8, 5.8, 7.7, 11.1, 15.2].map(x => `<td>${x}%</td>`).join('')}</tr><tr><td><b>필살기 확률</b></td>${[1, 2, 3, 4, 5].map(c => `<td>${skillRate(c)}%</td>`).join('')}</tr></table></div><p class="note">컨디션이 한 칸 오르면 스피드와 스태미나가 2%씩 좋아지고 필살기도 더 잘 나와요.</p></section>
<section><h2>숫자는 어디서 나왔나요?</h2><p>규칙은 사암증권의 도움말과 공개된 경기 코드에서 확인했어요. 모의 경기는 그 코드로 무작위 명단 4,320경기를 돌려 본 결과예요. 실제 경기는 아직 ${n}경기뿐이라 실제 1착 수만 보고 판단하기는 일러요. 2027년 1월 1일 기준이고, 사암증권이 규칙을 바꾸면 달라질 수 있어요.</p></section></div>`;
}

/* ---------- 필살기 정리 ---------- */
const chance = ch => Math.round((1 - (1 - PROB[ch]) ** 2) * 100);
const NEWS = [['폭락 곰', '앞선 셋이 느려져요', 'bear', '앞선 셋 느려짐'], ['급등 황소', '뒤처진 넷이 빨라져요', 'bull', '뒤처진 넷 빨라짐'], ['서킷브레이커', '모두 멈춰요', 'halt', '모두 멈춤'], ['배당 소나기', '셋이 체력을 되찾고 빨라져요', 'coins', '셋 체력 회복'], ['필살기 대방출', '다섯이 한꺼번에 필살기를 써요. 자기 필살기는 따로 남아요', 'storm', '다섯이 필살기'], ['결승선 바꾸기', '출발점이 새 결승선이 되고 모두 돌아서 달려요. 뒤에 있던 말이 앞이 돼요', 'flip', '뒤가 앞이 됨']];
/* ---------- 전광판: 경기 화면 위 가운데에 여섯 효과를 붙이고, 나온 것에 불을 켠다 ---------- */
const isNews = e => NEWS.some(n => n[2] === e.k);
const sec = e => isNews(e) && !(picksOn && Picks.admin.on()) ? '' : (e.t / 10).toFixed(1) + '초'; // 전광판 효과가 나온 시각은 관리자에게만 보인다
const boardHint = { '발주 전': '출발 전에는 공개되지 않아요. 여섯 가지 가운데 하나가 같은 확률로 나와요.', '마감': '출발 전에는 공개되지 않아요. 여섯 가지 가운데 하나가 같은 확률로 나와요.', '결과 대기': '경기가 끝나면 무엇이 나왔는지 켜져요.', '취소': '취소된 경기예요.' };
const newsBoard = (r, tab) => `<div class="news ${tab === 'replay' ? 'stick' : ''}" id="news"><b class="nt">전광판 효과</b><ul>${NEWS.map(n => `<li data-news="${n[2]}"><b>${n[0]}</b><small>${n[3]}</small></li>`).join('')}</ul><p id="news-msg" role="status">${tab === 'replay' ? '선두가 980m를 지나면 하나가 켜져요.' : boardHint[state(r)] || '불러오고 있어요.'}</p></div>`;
function light(r, e) { // e가 없으면 모두 끈다
  document.querySelectorAll('[data-news]').forEach(x => x.classList.toggle('on', x.dataset.news === e?.k));
  const who = ['halt', 'flip'].includes(e?.k) ? [] : (e?.hit || []).map(id => r.lineup.find(h => h.id === id)).filter(Boolean);
  const m = $('#news-msg'); if (m) m.textContent = e ? `${sec(e) && sec(e) + '에 '}${NEWS.find(n => n[2] === e.k)[0]}!${who.length ? ' 대상: ' + who.map(h1).join(', ') : ''}` : '선두가 980m를 지나면 하나가 켜져요.';
}
async function lightDone(r) {
  let e; try { const res = await fetch(`data/replay/${r.id}.json`); if (res.ok) e = (await res.json()).events.find(isNews); } catch {}
  if (view !== r || !$('#news')) return;
  if (e) light(r, e); else $('#news-msg').textContent = '이 경기의 전광판 기록이 없어요.';
}
function skillsPage() {
  return `<div class="wrap"><section><h2>필살기와 돌발 행동은 어떻게 나오나요?</h2><div class="cols" style="grid-template-columns:repeat(auto-fit,minmax(280px,1fr))">
<div class="box"><h2>필살기</h2><div><p>누구나 하나씩 있고, 한 경기에 한 번까지 나와요. 확률은 <b>컨디션</b>으로만 정해져요.</p><p style="margin:8px 0">${[1, 2, 3, 4, 5].map(c => `<span class="row"><span>컨디션 ${c}</span><b>${skillRate(c)}%</b></span>`).join('')}</p><p>300m부터 1,720m 사이에서 나와요. 선두에서 멀리 떨어져 있을수록 더 크게 빨라져요.</p></div></div>
<div class="box"><h2>돌발 행동</h2><div><p>앞 절반과 뒤 절반에 한 번씩 굴리고, 한 경기에 한 번까지만 나와요. 확률은 <b>말마다</b> 달라요.</p><p style="margin-top:8px">이로운 말은 다섯 마리(로켓, 노력가, 전기, 나무꾼, 로켓과 함께 나온 경찰)뿐이에요. 나머지는 멈추거나 뒤로 달리거나 탈락해요. 보통, 흑로롱, 백로롱은 돌발 행동이 없어요.</p></div></div></div></section>
<section><h2>말 20마리 정리</h2><div class="scroll"><table class="tb skills"><tr><th class="name">말</th><th>필살기</th><th>돌발 행동</th><th>돌발 확률</th></tr>${Object.entries(HORSES).map(([k, v]) => { const calm = ['normal', 'black', 'white'].includes(k), e = EFFECT[k], ch = v[2].split(',')[2]; return `<tr>${cell({ key: k, gate: 0 })}<td><b>${v[3]}</b><br>${e[0]}</td><td>${calm ? e[1] : `<b>${v[4]}</b><br>${e[1]}`}</td><td>${calm ? '-' : `<b class="${e[2] > 0 ? 'good' : 'bad'}">${chance(ch)}%</b>${k === 'police' ? '<br><small>로켓이 없으면 0%</small>' : ''}`}</td></tr>`; }).join('')}</table></div><p class="note">파란색은 이로운 돌발, 빨간색은 해로운 돌발이에요. "가까운"은 앞뒤 15m 안이에요.</p></section>
<section><h2>전광판 속보</h2><div class="panel">${NEWS.map(([a, b]) => `<div class="row"><b>${a}</b><span style="text-align:right">${b}</span></div>`).join('')}<p class="note">선두가 980m를 지나면 여섯 가지 가운데 하나가 떠요.</p></div><p class="note">사암증권의 삼로롱 소개, 도움말과 공개된 경기 코드에서 확인한 내용이에요. 2026년 12월 31일 기준이라 사암증권이 규칙을 바꾸면 달라질 수 있어요.</p></section></div>`;
}
const NEWS_MORE = {
  bear: ['그때 1, 2, 3위로 달리던 말이 느려져요.', '바로 뒤에서 쫓던 말', '앞에서 달리던 도주마'],
  bull: ['그때 맨 뒤에 있던 네 마리가 빨라져요. 선두에서 멀수록 더 크게 빨라져요.', '뒤처져 있던 말', '앞에서 달리던 말'],
  halt: ['달리던 말이 모두 멈추고, 체력을 조금 되찾아요.', '', ''],
  coins: ['무작위로 뽑힌 세 마리가 체력을 되찾고 빨라져요.', '뽑힌 세 마리', ''],
  storm: ['앞쪽에 있는 말 가운데 무작위로 다섯 마리까지 뽑혀서 필살기를 한꺼번에 써요. 원래 자기 필살기는 따로 남아요.', '필살기가 센 말', '맨 뒤로 처진 말'],
  flip: ['출발점이 새 결승선이 되고, 앞뒤 순서가 뒤집혀요. 선두보다 45m 넘게 뒤에 있던 말은 바뀐 걸 모르고 한동안 반대로 달려요.', '선두 바로 뒤에서 쫓던 말', '앞서가던 말'],
};
const boardPage = () => `<div class="wrap"><section><h2>전광판 효과 6가지</h2><p style="margin-bottom:12px">선두가 <b>980m</b>를 지나면 전광판에 속보가 하나 떠요. 여섯 가지가 <b>같은 확률</b>로 나오고, 한 경기에 한 번뿐이에요. 무엇이 나올지는 출발 전에 공개되지 않아요.</p><div class="six">${NEWS.map(([a, , k]) => { const [t, good, bad] = NEWS_MORE[k]; return `<div class="box"><h2>${a}</h2><div><p>${t}</p>${good ? `<p><b class="good">유리</b> ${good}</p>` : ''}${bad ? `<p><b class="bad">불리</b> ${bad}</p>` : ''}</div></div>`; }).join('')}</div><p class="note">효과는 사암증권의 도움말과 공개된 경기 코드에서 확인했고, 유리와 불리는 그 규칙을 보고 이 사이트에서 정리한 거예요. 2026년 12월 31일 기준이에요. 말마다 다른 능력은 <a href="#skills">필살기 정리</a>에 있어요.</p></section></div>`;
// 인기 순위별 성적: 인기는 단승 배당이 낮은 순서(prep의 pop). 마지막 줄은 배당이 상한인 말들
const popSums = list => Array.from({ length: 13 }, (_, i) => sums(list.filter(x => x.h.pop === (i < 12 ? i + 1 : null))));
const popTable = list => `<div class="scroll"><table class="tb"><tr><th class="name">인기</th><th>출주</th><th>1착</th><th>승률</th><th>3착 이내</th><th>3착률</th><th>평균 착순</th><th>실격</th></tr>${popSums(list).map((s, i) => !s.n ? '' : `<tr><td class="name"><b>${i < 12 ? i + 1 + '번 인기' : '하위 인기'}</b></td><td>${s.n}</td><td>${s.w}</td><td><b>${pct(s.w, s.n)}</b></td><td>${s.t}</td><td>${pct(s.t, s.n)}</td><td>${s.avg?.toFixed(1) ?? '-'}</td><td>${s.dq}</td></tr>`).join('')}</table></div>`;
function statsPage() {
  const all = entries(), list = all.filter(({ r, h }) => (!cut.weather || r.course?.weather === cut.weather) && (!cut.ground || r.course?.ground === cut.ground) && (!cut.cond || COND.find(c => c[0] === cut.cond)[2](h.cond)));
  const chips = (k, opts) => `<div class="tools" style="padding-block:4px"><b style="width:56px">${{ weather: '날씨', ground: '주로', cond: '컨디션' }[k]}</b>${[['', '전체'], ...opts].map(([v, l]) => `<button class="chip ${cut[k] === v ? 'on' : ''}" data-cut="${k}" data-v="${v}">${l}</button>`).join('')}</div>`;
  const by = Object.keys(HORSES).map(k => [k, sums(list.filter(x => x.h.key === k))]).filter(x => x[1].n).sort((a, b) => b[1].w / b[1].n - a[1].w / a[1].n || b[1].t / b[1].n - a[1].t / a[1].n || (a[1].avg ?? 99) - (b[1].avg ?? 99));
  const nr = new Set(list.map(x => x.r.id)).size;
  return `<div class="wrap"><section><h2>조건별 말 성적</h2>${chips('weather', Object.entries(WX))}${chips('ground', Object.entries(GD))}${chips('cond', COND)}
<p class="note" style="margin-bottom:10px">조건에 맞는 경기 ${nr}개의 기록이에요. ${nr < 20 ? '아직 경기가 적어서 우연일 수 있으니 참고만 하세요.' : ''}</p>
${by.length ? `<div class="scroll"><table class="tb">${statHead('말')}${by.map(([k, s]) => statRow(`<a href="#horse-${k}">${horse(k, 0)}<b>${HORSES[k][0]}</b></a>`, s)).join('')}</table></div>` : '<p>이 조건으로 끝난 경기가 아직 없어요. 다른 조건을 골라 보세요.</p>'}</section>
<section id="popsec"><h2>인기 순위별 승률</h2>${popTable(list)}<p class="note">경기 ${nr}개에서 실제로 나온 결과예요.${nr < 20 ? ' 경기가 아직 적어서 한두 경기로도 크게 바뀌어요.' : ''} 동착이면 두 마리 모두 1착으로 세요. 인기는 단승 배당이 낮은 순서예요. 하위 인기는 배당이 상한인 20.0배라 서로 순위를 알 수 없는 말을 모은 줄이고, 한 경기에 여러 마리라 출주 수가 많아요. 위에서 고른 조건이 여기에도 적용돼요.</p></section>
<section><h2>각질별 성적</h2><div class="scroll"><table class="tb">${statHead('각질')}${['도주', '선행', '선입', '추입'].map(s => statRow(`<b>${s}</b>`, sums(list.filter(x => style(x.h) === s)))).join('')}</table></div></section>${picksOn ? '<section id="visitsec"><h2>하루 방문자 수</h2><div id="visits" class="panel">방문자 수를 불러오고 있어요.</div></section>' : ''}</div>`;
}
function horseStats(k) {
  const a = entries().filter(x => x.h.key === k); if (!a.length) return '';
  const rows = [...Object.entries(WX).map(([v, l]) => ['날씨 ' + l, x => x.r.course?.weather === v]), ...Object.entries(GD).map(([v, l]) => ['주로 ' + l, x => x.r.course?.ground === v]), ...COND.map(([, l, f]) => ['컨디션 ' + l, x => f(x.h.cond)])].map(([l, f]) => [l, sums(a.filter(f))]).filter(x => x[1].n);
  return `<section><h2>조건별 성적</h2><div class="scroll"><table class="tb">${statHead('조건')}${rows.map(([l, s]) => statRow(l, s)).join('')}</table></div></section>`;
}

/* ---------- 이동과 갱신 ---------- */
let query = '';
function render(scroll) {
  stopReplay(); stopReplay = () => {}; clearInterval(talkTimer);
  const [p, id, tab = ''] = (location.hash.slice(1) || 'top').split('-'), r = p === 'race' && races.find(x => x.id === +id);
  view = r || null;
  const page = r ? 'races' : p === 'horse' ? 'horses' : p;
  $('#nav').innerHTML = [['top', '홈'], ['guide', '입문'], ['races', '레이스'], ['tips', '예상'], ['stats', '분석'], ['skills', '필살기'], ['horses', '말 도감'], ['board', '전광판']].map(([k, l]) => `<a href="#${k}" class="${page === k ? 'on' : ''}">${l}</a>`).join('');
  const base = r || nextRace() || latest() || races.at(-1);
  $('#strip').innerHTML = base ? races.filter(x => x.raceDate === base.raceDate).map(raceLink).join('') : '';
  $('#main').innerHTML = r ? racePage(r, tab) : p === 'races' ? racesPage() : p === 'tips' ? tipsPage() : p === 'stats' ? statsPage() : p === 'skills' ? skillsPage() : p === 'board' ? boardPage() : p === 'guide' ? guidePage() : p === 'admin' && picksOn ? adminPage() : p === 'horses' ? horsesPage(query) : p === 'horse' && Object.hasOwn(HORSES, id) ? horsePage(id) : home();
  if ($('#crowdbox')) crowd(r); if (picksOn && $('[data-vote]')) showVotes(r); if (picksOn && $('#votetop')) showVotes(base); if ($('#people')) people(); if ($('#talk')) talk(r); if ($('#weekking')) weekKing().then(() => $('#recent') && recent()); if ($('#visits')) visitTable(); if ($('#admin')) adminView(); if ($('#replay')) replay(r); else if (r && done(r)) lightDone(r); if ($('#verify')) verify(r);
  const u = kst(updatedAt); $('#stamp').textContent = `데이터 기준: ${u.getUTCMonth() + 1}월 ${u.getUTCDate()}일 ${two(u.getUTCHours())}:${two(u.getUTCMinutes())} (한국 시간)`;
  count(); if (scroll) scrollTo(0, 0);
}
function count() {
  document.querySelectorAll('[data-count]').forEach(el => { const s = Math.max(0, Math.floor((el.dataset.count - Date.now()) / 1000)), h = Math.floor(s / 3600); el.textContent = `${h ? h + '시간 ' : ''}${two(Math.floor(s / 60) % 60)}분 ${two(s % 60)}초`; });
}
const stateKey = () => races.map(r => r.id + state(r)).join();
let seen = '', raw = '';
const busy = () => $('#stage') || $('#pf')?.contains(document.activeElement) || $('#tf') || $('#admin') || document.activeElement?.id === 'my-name'; // 리플레이를 보거나 예상을 적는 중
const VERSION = new URL(document.currentScript.src).searchParams.get('v'); // 배포할 때 stamp.sh가 붙인다
async function newer() { // 새 코드가 올라왔으면 한 번만 다시 연다
  if (!VERSION || busy()) return;
  try { const res = await fetch('version.txt', { cache: 'no-store' }), v = res.ok ? (await res.text()).trim() : VERSION; if (v === VERSION || busy() || sessionStorage.getItem('samrorong-version') === v) return; sessionStorage.setItem('samrorong-version', v); location.reload(); } catch {}
}
/* ---------- 방문자 수 ---------- */
let counted = '';
async function visit() { // 오늘 처음 왔으면 세고, 아래쪽에 오늘과 어제 숫자를 적는다
  if (!picksOn || document.hidden || counted === Picks.visits.today()) return;
  counted = Picks.visits.today();
  try {
    await Picks.visits.add().catch(() => {}); logVisit();
    const v = await Picks.visits.list(2), n = d => v.find(x => x.day === d)?.n;
    const t = n(Picks.visits.today()), y = n(Picks.visits.yesterday());
    $('#visit').innerHTML = t || y ? `오늘 방문자 <b>${(t || 0).toLocaleString()}명</b>${y ? ` · 어제 ${y.toLocaleString()}명` : ''} <a href="#stats">날짜별 보기</a>` : '';
  } catch {}
}
// 기록한다는 안내(#lognote)가 화면에 있을 때만 방문을 기록한다
const logVisit = () => { if (picksOn && $('#lognote')) Picks.visits.log().catch(() => {}); };
document.addEventListener('change', e => { if (e.target.matches?.('[data-nick]')) logVisit(); });
/* ---------- 관리자 ---------- */
let logDay = 0;
const adminPage = () => '<div class="wrap"><section><h2>관리자</h2><div id="admin" class="panel"></div></section><section id="memo" hidden></section></div>';
// 관리자 메모: 내용은 Firestore의 관리자 전용 문서에만 있고 이 파일에는 적지 않는다.
async function memoView() {
  const box = $('#memo'); if (!Picks.admin.on()) { box.hidden = true; box.innerHTML = ''; return; }
  if (box.innerHTML) return;
  box.hidden = false; box.innerHTML = '<h2>관리자 메모</h2><div class="panel"><p>불러오는 중이에요.</p></div>';
  let text; try { text = await Picks.admin.notes(); } catch (e) { if (box.isConnected && box.innerHTML) box.innerHTML = `<h2>관리자 메모</h2><div class="panel"><p>${e.message === '403' ? '메모를 읽을 권한이 없어요. 새 Firebase 규칙이 게시됐는지 확인해 주세요.' : '메모를 불러오지 못했어요.'}</p></div>`; return; }
  if (!box.isConnected || !Picks.admin.on()) return;
  box.innerHTML = '<h2>관리자 메모</h2><div class="panel"><form id="mf"><textarea id="mf-t" aria-label="관리자 메모" maxlength="5000" placeholder="사이트에 보이지 않게 두고 싶은 값을 적어 두세요."></textarea><button class="btn">저장</button></form><p class="note" id="mf-msg" role="status">로그인한 관리자에게만 보여요.</p></div>';
  const t = $('#mf-t'), fit = () => { t.style.height = 'auto'; t.style.height = Math.max(160, t.scrollHeight + 4) + 'px'; }; t.value = text; fit(); t.oninput = fit;
  $('#mf').onsubmit = async ev => {
    ev.preventDefault(); const b = $('#mf button'), m = $('#mf-msg'); b.disabled = true;
    try { await Picks.admin.setNotes(t.value); m.textContent = '저장했어요. 로그인한 관리자에게만 보여요.'; }
    catch (x) { m.textContent = ['401', '403'].includes(x.message) ? '저장하지 못했어요. 글을 복사해 둔 뒤 다시 로그인해 주세요.' : '저장하지 못했어요. 잠시 뒤 다시 해 주세요.'; }
    b.disabled = false;
  };
}
async function adminView() {
  const box = $('#admin'); memoView();
  if (!Picks.admin.on()) {
    box.innerHTML = '<form id="af" class="pf"><input type="text" name="username" autocomplete="username" value="admin" hidden><label>관리자 비밀번호<input id="af-pw" type="password" autocomplete="current-password" required></label><button class="btn">로그인</button></form><p class="note" id="af-msg" role="status">방문 기록은 관리자만 볼 수 있어요.</p>';
    $('#af').onsubmit = async e => {
      e.preventDefault(); const m = $('#af-msg'), b = $('#af button'); b.disabled = true; m.textContent = '확인하고 있어요.';
      try { await Picks.admin.login($('#af-pw').value); adminView(); } catch (x) { b.disabled = false; m.textContent = x.message === '400' ? '로그인하지 못했어요. 비밀번호와 관리자 계정을 확인해 주세요.' : '잠시 뒤 다시 해 주세요.'; }
    };
    return;
  }
  const at = logDay, days = Array.from({ length: 7 }, (_, i) => { const d = kst(Date.now() - i * 864e5); return [d.toISOString().slice(0, 10).replaceAll('-', ''), i ? `${d.getUTCMonth() + 1}/${d.getUTCDate()}` : '오늘']; });
  const top = `<div class="tools" style="padding-top:0">${days.map(([, l], i) => `<button class="chip ${i === at ? 'on' : ''}" data-logday="${i}">${l}</button>`).join('')}<button class="chip" id="bye">로그아웃</button></div>`, hm = ms => { const d = kst(ms); return `${two(d.getUTCHours())}:${two(d.getUTCMinutes())}`; };
  let v; try { v = await Picks.admin.log(days[at][0]); } catch (e) { v = e.message === '403' ? '기록을 읽을 권한이 없어요. Firebase 규칙이 게시됐는지 확인해 주세요.' : '기록을 불러오지 못했어요.'; }
  if (!box.isConnected || at !== logDay) return;
  box.innerHTML = top + (typeof v === 'string' ? `<p>${v}</p>` : v.length ? `<p style="margin-bottom:8px"><b>${v.length}명</b> (닉네임 ${v.filter(x => x.name).length}명, 익명 ${v.filter(x => !x.name).length}명)</p><div class="scroll"><table class="tb" style="background:#fff"><tr><th class="name">닉네임</th><th>처음 온 시각</th><th>마지막 방문</th><th>방문 횟수</th></tr>${v.map(x => `<tr><td class="name">${x.name ? esc(x.name) : `익명 <small style="display:inline">${esc(x.tag)}</small>`}</td><td>${hm(x.first)}</td><td>${hm(x.last)}</td><td>${x.n}</td></tr>`).join('')}</table></div>` : '<p>이 날은 기록이 없어요.</p>') + '<p class="note">닉네임은 방문자가 직접 적은 이름이라 본인인지는 확인되지 않아요. 익명 뒤 글자는 서로 다른 브라우저를 구분하는 표시예요. 30분 넘게 지나 다시 오면 방문 횟수가 늘어요.</p>';
  box.querySelectorAll('[data-logday]').forEach(b => b.onclick = () => { logDay = +b.dataset.logday; adminView(); });
  $('#bye').onclick = () => { Picks.admin.logout(); adminView(); };
}
async function visitTable() {
  const box = $('#visits'); let v, soon; try { v = await Picks.visits.list(30); } catch (e) { v = null; soon = e.message === '403'; }
  if (!box.isConnected) return;
  if (!v?.length) return box.textContent = v ? '아직 기록된 방문자가 없어요.' : soon ? '방문자 수는 준비 중이에요.' : '방문자 수를 불러오지 못했어요.';
  const max = Math.max(...v.map(x => x.n)), f = d => { const t = new Date(Date.UTC(+d.slice(0, 4), d.slice(4, 6) - 1, +d.slice(6))); return `${t.getUTCMonth() + 1}/${t.getUTCDate()}(${'일월화수목금토'[t.getUTCDay()]})`; };
  box.innerHTML = v.map(x => `<div class="row"><span style="width:76px">${f(x.day)}</span><span style="flex:1;background:#dedcd3"><span style="display:block;height:18px;background:var(--blue);width:${x.n / max * 100}%"></span></span><b>${x.n.toLocaleString()}명</b></div>`).join('') + '<p class="note">최근 30일이에요. 같은 브라우저는 하루에 한 번만 세고, 하루는 한국 시간 0시에 바뀌어요. 휴대폰과 PC로 들어오면 두 명으로 세요.</p>';
}
async function load() {
  visit();
  newer();
  try {
    const res = await fetch('data/races.json', { cache: 'no-cache' }); if (!res.ok) throw 0;
    const j = await res.json(), now = JSON.stringify(j.races); updatedAt = j.updatedAt;
    if (now === raw) return; raw = now; races = prep(j.races); seen = stateKey();
    if (!busy()) render(); // 리플레이를 보는 중에는 화면을 바꾸지 않는다
  } catch { if (!races.length) $('#main').innerHTML = '<p class="wrap load">경기 데이터를 불러오지 못했어요. 잠시 뒤 새로고침해 주세요.</p>'; }
}
document.addEventListener('click', e => { const b = e.target.closest('[data-sort]'); if (b) { sort = b.dataset.sort; render(); } const c = e.target.closest('[data-cut]'); if (c) { cut[c.dataset.cut] = c.dataset.v; render(); } const w = e.target.closest('[data-period]'); if (w) { period = w.dataset.period; people(); } });
document.addEventListener('input', e => { // 닉네임은 적는 대로 이 브라우저에 저장하고 다른 칸에도 채운다
  if (!e.target.matches?.('[data-nick]')) return;
  Picks.setName(e.target.value); document.querySelectorAll('[data-nick]').forEach(x => { if (x !== e.target) x.value = Picks.name(); });
  const m = $('#nick-msg'); if (m) m.textContent = Picks.name() ? '저장했어요. 예상과 댓글에 자동으로 들어가요.' : '닉네임을 지웠어요.';
});
document.addEventListener('change', e => {
  const g = e.target.dataset?.mark; if (!g || !view) return;
  const m = marks[view.id] ||= {}, v = e.target.value;
  if (state(view) === '발주 전') { for (const k in m) if (m[k] === v) delete m[k]; if (v) m[g] = v; else delete m[g]; try { localStorage.setItem('samrorong-marks', JSON.stringify(marks)); } catch {} }
  const id = e.target.id; render(); document.getElementById(id)?.focus();
});
/* ---------- 검색 추천 ---------- */
// 자모로 풀어서 비교하므로 '얀'은 물론 치는 중인 '야'나 첫소리 'ㅇ'으로도 찾는다
const CHO = 'ㄱㄲㄴㄷㄸㄹㅁㅂㅃㅅㅆㅇㅈㅉㅊㅋㅌㅍㅎ', jamo = t => t.replace(/\s/g, '').replace(/[ㄱ-ㅎ]/g, c => CHO.includes(c) ? String.fromCharCode(0x1100 + CHO.indexOf(c)) : c).normalize('NFD');
let pick = -1;
const sugOpts = () => [...document.querySelectorAll('#sug [role=option]')];
const closeSug = () => { $('#sug').hidden = true; pick = -1; $('#q').setAttribute('aria-expanded', 'false'); $('#q').removeAttribute('aria-activedescendant'); };
function suggest() {
  const q = jamo($('#q').value); if (!q) return closeSug();
  const hit = Object.entries(HORSES).filter(([, v]) => jamo(v[0]).startsWith(q));
  pick = -1; $('#q').removeAttribute('aria-activedescendant'); $('#q').setAttribute('aria-expanded', 'true'); $('#sug').hidden = false;
  $('#sug').innerHTML = hit.map(([k, v]) => `<li role="option" id="sug-${k}" data-go="${k}" aria-selected="false">${horse(k, 0)}<b>${v[0]}</b><small>${v[1]}</small></li>`).join('') || '<li class="none">이 글자로 시작하는 이름이 없어요. 각질로 찾으려면 검색을 눌러 주세요.</li>';
}
const goHorse = k => { closeSug(); $('#q').value = ''; $('#q').blur(); location.hash = 'horse-' + k; };
$('#q').addEventListener('input', suggest); $('#q').addEventListener('focus', suggest); $('#q').addEventListener('blur', closeSug);
$('#sug').addEventListener('mousedown', e => e.preventDefault()); // 누르는 동안 목록이 닫히지 않게 한다
$('#sug').addEventListener('click', e => { const o = e.target.closest('[data-go]'); if (o) goHorse(o.dataset.go); });
$('#q').addEventListener('keydown', e => {
  if (e.isComposing && e.key !== 'ArrowDown' && e.key !== 'ArrowUp') return;
  const o = sugOpts(); if (e.key === 'Escape') return closeSug();
  if (e.key === 'Enter' && o[pick]) { e.preventDefault(); return goHorse(o[pick].dataset.go); }
  if (!o.length || !['ArrowDown', 'ArrowUp'].includes(e.key)) return;
  e.preventDefault(); pick = e.key === 'ArrowDown' ? (pick + 1) % o.length : (pick <= 0 ? o.length : pick) - 1;
  o.forEach((x, i) => x.setAttribute('aria-selected', i === pick)); o[pick].scrollIntoView({ block: 'nearest' }); $('#q').setAttribute('aria-activedescendant', o[pick].id);
});
$('#find').addEventListener('submit', e => { e.preventDefault(); closeSug(); query = $('#q').value.trim(); if (location.hash === '#horses') render(true); else location.hash = 'horses'; });
$('#nav').addEventListener('click', () => { query = ''; $('#q').value = ''; if (location.hash === '#horses') render(true); });
addEventListener('hashchange', () => render(true));
setInterval(() => { count(); if (races.length && seen !== stateKey()) { seen = stateKey(); if (!busy()) render(); } }, 1000);
setInterval(load, 30000);
load();
}
