# 삼로롱 경마 사이트

- `node server.mjs` : http://localhost:3720 에서 사이트가 열리고, 1분마다 372.ro의 경기와 리플레이를 `public/data`에 기록해요. Node 18 이상이 필요하고 따로 설치할 패키지는 없어요.
- `node server.mjs --once` : 데이터만 한 번 갱신하고 끝나요.
- 다른 기기에서도 접속하게 하려면 `HOST=0.0.0.0`, 포트를 바꾸려면 `PORT=번호`를 환경 변수로 넣어요.
- `public/` : 사이트 화면. `horses.js`에 말 이름·색·소품, `app.js`에 화면과 예상가 계산식이 있어요.
- 경기 기록은 계속 쌓여요. 서버가 꺼져 있는 동안 overview의 끝난 경기 목록에서 사라진 경기는 기록되지 않아요.
- 이벤트 `turn`은 인계 노트에 없어서 이름을 추측해 붙였어요 (`app.js`의 `EV`).
- 방문자 예상은 Firebase(익명 로그인 + Firestore)에 저장돼요. `public/config.js`에 프로젝트 값을 넣으면 켜지고, 접근 규칙은 `firestore.rules`에 있어요.
- `watch.mjs`: 90분 안에 시작할 경기가 있으면 정산될 때까지 기다렸다가 사이트 갱신을 바로 실행해요 (`.github/workflows/watch.yml`).
- 댓글은 Firestore `chat/<경기>/msgs`, 방문자 예상은 `picks`에 있어요. 규칙을 고치면 Firebase 콘솔에 다시 게시해야 해요.
