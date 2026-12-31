// 곧 시작할 경기가 있으면 끝날 때까지 기다렸다가 사이트 갱신을 바로 실행한다. (GitHub 예약 실행은 자주 밀려서)
const API = process.env.RACE_API || 'https://372.ro/api/trpc/stock.race.';
const AHEAD = 90 * 60e3, LIMIT = Date.now() + 170 * 60e3; // 90분 안에 시작하는 경기까지, 최대 170분
const sleep = ms => new Promise(r => setTimeout(r, Math.max(0, ms)));
const input = encodeURIComponent(JSON.stringify({ 0: { json: null, meta: { values: ['undefined'] } } }));
async function overview() {
  const r = await fetch(`${API}overview?batch=1&input=${input}`, { signal: AbortSignal.timeout(20000) });
  if (!r.ok) throw new Error(`overview: HTTP ${r.status}`);
  return (await r.json())[0].result.data.json;
}
async function publish() {
  const { GITHUB_REPOSITORY: repo, GH_TOKEN: token } = process.env;
  if (!token) return console.log('(시험) 갱신 실행');
  const r = await fetch(`https://api.github.com/repos/${repo}/actions/workflows/site.yml/dispatches`, { method: 'POST', headers: { authorization: `Bearer ${token}`, accept: 'application/vnd.github+json' }, body: '{"ref":"main"}' });
  if (!r.ok) throw new Error(`갱신 실행 실패: HTTP ${r.status}`);
}
const waiting = o => o.races.filter(r => !['settled', 'cancelled'].includes(r.status));
for (;;) {
  const next = waiting(await overview()).filter(r => r.startAtMs > Date.now() - 10 * 60e3).sort((a, b) => a.startAtMs - b.startAtMs)[0];
  if (!next || next.startAtMs > Date.now() + AHEAD || next.startAtMs > LIMIT) { console.log('기다릴 경기가 없어요.'); break; }
  console.log(`경기 ${next.id} 대기: ${new Date(next.startAtMs).toISOString()}`);
  await sleep(next.startAtMs + (+process.env.RACE_MS || 95e3) - Date.now());
  const until = Date.now() + 8 * 60e3; let ok = false;
  while (!ok && Date.now() < until) {
    try { ok = !waiting(await overview()).some(r => r.id === next.id); } catch (e) { console.log(e.message); }
    if (!ok) await sleep(+process.env.POLL_MS || 15e3);
  }
  console.log(ok ? `경기 ${next.id} 정산 확인` : `경기 ${next.id} 정산이 늦어요`);
  await publish();
  if (!ok) break; // 같은 경기를 되풀이하지 않는다. 다음 예약 실행이 다시 본다
}
