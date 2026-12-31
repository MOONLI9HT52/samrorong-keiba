// 말 20종: 이름, 각질, 기본 등급[스태미나, 스피드, 필살], 필살기, 돌발 행동
const HORSES = {
  normal: ['보통', '선입', 'S,B,-', '기본기의 힘', '없음'],
  rocket: ['로켓', '도주', 'C,B,E', '보조 엔진 점화', '부스터 점화!'],
  wild: ['야생', '도주', 'A,A,C', '야성 폭발', '경기장 밖으로 탈출!'],
  alien: ['외계', '선입', 'B,A,D', '순간이동', 'UFO를 타고 떠나요!'],
  black: ['흑로롱', '도주', 'A,B,S', '그림자 질주', '백로롱과 같이 나오면 강해져요'],
  scout: ['수색대', '선입', 'A,A,B', '지름길 발견', '잠깐, 단서 발견!'],
  squad: ['분조장', '선행', 'B,A,C', '분노의 포효', '폭주! 뒤로 달려요!'],
  druid: ['드루이드', '추입', 'A,A,B', '숲의 축복', '비둘기 먹이 주는 중'],
  effort: ['노력가', '추입', 'S,C,E', '새벽 훈련의 성과', '기적의 스퍼트!'],
  yandere: ['얀데레', '선행', 'S,S,A', '집착의 추격', '어디 가? 같이 가!'],
  crush: ['금사빠', '선입', 'D,A,D', '하트 난사', '반했어요…!'],
  veteran: ['참전용사', '선행', 'A,A,B', '최후의 돌격', '참호로 숨어요!'],
  office: ['사무직', '추입', 'E,A,E', '칼퇴 본능', '업무 카톡 답장 중…'],
  police: ['경찰', '선입', 'A,C,D', '사이렌 단속', '로켓, 거기 서!'],
  electric: ['전기', '도주', 'C,B,E', '번개 질주', '찌릿! 방전!'],
  courier: ['배달부', '선행', 'A,A,D', '총알 배송', '앗, 음식을 떨어뜨렸어요!'],
  white: ['백로롱', '추입', 'B,B,D', '순백의 날개', '흑로롱과 같이 나오면 강해져요'],
  lumber: ['나무꾼', '선행', 'S,B,B', '통나무 굴리기', '도끼 받아라!'],
  timid: ['소심', '선입', 'S,B,E', '비명 질주', '얼어붙었어요…'],
  insider: ['인싸', '도주', 'B,A,B', '팬들의 함성', '셀카 타임!'],
};
const FRAME = [['#fff', '#222'], ['#222', '#fff'], ['#d9363e', '#fff'], ['#2f63d6', '#fff'], ['#ffd52e', '#222'], ['#178a4c', '#fff'], ['#f58a1f', '#222'], ['#f48fb1', '#222']];
const frameOf = gate => gate <= 4 ? gate : 4 + Math.ceil((gate - 4) / 2);
// 그림은 사암증권(372.ro) 삼로롱 경마의 도로롱. img/<key>-stand|a|b.webp (서 있음, 달리기 두 동작)
function horseBody(key, gate, run) {
  const k = Object.hasOwn(HORSES, key) ? key : 'normal', [bg, fg] = FRAME[gate ? frameOf(gate) - 1 : 0];
  const pic = (pose, cls) => `<image class="${cls}" href="img/${k}-${pose}.webp" x="-1" y="-26.400" width="108" height="96"/>`;
  return `<g class="${run ? 'run' : ''}">${run ? pic('a', 'p1') + pic('b', 'p2') : pic('stand', '')}
${gate ? `<g transform="rotate(${run ? -8 : 0} 31 42)"><rect x="22.500" y="35" width="17" height="14" rx="2" fill="${bg}" stroke="#17131a" stroke-width="1.200"/><text x="31" y="46" text-anchor="middle" font-size="11.500" font-weight="900" fill="${fg}">${gate}</text></g>` : ''}</g>`;
}
const horse = (key, gate, cls = '') => `<svg class="horse ${cls}" viewBox="-2 -27 110 97" aria-hidden="true">${horseBody(key, gate)}</svg>`;
