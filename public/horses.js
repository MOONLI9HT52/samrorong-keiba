// 말 20종 (그림은 이 사이트에서 새로 그린 것): 이름, 각질, 기본 등급[스태미나, 스피드, 필살], 필살기, 돌발 행동, [몸, 갈기], 소품 SVG
const HORSES = {
  normal: ['보통', '선입', 'S,B,-', '기본기의 힘', '없음', ['#b77b4a', '#5b3520'], ''],
  rocket: ['로켓', '도주', 'C,B,E', '보조 엔진 점화', '부스터 점화!', ['#d8dde6', '#d9363e'], '<path d="M22 40 4 34l8 8-10 5 20 1z" fill="#ff8a1f"/><path d="m22 42-10 0 10 3z" fill="#ffe16b"/>'],
  wild: ['야생', '도주', 'A,A,C', '야성 폭발', '경기장 밖으로 탈출!', ['#9a5a2c', '#f0c26a'], '<path d="M14 35l3 9M42 31l2 9M48 32l1 7" stroke="#5b3010" stroke-width="3"/>'],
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
// 소품을 놓는 위치: 머리 소품은 큰 머리에 맞춰 키우고, 몸 소품은 몸통에 맞춘다
const PROP = {
  rocket: 'translate(-9 -2)', electric: 'translate(-9 -8)', courier: 'translate(-7 1)', white: 'translate(-12 4)', lumber: 'translate(-14 -2)', office: 'translate(2 18)',
  alien: 'translate(-64 -21) scale(1.65)', scout: 'translate(-79 -28) scale(1.85)', squad: 'translate(-76 -8) scale(1.8)', druid: 'translate(-66 -27) scale(1.7)', effort: 'translate(-85 -20) scale(1.95)',
  yandere: 'translate(-58 -20) scale(1.6)', crush: 'translate(-78 -8) scale(1.8)', veteran: 'translate(-90 -32) scale(2)', police: 'translate(-72 -29) scale(1.8)', timid: 'translate(-103 -4) scale(2)', insider: 'translate(-83 -7) scale(1.8)',
};
function horseBody(key, gate, run) {
  const v = HORSES[key] || HORSES.normal, [coat, mane] = v[5], [bg, fg] = FRAME[gate ? frameOf(gate) - 1 : 0];
  const skin = key === 'black' ? '#4a4757' : '#fffdfb', ink = '#25202a', eye = key === 'white' ? '#5b8fe0' : mane;
  return `<g class="${run ? 'run' : ''}" stroke="${ink}" stroke-width="2.4" stroke-linejoin="round" stroke-linecap="round">
<path d="M12 40Q-3 38 3 55q8-1 12-8z" fill="${mane}"/>
<g fill="${skin}"><path class="l1" d="M16 48q-7 9-6 16 5 4 9 0 1-6 8-12z"/><path class="l2" d="M56 50q2 9 6 15 6 2 8-3-3-7-4-15z"/>
<path d="M12 57Q3 30 26 29h36q12 2 9 20-1 9-14 9H22q-6 1-10-1z"/>
<path class="l2" d="M24 53q-2 8 0 13 5 3 8-1 0-6 3-11z"/><path class="l1" d="M46 54q0 7 3 12 6 2 8-2-2-5-1-11z"/></g>
<g stroke="none"><path d="M26 52h7M47 52h8" stroke="${skin}" stroke-width="5"/>
${gate ? `<rect x="19" y="33" width="20" height="17" rx="3" fill="${bg}" stroke="${ink}" stroke-width="1"/><text x="29" y="46.500" text-anchor="middle" font-size="13" font-weight="900" fill="${fg}">${gate}</text>` : ''}</g>
<path d="M56 4q-7-13 0-15 8 2 8 13zM87 2q0-14 7-13 6 5-1 17z" fill="${coat}"/>
<path d="M47 40Q43-2 75-3q30 1 28 42-3 7-8 1l-41 1q-4 5-7-1z" fill="${coat}"/>
<path d="M54 26q0 22 21 22 22 0 22-22-3-12-22-12-19 0-21 12z" fill="${key === 'black' ? '#f3eef5' : '#fffaf6'}" stroke-width="1.6"/>
<path d="M50 28Q50 2 75 1q26 1 26 27-8-3-11-13-3 6-8 7-3-4-4-9-5 9-13 9-1-3 0-6-6 7-15 12z" fill="${mane}" stroke-width="1.8"/>
<g stroke="none"><ellipse cx="59" cy="37" rx="4" ry="2.500" fill="#f7a8a0" opacity=".7"/><ellipse cx="92" cy="37" rx="4" ry="2.500" fill="#f7a8a0" opacity=".7"/>
<ellipse cx="66" cy="30" rx="4.200" ry="5.600" fill="${ink}"/><ellipse cx="86" cy="30" rx="4.200" ry="5.600" fill="${ink}"/><ellipse cx="66" cy="32" rx="3" ry="3.200" fill="${eye}"/><ellipse cx="86" cy="32" rx="3" ry="3.200" fill="${eye}"/><circle cx="67.500" cy="27.500" r="1.500" fill="#fff"/><circle cx="87.500" cy="27.500" r="1.500" fill="#fff"/></g>
<path d="M71 38q2.500 4 5 0 2.500 4 5 0" fill="none" stroke-width="1.700"/>
<g stroke="none" transform="${PROP[key] || ''}">${v[6]}</g></g>`;
}
const horse = (key, gate, cls = '') => `<svg class="horse ${cls}" viewBox="-4 -24 112 94" aria-hidden="true">${horseBody(key, gate)}</svg>`;
