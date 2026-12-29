import {feeling} from './choices.js'
// Store the decision and the era in which it was made. Reconstruct dialogue
// from those facts so a save in the middle of a turn needs no executable text.
const topics={
  home:{
    title:'첫 보금자리',goal:'집 짓기',need:'해가 지기 전에 잠자리를 마련하고 싶어.',skill:'woodcutter',
    words:['오늘은 어디서 자야 할지 걱정이야.','내가 튼튼한 나무를 골라 줄게.','고마워. 그럼 집터부터 다져 볼게.'],
    outcome:'집을 지을 나무를 함께 골랐습니다.'
  },
  repair:{
    title:'집수리',goal:'집 손보기',need:'비가 오면 또 집에 물이 샐 텐데.',skill:'woodcutter',
    words:['비가 오면 창가에 물이 고여.','나무 틈이 벌어졌나 봐. 같이 볼까?','응. 이번에는 단단히 막아야지.'],
    outcome:'빗물이 새는 곳을 찾아 집을 고치기로 했습니다.'
  },
  meal:{
    title:'한 끼 나눔',goal:'허기 달래기',need:'아까부터 배에서 자꾸 소리가 나.',skill:'farmer',
    words:['일하다가 끼니를 놓쳤어.','마을에 남은 음식이 있으면 나눠 먹자.','좋아. 다음엔 내가 먼저 챙길게.'],
    outcome:'마을 식량 두 몫을 나눠 먹었습니다.'
  },
  forage:{
    title:'열매가 익는 곳',goal:'열매 찾기',need:'모닥불 옆에 먹을 게 넉넉하면 좋겠어.',skill:'farmer',
    words:['가까운 덤불엔 열매가 별로 없어.','시냇가에 새가 모이던데, 거긴 어때?','물길을 따라 위쪽으로 가 볼게.'],
    outcome:'열매를 찾으러 갈 곳을 정했습니다.'
  },
  sow:{
    title:'첫 씨앗',goal:'씨 뿌리기',need:'빈 밭을 보니 올해 먹을 게 걱정이야.',skill:'farmer',
    words:['빈 밭에 뭘 먼저 심으면 좋을까?','지난번 잘 자란 곡식의 씨를 남겨 뒀어.','그 씨앗으로 한 줄부터 심어 볼게.'],
    outcome:'밭에 뿌릴 씨앗을 골랐습니다.'
  },
  crops:{
    title:'밭의 물길',goal:'작물 돌보기',need:'싹이 시들기 전에 흙을 살펴봐야 해.',skill:'farmer',
    words:['싹이 났는데 흙이 벌써 말랐어.','물길을 뿌리 가까이 내 봐.','좋은 생각이야. 밭에 다녀올게.'],
    outcome:'메마른 밭에 물을 대기로 했습니다.'
  },
  harvest:{
    title:'여문 곡식',goal:'수확하기',need:'저렇게 익은 곡식을 오래 두면 안 되는데.',skill:'farmer',
    words:['곡식이 무거워서 고개를 숙였어.','낟알이 떨어지기 전에 거두면 어때?','맞아. 지금이 딱 좋겠어.'],
    outcome:'잘 익은 곡식을 바로 거두기로 했습니다.'
  },
  ease:{
    title:'속마음',goal:'마음 돌보기',need:'혼자 끙끙대기보다 누군가에게 털어놓고 싶어.',skill:'healer',
    words:['요즘 마음이 좀처럼 가라앉지 않아.','천천히 얘기해도 돼. 여기 있을게.','들어 주니까 숨이 좀 트인다.'],
    outcome:'속마음을 터놓고 잠시 돌봄을 받기로 했습니다.'
  },
  loss:{
    title:'그리운 사람',goal:'추억 나누기',need:'그 목소리를 한 번만 더 들을 수 있다면.',skill:'healer',
    words:['익숙한 자리가 비어 있으니 허전해.','기억나는 이야기를 하나 들려줄래?','늘 내 몫을 먼저 챙겨 주곤 했어.'],
    outcome:'떠난 이의 따뜻했던 모습을 함께 떠올렸습니다.'
  },
  rest:{
    title:'잠깐의 쉼',goal:'기운 되찾기',need:'조금만 더 버티려 했는데 몸이 무거워.',skill:'healer',
    words:['오늘은 발이 잘 안 떨어져.','남은 일은 우리가 할게. 쉬었다 와.','그럼 잠깐 눈을 붙이고 올게.'],
    outcome:'이웃의 권유로 집에서 쉬기로 했습니다.'
  },
  hymn:{
    title:'감사의 제의',goal:'제의 준비',need:'오늘 받은 도움을 그냥 지나치고 싶지 않아.',skill:'priest',
    words:['오늘은 고마운 일이 참 많았어.','여유가 있으면 제물을 올리는 건 어때?','먹을 게 충분한지 먼저 살펴볼게.'],
    outcome:'음식을 조금 덜어 제의를 준비하기로 했습니다.'
  },
  song:{
    title:'함께 부를 노래',goal:'이웃에게 노래 들려주기',need:'다 같이 웃는 소리를 듣고 싶어.',skill:'priest',
    words:['다들 지친 표정이야. 뭘 하면 좋을까?','네가 노래하면 내가 박자를 맞출게.','그럼 다들 아는 노래로 시작해 볼까?'],
    outcome:'이웃들의 기운을 북돋을 노래를 골랐습니다.'
  },
  craft:{
    title:'새로운 발견',goal:'기술 익히기',need:'다른 사람은 이걸 어떻게 풀었을까?',skill:'scholar',
    outcome:'작업 중에 알아낸 요령을 나누어 지식을 쌓았습니다.'
  },
  thanks:{
    title:'그날의 병문안',goal:'고마움 전하기',need:'그때 얼마나 힘이 됐는지 꼭 말해 주고 싶어.',
    words:['입원했을 때 와 줘서 고마웠어.','이렇게 다시 걸으니 얼마나 좋아.','다음엔 내가 네 곁을 지킬게.'],
    outcome:'병문안 때의 일을 떠올리며 고마운 마음을 나눴습니다.'
  }
}
const discoveries=[
  ['돌을 쪼개도 날이 금세 무뎌져.','넓은 쪽 말고 가장자리를 쳐 봐.','아하, 이렇게 얇은 날이 나오는구나.'],
  ['진흙 그릇이 자꾸 갈라져.','불에 넣기 전에 그늘에서 말려 봐.','이번엔 천천히 말려 볼게.'],
  ['거푸집 안에 작은 구멍이 남아.','갇힌 공기가 나갈 틈을 만들어 봐.','가장자리에 홈을 내 봐야겠다.'],
  ['쇠를 달구는데 불이 금세 죽어.','풀무로 바람을 고르게 넣어 봐.','불빛을 보면서 박자를 맞출게.'],
  ['저 높은 언덕 너머로 물을 보낼 수 있을까?','샘보다 조금씩 낮아지게 길을 내 봐.','언덕을 돌아가는 길부터 재 볼게.'],
  ['맷돌을 하루 종일 돌리니 팔이 아파.','개울물로 바퀴를 돌려 보면 어때?','바퀴랑 맷돌을 이어 봐야겠다.'],
  ['책 한 권을 베끼는 데 한참 걸려.','글자를 하나씩 새겨 다시 쓰면 어때?','순서만 바꿔도 새 문장이 되겠네.'],
  ['기차가 언덕에서 속도를 잃어.','짐을 가볍게 나눠 실어 볼까?','경사마다 얼마나 실을지 재 보자.'],
  ['저녁에는 전기를 많이 쓰네.','낮에 남는 전기를 저장하면 어때?','하루 동안 쓰는 양부터 기록해 볼게.'],
  ['궤도에서 채소를 기를 수 있을까?','물방울이 흩어지지 않게 뿌리를 감싸 봐.','무중력 재배실에서 시험해 보자.']
]
// Keep the advice that was actually offered, even if the neighbor changes
// profession next season. A friend can also recall having met before.
const replies={
  home:['내가 모은 나무 중에 곧은 게 있어.','우리 자주 보잖아. 집 짓는 걸 도울게.'],
  repair:['물이 흐른 자국을 따라 틈을 찾아 봐.','이번엔 내가 가서 틈새를 같이 볼게.'],
  meal:['아침에 모아 둔 게 있어. 같이 먹을래?','내 몫이 남아 있으면 같이 먹자.'],
  forage:['아까 시냇가에서 새 떼를 봤어.','우리 지난번에 만난 곳 옆 개울은 어때?'],
  sow:['내 밭에서 여문 씨앗을 조금 남겨 뒀어.','내가 아껴 둔 씨앗을 나눠 줄까?'],
  crops:['흙이 마르기 전에 뿌리 쪽에 물을 줘 봐.','내 밭처럼 물길을 내 보는 건 어때?'],
  harvest:['지금 거두면 낟알을 덜 흘릴 거야.','네가 애써 키웠잖아. 얼른 거두자.'],
  ease:['어디서부터 힘들었는지 얘기해 볼래?','우리 사이에 뭘 망설여. 다 들어 줄게.'],
  loss:['그리울 때 떠오르는 모습이 있어?','나한테 그 사람 얘길 더 들려줘.'],
  rest:['몸이 쉬고 싶다고 보내는 신호야.','내가 여기 있을 테니 맘 놓고 쉬어.'],
  hymn:['작은 제물이라도 정성을 담아 올려 봐.','우리 같이 감사의 제의를 준비해 볼까?'],
  song:['내가 먼저 박자를 맞출게. 한 곡 어때?','네 목소리가 듣고 싶었어. 한 곡 어때?']
}
// Each topic advances only after a complete exchange. These are full turns
// with matching responses, independent of the simulation's random sequence.
const alternatives={
  home:[
    ['바람이 세서 지붕이 버틸까 걱정이야.','굵은 나무로 기둥을 두 개 더 세우자.','응. 이번 겨울은 따뜻하게 나고 싶어.'],
    ['잠잘 곳부터 어떻게 만들어야 할까?','나무부터 골라 보자. 내가 도울게.','그럼 내가 바닥부터 고르게 다질게.']
  ],
  repair:[
    ['밤마다 빗물이 똑똑 떨어져.','어디서 새는지 내가 같이 봐 줄게.','오늘은 발 뻗고 자겠네. 고마워.'],
    ['아침에 보니 집 안까지 젖었더라.','지붕부터 보자. 틈이 보일 거야.','마르기 전에 물 자국을 찾아야겠다.']
  ],
  meal:[
    ['아까부터 배에서 꼬르륵 소리가 나.','남은 음식을 반씩 나눠 먹을까?','나 혼자 먹는 것보다 훨씬 좋지.'],
    ['마지막으로 뭘 먹은 게 언제더라?','배고프지? 먹을 게 있는지 같이 보자.','다음 끼니는 내가 챙길 차례야.']
  ],
  forage:[
    ['어제 다녀온 숲엔 빈 가지만 남았어.','햇볕 드는 비탈은 어때?','따뜻한 쪽이 먼저 익었겠구나.'],
    ['다람쥐가 입에 뭘 물고 가더라.','저 큰 나무 밑에 열매가 떨어졌나 봐.','나뭇잎 사이를 잘 뒤져 봐야지.']
  ],
  sow:[
    ['흙은 다 고른 셈인데 씨앗이 걱정이야.','통통하고 상처 없는 것부터 골라 봐.','오늘 그걸로 밭 한쪽을 채워 볼게.'],
    ['지난번엔 싹이 너무 다닥다닥 났어.','씨를 뿌릴 때 손가락 한 마디씩 띄워 봐.','이번엔 자랄 자리가 넉넉하겠어.']
  ],
  crops:[
    ['잎이 아래로 처지기 시작했어.','흙 속까지 말랐는지 살펴봐.','마른 곳부터 물을 줘야겠다.'],
    ['밭 한쪽만 유난히 말라 있어.','물길이 중간에 막혔나 봐.','맞다. 거기 돌이 쌓여 있었어!']
  ],
  harvest:[
    ['밭에서 바스락거리는 소리가 나.','이삭이 다 익었나 봐. 거두러 갈까?','응. 떨어진 낟알도 챙겨야지.'],
    ['오늘 보니까 밭이 온통 금빛이야.','네가 뿌린 씨앗이 벌써 그렇게 컸어?','그러게. 얼른 거둬서 다 같이 먹자.']
  ],
  ease:[
    ['나 오늘은 그냥 조용히 있고 싶어.','아무 말 안 해도 돼. 옆에 앉아도 될까?','응. 곁에 있어 주니 마음이 놓여.'],
    ['혼자 있으면 이런저런 생각이 밀려와.','내가 도울 일이 있을까?','잠깐 같이 걸으면서 이야기해 줄래?']
  ],
  loss:[
    ['오늘도 무심코 한 몫을 더 챙겼어.','늘 같이 먹던 생각이 났구나.','응. 나눠 먹을 때 참 맛있었는데.'],
    ['누가 웃는데 그리운 목소리가 들렸어.','어떤 웃음소리였는지 들려줄래?','한 번 웃으면 다들 따라 웃곤 했지.']
  ],
  rest:[
    ['눈꺼풀이 자꾸 감겨.','집에 가서 한숨 자고 와.','그래야겠어. 깨면 한결 나아질 거야.'],
    ['조금만 걸어도 다리가 무거워.','일은 나중에 해도 돼. 오늘은 쉬자.','그래. 무리하지 말아야겠어.']
  ],
  hymn:[
    ['이웃들이 도와준 덕에 한숨 돌렸어.','작은 제의를 열어 고마움을 전할까?','나눌 음식이 있는지 보고 올게.'],
    ['오늘은 누구를 위해 기도할까?','늘 묵묵히 일하는 사람들을 위해서.','좋아. 제물은 내가 준비해 볼게.']
  ],
  song:[
    ['어제 들은 노래가 자꾸 맴돌아.','조금만 불러 봐. 나도 배울래.','그럼 쉬운 부분부터 같이 해 보자.'],
    ['마을이 유난히 조용한 것 같아.','노래 한 곡이면 금세 북적일걸?','다들 아는 후렴부터 불러 볼게.']
  ],
  thanks:[
    ['아플 때 네 발소리가 참 반가웠어.','곁에 있어 줄 수 있어서 다행이야.','그날 네가 와 줘서 덜 무서웠어.'],
    ['병문안 왔을 때 기억나?','그럼. 네가 내 손을 꼭 잡았잖아.','그때 참 든든했어. 고마워.']
  ]
}
const moreDiscoveries=[
  ['돌날을 쥐면 자꾸 손이 미끄러져.','잡는 쪽에 가죽을 감으면 어때?','이제 힘을 줘도 덜 아프겠어.'],
  ['작은 그릇보다 큰 그릇이 더 어려워.','길게 만 흙을 한 층씩 쌓아 봐.','아래부터 천천히 모양을 잡아야겠다.'],
  ['거푸집을 두 쪽으로 나누니 어긋나.','서로 맞물리게 홈을 파면 어때?','이제 두 쪽이 딱 맞겠네.'],
  ['쇠를 두드릴 때마다 모양이 달라져.','똑같은 틀에 대고 크기를 맞춰 봐.','그럼 도구를 여러 개 만들 수 있겠어.'],
  ['돌을 쌓아도 다리 한가운데가 비어.','쐐기 모양 돌을 둥글게 맞춰 보자.','가운데 돌이 양옆을 받쳐 주겠어.'],
  ['개울이 얕아서 물레방아가 안 돌아.','물을 한쪽으로 모아 보면 어때?','좁은 물길을 내서 시험해 보자.'],
  ['글씨가 종이에 고르게 찍히질 않아.','글자 높이가 들쭉날쭉한 것 같아.','한 줄씩 높이를 맞춰 봐야겠다.'],
  ['기차마다 바퀴 간격이 다르대.','같은 철길을 쓰려면 폭을 맞춰야겠네.','먼저 표준이 될 길이를 정하자.'],
  ['밤새 불이 켜진 방이 많더라.','사람이 없을 땐 자동으로 끄면 어때?','움직임을 알아채는 장치를 써 보자.'],
  ['탐사선에 물을 더 실을 자리가 없어.','숨을 내쉴 때 나오는 수분도 모아 보자.','공기 순환 장치부터 살펴볼게.']
]
const variants=topic=>topic==='craft'?2:1+alternatives[topic].length
function tell(w,t){
  const telling=w.tellings?.[t.topic]??0
  if(telling)t.telling=telling
  return t
}
const cap=n=>Math.min(100,Math.max(0,n))
const resident=(w,id)=>w.people.find(q=>q.id===id)
const acquaintance=(p,id)=>p.links?.find(f=>f.id===id)
export const isCloseFamily=(patient,visitor)=>!!patient&&!!visitor&&(
  patient.partnerId===visitor.id||patient.parents.includes(visitor.id)||patient.children.includes(visitor.id))
export const areFriends=(a,b)=>!!(a&&b&&acquaintance(a,b.id)&&acquaintance(b,a.id))
// Visits start on a full tick. Travel, the first conversation turn and
// the memory of arrival share this clock, including after a reload.
export const visitArrival=visitor=>visitor.activityStart+3
export function rememberVisit(patient,visitor){
  const a=acquaintance(patient,visitor.id),b=acquaintance(visitor,patient.id)
  if(!a||!b)return
  a.affinity=b.affinity=cap(Math.max(a.affinity,b.affinity)+10)
  if(!isCloseFamily(patient,visitor))a.thanks=true
  if(b.promise){
    delete b.promise
    b.keptAt=visitArrival(visitor)
    return true
  }
  return false
}
export function keepingPromise(visitor){
  if(visitor?.activity!=='visit')return false
  const link=acquaintance(visitor,visitor.visitId)
  return !!link?.promise||link?.keptAt===visitArrival(visitor)
}
const home=(w,p)=>w.homes[p.homeId-1]
// A conversation started before agriculture may finish with a decision
// about a field. Remember the decision, but count the original question
// when deciding which topics the neighbours have already heard.
const firstFields={
  sow:'열매를 찾으러 가는 대신 밭에 씨를 뿌리기로 했습니다.',
  crops:'열매를 찾으러 가는 대신 어린 싹에 물을 주기로 했습니다.',
  harvest:'열매를 찾으러 가는 대신 밭에 익은 곡식을 거두기로 했습니다.'
}
const openingTopic=t=>t?.era===0&&firstFields[t.topic]?'forage':t?.topic
// The last turn lasts three seconds. A discovery during that turn changes
// the plan, not the words already spoken.
function fieldTurn(w,t,end=t.at){
  return openingTopic(t)==='forage'&&(t.topic!=='forage'||t===w.talk&&w.era>0)&&
    !w.logs.some(e=>e.type==='era'&&e.time>=end-3&&e.time<=end)
}
function linesFor(t,a,b,field){
  const {era,reply,telling}=t,topic=openingTopic(t)
  const words=topic==='craft'?(telling?moreDiscoveries:discoveries)[era]:
    telling?alternatives[topic][telling-1]:topics[topic].words
  const lines=words.map((text,i)=>({id:i===1?b:a,text:i===1&&reply&&!telling?replies[topic][reply-1]:text}))
  if(field)lines[2].text=telling===1?'그럼 햇볕 드는 우리 밭에서 길러 볼까?':'우리도 밭에서 직접 길러 볼까?'
  return lines
}

// Only residents on a break or near the end of a voluntary shift can meet.
// Never take a farmer away when there is not enough food for the village.
function available(w,p,reunion=false){
  if(p.experience?.plan)return false
  if(w.road?.active?.a===p.id||w.road?.active?.b===p.id)return false
  if(p.age<18||p.ordered||p.companionId||p.visitId||p.admittedUntil>w.time||
    p.stunnedUntil>w.time||p.health<45||p.energy<15||p.hunger>=85)return false
  if(p.activity!=='social'&&(p.activity!=='work'||(!reunion&&p.activityUntil-w.time>9)))return false
  if(!p.rounds&&p.partnerId&&w.time<20)return false
  if(w.food<2*w.people.length&&p.job==='farmer')return false
  return !p.links?.length||w.time-p.links[0].at>=28
}
function concerns(w,p){
  const h=home(w,p), stock=w.food/w.people.length, wants=[]
  if(p.griefUntil>w.time&&!p.missingFriend)wants.push(['loss',98])
  if(p.mood!=='steady'||p.stress>=50||p.health<60)wants.push(['ease',89])
  if(p.hunger>=58&&w.food>=2)wants.push(['meal',90])
  if(p.energy<=35)wants.push(['rest',77])
  if(h.level<5&&w.wood>=4+4*h.level){
    if(!h.level)wants.push(['home',72])
    else if(h.progress||p.priority==='family'||w.rainUntil>w.time)wants.push(['repair',46])
  }
  const crop=w.era===0?'forage':h.plot.stage==='ripe'?'harvest':
    h.plot.stage==='green'||h.plot.stage==='seed'?'crops':'sow'
  if(stock<4||p.job==='farmer'||crop==='harvest'||p.priority==='family')
    wants.push([crop,stock<2?96:crop==='harvest'?73:42])
  if(stock>=3&&(p.trait==='devout'||p.priority==='faith'||w.faith<50))wants.push(['hymn',44])
  const curious=p.trait==='curious'||p.priority==='wisdom'||p.job==='scholar'
  wants.push(['craft',curious?52:20],['song',p.trait==='kind'||p.happiness<55?38:18])
  return wants
}
export function chooseTalk(w,walkers){
  // The patient can acknowledge a real visit before the pair would normally
  // meet again. Both can take a break from voluntary work. An interrupted
  // conversation leaves the gratitude unsaid.
  for(const a of w.people){
    for(const f of a.links??[]){
      if(!f.thanks)continue
      const b=resident(w,f.id)
      if(b&&available(w,a,true)&&available(w,b,true))
        return tell(w,{a:a.id,b:b.id,topic:'thanks',era:w.era,reply:0})
    }
  }
  const pool=w.people.filter(p=>available(w,p))
  if(pool.length<2)return null
  // A topic only needs to be raised once for the village to hear about it.
  // Neighbors who already heard similar plans put their other needs first.
  const heard=new Map()
  for(const p of w.people){
    const last=p.links?.[0]
    const topic=openingTopic(last)
    if(last&&w.time-last.at<90)heard.set(topic,Math.max(heard.get(topic)??0,110-(w.time-last.at)))
  }
  let best=-Infinity,choice=null
  for(const a of pool){
    const last=a.links?.[0]
    for(const [topic,need] of concerns(w,a)){
      const priority=need+(a.activity==='social'?9:0)-(openingTopic(last)===topic?36:0)
        +Math.min(11,(w.time-(last?.at??0))/12)-(heard.get(topic)??0)
      for(const b of pool){
        if(a===b||a.homeId===b.homeId)continue
        const bond=acquaintance(a,b.id)
        if(bond&&w.time-bond.at<65)continue
        // A knowledgeable neighbor is more willing to offer help. Familiar
        // faces matter more when someone is grieving or asking for care.
        const trust=bond?7+bond.affinity/(topic==='loss'||topic==='ease'?3:6):0
        const offer=(b.job===topics[topic].skill?16:0)+(b.trait==='kind'?5:0)+
          (b.activity==='social'?6:0)-(openingTopic(b.links?.[0])===topic?15:0)
        const left=walkers?.get(a.id),right=walkers?.get(b.id)
        const travel=left&&right?Math.min(65,Math.hypot(left.x-right.x,left.y-right.y)*.14):0
        const memory=feeling(a,b.id,w.time)+feeling(b,a.id,w.time)
        if(memory< -2.5)continue
        const score=priority+offer+trust+memory*3-travel
        if(score>best){
          best=score
          const reply=topic==='craft'?0:bond?2:b.job===topics[topic].skill?1:0
          choice={a:a.id,b:b.id,topic,era:w.era,reply}
        }
      }
    }
  }
  return choice&&tell(w,choice)
}

// Both residents must still be present at the final turn. Resources are
// checked again here because an intervention can spend them mid-conversation.
export function resolveTalk(w,a,b,{topic,era,reply=0,telling=0},farmTask){
  w.tellings??={}
  w.tellings[topic]=(telling+1)%variants(topic)
  const h=home(w,a)
  let next='work',kept=true
  switch(topic){
    case 'meal':
      if(w.food<2){kept=false;next='farm';break}
      w.food-=2
      a.hunger=cap(a.hunger-48)
      b.hunger=cap(b.hunger-24)
      break
    case 'home': case 'repair':
      if(w.wood<4+4*h.level||h.level===5){kept=false;break}
      h.progress=Math.min(.99,h.progress+.18)
      next='build'
      break
    case 'harvest': case 'forage': case 'sow': case 'crops': next='farm';break
    case 'ease': case 'loss': next='care';break
    case 'rest': next='rest';break
    case 'hymn':
      if(w.food>=6)next='ritual'
      else kept=false
      break
    case 'song': next='sing';break
    case 'thanks': case 'craft': break
  }
  // Residents pass on a little practical knowledge when they put a
  // specialist's advice into practice. Discoveries teach more.
  const insight=topic==='craft'?3:kept&&reply===1?1:0
  w.knowledge+=insight
  w.totalKnowledge+=insight
  const affinity=cap(Math.max(acquaintance(a,b.id)?.affinity??0,acquaintance(b,a.id)?.affinity??0)
    +12+(kept?5:0)+(b.trait==='kind'?4:0)+(a.trait===b.trait?3:0))
  const decision=topic==='forage'&&era===0&&w.era>0&&farmTask?(farmTask==='tend'?'crops':farmTask):topic
  for(const [p,q] of [[a,b],[b,a]]){
    p.happiness=cap(p.happiness+(kept?5:2))
    p.stress=cap(p.stress-(next==='care'?15:6))
    const link={id:q.id,affinity,at:w.time,topic:decision,era,reply,asked:p===a,kept}
    // Only this exact line promises to return a visit. The alternate tellings
    // express gratitude, but do not contain a promise.
    if((topic==='thanks'&&!telling&&p===a)||acquaintance(p,q.id)?.promise)link.promise=true
    if(telling)link.telling=telling
    // Only the most recent exchange needs the complete transcript context.
    const former=(p.links??[]).filter(f=>f.id!==q.id)
      .sort((x,y)=>Number(!!(y.thanks||y.promise))-Number(!!(x.thanks||x.promise))).slice(0,4)
      .map(({id,affinity,at,thanks,promise,keptAt})=>({id,affinity,at,...(thanks&&{thanks}),...(promise&&{promise}),...(keptAt&&{keptAt})}))
    p.links=[link,...former]
  }
  // A housemate may have harvested during the conversation. The original
  // words still belong to the harvest, but the new shift starts with seeds.
  const text=topic==='harvest'&&farmTask==='sow'?resow:outcome(a.links[0])
  return {next,affinity,insight,text}
}
const resow='수확을 마친 밭에 다시 씨를 뿌리기로 했습니다.'
const outcome=link=>!link.kept?'남은 재료가 부족해 계획을 다음으로 미뤘습니다.':
  openingTopic(link)!==link.topic?firstFields[link.topic]:topics[link.topic].outcome

function rememberedOutcome(w,p,link){
  if(link.topic!=='harvest')return outcome(link)
  // Read the decision at that meeting, never the plot's current state or
  // a possibly renamed resident. An expired row only proves the topic.
  const asker=link.asked?p.id:link.id
  const row=w.logs.find(e=>e.type==='talk'&&e.personId===asker&&e.time===link.at)
  if(!row)return '잘 익은 곡식을 거둘 때를 의논했습니다.'
  return row.text.includes(' '+resow+' 친밀도 ')?resow:outcome(link)
}

// A name can be edited to any script. Only infer a final consonant for a
// Korean syllable. Keep the displayed spelling even for decomposed Hangul.
function finalSound(name){
  const text=name.normalize('NFC')
  const syllable=text.charCodeAt(text.length-1)-0xac00
  return syllable>=0&&syllable<11172?syllable%28:null
}
function withName(name,phrase='',invitation){
  const sound=finalSound(name)
  if(sound===null&&invitation)return callName(name)+invitation
  return name+(sound===null?' 님과':sound?'과':'와')+phrase
}
// Family titles belong to the speaker. Sharing a home, a crop or a visit
// does not imply that the other person is their parent.
export function parentTitle(speaker,other){
  if(!speaker.parents?.includes(other.id))return ''
  return other.sex==='여'?'엄마':other.sex==='남'?'아빠':''
}
const intentions={
  farmer:['식량 마련','오늘 먹을 몫은 내가 챙겨야지.'],
  woodcutter:['목재 모으기','튼튼한 나무부터 골라 보자.'],
  scholar:['기술 익히기','어제 막혔던 걸 다시 풀어 봐야지.'],
  priest:['기도 모으기','이웃들의 소망을 하나씩 들어 보자.'],
  healer:['이웃 돌보기','몸이 불편한 사람부터 살펴야지.']
}
// The first shift spanning an era change can connect a remembered exchange
// to the new trade. Keep the old words and the speakers' roles intact.
function vocationMemory(w,p,last){
  if(!last?.kept||last.era!==w.era-1||!w.logs.some(e=>e.type==='era'&&e.time>=p.activityStart))return
  const other=resident(w,last.id)
  if(!other||other.admittedUntil>w.time)return
  const who=parentTitle(p,other)||other.name
  if(w.era===5&&p.job==='priest'&&last.topic==='hymn'){
    const prayer=last.asked?'그때 고마웠던 마음을 기도에 담자.':who+' 생각이 나네. 초 하나 더 켜야지.'
    return [prayer,withName(other.name)+' 감사의 제의를 의논하던 때를 떠올렸어요.']
  }
  if(p.job==='healer'&&last.topic==='rest'&&!last.asked){
    const resting=other.activity==='rest'
    return [who+'… '+(resting?'오늘은 푹 쉬면 좋겠다.':'요즘은 좀 쉴 틈이 있을까?'),
      other.name+'에게 잠시 쉬라고 권했던 일을 떠올렸어요.']
  }
  if(w.era===9&&p.job==='scholar'&&last.topic==='craft'&&last.asked){
    return last.telling?
      ['탐사선도 빈 방은 불을 끄면 어때?',withName(other.name)+' 빈 방의 불을 끄는 방법을 의논했어요.']:
      ['탐사선에도 남는 전기를 모아 둘까?',other.name+'의 전기 저장 아이디어를 우주 탐사에 써 보려 해요.']
  }
}
// Match the work shown on the map, from medieval trades to future ones.
const tradeThoughts={
  farmer:['수레에 밀을 몇 단이나 실을 수 있을까?','물 빠질 고랑을 좀 더 깊게 파자.','농기계에 흙이 끼진 않았나?','잎 뒷면에 벌레가 없는지 보자.','맨 아래 칸까지 빛이 잘 들까?'],
  woodcutter:['결을 따라 패면 장작이 곱게 쪼개져.','뱃전에 틈이 없도록 꼭 맞추자.','톱밥을 털고 눈금을 다시 보자.','이 나무는 한 해에 얼마나 자랐을까?','나뭇결처럼 질긴 섬유를 만들어 보자.'],
  scholar:['잉크가 다 마르면 책장을 넘겨야지.','이 잎맥을 그대로 그려 볼까?','톱니가 잘 맞물리는지 보자.','그래프가 여기서 왜 꺾이지?','저 별빛은 몇 년을 달려왔을까?'],
  priest:['저녁 종이 울리기 전에 초를 켜자.','바다로 떠난 이들이 무사히 돌아오길.','밤새 일한 이들이 편히 잠들길.','말없이 기도하는 사람 곁에 있어 주자.','숨을 천천히 내쉬고 마음을 비우자.'],
  healer:['약초가 섞이지 않게 이름을 적자.','진찰할 때 손이 차면 놀라겠지?','밤 근무를 마친 사람들도 살펴야지.','백신 보관 온도를 한 번 더 확인하자.','새살이 돋는 과정을 기록해 두자.']
}
// Each thought refers only to milestones the village has already reached.
const expeditionThoughts=[
  '탐사선 길잡이로 어느 별을 삼을까?','궤도 망원경으로 달의 그늘도 보일까?',
  '달 기지에서 화성까지 얼마나 걸릴까?','화성 온실에서도 흙냄새가 날까?',
  '저 별까지 가려면 몇 번이나 잠들까?','새 고향에선 우리 별이 보일까?'
]
function workThought(w,p){
  const {job}=p
  if(w.rainUntil>w.time){
    if(job==='farmer'&&w.era===5)return '벤 밀부터 비를 피하게 옮겨야지.'
    if(job==='woodcutter'&&w.era===5)return '장작이 젖기 전에 덮어 두자.'
    if(job==='scholar'&&w.era===5)return '빗물이 튀면 잉크가 번질 텐데.'
    if(job==='woodcutter'&&w.era===8)return '비에 젖으니 나무껍질 무늬가 선명하네.'
  }
  if(job==='priest'&&w.prayer?.personId===p.id&&w.prayer.due>w.time)return '내 기도도 들으셨을까?'
  if(job==='healer'&&w.people.some(q=>q.admittedUntil>w.time))return '입원한 사람은 좀 편해졌을까?'
  // Change the focus between shifts, never on every observation or frame.
  const ordinary=(p.rounds+p.id)%3===0
  if(job==='scholar'&&w.era===9&&!ordinary)return expeditionThoughts[w.projects?.[9]??0]
  if(!ordinary||job==='scholar'&&w.era===9)return tradeThoughts[job][w.era-5]
}
const tasks={
  eat:['식사하기','이제야 배가 좀 차네.','끼니를 챙겨 기운을 보충하고 있어요.'],
  rest:['기운 되찾기','잠깐 눈을 감고 아무 생각도 하지 말자.','집에서 피로와 긴장을 풀고 있어요.'],
  care:['돌봄 받기','혼자 참지 않아도 되는구나.','몸과 마음을 추스르려 도움을 받고 있어요.'],
  build:['집 완성하기','여기만 단단히 고정하면 되겠어.','가족이 머물 집을 손보고 있어요.'],
  sow:['씨앗 심기','싹이 날 자리를 조금씩 띄우자.','다음 수확을 위해 씨를 뿌리고 있어요.'],
  tend:['작물 살피기','물은 뿌리까지 충분히 닿게 하자.','가족의 밭에서 작물을 돌보고 있어요.'],
  harvest:['곡식 거두기','알이 이렇게나 꽉 찼어!','기다리던 곡식이 익어 수확하고 있어요.'],
  forage:['열매 모으기','새가 모이는 덤불부터 찾아보자.','먹을 열매를 찾으러 숲에 나왔어요.'],
  sing:['노래 들려주기','이 대목은 다들 따라 부르겠지?','노래로 이웃들의 긴장을 풀어 주고 있어요.'],
  ritual:['감사 전하기','우리가 바친 정성이 닿았으면 좋겠다.','식량을 바쳐 신에게 감사를 전해요.'],
  social:['이웃 만나기','오늘은 누가 나와 있을까?','잠시 짬을 내 이웃을 만나러 나왔어요.']
}
const feelings={
  low:'평소 좋아하던 일에도 손이 안 가네.',anxious:'자꾸 걱정부터 앞서네.',
  sleepless:'어젯밤에도 쉽게 잠이 들지 않았어.',trauma:'놀랐던 순간이 자꾸 떠올라.'
}
const questions={
  farmer:'어떻게 먹을 것을 찾는지 궁금해.',
  woodcutter:'튼튼한 나무는 어떻게 알아볼까?',
  healer:'어떻게 아픈 사람을 편안하게 해 줄까?',
  priest:'사람들의 소원을 다 기억할 수 있을까?',
  scholar:'궁금한 걸 어떻게 알아내는 걸까?'
}
// The first line waits for the builder to set foot at the site.
// A long approach must still leave time for the final family thought.
export const buildingBeat=p=>!p.ordered&&p.links?.[0]?.at===p.activityStart?6.5:4

// A completed conversation can send the asker straight to the building site.
// Use both residents' records of that exchange, never the free-text log or
// the neighbour's current profession. A later shift is a different job.
export function buildingAdviser(w,p){
  const last=p.links?.[0]
  if(p.activity!=='build'||!last?.asked||!last.kept||p.ordered||last.at!==p.activityStart||
    (last.topic!=='home'&&last.topic!=='repair'))return
  const q=resident(w,last.id),reply=q?.links?.[0]
  if(!reply?.kept||reply.asked||reply.id!==p.id||reply.at!==last.at||
    reply.topic!==last.topic||reply.telling!==last.telling||reply.reply!==last.reply)return
  return q
}
export function finishedWithHelp(w,p){
  if(p.activity!=='work'||p.ordered||p.energy<19||p.hunger>=68||p.mood!=='steady'||
    p.griefUntil>w.time||w.time-p.activityStart>=8)return
  const last=p.links?.[0]
  if(!last?.kept||!last.asked||!['home','repair'].includes(last.topic))return
  const entry=w.logs?.find(e=>e.type==='upgrade'&&e.personId===p.id&&e.time===p.activityStart&&e.adviserId===last.id)
  return entry&&resident(w,entry.adviserId)
}
function buildingAdvice(w,p){
  if(p.griefUntil>w.time||p.mood!=='steady'||p.energy<19||p.hunger>=68)return
  const q=buildingAdviser(w,p),last=p.links?.[0]
  if(!q)return
  const parent=parentTitle(p,q),who=parent||q.name
  if(q.admittedUntil>w.time)return who+(parent?'… 지금은 좀 괜찮으실까?':'… 지금은 좀 괜찮아졌을까?')
  if(last.topic==='home'){
    if(w.time-last.at<buildingBeat(p))return who+' 덕에 잠자리 걱정은 덜었어.'
    if(last.telling===1)return who+' 말대로 기둥을 두 개 더 세우자.'
    if(last.telling===2)return who+' 덕에 나무는 골랐고, 이제 바닥을 다지자.'
    if(last.reply===1)return who+' 말대로 곧네. 기둥으로 딱 좋아.'
    return who+' 덕분에 튼튼한 나무를 골랐어.'
  }
  if(last.telling===2)return who+' 말대로 지붕부터 살펴보자.'
  if(!last.telling&&last.reply===1)return who+' 말대로 물 자국을 따라가 보자.'
  return who+' 덕분에 어디가 새는지 알겠어.'
}
// Talk about the people who actually share this roof. Read the household
// afresh because a child can be born or move away during construction.
export function missingTimber(w,p){
  if(p.activity!=='build'||p.stunnedUntil>w.time)return 0
  const h=home(w,p)
  if(!h||h.level>=5)return 0
  const needed=4+4*h.level
  // Progress can jump from .95 to .99 in the last simulation tick.
  // Warn in time for a prayer or research grant to save the build.
  return w.wood<needed&&(h.progress>=.98||h.progress>=.7&&p.activityUntil-w.time<=5)?needed:0
}
export function buildingThought(w,p){
  if(p.stunnedUntil>w.time)return '아직 손이 떨려. 잠시 쉬자.'
  const h=home(w,p)
  if(h.level>=5)return '다 됐다. 이제 도구를 챙겨야지.'
  if(missingTimber(w,p))return '마무리할 나무가 모자라네.'
  if(p.activityUntil-w.time<=5){
    const child=w.people.find(q=>q.homeId===h.id&&q.age<16&&q.parents?.includes(p.id))
    if(child)return child.age<1?'요람은 바람이 안 드는 쪽에.':child.name+' 자리는 햇볕 드는 쪽으로.'
    const mate=resident(w,p.partnerId)
    if(mate?.homeId===h.id)return withName(mate.name,' 저녁을 같이 먹어야지.','오늘 저녁은 같이 먹자.')
    return h.level?'이제 한결 넓어졌네.':'오늘은 따뜻하게 자겠어.'
  }
  const advice=buildingAdvice(w,p)
  if(advice)return advice
  if(w.rainUntil>w.time)return '여기 틈새로 비가 드네.'
  if(w.era===0)return h.level?'낡은 가죽부터 갈아야겠어.':'가죽을 팽팽하게 당겨야지.'
  if(w.era<4)return '기둥이 흔들리면 안 돼.'
  if(w.era<8)return '문틀이 조금 기울었네.'
  return '창에 들어오는 빛을 조절해 볼까?'
}
// A vacant plot may pass to someone who never knew its former resident.
// Only a real personal connection makes the harvest a moment of mourning.
export function harvestRemembrance(w,p){
  if(p.activity!=='harvest')return
  const plot=w.homes?.[p.homeId-1]?.plot
  if(plot?.stage!=='ripe'||!plot.farmerId||resident(w,plot.farmerId))return
  const lost=w.dead.find(q=>q.id===plot.farmerId)
  if(!lost)return
  const close=isCloseFamily(lost,p)||lost.friendIds?.includes(p.id)||p.griefId===lost.id||
    lost.parents.some(id=>p.parents.includes(id))
  return {lost,close}
}
function callName(name){
  const sound=finalSound(name)
  if(sound!==null)return name+(sound?'아, ':'야, ')
  return name+(/[.!?…,]$/.test(name)?' ':', ')
}
// The first shift after finishing your own house. A neighbour finishing
// theirs, or taking over a different home later, is not this moment.
export function justBuilt(w,p){
  const h=w.homes?.[p.homeId-1]
  return h?.level>0&&w.logs?.some(e=>e.type==='upgrade'&&e.personId===p.id&&e.time===p.activityStart&&
    e.text===p.name+' · '+h.name+' '+h.level+'단계 완공 · 목재 −'+h.level*4)
}
// A working parent can be away from the cradle when their child arrives.
// Resolve the child's current name and household without storing dialogue.
export function parentMoment(w,p){
  if(!p.children?.length||p.activity!=='work'||p.ordered||p.mood!=='steady'||
    p.stunnedUntil>w.time||p.griefUntil>w.time||p.energy<19||p.hunger>=68)return
  const baby=resident(w,p.children.at(-1))
  if(!baby||baby.homeId!==p.homeId||baby.age!==0||!baby.parents?.includes(p.id)||
    baby.bornAt>w.time||baby.activity==='hospital')return
  if(w.time-baby.bornAt<9)return {baby,at:baby.bornAt}
  // A parent finishing the roof after a birth has a second reason to
  // smile. The dated completion must belong to this builder and house.
  if(p.activityStart<baby.bornAt||w.time-p.activityStart>=6)return
  if(justBuilt(w,p))return {baby,at:p.activityStart,sheltered:true}
}
function fieldIntention(w,p,kind){
  if(kind==='paused')return ['진정하기','놀라서 아직 다리에 힘이 안 들어가.','기운이 돌아오면 남은 일을 할 거예요.']
  const plot=home(w,p).plot
  if(kind==='help'){
    if(p.activity==='harvest')return ['곡식 모으기','이삭이 떨어지지 않게 꼭 묶자.','식구가 거둔 곡식을 정리하고 있어요.']
    if(plot.stage==='ripe')return ['수확 준비','다 익었네. 바구니를 챙겨야지.','익은 곡식을 담을 자리를 마련하고 있어요.']
    if(plot.stage==='fallow')return ['밭 정리','돌부터 골라내자.','수확한 자리를 정돈하고 있어요.']
    return ['물 주기','먼저 심어 뒀구나. 물은 내가 줄게.','식구가 씨를 뿌린 자리에 물을 주고 있어요.']
  }
  const sower=resident(w,plot.farmerId)
  const late=p.activityUntil-w.time<=4
  const memory=kind==='harvest'&&!sower&&harvestRemembrance(w,p)
  if(memory){
    const {lost,close}=memory
    const thought=!close?'남겨 둔 곡식도 소중히 거둬야지.':
      lost.partnerId===p.id&&late?callName(lost.name)+'네가 심은 게 다 익었어.':'이 밭에 오니 더 그리워.'
    return ['곡식 거두기',thought,lost.name+' 님이 남긴 곡식을 거두고 있어요.']
  }
  if(kind==='harvest'&&sower&&sower!==p){
    const parent=parentTitle(p,sower)
    if(sower.admittedUntil>w.time)return ['곡식 거두기',parent?parent+'한테 밭은 걱정 마시라고 해야지.':sower.name+'한테 밭 걱정 말라고 전해야지.',
      sower.name+' 님이 입원한 동안 그분이 심은 곡식을 거두고 있어요.']
    const share=parent?parent+'한테 첫 이삭을 보여 드려야지.':sower.name+'한테 첫 이삭을 보여 줘야지.'
    return ['곡식 거두기',late?share:'이만큼이면 함께 먹고도 남겠어.',sower.name+' 님이 뿌린 곡식을 거두고 있어요.']
  }
  if(kind==='tend'&&w.rainUntil>w.time)return ['물길 살피기','비가 온다! 물길을 터 주자.','단비가 뿌리에 닿도록 물길을 내고 있어요.']
  if(kind==='sow'&&w.rainUntil>p.activityStart){
    const raining=w.rainUntil>w.time
    const fresh=raining&&w.logs.find(e=>e.type==='rain'&&e.time>=p.activityStart)
    const across=fresh?.personId&&fresh.personId!==p.id
    const reply=across?'좋아, 우리 밭에도 비가 와!':'비다! 때맞춰 내려 줘서 고마워.'
    return ['씨앗 심기',fresh?reply:'흙이 촉촉하니 싹이 잘 트겠어.',
      raining?'단비에 젖은 흙에 씨를 뿌리고 있어요.':'비가 그친 밭에 씨를 뿌리고 있어요.']
  }
  if(kind==='sow'&&late)return ['씨앗 심기','이제 비가 오면 좋겠어.','마지막 고랑에 씨를 뿌리고 있어요.']
  return tasks[kind]
}
function intention(w,p,job,label,rule,last,loss,{carer,child,lesson,healer,atBedside,fieldWork}){
  if(p.diedAt!=null)return ['남은 기억','',p.history[0]?.text??'']
  if(p.age<3){
    const baby=p.age===0
    if(p.activity==='hospital')return ['건강 회복',baby?'으앙…':'아파…','치료를 받으며 쉬고 있어요.']
    const who=carer?withName(carer.name)+' 함께 ':''
    if(p.hunger>=68||p.activity==='eat')return ['배 채우기',baby?'응애…':'맘마…',
      !w.food?'먹을 것이 필요해요.':p.activity==='eat'?who+'집에서 식사하고 있어요.':'배가 고파 먹을 것을 기다려요.']
    if(p.activity==='care'||p.mood!=='steady'||p.health<60)return ['안정 찾기',baby?'으응…':'안아 줘…',
      carer?who+'집에서 안정을 찾고 있어요.':'집에서 쉬며 기운을 되찾고 있어요.']
    if(p.ordered&&p.activity==='rest'||p.energy<20)return ['낮잠 자기','새근새근…','집에서 조용히 눈을 붙이고 있어요.']
    if(baby)return ['따뜻하게 쉬기',carer?'옹알옹알…':'새근새근…',
      carer?carer.name+'의 목소리를 들으며 요람에서 쉬고 있어요.':'요람에서 조용히 쉬고 있어요.']
    return carer?['걸음마 연습',p.age===1?'아장아장…':'한 번 더!',who+'집 앞에서 걸음마를 연습해요.']:
      ['잠시 쉬기','꼬물꼬물…','집에서 쉬며 다음 산책을 기다려요.']
  }
  if(child)return ['아이 돌보기',child.age===0?'아가야, 편히 쉬렴.':'천천히, 한 걸음씩.',
    child.name+' 곁에서 '+(child.age===0?'요람을 지키고 있어요.':child.activity==='care'||child.activity==='eat'?'아이를 보살피고 있어요.':'걸음마를 돕고 있어요.')]
  if(p.activity==='hospital'){
    const v=w.people.find(q=>q.visitId===p.id)
    const coming=v&&w.time<visitArrival(v)
    if(healer&&atBedside)return ['건강 회복',healer.name+' 덕분에 한결 편해졌어.',
      healer.name+'의 보살핌을 받고 있어요.'+(coming?' '+v.name+'도 병문안을 오고 있어요.':v?' 병문안 온 '+v.name+'도 곁에 있어요.':'')]
    if(coming)return ['건강 회복',(parentTitle(p,v)||v.name)+' 얼굴을 얼른 보고 싶어.',
      (isCloseFamily(p,v)?'가족이':'친구가')+' 병문안을 오고 있어요.']
    return ['건강 회복',v?(parentTitle(p,v)||v.name)+' 얼굴을 보니 마음이 놓여.':'일단 몸부터 추스르자.',
      v?(isCloseFamily(p,v)?'가족이':'친구가')+' 병문안을 와서 곁을 지키고 있어요.':'입원 중이라 몸이 나을 때까지 일을 쉬어요.']
  }
  if(p.activity==='treat'){
    const q=resident(w,p.treatId)
    return atBedside?['상처 살피기','아까보다 숨이 한결 고르네.',
      q.name+'의 상처를 살피고 '+(q.age<3?'이불을 덮어 주고 있어요.':'물을 건네고 있어요.')]:
      ['환자 찾아가기',q.name+' 곁에 가서 직접 살펴야겠어.',
        '연구를 마치고 입원 중인 '+q.name+'에게 가고 있어요.']
  }
  if(lesson?.mentorId)return [lesson.mentorJobName+' 일 배우기',p.age<7?'우와, 한 번 더 보고 싶어!':questions[lesson.mentorJob],lesson.detail]
  if(p.activity==='visit'){
    const q=resident(w,p.visitId)
    if(keepingPromise(p))return ['약속 지키기',q.name+' 곁을 지켜 주기로 했잖아.','내가 아플 때 찾아온 친구에게 이번에는 내가 와 주겠다고 약속했어요.']
    if(w.time<visitArrival(p))return ['병문안 가기',(parentTitle(p,q)||q.name)+' 얼굴을 직접 봐야 마음이 놓이겠어.',
      (isCloseFamily(q,p)?'가족이':'친구가')+' 다쳐서 병문안을 가고 있어요.']
    return isCloseFamily(q,p)?
      ['가족 위로하기',(parentTitle(p,q)||q.name)+' 곁에 조금 더 있어야지.','가족이 다쳐 하던 일을 내려놓고 병문안을 왔어요.']:
      ['친구 위로하기',q.name+' 곁을 조금 더 지켜야지.','이야기를 나누며 친해진 친구가 다쳐 병문안을 왔어요.']
  }
  if(p.activity==='court'){
    const q=resident(w,p.companionId)
    return ['마음 전하기',withName(q?.name??'그 사람',' 더 오래 이야기하고 싶어.','조금만 더 얘기하자.'),
      p.partnerId?'소중한 사람과 시간을 보내고 있어요.':'서로의 마음을 알아 가고 있어요.']
  }
  const current=tasks[p.activity]
  if(fieldWork&&(fieldWork==='paused'||fieldWork==='help'||p.ordered||
    p.mood==='steady'&&p.energy>=19&&p.hunger<68&&!(p.griefUntil>w.time)))return fieldIntention(w,p,fieldWork)
  if(p.activity==='build'&&p.stunnedUntil>w.time)return ['진정하기',buildingThought(w,p),'충격이 가라앉으면 집 짓기를 이어 갈 거예요.']
  if(p.activity==='build'&&(p.ordered||p.mood==='steady'&&p.energy>=19&&p.hunger<68&&!(p.griefUntil>w.time))){
    return [current[0],buildingThought(w,p),current[2]]
  }
  if(p.ordered)return [current?.[0]??intentions[p.job][0],current?.[1]??intentions[p.job][1],
    '직접 받은 명령에 따라 '+label+'이에요.']
  if(p.stunnedUntil>w.time)return ['진정하기','깜짝이야. 잠시 멈춰야겠어.','갑자기 닥친 일에 놀라 기운을 되찾고 있어요.']
  if(p.griefUntil>w.time)return ['추억 간직하기',!loss?'함께 있던 시간이 그리워.':
    withName(loss.name,' 나눈 이야기가 그리워.','함께 나눈 이야기가 그리워.'),
    loss?.friendIds?.includes(p.id)?'친구를 떠나보낸 뒤 마음을 추스르고 있어요.':
      isCloseFamily(loss,p)?'가족을 떠나보낸 뒤 마음을 추스르고 있어요.':'소중한 사람을 떠나보낸 뒤 마음을 추스르고 있어요.']
  if(p.age<16&&p.hunger>=68&&p.activity!=='eat')return ['끼니 챙기기',
    p.age<8?'배고파. 밥은 언제 먹지?':'배에서 자꾸 꼬르륵 소리가 나.',
    w.food?'배가 고파 식사 시간을 기다려요.':'먹을 것이 필요해요.']
  if(p.hunger>=68&&p.activity!=='eat')return ['끼니 챙기기','배가 고파서 일에 집중이 안 돼.',
    w.food?'다음 휴식 때 식사부터 챙길 생각이에요.':'남은 식량이 없어 먹을 것을 찾고 있어요.']
  if(p.energy<19&&p.activity!=='rest')return ['휴식하기','다리가 천근만근이야.','기운이 떨어져 다음에는 쉬고 싶어 해요.']
  if(p.mood!=='steady'&&p.activity!=='care')return ['마음 돌보기',feelings[p.mood],'휴식이나 이웃의 위로가 필요한 상태예요.']
  if(p.activity==='eat'&&!w.food)return ['끼니 챙기기','먹을 게 더 없을까?','남은 식량이 없어 음식을 기다려요.']
  if(p.age<16&&p.activity==='eat'&&p.hunger>=68)return ['식사하기','드디어 밥 먹을 시간이야!','이제 막 식사를 시작했어요.']
  if(p.age<8){
    if(p.activity==='rest')return ['낮잠 자기','아직 안 졸린데…','집에 돌아와 눈을 붙이고 있어요.']
    if(p.activity==='social')return ['친구 찾기','같이 놀자고 해야지!','마을을 뛰어다니며 놀 친구를 찾아요.']
    if(p.activity==='eat')return ['식사하기','한 입 더 먹을래.','집에서 식사를 하고 있어요.']
    if(p.activity==='sing')return ['노래 배우기','다음엔 뭐였더라?','마을에서 배운 노래를 흥얼거려요.']
  }
  if(lesson&&p.activity==='social')return [lesson.goal,p.age<7?'어른들은 뭘 할까?':questions[lesson.interest],lesson.detail]
  if(current)return current
  if(p.age<16)return ['마을 둘러보기','저기서 뭘 만드는 걸까?','어른들이 일하는 모습을 살펴보고 있어요.']
  const [goal,thought]=intentions[p.job]
  const moment=parentMoment(w,p)
  if(moment){
    const {baby}=moment
    if(moment.sheltered)return [goal,callName(baby.name)+'이젠 비가 와도 끄떡없어.','집을 마치고 안에서 자랄 아이를 떠올렸어요.']
    const built=w.logs.some(e=>e.type==='upgrade'&&e.personId===p.id&&
      e.time<=baby.bornAt&&e.time>=baby.bornAt-15&&e.text.endsWith('단계 완공 · 목재 −'+home(w,p).level*4))
    const words=built?(home(w,p).level>1?'집을 넓히길 잘했어.':'우리 집이 생겼어.'):'얼른 가서 안아 보고 싶어.'
    return [goal,callName(baby.name)+words,'일하다가 갓 태어난 아이를 떠올렸어요.']
  }
  const helper=finishedWithHelp(w,p)
  if(helper){
    const parent=parentTitle(p,helper)
    const thanks=parent?parent+'께 다 지었다고 말씀드려야지.':helper.name+'한테 우리 집을 보여 주고 싶어.'
    return [goal,thanks,'집을 마치고 조언을 건넨 사람을 떠올렸어요.']
  }
  const h=home(w,p)
  if(p.activity==='work'&&h?.progress>=.98&&h.level<5&&w.time-p.activityStart<20&&
    !w.people.some(q=>q.homeId===h.id&&q.activity==='build')){
    const need=4+4*h.level-Math.floor(w.wood)
    if(need>0)return [goal,'나무가 '+need+'개 더 있으면 되는데.','마저 짓지 못한 집 생각이 나요.']
    return [goal,'이제 지붕을 마저 얹을 수 있겠어.','집을 마칠 나무가 모였어요.']
  }
  if(rule)return [goal,thought,'정해 둔 조건에 맞아 지금은 '+job+' 일을 하고 있어요.']
  if(last&&w.time-last.at<20)return [goal,'아까 나눈 얘기를 잊지 말아야지.',rememberedOutcome(w,p,last)]
  if(p.priority==='family'&&p.children.length)return [goal,'아이들 몫도 꼭 챙겨야지.','가족을 우선하며 '+job+' 일을 하고 있어요.']
  if(p.blessedUntil>w.time)return [goal,'이렇게 힘이 나다니!','축복을 받아 일할 때 힘이 두 배로 나요.']
  const reason='마을에서 '+job+' 일을 맡았어요.'
  if(p.activity==='work'&&w.era>=5){
    const memory=vocationMemory(w,p,last)
    if(memory)return [goal,...memory]
    return [goal,workThought(w,p)??thought,reason]
  }
  return [goal,thought,reason]
}

// Reading the observer never advances the simulation or consumes RNG.
export function observeMind(w,p,job,label,rule,lastCare={}){
  const active=p.talkId?w.talk:null, last=p.links?.[0]
  const loss=p.griefUntil>w.time&&w.dead.find(q=>q.id===p.griefId)
  const partnerId=active?p.talkId:null
  const friends=(p.links??[]).map(f=>({id:f.id,name:resident(w,f.id)?.name,affinity:f.affinity}))
    .filter(f=>f.name).sort((x,y)=>y.affinity-x.affinity)
  const oldName=last&&(resident(w,last.id)??w.dead.find(q=>q.id===last.id))?.name
  const pending=p.links?.find(f=>f.thanks&&resident(w,f.id))
  const promise=p.links?.find(f=>f.promise&&resident(w,f.id))
  const memory=loss?loss.name+' · 함께한 시간을 떠올리고 있습니다.':
    pending?resident(w,pending.id).name+' · 입원했을 때 병문안을 와 주었습니다.':
      promise?resident(w,promise.id).name+' · 다음에는 내가 곁을 지키기로 약속했습니다.':
    last?(oldName??'옛 이웃')+' · '+rememberedOutcome(w,p,last):''
  if(active){
    const {a,b,topic}=active, asking=p.id===a
    const partner=resident(w,partnerId),elapsed=w.time-p.activityStart
    const approaching=elapsed<5, turn=approaching?-1:Math.min(2,Math.floor((elapsed-5)/3))
    const field=turn===2&&fieldTurn(w,active,p.activityUntil)
    const context=field?{title:'첫 농사',goal:'밭 일구기'}:topics[topic]
    const lines=linesFor(active,a,b,field).slice(0,turn+1)
    const speaking=lines[turn]?.id===p.id
    const trust=acquaintance(p,partnerId)?.affinity??0
    const who=parentTitle(p,partner)||partner.name
    const listen=trust?who+' 얼굴을 다시 보니 반갑네.':who+' 이야기를 잘 들어 봐야지.'
    return {goal:asking?context.goal:'이웃 돕기',
      thought:asking?(turn>=1?'내 얘기를 들어 주니 한결 낫네.':context.need):
        (turn>=1?'내가 해 준 말이 도움이 될까?':listen),
      reason:withName(partner.name)+' '+context.title+'에 관해 '+(approaching?'이야기하러 가고 있어요.':'이야기하고 있어요.'),
      partnerId,topic:context.title,approaching,speaking,line:speaking?lines[turn].text:'',lines,
      affinity:trust,friends,memory}
  }
  const [goal,thought,reason]=intention(w,p,job,label,rule,last,loss,lastCare)
  const lines=last?linesFor(last,last.asked?p.id:last.id,last.asked?last.id:p.id,fieldTurn(w,last)):[]
  return {goal,thought,reason,partnerId,approaching:false,speaking:false,line:'',lines,
    topic:last?topics[last.topic].title:'',affinity:last?.affinity??0,friends,memory}
}

export function validMinds(w){
  const validTelling=(topic,n)=>Object.hasOwn(topics,topic)&&Number.isInteger(n)&&n>=0&&n<variants(topic)
  if(w.tellings!==undefined&&(!w.tellings||typeof w.tellings!=='object'||Array.isArray(w.tellings)||
    !Object.entries(w.tellings).every(([key,n])=>validTelling(key,n))))return false
  const validTopic=t=>typeof t.topic==='string'&&Object.hasOwn(topics,t.topic)&&
    (t.telling===undefined||validTelling(t.topic,t.telling))&&
    [undefined,0,1,2].includes(t.reply)&&(!t.reply||Object.hasOwn(replies,t.topic))&&
    Number.isInteger(t.era)&&t.era>=0&&t.era<discoveries.length
  const t=w.talk
  if(t!==null){
    if(!t||typeof t!=='object'||!validTopic(t)||t.a===t.b)return false
    const a=resident(w,t.a),b=resident(w,t.b)
    if(t.topic==='thanks'&&!(Array.isArray(a?.links)&&a.links.some(f=>f?.id===t.b&&f.thanks)))return false
    if(!a||!b||a.talkId!==b.id||b.talkId!==a.id||a.activityStart!==b.activityStart||
      a.activityStart>w.time||a.activityUntil<=w.time||a.activityUntil!==b.activityUntil||
      a.activityUntil!==a.activityStart+14)return false
  }
  for(const p of w.people){
    if(p.activity==='talk'){
      if(!t||(p.id!==t.a&&p.id!==t.b)||p.ordered||p.visitId||p.companionId||p.age<18||p.admittedUntil>w.time)return false
    }else if(p.talkId!==0)return false
    if(!Array.isArray(p.links)||p.links.length>5)return false
    const contacts=new Set()
    for(const f of p.links){
      if(!f||typeof f!=='object'||
        (f.thanks!==undefined&&f.thanks!==true)||
          (f.promise!==undefined&&f.promise!==true)||
          (f.keptAt!==undefined&&(f.promise||!Number.isInteger(f.keptAt)||f.keptAt<f.at||f.keptAt>w.time))||
        (contacts.size===0&&(!validTopic(f)||typeof f.asked!=='boolean'||typeof f.kept!=='boolean'))||
        !Number.isSafeInteger(f.id)||f.id<=0||f.id>=w.nextId||f.id===p.id||contacts.has(f.id)||
        !Number.isInteger(f.affinity)||f.affinity<0||f.affinity>100||
        !Number.isInteger(f.at)||f.at<0||f.at>w.time)return false
      contacts.add(f.id)
    }
  }
  return true
}
