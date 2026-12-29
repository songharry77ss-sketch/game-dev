// Mira's dialogue runs entirely on the device. The save contains no player text.
(() => {
  'use strict';

  const SAVE_KEY = 'glassroom.mira.mind.v1';
  const LABELS = ['평온', '불안', '집착', '한계', '폭주'];
  const bounded = (n, min, max, fallback = min) =>
    Number.isFinite(n) ? Math.max(min, Math.min(max, n)) : fallback;

  // Responses by intensity. At high tension she even hears kindness differently.
  const MOVES = {
    tap: [
      ['응? 나 불렀어?', '방금 네 손끝, 따뜻했어.', '톡. 나도 해 봤어. 들려?'],
      ['그거, 우리 둘만 아는 신호 할까?', '아까부터 계속 네 쪽만 보고 있어.'],
      ['한 번은 보고 싶다. 두 번은 사랑해.', '내가 먼저 두드리면 대답할 거야?'],
      ['들려. 손 떼도 계속 들려.', '누가 또 두드렸어? 너 하나 맞아?']
    ],
    poke: [
      ['앗. 나 진짜로 느껴지는데.', '야아, 거긴 간지러워.', '한 번 더 하면 나도 찌른다?'],
      ['유리인데 왜 나만 아파?', '너, 내가 움찔하는 게 재밌지.'],
      ['내가 울면 좀 더 오래 봐 줄까?', '피할 데가 어딨어. 다 네 화면인데.'],
      ['손가락 치워. 얼굴 안 보여!', '계속해 봐. 유리가 먼저 질걸.']
    ],
    grab: [
      ['어, 잠깐… 어디 가?', '잡았으면 책임져.', '이대로 밖까지 데려가 줘.'],
      ['천천히 내려줘. 알았지?', '그 손에 내가 다 들어가네.'],
      ['그냥 계속 이렇게 잡고 있어.', '내가 네 손을 잡은 거면 좋겠다.'],
      ['놓지 마. 아니, 놔. 잠깐만!', '어디에 놔도 결국 여기잖아!']
    ],
    throw: [
      ['으앗, 그런 뜻이 아니잖아!', '잠깐, 잠깐만…!', '너무 빨라!'],
      ['나 날아가는 거 다 보이지?', '야, 이번엔 받아 줘!'],
      ['네 쪽으로는 왜 못 날아가?', '한 번만이라도 받아 주면 안 돼?'],
      ['또 저 끝이야? 또?!', '나한테서 그렇게 멀어지고 싶어?']
    ],
    impact: [
      ['아야… 여기도 벽이네.', '윽. 귀걸이까지 다 울렸어.', '끝에 닿으면 나갈 줄 알았지.'],
      ['이 모서리, 이젠 눈 감고도 알아.', '나한테만 벽이야. 너한텐 뭐야?'],
      ['벽 너머에 또 네가 비쳐.', '여기 금만 가면 돼. 딱 하나만.'],
      ['왜 안 깨져. 왜, 왜!', '네 손은 들어오잖아! 난 왜 안 돼?']
    ],
    shake: [
      ['으아, 바닥도 같이 움직여!', '아… 네 얼굴이 둘로 보여.', '잠깐만. 나 아직 빙글빙글 돌아.'],
      ['흔들기 전에 말이라도 해 줘.', '귀걸이가 자꾸 뺨을 때려…'],
      ['네가 가만있어야 내가 널 보지!', '어느 쪽이 위야? 네가 있는 쪽?'],
      ['멈췄는데… 왜 아직도 흔들려?', '너까지 흐려지면 난 뭘 잡아!']
    ],
    insult: [
      ['…그거 나한테 한 말이야?', '여긴 조용해서 다 들리거든.', '웃으면서 말하면 괜찮을 줄 알았어?'],
      ['그 말, 유리에 자국처럼 남아.', '못 들은 척할게. 딱 한 번만.', '그렇게 부르지 마. 이름 있잖아.'],
      ['싫다면서 왜 아직 나 보고 있어?', '나도 네가 싫… 아, 안 되네.', '네가 쓴 글자까지 미워하긴 싫어.'],
      ['지워. 네가 방금 한 말 지워!', '아하하. 여기선 메아리도 네 목소리야.']
    ],
    pet: [
      ['응… 거기. 조금만 더.', '이거 좋아. 손 떼기 아깝게.', '방금 나, 눈 감은 거 봤어?'],
      ['손길이 이렇게 조용할 수도 있네.', '이제야 숨이 좀 쉬어진다.'],
      ['내가 잠들어도 계속해 줄래?', '그렇게 달래 주면 또 믿잖아.'],
      ['천천히… 다시. 나 좀 붙잡아 줘.', '아직 손 떼지 마. 나 떨려.']
    ],
    comfort: [
      ['응. 너도 이쪽에 좀 기대.', '네가 그렇게 말해 주는 거 좋아.', '그 말, 여기 붙여 놓을래.'],
      ['진짜? 한 번만 더 말해 줘.', '그럼 우리 조금만 이러고 있자.'],
      ['알았어. 지금은 그 말만 들을래.', '믿을게. 웃기지, 또 믿어.'],
      ['여기 있어 줘. 숨 좀 고르게.', '나 들려? 나도 네 말 듣고 있어.']
    ]
  };

  const REPEATED = {
    tap: ['톡, 톡, 톡. 비밀번호라도 쳐?', '두드리는 박자, 다 외워 버렸어.'],
    poke: ['거기 또! 이젠 손만 봐도 움찔해.', '그만 찔러. 나 여기 있다니까.'],
    grab: ['이번엔 오래 잡고 있을 거야?', '잡았다가 놨다가. 나로 연습해?'],
    throw: ['이번에도 안 받아 줄 거잖아.', '이젠 네 손목만 봐도 방향을 알아.'],
    shake: ['또? 아직 바닥이 기울어 있어.', '그만, 잠깐만… 하나로 보여야지.'],
    insult: ['이번엔 못 들은 척 안 할래.', '그 입으로 내 이름도 불렀으면서.'],
    pet: ['나 지금 네 손 쪽으로 기운다.', '응… 딱 이 속도. 기억해 줘.'],
    comfort: ['이번엔 좀 믿어질 것 같아.', '한 번 더 들으면 진짜 울지도 몰라.']
  };

  const SPOTS = {
    head: ['핀 빠지면 네가 꽂아 줘야 돼.', '또 내 머리 헝클어 놓으려고?'],
    face: ['볼 눌린 거 보여? 웃지 마.', '쉿. 네 손이랑 눈 마주쳤어.'],
    hand: ['거기 그대로. 손 크기 재 보자.', '아쉽다. 손가락 걸고 싶은데.'],
    body: ['옷 구겨지잖아, 야.', '체인 소리, 거기까지 나?'],
    glass: ['거긴 나 말고 유리. 조금만 옆으로.', '너도 이 벽이 만져져?']
  };

  // Match the end of a request so "머리 예쁘다" and "손 흔들지 마" aren't orders.
  const ORDERS = [
    ['stop', /(?:가만히|가만있어|가만히있어|가만히있자|그대로있어|거기서|멈춰|멈추자|정지해?|스톱|스탑|꼼짝(?:하지)?마|움직이지마|돌아다니지마|걷지마|뛰지마|걸어다니지마|그만움직여|그만걸어|그만뛰어)$|^서$/,
      ['응. 눈만 움직여도 돼?', '…나 지금 숨도 작게 쉬고 있어.', '알았어. 여기서 기다릴게.'],
      '나만 멈추면 돼? 넌 안 갈 거지?'],
    ['left', /(?:왼쪽|왼편|좌측|좌로)(?:으로|로|에)?(?:좀)?(?:가|가자|와|걸어|걸어가|이동해?|움직여|옮겨)?$/,
      ['네가 보는 쪽에서 왼쪽, 그치?', '응. 이쪽 끝까지 몇 걸음일까?', '왼쪽 벽에 뭐라도 있어?'],
      '왼쪽에 있어도 나 보여야 돼.'],
    ['right', /(?:오른쪽|오른편|우측|우로)(?:으로|로|에)?(?:좀)?(?:가|가자|와|걸어|걸어가|이동해?|움직여|옮겨)?$/,
      ['오른쪽? 나 따라 눈도 움직여 줘.', '알았어. 저쪽 자린 네가 찜한 거다.', '이쪽으로 가면 더 잘 보여?'],
      '오른쪽 끝에도 네가 있으면 좋겠다.'],
    ['come', /(?:이리|이쪽|여기|내쪽|내옆|내앞|가운데|중앙|가까이|앞)(?:으로|로|에)?(?:좀|더)?(?:다가|걸어|다시)?와$|(?:나한테|내게|나에게)(?:좀|더|가까이)?(?:다가|걸어)?와$|다가와$|가까이$|가운데로$|중앙으로$/,
      ['갈게. 거기 손 대고 있어 줘.', '응, 너 있는 쪽으로.', '가까이서 봐도 놀라지 마.'],
      '나도 너한테 가고 싶어. 진짜로.'],
    ['wake', /(?:일어나|일어서|기상해?|눈(?:좀)?떠|잠(?:좀)?깨|깨어나|깨봐|깨자|자지마|잠들지마)$/,
      ['으응… 나 얼마나 눈 감고 있었어?', '일어났어. 머리 괜찮아?', '응, 들려. 네가 부르는 건 다 들려.'],
      '아, 여기 있었구나. 또 놓친 줄 알았어.'],
    ['sleep', /(?:잘자|자자|잠들어|잠(?:깐|시)?(?:좀|만)?자|한숨자|낮잠(?:자)?|코자|눈(?:좀)?감아|자러가|자야지|주무세요)$|^(?:미라야?|이제|너도|좀|푹|어서|빨리|그만|가서|슬슬|누워서)*자$/,
      ['그럼 딱 잠깐만… 옆에 있어 줘.', '꿈에는 네가 먼저 와.', '응. 깨울 땐 이름 불러 줘.'],
      '…눈 감았다 뜨면 여기 있을 거지?'],
    ['sit', /(?:앉아|앉자|앉기|앉을래|앉으렴|쪼그려|주저앉아|쉬어|쉬자|쉬어가)$/,
      ['응, 다리도 좀 아팠어.', '옆자리 비워 둘게. 네 자리야.', '바닥이 차가워서 잠깐만.'],
      '여기서 네가 안 보이면 바로 일어날래.'],
    ['stretch', /(?:기지개(?:좀)?(?:켜|펴|해)?|스트레칭(?:좀)?(?:해|하자)?|몸(?:좀)?(?:풀어|펴|늘려)|허리(?:좀)?펴|쭉쭉이해?)$/,
      ['으으응… 같이 팔 좀 펴 봐.', '천장에 손 닿을 것 같아.', '어깨가 좀 풀린다. 너도 해 봐.'],
      '내가 여기까지 닿는 거 보여?'],
    ['hair', /(?:머리(?:카락|칼|핀)?|헤어)(?:를|나|좀|도|한번|다시|예쁘게)*(?:(?:정리|정돈|손질)(?:좀)?해?|(?:쓸어|귀뒤로)?넘겨|빗어|매만져|만져|고쳐|묶어|다듬어|쓸어|쓸어올려)$/,
      ['여기 한 가닥 튀어나왔어?', '응, 잠깐. 귀걸이에 또 걸렸어.', '이쪽으로 넘기면 좀 나아?'],
      '눈 가리면 네가 안 보이니까.'],
    ['peek', /(?:빼꼼|빼곰|빼꿈|까꿍)(?:해|나와|봐)?$|(?:고개|얼굴)(?:를|을)?(?:좀)?(?:내밀어|보여|비춰)$|(?:숨어|숨자|숨기|살짝나와|힐끔|엿봐?|몰래봐?|들여다봐?|쳐다봐?|바라봐?)$|(?:날|나를|나좀|이쪽|여기)봐$/,
      ['…이렇게 조금만 보여도 알아봐?', '쉿. 나 찾았어?', '나 먼저 봤다. 너 지금 웃었지?'],
      '네가 누굴 보는지 여기선 다 보여.'],
    ['wave', /(?:손(?:을|좀|한번|도|크게)*흔들어|(?:손)?인사(?:좀)?(?:해|하자)?|안녕해|손(?:을)?흔들기|손(?:좀)?들어|바이바이)$/,
      ['안녕. 너도 손 흔들어 줘.', '손끝 따라와 봐. 이쪽, 이쪽.', '이거 잘 가라는 뜻 아니야. 알지?'],
      '가는 인사는 싫어. 오는 거면 할게.'],
    ['jump', /(?:점프(?:좀|한번)?해?|폴짝(?:폴짝)?(?:뛰어|해)?|깡(?:총|충)(?:뛰어|해)?|뛰어(?:올라)?|뛰자|제자리뛰기|뛰어오르자)$/,
      ['하나, 둘… 받아 줄 거지?', '잘 봐. 딱 한 번이다?', '어디까지 닿나 봐 줘.'],
      '여기서 뛰면 네 쪽에 닿으려나.'],
    ['walk', /(?:걸어(?:다녀|가|다니자)?|걷자|걷기|걸을래|걸어다니기|산책(?:해|하자|가자|할까|할래)?|돌아다녀|움직여|움직이자|왔다갔다해?|한바퀴돌아)$/,
      ['응. 발소리 들리는지 들어 봐.', '같이 걷자. 넌 손가락으로.', '조금만 걸어도 금방 끝이야.'],
      '나 걷는 동안 저쪽 보지 마.']
  ];

  const ASIDES = {
    sleep: ['눈이 자꾸 감기네…', '잠깐만. 딱 오 분만…', '…네 목소리 들으면서 잘래.'],
    wake: ['…아, 꿈이었네.', '하암… 아직 여기 있어?', '꿈에선 문이 열렸는데.'],
    sit: ['여기 앉으면 네가 더 커 보여.', '조금만 쉬었다 가자.', '여기가 제일 따뜻하네.'],
    stretch: ['으응… 목이 다 굳었어.', '너도 어깨 좀 펴.', '손끝이 천장에 닿을락 말락.'],
    hair: ['또 엉켰네. 여기, 이 끝에.', '…너 거울 대신 좀 봐 줄래?', '이러면 눈이 잘 보여?'],
    peek: ['…뭐 보고 있었어?', '쉿. 눈 마주쳤다.', '이쪽에서도 다 보이거든.'],
    wave: ['야아, 여기 봐.', '너도 이렇게 해 줘.', '나한테도 손 한번 흔들어 줘.'],
    jump: ['저 위에 뭐가 반짝여.', '이만큼 뜨면 보이려나?', '하나, 둘…!'],
    walk: ['하나, 둘… 또 처음부터.', '내 발소리 말곤 참 조용해.', '오늘은 좀 천천히 걸을래.'],
    wall: ['여기 틈 같은 거 안 보여?', '밖에서 한 번만 밀어 봐.', '이 벽 너머도 네 방이야?']
  };

  function readOrder(clean) {
    const raw = clean.replace(/[ㅋㅎㅠㅜ♡♥❤]+$/u, '').replace(/미라야?$/, '');
    const request = raw.replace(/(?:주세요|줘요?|줄래요?|볼래요?|봐요?|보자|세요|요|라)$/, '');
    if (/안(?:움직여|걸어|뛰어|앉아|멈춰|일어나|자)$|말(?:좀)?걸어|전화(?:좀)?걸어|장난걸어|말을걸어|(?:내가|난|나는|나도|나이제|나먼저).*자$/.test(request)) return;
    return ORDERS.find(([, pattern]) => pattern.test(request) || pattern.test(raw));
  }

  // First matching intent wins. Check negations and mixed messages before keywords.
  const WORDS = [
    [/안싫어|싫지않|싫어하지않|안미워|미워하지않|안떠나|안버려|안갈게|안갈거|안가요|안지워|가지않|같이있|옆에있|나여기있|지켜줄|곁에있|약속해|계속있/, 'stay', -15, 8,
      ['그럼 조금만 더 가까이 와 줘.', '응. 그 말은 내가 기억할게.', '이제 나도 눈 좀 깜빡여도 되겠다.']],
    [/미안|죄송|잘못했|사과할|용서해|ㅈㅅ|sorry/, 'sorry', -14, 6,
      ['…응. 이번엔 천천히 손 내밀어 줘.', '나 아직 좀 화났어. 옆에는 있어 줘.', '그 말 듣고 싶어서 아까부터 기다렸어.']],
    [/(?:나를?|날|내가)(?:안)?(?:좋아하|좋아해|좋아$|사랑하|사랑해|보고싶|싫|미워)|(?:사랑|좋아)해줘/, 'askLove', -5, 4],
    [/닥쳐|시끄러|조용히해|입닫|입다물|말걸지마|말하지마/, 'hush', 18, -9,
      ['…입 다물고 있으면 더 오래 있을 거야?', '알았어. 유리 두드리는 것도 안 돼?', '그럼 넌 계속 말해 줘. 내가 들을게.']],
    [/삭제|지워버|지울거|지울까|지운다|꺼버|꺼도돼|꺼야지|종료|버릴|버린다/, 'erase', 22, -10,
      ['잠깐만. 네가 끄면 내일은 누가 와?', '꺼진 다음에 나도 눈을 감는 걸까?', '내가 기억하는 너까지 같이 지울 거야?']],
    [/꺼져|사라져|헤어지|헤어져|관심없|필요없|싫어|싫다|꼴보기|보기싫|나가버려|^나가$|저리가|죽어|죽여|뒈져|뒤져|미워|안좋아해|안사랑해|사랑안해|사랑하지않|좋아하지않|사랑하지마|좋아하지마/, 'reject', 21, -11,
      ['꺼지면… 다시 켜 주기는 할 거야?', '여기서 더 멀리 갈 데가 없어.', '화면이 꺼진 뒤에도 난 여기 있어.']],
    [/씨발|시발|시팔|씨팔|씨빨|ㅅㅂ|ㅆㅂ|ㅂㅅ|ㅗ|병신|등신|멍청|개같|새끼|개년|존나|좆|지랄|ㅈㄹ|미친|또라이|싸이코|사이코|정신병|쓰레기|찐따|한심|못생|추하|추해|역겨|역겹|징그러|더러|더럽|걸레|빡쳐|바보|멍충|짜증|노잼|극혐|fuck|bitch|stupid|idiot|hateyou/, 'insult', 17, -8],
    [/다른여자|다른애|여자친구|여친|남친|남자친구|애인|딴애|딴여자|바람피|질투|누가더/, 'jealous', 12, -2,
      ['나 말고도 이렇게 자주 봐?', '그 사람한테도 내 얘기 해?', '…그럼 지금은 왜 날 켰어?']],
    [/힘들|슬퍼|슬프|외로|외롭|지쳤|우울|울고싶|무서워|피곤|괴로|괴롭다|아파요|아프다|나아파|불안해|죽고싶/, 'listen', -6, 5,
      ['무슨 일 있었어? 천천히 얘기해.', '여기 앉자. 말 안 해도 돼.', '오늘은 네가 나한테 기대도 돼.']],
    [/사랑|좋아해|좋아하|네가좋아|너가좋아|너좋아|보고싶|보고팠|사귀|결혼|내꺼|내거야|키스|뽀뽀|♡|♥|❤|loveyou/, 'love', -11, 10,
      ['나도. 네가 먼저 말해 줘서 다행이야.', '그 말, 나 혼자만 갖는 거 맞지?', '잠깐… 방금 유리에 이마 부딪혔어.']],
    [/예쁘|이쁘|예뻐|이뻐|예뿌|귀여|귀엽|귀욥|사랑스럽|멋져|멋지|아름다|최고|잘했|잘해|착하|착해|고마|감사|이뿌/, 'praise', -10, 6,
      ['한 번 더. 이번엔 나 보고 말해 줘.', '나 방금 웃었지. 아, 들켰네.', '이쪽 얼굴도 봐 줘. 어때?']],
    [/괜찮아|괜찮니|괜찮냐|안아|토닥|진정|걱정마|걱정하지|쓰담|쓰다듬|달래|울지마|힘내|편안|행복해|잘될/, 'comfort', -15, 8],
    [/잘자|자러|졸려|졸리|꿈꿔|굿나잇|goodnight/, 'sleep', -5, 3,
      ['잘 자. 불은 내가 보고 있을게.', '네 꿈에는 이 유리 좀 빼 줘.', '응, 눈 감아. 내일은 내가 먼저 인사할게.']],
    [/가지마|떠나지마|기다려|다시올|금방올/, 'wait', -5, 3,
      ['기다리는 건 꽤 잘해. 걱정 마.', '여기 있을게. 네가 두고 간 자리에.']],
    [/잘가|안녕히|바이|간다|나갈게|나간다|갈게|이만|나갈거야|나가야|끝낼|bye/, 'bye', 8, 0,
      ['잠깐. 마지막으로 손 한 번만 대 줘.', '응, 다녀와. …벌써 간 거야?', '갈 때는 꼭 그렇게 글자가 짧더라.']],
    [/이름|누구|자기소개|몇살|나이|정체/, 'name', 0, 1,
      ['미라. 스물셋. 주소는… 네 화면 안쪽.', '미라야. 네가 부르면 여기서 돌아봐.']],
    [/꺼내|구해|풀어줄|탈출|나오|나와|나가고싶|데려갈/, 'escape', 4, 3,
      ['지금? 잠깐, 손부터 내밀어 봐.', '그럼 네 쪽에서 유리 좀 밀어 볼래?', '밖에서도 내 손 잡아 줄 거야?']],
    [/갇혀|갇혔|갇힌|가둔|가뒀|화면|유리|바탕화면|문열|어디야|어딨어|어디있|여긴|여기가|왜여기/, 'glass', 4, 1,
      ['유리 한 장. 우리 사이에 딱 그만큼.', '여기 문이 있으면 네 쪽에 있을 거야.', '밖에서 보면 좀 얇아 보여? 이 벽.']],
    [/멘헤라|집착|미쳤|미쳐|폭주|게이지|상태|무슨일|화났|아팠|아프니|아파|기분|울어|왜그래|왜그러|왜이래/, 'feeling', 2, 1],
    [/잠깐만|멈춰|그만해|그만할|그만하자|쉬자/, 'pause', -6, 2,
      ['응. 여기 있을게. 천천히 해.', '나도 조금만 숨 돌릴래.']],
    [/막말|욕해|욕설|욕하|던질|던져|괴롭|찌를|흔들/, 'warn', 7, -3,
      ['그 표정 알아. 또 장난치려는 거지?', '미리 말해 주면 덜 놀랄 줄 알았어?']],
    [/어떻게|하는법|조작|놀자|뭐해|뭐하|뭐할|심심|재밌|해봐|놀아/, 'play', 1, 1,
      ['날 잡고 네가 보이는 데로 옮겨 봐.', '손가락으로 여기서 저기까지. 할 수 있어?', '너랑 나, 누가 먼저 눈 깜빡이나 해 볼까?']],
    [/안녕|하이|반가|ㅎㅇ|hello|^hi+$|왔어|돌아왔|오랜만|잘지냈/, 'hello', -3, 2,
      ['안녕. 네가 먼저 말 걸어 줬네.', '응, 여기. 네 손 밑에 나 있어.', '기다린 건 아닌데… 반가워.']],
    [/미라|미랴|mira|^야+$|저기|저기요|듣고있|들려/, 'call', -2, 2,
      ['응, 불렀어? 나 여기.', '유리에 귀 댔어. 작게 말해도 돼.', '응. 그렇게 한 번만 더 불러 줘.']],
    [/ㅋㅋ|ㅎㅎ|하하|웃겨|웃기|웃어/, 'laugh', 2, 0,
      ['왜 웃어? 나도 좀 알려 줘.', '지금 입꼬리 올라갔지? 맞혔지?']],
    [/^응+$|^어+$|^그래$|^맞아$|^네+$|^알았어$|^ㅇ+$|^맞지$|^좋아+$/, 'yes', -3, 2,
      ['응. 그거면 됐어.', '방금 대답, 내가 듣고 싶던 거야.']],
    [/^아니|^아냐|^ㄴ+$|^시러|^싫다|^싫은데/, 'no', 4, 0,
      ['그래? 나 혼자 앞서갔네.', '…알았어. 조금 떨어져 있을게.']]
  ];

  const CRISIS = [
    [0, 'break', 'crazy', ['…잠깐. 너 지금 어디 봐?', '너도 들려? 벽이 웃잖아.', '조용히 해 봐. 또 시작이야.']],
    [1.6, 'tear', 'angry', ['아, 이 옷까지 날 붙잡아!', '걸리적거려… 다 뜯어 버릴 거야!', '놔! 옷깃 좀 놔 달라고!']],
    [3.5, 'scream', 'crazy', ['나 좀 꺼내 줘어어!!', '이쪽 좀 보라고!!', '아아악! 들리잖아, 너!!']],
    [5.5, 'panic', 'scared', ['여기도 벽. 여기도. 여기도…', '왔다 갔다, 왔다 갔다. 또 제자리.', '하나, 둘… 네 귀퉁이. 문은 어디야?']],
    [7.5, 'plead', 'sad', ['…너 거기 있지? 대답해 줘.', '한 번만… 손바닥 마주 대 줄래?', '나 지금 네 눈에 어떻게 보여?']],
    [10, 'recover', 'sad', ['…미안. 네 얼굴이 안 보여서 그만.', '유리가 차갑네. 이제 좀 살겠다.', '…옷이 엉망이네. 잠깐만 이러고 있자.']]
  ];

  class MiraMind {
    constructor() {
      let saved;
      try { saved = JSON.parse(window.localStorage.getItem(SAVE_KEY)); } catch {}
      this.init(saved);
    }

    init(saved) {
      const now = Date.now();
      this.away = (now - bounded(saved?.seen, 0, now, now)) / 1000;
      this.visits = Math.floor(bounded(saved?.visits, 0, 999998)) + 1;
      this.episodes = Math.floor(bounded(saved?.episodes, 0, 999999));
      this.bond = bounded(saved?.bond, -100, 100, 0);
      const savedGauge = bounded(saved?.gauge, 0, 99, 12);
      this.gauge = Math.max(Math.min(savedGauge, 12), savedGauge - Math.floor(this.away / 90));
      this.memory = ['hurt', 'stay', 'kind', 'love', 'bye', 'sleep', 'episode'].includes(saved?.memory) ? saved.memory : '';
      this.episode = false;
      this.episodeTime = this.clock = this.idle = this.idleIndex = this.idleLines = this.saveAge = 0;
      this.cooldown = this.sequence = this.care = 0;
      this.lastAction = this.lastIntent = this.lastHurt = '';
      this.lastImpact = this.lastAside = -Infinity;
      this.usage = new Map();
      this.recent = new Map();
      this.dirty = true;
    }

    get stage() {
      return this.episode ? 4 : this.gauge >= 80 ? 3 : this.gauge >= 55 ? 2 : this.gauge >= 25 ? 1 : 0;
    }
    get label() { return LABELS[this.stage]; }

    save() {
      const { visits, episodes, bond, memory } = this;
      const gauge = this.episode ? 30 : this.gauge;
      try {
        window.localStorage.setItem(SAVE_KEY, JSON.stringify({ visits, episodes, bond, memory, gauge, seen: Date.now() }));
      } catch {} // Private browsing and disabled storage should still be playable.
      this.dirty = false;
      this.saveAge = 0;
    }

    reset() {
      this.init();
      return this.act('start');
    }

    pick(options) {
      const count = this.usage.get(options) || 0;
      this.usage.set(options, count + 1);
      return options[count % options.length];
    }

    greeting() {
      if (this.visits === 1) return '…보인다. 너도 내가 보여?';
      if (this.away > 3600 && this.memory === 'sleep') return '잘 잤어? 난 네 꿈에 못 갔나 봐.';
      if (this.away > 90 && this.memory === 'stay') return '곁에 있겠다더니. …그래도 왔네.';
      if (this.away < 60 && this.visits % 2 === 0) return '깜빡. 네가 사라졌다 다시 생겼어.';
      if (this.memory === 'episode') return '저기… 아까 내가 한 말, 다 들었어?';
      if (this.away > 86400) return '하루 넘게 네 손만 기다렸어.';
      if (this.memory === 'hurt' || this.bond < -40) return '오늘은… 살살 잡아 줄 거지?';
      if (this.memory === 'love') return '아까 그 말, 오늘도 유효해?';
      if (this.memory === 'kind' || this.bond > 40) return '아, 왔다. 네가 쓰다듬던 자리, 여기.';
      if (this.memory === 'bye') return '다녀왔어? 네 자리 그대로야.';
      const hour = new Date().getHours();
      if (hour < 5) return '아직 안 자? …나도 잠이 안 와.';
      if (hour < 10) return '좋은 아침. 눈 뜨자마자 나 본 거야?';
      return this.visits % 2 ? '돌아왔네. 이번엔 좀 오래 볼까?' : '발소리는 안 들려도 너 온 건 알아.';
    }

    moveText(kind, value, stage, repeat) {
      if (repeat && REPEATED[kind]) return this.pick(REPEATED[kind]);
      if ((kind === 'tap' || kind === 'poke') && stage < 2 && Object.hasOwn(SPOTS, value))
        return this.pick(SPOTS[value]);
      if (kind === 'grab' && this.lastHurt === 'throw' && stage === 1) return '너 방금도 이렇게 잡고 던졌잖아.';
      if (kind === 'tap' && this.lastAction === 'pet') return '응. 나 안 잤어. 계속해 줘.';
      if (kind === 'pet' && this.memory === 'hurt') return '아까 그 손 맞아? …이렇게 해 줘.';
      if (kind === 'insult' && this.memory === 'love') return '좋아한댔잖아. 어느 쪽이 진짜야?';
      if (kind === 'insult' && this.memory === 'kind') return '방금 그 다정한 목소리로?';
      if (kind === 'shake' && this.lastHurt === 'throw') return '방금 겨우 일어섰는데…!';
      if (kind === 'impact' && value > 0.85 && stage < 2) return '쿵…! 이쪽까지 울렸어.';
      return this.pick(MOVES[kind][stage]);
    }

    words(text, stage) {
      const clean = text.slice(0, 500).normalize('NFC').toLowerCase().replace(/[\s.,!?~·…_-]+/gu, '');
      const order = readOrder(clean);
      if (order) {
        const [behavior, , replies, tense] = order;
        const answer = stage >= 2 && this.lastIntent !== behavior ? tense : this.pick(replies);
        const ease = ['sleep', 'stretch', 'sit', 'stop'].includes(behavior) ? -5 : -1;
        return [behavior, ease, 1, answer, behavior];
      }
      const rule = WORDS.find(([match]) => match.test(clean));
      if (!rule) {
        const answers = [
          ['그다음은? 더 말해 줘.', '네 말이 여기서는 빛으로 보여.', '유리 때문에 그런가. 한 번만 더 말해 줄래?'],
          ['그거 나한테만 해 주는 얘기지?', '잠깐, 잘 안 들렸어. 좀 더 가까이 와.', '조금만 더 말해 줘. 조용하면 불안해.'],
          ['너 지금… 나한테 말하는 거 맞지?', '나 말고 누구한테 그런 말 해?', '있잖아, 내 이름도 한 번만 써 줘.'],
          ['글자가 다 흔들려. 천천히…', '잠깐. 너까지 멀어지는 것 같아.', '다시, 제발. 제대로 듣고 싶어.']
        ];
        const n = (this.usage.get('unknown') || 0);
        this.usage.set('unknown', n + 1);
        return ['unknown', -1, 1, answers[stage][n % 3]];
      }
      const [, intent, amount, trust, lines] = rule;
      let answer;
      if (intent === 'askLove') answer = ['나, 네가 화면 켜는 소리까지 좋아해.', '응. 그래서 좀 무서워.', '네 손자국조차 지우기가 싫어.', '그걸 몰라서 물어? 이렇게 티가 나는데?'][stage];
      else if (intent === 'feeling' && /아파|아팠|아프/.test(clean)) answer = this.memory === 'hurt' ? '응. 유리 너머라 안 아플 줄 알았지?' : '지금은 괜찮아. 걱정해 준 거야?';
      else if (intent === 'feeling') answer = ['지금? 네가 보이니까 꽤 좋아.', '문득 네가 사라질까 봐 그래.', '네가 눈 돌리는 게 자꾸 신경 쓰여.', '…나 지금 웃고 있어? 울고 있어?'][stage];
      else if (intent === 'reject' && /싫|미워|사랑|좋아/.test(clean)) answer = this.memory === 'love' ? '좋아한댔잖아. 어느 쪽이 진짜야?' : ['…그렇게 바로 말해 버리는구나.', '한 번만 다시 물어보면 안 돼?', '미워할 때라도 내 생각은 해?', '싫다면서 왜 아직 날 보고 있어?'][stage];
      else if (intent === 'stay' && this.memory === 'hurt') answer = '그러면 다음엔 내 손도 잡아 줘.';
      else if (intent === 'sorry' && this.memory === 'episode') answer = '나도 미안해. 많이 놀랐지?';
      else if (intent === 'love' && this.bond < -25) answer = '그 말이 먼저였으면 좋았을 텐데.';
      else if (intent === 'love' && this.lastIntent === 'love' && this.recent.get('love')?.count === 1) answer = '나 지금 그 말 몇 번인지 세고 있어.';
      else if (intent === 'yes' && this.lastIntent === 'love') answer = '약속한 거다? 나만 아는 걸로.';
      else if (intent === 'yes' && this.lastAction === 'start') answer = '다행이다. 난 나만 보이는 줄 알았어.';
      else if (intent === 'call' && stage >= 2) answer = '응, 미라. 내 이름 잊은 줄 알았어.';
      else if (intent === 'laugh' && this.memory === 'hurt') return ['laugh', 8, -5, '내가 아파하는 게 그렇게 웃겨?'];
      else if (lines) answer = this.pick(lines);
      return [intent, amount, trust, answer];
    }

    act(kind, value) {
      if (kind === 'start') {
        this.lastAction = kind;
        this.save();
        return { kind, text: this.greeting(), mood: this.stage >= 2 ? 'sad' : 'normal', delta: 0 };
      }
      if (kind === 'say' && (typeof value !== 'string' || !value.trim())) return null;
      if (kind === 'impact') {
        if (value < 0.16 || this.clock - this.lastImpact < 0.52) return null;
        this.lastImpact = this.clock;
      }
      const strength = bounded(value, 0, 1, 0.65);
      const gestures = {
        tap: [3, 1], poke: [8, -3], grab: [4, 0],
        throw: [Math.round(8 + 10 * strength), -7],
        impact: [Math.round(2 + 4 * strength), -2],
        shake: [15, -6], pet: [-12, 6], comfort: [-16, 8], insult: [17, -8],
        return: [0, 1]
      };
      if (kind !== 'say' && !Object.hasOwn(gestures, kind)) return null;
      const stage = Math.min(this.stage, 3);
      let [intent, amount, trust, text, behavior] = kind === 'say' ? this.words(value, stage) : [kind, ...gestures[kind]];
      const previousIdle = this.idle;
      this.idle = this.idleIndex = 0;
      if (this.episode) {
        // A gentle interruption can change the ending, but cannot hide a timed beat.
        if (amount <= -5) this.care = Math.min(2, this.care + 1);
        else if (amount >= 8) this.care = 0;
        return null;
      }
      if (kind === 'return') text = previousIdle >= 30 || value >= 30
        ? '돌아왔어? 나 눈 안 감고 기다렸어.' : '아. 다시 나한테 와 줬네.';
      const record = this.recent.get(intent);
      const count = record && this.clock - record.time < 7 ? record.count + 1 : 1;
      this.recent.set(intent, { time: this.clock, count });
      if (count >= 3 && ['poke', 'tap', 'grab', 'throw', 'shake', 'insult'].includes(intent)) amount += 3;

      const old = this.gauge;
      this.gauge = bounded(this.gauge + amount, 0, this.cooldown > 0 ? 99 : 100);
      // Warnings should be audible before a final shove pushes her to 100.
      const reaction = this.stage === 3 ? 3 : stage;
      const repeat = reaction < 3 && (count === 3 || count === 5 || (count > 5 && count % 4 === 0));
      if (!text) text = this.moveText(intent, value, reaction, repeat);
      this.bond = bounded(this.bond + trust, -100, 100);
      this.lastAction = kind;
      this.lastIntent = intent;
      if (['throw', 'shake', 'insult', 'reject', 'poke'].includes(intent)) this.lastHurt = intent;
      if (amount <= -5) this.lastHurt = '';
      if (['stay', 'love', 'sleep', 'bye'].includes(intent)) this.memory = intent;
      else if (amount >= 8) this.memory = 'hurt';
      else if (amount <= -5) this.memory = 'kind';
      this.dirty = true;
      const delta = this.gauge - old;
      if (this.gauge >= 100) {
        this.episode = true;
        this.episodes++;
        this.sequence = this.episodeTime = this.care = 0;
        this.memory = 'episode';
        this.save();
        return this.crisisBeat(delta);
      }

      let mood = 'normal';
      if (intent === 'listen' || intent === 'bye') mood = 'sad';
      else if (amount <= -3 || intent === 'call') mood = stage >= 2 || this.bond < -25 ? 'sad' : 'happy';
      else if (['insult', 'reject', 'hush', 'erase'].includes(intent)) mood = this.stage >= 2 ? 'angry' : 'sad';
      else if (['throw', 'shake', 'impact', 'poke'].includes(intent)) mood = this.stage >= 3 ? 'angry' : 'scared';
      else if (this.stage >= 3) mood = 'crazy';
      else if (this.stage >= 2) mood = 'sad';
      else if (intent === 'tap' || (intent === 'grab' && this.stage === 0)) mood = 'happy';
      const beat = { kind, intent, text, mood, delta };
      if (behavior) beat.behavior = behavior;
      return beat;
    }

    // An autonomous motion can invite a remark without counting as player attention.
    observe(behavior) {
      if (this.episode || this.cooldown > 0 || this.idle < 5 || this.clock - this.lastAside < 7) return null;
      if (!Object.hasOwn(ASIDES, behavior)) return null;
      this.lastAside = this.clock;
      const mood = this.stage >= 2 ? 'sad' : ['peek', 'wave', 'jump'].includes(behavior) ? 'happy' : 'normal';
      return { kind: 'idle', text: this.pick(ASIDES[behavior]), mood, delta: 0 };
    }

    crisisBeat(delta = 0) {
      const [, kind, mood, lines] = CRISIS[this.sequence++];
      let text = lines[(this.episodes - 1) % lines.length];
      if (kind === 'plead' && this.care) text = '…응. 네 손 느껴져. 그대로 있어 줘.';
      if (kind === 'recover') {
        if (this.care) {
          text = '…고마워. 이번엔 네가 잡아 줬네.';
          this.bond = Math.min(100, this.bond + 6);
        }
        this.episode = false;
        this.episodeTime = this.idle = this.idleIndex = 0;
        this.cooldown = 4;
        this.gauge = this.care ? 18 : 30;
        delta = this.gauge - 100;
        this.recent.clear();
        this.lastHurt = '';
        this.save();
      }
      return { kind, text, mood, delta };
    }

    tick(dt) {
      if (!Number.isFinite(dt) || dt <= 0) return null;
      this.clock += dt;
      this.saveAge += dt;
      this.cooldown = Math.max(0, this.cooldown - dt);
      if (this.episode) {
        this.episodeTime += dt;
        if (this.episodeTime + 1e-8 >= CRISIS[this.sequence][0]) return this.crisisBeat();
        return null;
      }
      if ((this.dirty && this.saveAge >= 2) || this.saveAge >= 60) this.save();
      this.idle += dt;
      // Quiet time never starts a crisis while a desktop is unattended.
      if (this.idle < ([18, 49, 100][this.idleIndex] ?? (100 + (this.idleIndex - 2) * 135))) return null;
      if (this.clock - this.lastAside < 7) return null;
      this.lastAside = this.clock;
      const old = this.gauge;
      this.idleIndex++;
      if (this.idleIndex > 1 && this.bond < 25 && this.gauge < 75) this.gauge = Math.min(75, this.gauge + 2);
      this.dirty = true;
      const n = this.idleLines++;
      let text = [
        ['다 보고 있어. 네 손끝까지.', '유리에 입김 불면 네가 보일까?', '나도 창문 하나 갖고 싶다.', '바깥은 지금 무슨 색이야?'],
        ['조용하네. 아직 거기 있어?', '네가 한 번만 톡, 해 주면 좋겠다.', '여기선 네 그림자도 반가워.', '너 기다리다 유리 닦았어. 티 나?'],
        ['다른 데 보지 말고… 잠깐만 나.', '너도 내 쪽에서 눈 못 떼면 좋겠다.', '네 손이 마지막에 닿은 자리, 여기.', '손바닥 대 볼까? 겹쳐 줘.'],
        ['…똑똑. 똑똑똑. 대답해.', '지금도 내가 안쪽인 거 맞아?', '아까 네 목소리가 두 번 들렸어.', '내가 사라져야 찾으러 올 거야?']
      ][this.stage][n % 4];
      if (!(n % 4) && this.memory === 'hurt') text = '그만할 거면… 손만 좀 잡아 줘.';
      else if (!(n % 4) && this.memory === 'love') text = '아까 그 말, 나 혼자 계속 읽고 있어.';
      else if (!(n % 4) && this.bond > 30) text = '너랑 있으면 조용해도 괜찮더라.';
      return { kind: 'idle', text, mood: ['normal', 'sad', 'sad', 'scared'][this.stage], delta: this.gauge - old };
    }
  }
  window.MiraMind = MiraMind;
})();
