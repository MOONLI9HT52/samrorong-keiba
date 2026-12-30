// 말 20종: 이름, 각질, 기본 등급[스태미나, 스피드, 필살], 필살기, 돌발 행동, [몸, 갈기], 소품 SVG
const HORSES = {
  normal: ['보통', '선입', 'S,B,-', '기본기의 힘', '없음', ['#b77b4a', '#5b3520'], ''],
  rocket: ['로켓', '도주', 'C,B,E', '보조 엔진 점화', '부스터 점화!', ['#d8dde6', '#d9363e'], '<path d="M22 40 4 34l8 8-10 5 20 1z" fill="#ff8a1f"/><path d="m22 42-10 0 10 3z" fill="#ffe16b"/>'],
  wild: ['야생', '도주', 'A,A,C', '야성 폭발', '경기장 밖으로 탈출!', ['#9a5a2c', '#f0c26a'], '<path d="M27 34l4 10M33 33l3 9M62 34l2 9" stroke="#5b3010" stroke-width="3"/>'],
  alien: ['외계', '선입', 'B,A,D', '순간이동', 'UFO를 타고 떠나요!', ['#8fd6a4', '#5a4bb0'], '<path d="M80 14 78 3M87 14l4-10" stroke="#5a4bb0" stroke-width="2"/><circle cx="78" cy="3" r="3" fill="#ffd23e"/><circle cx="91" cy="4" r="3" fill="#ffd23e"/>'],
  black: ['흑로롱', '도주', 'A,B,S', '그림자 질주', '백로롱과 같이 나오면 강해져요', ['#34323d', '#15141a'], ''],
  scout: ['수색대', '선입', 'A,A,B', '지름길 발견', '잠깐, 단서 발견!', ['#b99867', '#4d5a34'], '<path d="M72 16h22l-3-8H77z" fill="#4d5a34"/>'],
  squad: ['분조장', '선행', 'B,A,C', '분노의 포효', '폭주! 뒤로 달려요!', ['#c9543f', '#5d1712'], '<path d="m90 6 5-5M95 10l7-2M84 5V0" stroke="#d9363e" stroke-width="2.5"/>'],
  druid: ['드루이드', '추입', 'A,A,B', '숲의 축복', '비둘기 먹이 주는 중', ['#a88c62', '#4c8a3c'], '<path d="M80 13q-2-12 10-11 0 10-10 11z" fill="#5da84a"/>'],
  effort: ['노력가', '추입', 'S,C,E', '새벽 훈련의 성과', '기적의 스퍼트!', ['#c79a63', '#3e2a1c'], '<path d="m74 17 19-4" stroke="#fff" stroke-width="5"/><path d="m83 15 4-1" stroke="#d9363e" stroke-width="5"/>'],
  yandere: ['얀데레', '선행', 'S,S,A', '집착의 추격', '어디 가? 같이 가!', ['#f3c3d3', '#b01f56'], '<path d="m74 12-7-5v10zM74 12l7-5v10z" fill="#b01f56"/>'],
  crush: ['금사빠', '선입', 'D,A,D', '하트 난사', '반했어요…!', ['#ffd0c2', '#f06a87'], '<path d="M96 10c-7-5-6-9-3-9 2 0 3 2 3 2s1-2 3-2c3 0 4 4-3 9z" fill="#ec3a60"/>'],
  veteran: ['참전용사', '선행', 'A,A,B', '최후의 돌격', '참호로 숨어요!', ['#8c7a5c', '#40422f'], '<path d="M71 17q1-14 13-13 10 1 10 11z" fill="#5a633f"/>'],
  office: ['사무직', '추입', 'E,A,E', '칼퇴 본능', '업무 카톡 답장 중…', ['#cdbba4', '#2f3440'], '<path d="m70 34 6-1-2 14-4 3-3-4z" fill="#2546b4"/>'],
  police: ['경찰', '선입', 'A,C,D', '사이렌 단속', '로켓, 거기 서!', ['#6e87b8', '#1e2d57'], '<path d="M77 13q0-9 6-9v8z" fill="#d9363e"/><path d="M83 12V4q7 0 7 7z" fill="#2f7df0"/>'],
  electric: ['전기', '도주', 'C,B,E', '번개 질주', '찌릿! 방전!', ['#ffd94a', '#4a3a10'], '<path d="m16 24-10 9h6l-6 10 13-12h-6z" fill="#f2a900"/>'],
  courier: ['배달부', '선행', 'A,A,D', '총알 배송', '앗, 음식을 떨어뜨렸어요!', ['#b98256', '#22423f'], '<rect x="24" y="14" width="20" height="17" rx="2" fill="#19a79a"/><path d="M24 21h20" stroke="#fff" stroke-width="2"/>'],
  white: ['백로롱', '추입', 'B,B,D', '순백의 날개', '흑로롱과 같이 나오면 강해져요', ['#ffffff', '#cfd6e6'], '<path d="M50 34Q34 26 30 8q9 5 14 6-2-6-2-9 13 12 14 28z" fill="#fff" stroke="#aeb8cf" stroke-width="1.5"/>'],
  lumber: ['나무꾼', '선행', 'S,B,B', '통나무 굴리기', '도끼 받아라!', ['#a4683c', '#c8402f'], '<path d="M30 36 46 12" stroke="#7a4b22" stroke-width="3"/><path d="m43 9 11 5-4 9-9-8z" fill="#9aa4b2"/>'],
  timid: ['소심', '선입', 'S,B,E', '비명 질주', '얼어붙었어요…', ['#c4d6ea', '#7690b4'], '<path d="M98 14q-4 7 0 8 4-1 0-8z" fill="#4aa3ec"/>'],
  insider: ['인싸', '도주', 'B,A,B', '팬들의 함성', '셀카 타임!', ['#e08a4a', '#7b2cab'], '<path d="M80 19h17v4q-4 4-7 0-6 4-10-1z" fill="#1b1b22"/>'],
};
const FRAME = [['#fff', '#222'], ['#222', '#fff'], ['#d9363e', '#fff'], ['#2f63d6', '#fff'], ['#ffd52e', '#222'], ['#178a4c', '#fff'], ['#f58a1f', '#222'], ['#f48fb1', '#222']];
const frameOf = gate => gate <= 4 ? gate : 4 + Math.ceil((gate - 4) / 2);
function horseBody(key, gate, run) {
  const [body, mane] = (HORSES[key] || HORSES.normal)[5], [bg, fg] = FRAME[gate ? frameOf(gate) - 1 : 0];
  const line = key === 'white' ? '#8d98b3' : 'none';
  return `<g class="${run ? 'run' : ''}"><path d="M24 40Q8 34 9 54q7-3 17-7z" fill="${mane}"/>
<g fill="${body}" stroke="${line}"><path class="l1" d="m30 48-10 15 5 2 14-14z"/><path class="l2" d="m62 48 13 14 5-3-10-15z"/><path class="l2" d="m36 50-1 17h6l5-16z"/><path class="l1" d="m58 50 3 16h6l0-17z"/>
<path d="M24 45q-1-13 14-13 14 2 25-1Q66 14 80 12l2-6 5 7q9 6 13 14 0 6-7 5l-9-3q-4 6-7 13-2 11-17 11H36q-11 0-12-8z"/></g>
<path d="M80 11Q62 12 58 33l8-2q2-9 14-13z" fill="${mane}"/><circle cx="86" cy="20" r="2.4" fill="${key === 'black' ? '#fff' : '#1c1a20'}"/>
${gate ? `<rect x="38" y="31" width="19" height="17" rx="2" fill="${bg}" stroke="#0003"/><text x="47.500" y="44.500" text-anchor="middle" font-size="13" font-weight="900" fill="${fg}">${gate}</text>` : ''}
${(HORSES[key] || HORSES.normal)[6]}</g>`;
}
const horse = (key, gate, cls = '') => `<svg class="horse ${cls}" viewBox="0 0 106 70" aria-hidden="true">${horseBody(key, gate)}</svg>`;
