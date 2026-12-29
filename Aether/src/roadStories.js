// Turns are always A, B, A, B. @ addresses the listener of that turn.
// Keep the spelling the player chose, even when Hangul is decomposed.
function call(person){
  const name=person.name?.trim()
  if(!name)return ''
  const end=name.normalize('NFC').at(-1).charCodeAt(0)-0xac00
  return name+(end<0||end>=11172?'':end%28?'아':'야')+', '
}

function tell([id,title,effect,...turns],a,b){
  const lines=turns.map((line,i)=>line.startsWith('@')?call(i%2?a:b)+line.slice(1):line)
  return {id,title,effect,lines}
}

// Each era supplies its own encounter for the opening slot.
const eras=[
  ['ember','마지막 불씨','cheer',
    '@불이 꺼져!','잠깐, 재 밑에 빨간 점 보여?',
    '내가 바람 막을게. 살살 불어 봐.','후우… 살았다! 손 좀 녹이자.'],
  ['clay','노래하는 그릇','wonder',
    '어느 그릇에서 물이 새는 걸까?','@두드려 봐.',
    '딸랑, 딸랑… 어? 얘만 툭!','여기 실금이 있네. 소리로 찾았어!'],
  ['cast','청동 잎사귀','wonder',
    '@이 자국 봐.','거푸집에 잎이 붙었었나 봐.',
    '잎맥까지 그대로 찍혔어!','다음엔 아예 무늬를 새겨 볼까?'],
  ['magnet','돌에 붙은 쇠','wonder',
    '쇳가루 좀 털어 줄래?','@돌 좀 봐!',
    '어? 털어 낸 가루가 다 붙었어.','이 돌로 흩어진 쇳조각도 모으겠네.'],
  ['arch','마지막 돌','wonder',
    '저 돌다리, 한가운데가 비었어.','@위를 봐.',
    '쐐기 모양 돌이 딱 끼었네!','양쪽 돌이 저걸 받치고 있구나.'],
  ['wheel','물레방아 범인','cheer',
    '물레방아가 자꾸 덜컹거려.','@발 좀 봐.',
    '내 신 한 짝이 어디 갔지?','저기, 또 한 바퀴 돌아온다!'],
  ['print','거꾸로 쓴 이름','wonder',
    '@거꾸로잖아!','활자에 먹을 묻혀서 눌러 봐.',
    '종이에 찍으니 똑바로 읽혀!','이제 내 이름도 새겨 줘.'],
  ['train','기차가 남긴 소리','wonder',
    '기차가 멀어지니 기적 소리가 낮아져.','@한번 해 봐.',
    '삐이이… 뿌우우!','맞아! 다가올 땐 반대로 높아졌어.'],
  ['screen','사진 속 손님','cheer',
    '같이 찍은 사진 좀 봐. 몇 명이야?','우리 둘인데… 뒤에 눈이 또 있어!',
    '@확대해 봐.','다람쥐잖아! 우리보다 잘 나왔네.'],
  ['orbit','궤도에서 온 인사','cheer',
    '궤도 연구소에 손을 흔들었어.','@답이 왔어?',
    '사진 한 장. 지붕만 빼곡해.','여기 봐! 지붕 틈에 손 두 개!']
]

const seasons=[
  ['sprout','한 뼘 옆의 봄','wonder',
    '@여기만 싹이!','이 돌 옆은 손을 대면 따뜻해.',
    '저쪽 그늘진 돌은 아직 찬데?','먼저 따뜻해진 쪽에서 싹이 났네.'],
  ['cicada','노래 대결','cheer',
    '매미보다 크게 노래할 수 있어?','@들어 봐!',
    '쉿, 매미가 다 조용해졌어.','이겼다! …근데 왜 다들 귀를 막지?'],
  ['burr','가을 손님','wonder',
    '옷에 붙은 이 씨앗 좀 떼 줘.','@끝을 봐.',
    '작은 갈고리잖아!','우리 옷에 매달려 멀리 가는구나.'],
  ['breath','작은 구름','cheer',
    '@구름 먹을래?','구름을 무슨 수로 잡으려고?',
    '후! 자, 입 앞에 하나 떴다.','아, 입김! 내 건 두 배로 커. 후!']
]
const drizzle=['rain','잎사귀 지붕','cheer',
  '이 큰 잎 밑으로 들어와.','@기울었어!',
  '앗, 고인 물이 다 쏟아졌네.','이젠 비 맞는 게 더 뽀송하겠다!']

const wood=[
  ['branch','걸린 나뭇가지','help',
    '@같이 들자.','이 가지, 뿌리가 내렸나? 안 빠져!',
    '잠깐, 내가 밟고 있었네!','이제 빠진다. 두 토막 다 챙기자.'],
  ['timber','둘이 들면','help',
    '저 통나무 둘 다 가져가고 싶은데.','혼자 들다간 허리 나가겠다.',
    '@도와줄래?','하나, 둘! 됐다. 나머지도 들자.'],
  ['drift','떠내려온 선물','help',
    '물가에 나무 두 개가 걸렸어.','@하나 놓쳤어!',
    '여기 굽은 데서 건졌어!','둘 다 멀쩡하네. 같이 옮기자.']
]
const food=[
  ['drum','이상한 북소리','share',
    '@북 쳤어?','꼬르륵… 내 배가 대신 쳤나 봐.',
    '여기 한 몫 있어. 반씩 먹자.','잠깐, 이번엔 저쪽 배가 울렸어!'],
  ['half','큰 쪽은 누구 몫','share',
    '열매 하나 아껴 뒀어. 같이 먹을까?','@반씩 나눠.',
    '앗, 이쪽이 훨씬 크네.','작은 거 먹을래. 큰 쪽은 다 씨야!'],
  ['fruit','하나로 넷','share',
    '배고파서 열매가 두 개로 보여.','@이제는?',
    '네 개! 언제 이렇게 많아졌어?','하나를 넷으로 쪼갰지. 두 쪽씩 먹자.']
]
const lean=[
  ['empty','빈손으로 만난 날','cheer',
    '먹을 걸 못 찾았어. 빈손이야.','@손 펴 봐.',
    '뭘 쥐여 주려고?','내 손. 같이 찾으러 가자.'],
  ['cache','숨긴 곳','wonder',
    '아무리 찾아도 먹을 게 안 보여.','@저 새 봐.',
    '땅에 뭔가 묻고 가네?','겨울 먹이를 저렇게 숨겨 두는구나.']
]
const quarrel=[
  ['mark','엇갈린 나뭇금','argue',
    '저 나무에 내가 금을 그어 뒀어.','@내 표시야!',
    '내가 먼저 그었다니까!','내 말은 들을 생각도 없구나.'],
  ['splash','흙탕물 한 방울','argue',
    '좀 비켜서 걷지 그랬어!','@무슨 일이야?',
    '옷에 흙탕물이 다 튀었잖아.','나도 흠뻑 젖었어. 왜 나만 탓해?']
]
// Either neighbor may start the next encounter. Neither callback assumes
// that today's speaker was the one who started the argument.
const callbacks=new Map([
  ['mark',['cross','나란히 남은 두 줄','reconcile',
    '그 나무 뒤에도 금이 하나 있더라.','우리 둘 다 표시를 해 둔 거였어?',
    '@미안했어.','나도. 다음엔 같이 표시하자.']],
  ['splash',['step','물웅덩이 앞에서','reconcile',
    '그날은 옷보다 말이 더 따가웠어.','@미안했어.',
    '나도 심하게 말했어. 손 잡아.','응. 이번엔 같이 건너자.']],
  ['ember',['cinder','재 밑의 비밀','wonder',
    '그때 불씨 살린 거 기억나?','@또 꺼졌어?',
    '아니, 재를 덮어 두니 오래가더라.','그래서 그날도 재 밑에 남았구나!']],
  ['bead',['knot','구슬의 새집','cheer',
    '그때 그 구슬, 이젠 안 달아나.','@어디 있는데?',
    '여기, 끈에 매듭을 두 번 지었지.','이제 신발은 발한테 돌려주자!']],
  ['echo',['duet','산 너머 친구','cheer',
    '@또 들려?','그때 메아리? 이번엔 같이 외쳐 봐.',
    '우리 둘 중 누가 노래를 잘해?','…잘해! 하하, 둘 다 잘한대!']]
])

// For a personal difficulty the opening turn depends on who needs help.
// Swap the wording, never the caller's assignment of actor A and actor B.
function comfort(first,grieving,again){
  if(grieving){
    if(again)return first?
      ['pause','말이 없는 날','cheer','오늘은 말이 안 나와.','@괜찮아.',
        '그냥 옆에 좀 있어 줄래?','응. 발소리만 들리게 걷자.']:
      ['pause','말이 없는 날','cheer','@괜찮아?','오늘은 말이 안 나와.',
        '말없이 같이 걸을까?','응. 발소리가 둘이라 좋다.']
    return first?
      ['miss','남겨 둔 자리','cheer','나도 모르게 또 자리를 비워 뒀어.','@보고 싶지?',
        '응. 여기 앉아도 될까?','그럼. 옆자리는 비워 두자.']:
      ['miss','남겨 둔 자리','cheer','@보고 싶지?','응. 아직도 한 자리를 비워 둬.',
        '그 옆에 내가 앉아도 될까?','응. 그 자리만 비워 두면 돼.']
  }
  if(again)return first?
    ['rest','숨 돌릴 곳','cheer','잠깐, 다리에 힘이 풀려.','@여기 기대.',
      '조금만 쉬면 갈 수 있어.','천천히 가자. 같이 쉴래.']:
    ['rest','숨 돌릴 곳','cheer','@여기 기대.','조금만 쉬면 갈 수 있어.',
      '갈 때까지 같이 쉴게.','휴, 이제야 숨이 좀 돌아오네.']
  return first?
    ['pace','느린 쪽의 걸음','cheer','오늘은 빨리 걷기가 힘들어.','그럼 내가 앞장설게.',
      '@왜 더 느려?','이래야 나란히 걷지.']:
    ['pace','느린 쪽의 걸음','cheer','@잠깐 쉬자.','내가 너무 느려서 그래?',
      '아니, 같이 걷고 싶어서.','그럼 보폭을 조금만 줄여 줄래?']
}

const ordinary=[
  ['bead','사라진 구슬','cheer',
    '@구슬 봤어?','한 발만 걸어 봐. 또르르 소리 나.',
    '신발 안에! 어쩐지 발이 아프더라.','구슬도 먼 길 다녀왔네.'],
  ['echo','산이 먼저 한 말','cheer',
    '산 너머에서 누가 자꾸 날 놀려.','@뭐라는데?',
    '바보! …어? 또 바보래!','메아리잖아. 먼저 놀린 건 누구야?'],
  ['trail','길이 사라졌다','wonder',
    '똑같은 나무가 또 나왔어.','@발밑을 봐.',
    '내 발자국이 왜 앞에 있지?','빙 돌았네. 갈림길에 돌을 놓자.'],
  ['stone','돌멩이 경주','wonder',
    '내 돌이 물 위를 세 번이나 뛰었어!','@나도 할래!',
    '풍덩! 둥근 건 한 번에 가라앉지?','납작한 돌로… 하나, 둘, 셋!'],
  ['song','끝나지 않는 노래','cheer',
    '노래 끝이 도무지 기억 안 나.','@불러 봐.',
    '처음부터 다시 부르자~','그게 끝이잖아! 그래서 안 끝났구나.'],
  ['shadow','한 발 앞선 그림자','cheer',
    '자꾸 쫓아오지 마!','@나 말이야?',
    '아니, 내 발밑에 붙은 저 녀석.','내 그림자도 끼워 줘. 넷이 뛰자!']
]

function select(w,a,b,serial,previous){
  const last=callbacks.get(previous)
  if(last?.[2]==='reconcile')return last
  const pick=list=>{
    // Shift the starting subject after each circuit. Repeated encounter
    // numbers stay reproducible without consuming the world's random state.
    const i=(serial+Math.floor(serial/list.length)*5)%list.length
    return list[i][0]===previous?list[(i+1)%list.length]:list[i]
  }
  const grieving=p=>p.griefUntil>w.time
  if(grieving(a)||grieving(b))return comfort(grieving(a),true,previous==='miss')
  const tired=p=>p.health<65||p.energy<20||p.stress>=65
  if(tired(a)||tired(b))return comfort(tired(a),false,previous==='pace')
  const canShare=w.food>=1
  if(a.hunger>=68||b.hunger>=68){
    if(!canShare)return pick(lean)
    const focus=a.hunger>=68?food[2]:food[0]
    return previous===focus[0]?food[1]:focus
  }
  if(last)return last
  // A circuit of different subjects, even if all pairs meet in one season.
  // Keep the first turn local to the era and rotate the weather and harvest.
  const season=Math.floor(w.time/15)%4
  const weather=w.rainUntil>w.time?drizzle:seasons[season]
  return pick([
    eras[w.era]||eras[0],ordinary[0],wood[0],weather||ordinary[3],
    canShare?food[1]:lean[0],ordinary[1],quarrel[0],ordinary[2],wood[1],
    ordinary[3],ordinary[4],canShare?food[0]:lean[1],wood[2],
    w.rainUntil>w.time?quarrel[1]:ordinary[5]
  ])
}

export function roadStory(w,a,b,serial=0,previous=null){
  return tell(select(w,a,b,serial,previous),a,b)
}
