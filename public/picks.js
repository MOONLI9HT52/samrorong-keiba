// 방문자 예상 저장소: Firestore REST + 익명 로그인. 브라우저마다 경기당 예상 하나(문서 id = 경기_사용자).
const Picks = (() => {
  const { projectId, apiKey, dev } = FIREBASE, KEY = 'samrorong-visitor';
  const AUTH = dev ? `http://${dev.auth}/identitytoolkit.googleapis.com/v1` : 'https://identitytoolkit.googleapis.com/v1';
  const TOKEN = dev ? `http://${dev.auth}/securetoken.googleapis.com/v1` : 'https://securetoken.googleapis.com/v1';
  const DB = `${dev ? `http://${dev.db}` : 'https://firestore.googleapis.com'}/v1/projects/${projectId}/databases/(default)/documents`;
  let me = {}; try { me = JSON.parse(localStorage.getItem(KEY)) || {}; } catch {}
  const keep = () => { try { localStorage.setItem(KEY, JSON.stringify(me)); } catch {} };
  const post = async (url, body, head = {}) => { const r = await fetch(url, { method: 'POST', headers: { 'content-type': 'application/json', ...head }, body: JSON.stringify(body) }); if (!r.ok) throw new Error(r.status); return r.json(); };
  async function token() {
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
  return { talk, on: !!(projectId && apiKey), uid: () => me.uid, name: () => me.name || '', setName: v => { me.name = v.trim().slice(0, 12); keep(); }, list, save };
})();
