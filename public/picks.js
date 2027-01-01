// 방문자 예상 저장소: Firestore REST + 익명 로그인. 브라우저마다 경기당 예상 하나(문서 id = 경기_사용자).
const Picks = (() => {
  const { projectId, apiKey, dev } = FIREBASE, KEY = 'samrorong-visitor';
  const AUTH = dev ? `http://${dev.auth}/identitytoolkit.googleapis.com/v1` : 'https://identitytoolkit.googleapis.com/v1';
  const TOKEN = dev ? `http://${dev.auth}/securetoken.googleapis.com/v1` : 'https://securetoken.googleapis.com/v1';
  const DB = `${dev ? `http://${dev.db}` : 'https://firestore.googleapis.com'}/v1/projects/${projectId}/databases/(default)/documents`;
  let me = {}; try { me = JSON.parse(localStorage.getItem(KEY)) || {}; } catch {}
  const keep = () => { try { localStorage.setItem(KEY, JSON.stringify(me)); } catch {} };
  const post = async (url, body, head = {}) => { const r = await fetch(url, { method: 'POST', headers: { 'content-type': 'application/json', ...head }, body: JSON.stringify(body) }); if (!r.ok) throw new Error(r.status); return r.json(); };
  let asking = null; const token = () => asking ||= freshToken().finally(() => asking = null); // 동시에 불러도 계정은 하나만 만든다
  async function freshToken() {
    if (me.idToken && Date.now() < me.until) return me.idToken;
    if (me.refresh) try {
      const t = await post(`${TOKEN}/token?key=${apiKey}`, { grant_type: 'refresh_token', refresh_token: me.refresh });
      Object.assign(me, { idToken: t.id_token, refresh: t.refresh_token, uid: t.user_id, until: Date.now() + (t.expires_in - 120) * 1000 }); keep(); return me.idToken;
    } catch (e) { if (e.message !== '400') throw e; } // 400은 만료된 계정이라 새로 만든다
    const t = await post(`${AUTH}/accounts:signUp?key=${apiKey}`, { returnSecureToken: true });
    Object.assign(me, { idToken: t.idToken, refresh: t.refreshToken, uid: t.localId, until: Date.now() + (t.expiresIn - 120) * 1000 }); keep(); return me.idToken;
  }
  const STORE = 'samrorong-settled'; // 끝난 경기의 예상은 바뀌지 않으므로 브라우저에 한 시간 저장해 읽기를 아낀다
  let kept = {}; try { kept = JSON.parse(localStorage.getItem(STORE)) || {}; } catch {}
  const cache = {}; // 끝난 경기는 계속, 진행 중인 경기는 1분 동안 다시 읽지 않는다
  async function list(race, settled) {
    if (settled && kept[race] && Date.now() - kept[race].t < 36e5) return kept[race].rows;
    const c = cache[race]; if (c && (settled || Date.now() - c.t < 60000)) return c.rows;
    const rows = await post(`${DB}:runQuery?key=${apiKey}`, { structuredQuery: { from: [{ collectionId: 'picks' }], where: { fieldFilter: { field: { fieldPath: 'race' }, op: 'EQUAL', value: { integerValue: race } } }, limit: 300 } });
    const out = rows.filter(r => r.document).map(({ document: { fields: f } }) => ({ uid: f.uid.stringValue, name: f.name.stringValue, note: f.note.stringValue, picks: (f.picks.arrayValue.values || []).map(v => +v.integerValue), at: Date.parse(f.at.timestampValue) }));
    cache[race] = { t: Date.now(), rows: out };
    if (settled) { kept[race] = cache[race]; for (const k in kept) if (Date.now() - kept[k].t > 36e5) delete kept[k]; try { localStorage.setItem(STORE, JSON.stringify(kept)); } catch {} }
    return out;
  }
  async function save(race, name, picks, note) {
    const t = await token(), id = `projects/${projectId}/databases/(default)/documents/picks/${race}_${me.uid}`;
    await post(`${DB}:commit?key=${apiKey}`, { writes: [{ update: { name: id, fields: { race: { integerValue: race }, uid: { stringValue: me.uid }, name: { stringValue: name }, note: { stringValue: note }, picks: { arrayValue: { values: picks.map(g => ({ integerValue: g })) } } } }, updateTransforms: [{ fieldPath: 'at', setToServerValue: 'REQUEST_TIME' }] }] }, { authorization: 'Bearer ' + t });
    delete cache[race]; me.name = name; keep();
  }
  // 댓글: chat/<경기>/msgs/<경기>_<사용자>_<30초 단위 시각>. 문서 id 덕분에 한 사람이 도배할 수 없다.
  const talk = {
    async list(race, after) { // after가 있으면 그 뒤의 새 댓글만 읽는다
      const q = { from: [{ collectionId: 'msgs' }], orderBy: [{ field: { fieldPath: 'at' }, direction: 'DESCENDING' }], limit: 50 };
      if (after) q.where = { fieldFilter: { field: { fieldPath: 'at' }, op: 'GREATER_THAN', value: { timestampValue: after } } };
      const rows = await post(`${DB}/chat/${race}:runQuery?key=${apiKey}`, { structuredQuery: q });
      return rows.filter(r => r.document).map(({ document: { name, fields: f } }) => ({ id: name.split('/').pop(), uid: f.uid.stringValue, name: f.name.stringValue, text: f.text.stringValue, at: f.at.timestampValue }));
    },
    async add(race, name, text) {
      const t = await token(), id = `${race}_${me.uid}_${Math.floor(Date.now() / 30000)}`;
      await post(`${DB}:commit?key=${apiKey}`, { writes: [{ update: { name: `projects/${projectId}/databases/(default)/documents/chat/${race}/msgs/${id}`, fields: { uid: { stringValue: me.uid }, name: { stringValue: name }, text: { stringValue: text } } }, updateTransforms: [{ fieldPath: 'at', setToServerValue: 'REQUEST_TIME' }], currentDocument: { exists: false } }] }, { authorization: 'Bearer ' + t });
      me.name = name; keep();
    },
    async del(race, id) {
      const t = await token(), r = await fetch(`${DB}/chat/${race}/msgs/${id}?key=${apiKey}`, { method: 'DELETE', headers: { authorization: 'Bearer ' + t } });
      if (!r.ok) throw new Error(r.status);
    },
  };
  // 하루 방문자 수: 이 브라우저가 오늘 처음 왔을 때만 1을 더한다. 오늘은 한국 날짜.
  const SEEN = 'samrorong-visited', dayId = (back = 0) => new Date(Date.now() + 9 * 36e5 - back * 864e5).toISOString().slice(0, 10).replaceAll('-', '');
  const visits = {
    async add() {
      const day = dayId(); let seen; try { seen = localStorage.getItem(SEEN); } catch { return; }
      if (seen === day || navigator.webdriver) return; // 자동 프로그램은 세지 않는다
      const t = await token(), root = `projects/${projectId}/databases/(default)/documents/days/${day}`;
      const writes = [{ update: { name: `${root}/who/${me.uid}`, fields: {} }, updateTransforms: [{ fieldPath: 'at', setToServerValue: 'REQUEST_TIME' }], currentDocument: { exists: false } }, { transform: { document: root, fieldTransforms: [{ fieldPath: 'n', increment: { integerValue: 1 } }] } }];
      try { await post(`${DB}:commit?key=${apiKey}`, { writes }, { authorization: 'Bearer ' + t }); } catch (e) { if (e.message !== '409') throw e; } // 409는 이미 센 경우
      try { localStorage.setItem(SEEN, day); } catch {}
    },
    async list(n) { // 최근 n일. 기록이 없는 날은 빠진다
      const r = await fetch(`${DB}:batchGet?key=${apiKey}`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ documents: Array.from({ length: n }, (_, i) => `projects/${projectId}/databases/(default)/documents/days/${dayId(i)}`) }) });
      if (!r.ok) throw new Error(r.status);
      return (await r.json()).filter(x => x.found).map(x => ({ day: x.found.name.split('/').pop(), n: +x.found.fields.n.integerValue })).sort((a, b) => b.day - a.day);
    },
    // 방문 기록: 하루에 문서 하나. 30분 넘게 지나 다시 오면 횟수를 더하고, 닉네임이 바뀌면 고친다.
    async log() {
      if (navigator.webdriver) return;
      const day = dayId(), nm = me.name || ''; let l = {}; try { l = JSON.parse(localStorage.getItem('samrorong-log')) || {}; } catch { return; }
      const again = l.day === day, due = Date.now() - (l.t || 0) > 18e5; if (again && !due && l.name === nm) return;
      const t = await token(), id = `projects/${projectId}/databases/(default)/documents/visitlog/${day}_${me.uid}`, now = f => ({ fieldPath: f, setToServerValue: 'REQUEST_TIME' });
      const put = first => post(`${DB}:commit?key=${apiKey}`, { writes: [first
        ? { update: { name: id, fields: { day: { stringValue: day }, name: { stringValue: nm }, n: { integerValue: 1 } } }, updateTransforms: [now('first'), now('last')], currentDocument: { exists: false } }
        : { update: { name: id, fields: { name: { stringValue: nm } } }, updateMask: { fieldPaths: ['name'] }, updateTransforms: [now('last'), ...(due ? [{ fieldPath: 'n', increment: { integerValue: 1 } }] : [])] }] }, { authorization: 'Bearer ' + t });
      if (again) await put(false); else try { await put(true); } catch (e) { if (e.message !== '409') throw e; await put(false); }
      try { localStorage.setItem('samrorong-log', JSON.stringify({ day, t: due ? Date.now() : l.t, name: nm })); } catch {}
    },
    today: () => dayId(), yesterday: () => dayId(1),
  };
  // 관리자: 이메일 계정 하나만 방문 기록을 읽는다. 비밀번호는 저장하지 않고 로그인 유지용 토큰만 이 탭에 둔다.
  let boss = {}; try { boss = JSON.parse(sessionStorage.getItem('samrorong-admin')) || {}; } catch {}
  const admin = {
    on: () => !!boss.token && Date.now() < boss.until,
    async login(password) {
      const t = await post(`${AUTH}/accounts:signInWithPassword?key=${apiKey}`, { email: 'admin@samrorong-keiba.firebaseapp.com', password, returnSecureToken: true });
      boss = { token: t.idToken, until: Date.now() + (t.expiresIn - 60) * 1000 }; try { sessionStorage.setItem('samrorong-admin', JSON.stringify(boss)); } catch {}
    },
    logout() { boss = {}; try { sessionStorage.removeItem('samrorong-admin'); } catch {} },
    async notes() { // 관리자 메모. 아직 없으면 빈 글
      const x = await fetch(`${DB}/private/notes?key=${apiKey}`, { headers: { authorization: 'Bearer ' + boss.token }, cache: 'no-store' });
      if (x.status === 404) return ''; if (!x.ok) throw new Error(x.status); return (await x.json()).fields.text.stringValue;
    },
    async setNotes(text) {
      const x = await fetch(`${DB}/private/notes?key=${apiKey}`, { method: 'PATCH', headers: { 'content-type': 'application/json', authorization: 'Bearer ' + boss.token }, body: JSON.stringify({ fields: { text: { stringValue: text } } }) });
      if (!x.ok) throw new Error(x.status);
    },
    async log(day) {
      const rows = await post(`${DB}:runQuery?key=${apiKey}`, { structuredQuery: { from: [{ collectionId: 'visitlog' }], where: { fieldFilter: { field: { fieldPath: 'day' }, op: 'EQUAL', value: { stringValue: day } } }, limit: 500 } }, { authorization: 'Bearer ' + boss.token });
      return rows.filter(x => x.document).map(({ document: { name, fields: f } }) => ({ tag: name.split('_').pop().slice(0, 4), name: f.name.stringValue, first: Date.parse(f.first.timestampValue), last: Date.parse(f.last.timestampValue), n: +f.n.integerValue })).sort((a, b) => b.last - a.last);
    },
  };
  return { talk, visits, admin, on: !!(projectId && apiKey), uid: () => me.uid, name: () => me.name || '', setName: v => { me.name = v.trim().slice(0, 12); keep(); }, list, save };
})();
