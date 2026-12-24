// 킹키부츠 허브 — 공연마다 다른 내용 (app.js · music.html · practice.html · sw.js 는 썸데이와 똑같은 파일을 써요)
self.SHOW = {
  store: '',                      // 기기 저장소 이름 앞말 (킹키부츠는 처음부터 없이 썼어요. 바꾸면 각자 저장한 이름·음원이 안 보여요)
  name: '킹키부츠', en: 'KINKY BOOTS', slug: 'kinkyboots-hub',
  themeColor: '#141416',
  // 화면 글자
  stagingLabel: '10기 정리본 v3', stagingSub: '10기 정리본 v3 (연습대본 기준)',
  musicLabel: '악보·음악', musicSub: '넘버별 AR · MR · 악보', musicMeta: '15곡 · AR · MR · 악보', musicTag: 'SCORE & AUDIO', musicH: '악보 · 음악',
  notionSched: '킹키부츠 일정표',
  castCols: { a: 'A팀 (앙상블 B)', b: 'B팀 (앙상블 C)', c: 'C팀 (앙상블 A)' },
  ex: { target: 'C팀, 엔젤즈', numbers: '4, 7 또는 Land of Lola', mark: 'Lola 등장', markLabel: 'Lola 등장 / 2막 엔딩 동선 수정', who: '찰리, 롤라' },
  // 넘버 (허브: 번호 → 제목)
  nums: { 1:'PRICE AND SON · 세상 가장 아름다운 것', 3:'TAKE WHAT YOU GOT', 4:'LAND OF LOLA', 5:"CHARLIE'S SOLILOQUY", 6:'STEP ONE', 7:'SEX IS IN THE HEEL', 8:'THE HISTORY OF WRONG GUYS', 9:"NOT MY FATHER'S SON", 10:'EVERYBODY SAY YEAH', 11:'WHAT A WOMAN WANTS', 12:'IN THIS CORNER', 13:"CHARLIE'S SOLILOQUY (REPRISE)", 14:'SOUL OF A MAN', 15:'HOLD ME IN YOUR HEART', 16:'RAISE YOU UP / JUST BE' },
  // 일정·영상 제목에서 넘버 알아보기
  numRe: { 1: /price\s*(&|and)\s*son|세상\s*가장/i, 3: /take\s*what/i, 4: /land\s*of\s*lola|랜드\s*오브|롤라의\s*나라/i, 5: /soliloquy(?!.*reprise)|찰리의?\s*독백/i, 6: /step\s*one|스텝\s*원/i, 7: /sex\s*is|in\s*the\s*heel|섹인힐|섹스\s*이즈/i, 8: /wrong\s*guys|연애의\s*흑역사|나쁜\s*남자/i, 9: /father.?s\s*son|아버지의\s*아들/i, 10: /everybody\s*say|에브?리\s*바?디\s*세이|에블바리/i, 11: /what\s*a\s*woman|여자의?\s*로망|여자가\s*원/i, 12: /in\s*this\s*corner|인\s*디스\s*코너/i, 13: /reprise|리프라이즈/i, 14: /soul\s*of\s*a?\s*man|소울\s*오브/i, 15: /hold\s*me|홀드\s*미/i, 16: /raise\s*you|just\s*be|레이즈\s*유|저스트\s*비/i },
  // 악보·음악 페이지
  music: {
    trackMatch: 'number',          // 음원 파일 앞 번호로 넘버를 찾아요 ("4. Land of Lola.mp3")
    pad: true,                     // M04 처럼 두 자리
    nums: [
  { n: 1, t: 'PRICE AND SON · THE MOST BEAUTIFUL THING', k: '프라이스 앤 선 · 세상 가장 아름다운 것', act: 1 },
  { n: 3, t: 'TAKE WHAT YOU GOT', k: '', act: 1, note: '10기 대본에는 없는 곡이에요' },
  { n: 4, t: 'LAND OF LOLA', k: '랜드 오브 롤라', act: 1 },
  { n: 5, t: "CHARLIE'S SOLILOQUY", k: '찰리의 독백', act: 1 },
  { n: 6, t: 'STEP ONE', k: '스텝 원', act: 1 },
  { n: 7, t: 'SEX IS IN THE HEEL', k: '섹스 이즈 인 더 힐', act: 1 },
  { n: 8, t: 'THE HISTORY OF WRONG GUYS', k: '나쁜 남자들의 역사', act: 1 },
  { n: 9, t: "NOT MY FATHER'S SON", k: '아버지의 아들이 아니야', act: 1 },
  { n: 10, t: 'EVERYBODY SAY YEAH', k: '에브리바디 세이 예', act: 1 },
  { n: 11, t: 'WHAT A WOMAN WANTS', k: '여자가 원하는 것', act: 2 },
  { n: 12, t: 'IN THIS CORNER', k: '인 디스 코너', act: 2 },
  { n: 13, t: "CHARLIE'S SOLILOQUY (REPRISE)", k: '찰리의 독백 (리프라이즈)', act: 2 },
  { n: 14, t: 'SOUL OF A MAN', k: '소울 오브 어 맨', act: 2 },
  { n: 15, t: 'HOLD ME IN YOUR HEART', k: '홀드 미 인 유어 하트', act: 2 },
  { n: 16, t: 'RAISE YOU UP / JUST BE', k: '레이즈 유 업 · 저스트 비', act: 2 }
],
    find: { 1: 'PRICE AND SON', 3: 'TAKE WHAT YOU GOT', 4: 'LAND OF LOLA', 5: 'SOLILOQUY', 6: 'STEP ONE', 7: 'SEX IS IN THE HEEL', 8: 'WRONG GUYS', 9: 'FATHER', 10: 'Everybody Say Yeah', 11: 'WHAT A WOMAN', 12: 'IN THIS CORNER', 13: 'SOLILOQUY', 14: 'SOUL OF A MAN', 15: 'HOLD ME', 16: 'RAISE YOU UP' },
    vre: { 1: /price\s*and\s*son|세상\s*가장|most\s*beautiful/i, 3: /take\s*what/i, 4: /lola|롤라의?\s*나라|랜드\s*오브/i, 5: /soliloquy|독백/i, 6: /step\s*one|스텝\s*원/i, 7: /sex\s*is|heel|섹스/i, 8: /wrong\s*guys|나쁜\s*남자/i, 9: /father|아버지/i, 10: /everybody|say\s*yeah|세이\s*예/i, 11: /what\s*a\s*woman|여자가\s*원/i, 12: /in\s*this\s*corner|인\s*디스\s*코너/i, 13: /reprise|리프라이즈/i, 14: /soul\s*of|소울/i, 15: /hold\s*me|홀드\s*미/i, 16: /raise\s*you|just\s*be|레이즈|저스트/i },
    trackRe: [],
    cues: {}
  },
  // 대사 연습
  practice: {
    scriptFormat: 'kinky',         // 정리본 형식
    songNumFirst: false,
    trackMatch: 'number',
    sampleAction: '어린 롤라가 구두를 신고 무대를 걷는다.',
    songs: [
  [13, /soliloquy.*reprise|reprise.*soliloquy/i, "CHARLIE'S SOLILOQUY (REPRISE)"],
  [1, /price\s*and\s*son|세상\s*가장\s*아름다운|most\s*beautiful/i, 'PRICE AND SON · 세상 가장 아름다운 것'],
  [3, /take\s*what\s*you\s*got/i, 'TAKE WHAT YOU GOT'],
  [4, /land\s*of\s*lola/i, 'LAND OF LOLA'],
  [5, /soliloquy/i, "CHARLIE'S SOLILOQUY"],
  [6, /step\s*one/i, 'STEP ONE'],
  [7, /sex\s*is\s*in\s*the\s*heel/i, 'SEX IS IN THE HEEL'],
  [8, /wrong\s*guys/i, 'THE HISTORY OF WRONG GUYS'],
  [9, /father.?s?\s*son/i, "NOT MY FATHER'S SON"],
  [10, /everybody\s*say\s*yeah/i, 'EVERYBODY SAY YEAH'],
  [11, /what\s*a\s*woman\s*wants/i, 'WHAT A WOMAN WANTS'],
  [12, /in\s*this\s*corner/i, 'IN THIS CORNER'],
  [14, /soul\s*of\s*a\s*man/i, 'SOUL OF A MAN'],
  [15, /hold\s*me\s*in\s*your\s*heart/i, 'HOLD ME IN YOUR HEART'],
  [16, /raise\s*you\s*up|just\s*be/i, 'RAISE YOU UP / JUST BE']
]
  }
};
