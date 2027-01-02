// 삼로롱 경마: 데이터 기록 + 웹 서버 (Node 18 이상, 설치할 패키지 없음)
//   node server.mjs          사이트를 http://localhost:3720 에서 열고 1분마다 새 경기 기록
//   node server.mjs --once   데이터만 한 번 갱신하고 종료 (예약 실행용)
import { createServer } from 'node:http';
import { readFile, writeFile, mkdir, rename, access } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), 'public');
const DATA = path.join(ROOT, 'data');
const API = 'https://372.ro/api/trpc/stock.race.';
const KEEP = ['id', 'raceDate', 'slot', 'status', 'closeAtMs', 'startAtMs', 'finishAtMs', 'course', 'seedHash', 'seedSecret', 'cancelReason', 'lineup', 'result'];

const HIDE = new Set([2]); // 싣지 않는 경기 (일정이 바뀌어 취소된 시범 경기)

async function api(name, input) {
  const arg = input === null ? { json: null, meta: { values: ['undefined'] } } : { json: input };
  const r = await fetch(`${API}${name}?batch=1&input=${encodeURIComponent(JSON.stringify({ 0: arg }))}`, { signal: AbortSignal.timeout(20000) });
  if (!r.ok) throw new Error(`${name}: HTTP ${r.status}`);
  return (await r.json())[0]?.result?.data?.json;
}
const exists = f => access(f).then(() => true, () => false);
async function save(file, obj) { // 쓰다 멈춰도 원본이 깨지지 않게 임시 파일을 거친다
  await writeFile(file + '.tmp', JSON.stringify(obj));
  await rename(file + '.tmp', file);
}

export async function update() {
  await mkdir(path.join(DATA, 'replay'), { recursive: true });
  const file = path.join(DATA, 'races.json');
  // 파일이 있는데 못 읽으면 여기서 멈춘다. 빈 기록으로 덮어쓰지 않기 위해서다.
  const old = (await exists(file)) ? JSON.parse(await readFile(file, 'utf8')) : { races: [] };
  const ov = await api('overview', null);
  if (!Array.isArray(ov?.races) || !Array.isArray(ov?.finished)) throw new Error('overview 응답 형식이 달라졌어요');
  const byId = new Map(old.races.filter(r => !HIDE.has(r.id)).map(r => [r.id, r]));
  for (const r of [...ov.races, ...ov.finished]) {
    if (!Number.isInteger(r.id) || HIDE.has(r.id)) continue;
    byId.set(r.id, { ...byId.get(r.id), ...Object.fromEntries(KEEP.filter(k => r[k] != null).map(k => [k, r[k]])) });
  }
  // 정규 경기: 마권 판매가 시작된 뒤의 14시, 18시 경기. 사암증권이 시작 시각(regularSinceMs)을 알려주기 전에는 모두 시범 경기다.
  for (const r of byId.values()) for (const h of r.lineup || []) delete h.winPpm; // 사암증권이 더는 공개하지 않는 예상 승률은 싣지 않는다
  for (const r of byId.values()) { if (r.slot < 3 && ov.regularSinceMs != null && r.startAtMs >= ov.regularSinceMs) r.regular = true; else delete r.regular; }
  for (const r of byId.values()) {
    const f = path.join(DATA, 'replay', r.id + '.json');
    if (r.status !== 'settled' || (await exists(f))) continue;
    try {
      const d = await api('replay', { raceId: r.id });
      if (d?.replay) await save(f, d.replay);
    } catch (e) { console.error('리플레이', r.id, e.message); } // 다음 갱신 때 다시 시도
  }
  await save(file, { updatedAt: Date.now(), races: [...byId.values()].sort((a, b) => a.startAtMs - b.startAtMs || a.id - b.id) });
  return byId.size;
}

const TYPES = { '.html': 'text/html', '.css': 'text/css', '.js': 'text/javascript', '.json': 'application/json', '.webp': 'image/webp' };
async function handle(req, res) {
  try {
    const p = decodeURIComponent(new URL(req.url, 'http://x').pathname);
    const f = path.join(ROOT, p === '/' ? 'index.html' : p);
    const type = TYPES[path.extname(f)];
    if (!f.startsWith(ROOT + path.sep) || !type) throw 0;
    const body = await readFile(f);
    res.writeHead(200, { 'content-type': type + '; charset=utf-8', 'cache-control': 'no-cache' }).end(body);
  } catch { res.writeHead(404).end('Not found'); }
}

const tick = () => update().then(n => console.log(new Date().toLocaleTimeString('ko-KR'), `경기 ${n}개 기록됨`), e => { console.error('갱신 실패:', e.message); process.exitCode = 1; });
if (process.argv.includes('--once')) await tick();
else {
  const port = +process.env.PORT || 3720;
  const host = process.env.HOST || '127.0.0.1';
  createServer(handle).listen(port, host, () => console.log(`삼로롱 경마 → http://localhost:${port}`));
  (async function loop() { await tick(); setTimeout(loop, 60000); })();
}
