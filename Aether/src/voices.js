// Only the current speaker talks here. The response and the eventual
// decision may not even exist when the first person starts the conversation.
const seasons=['봄','여름','가을','겨울']
// Each experiment has a question, an observable detail, and a next step.
// Either listener can point out the detail, so it works with any reply.
const studies={
  '돌날':['돌날이 왜 끝만 자꾸 깨질까?','돌날 끝에 난 이 금 좀 봐.','양쪽 날의 두께를 비교해 보자.','깨진 쪽이 나뭇잎처럼 얇아.','다음엔 끝을 좀 덜 갈자.'],
  '씨앗':['씨앗이 왜 이쪽만 싹이 텄지?','이 씨앗 봐. 반은 아직 잠들었어.','흙을 한 줌씩 쥐어 볼까?','싹이 튼 쪽은 흙이 촉촉하네.','마른 쪽에도 물을 줘 보자.'],
  '청동 거울':['청동 거울 한쪽만 왜 흐릴까?','청동 거울에 내 코만 안 보여!','거울을 빛에 비스듬히 대 보자.','흐린 데만 잔금이 가득해.','고운 모래로 다시 문질러 보자.'],
  '바퀴':['바퀴가 왜 돌 때마다 덜컹하지?','저 바퀴 한쪽이 자꾸 들려.','한 바퀴만 천천히 굴려 볼까?','덜컹할 때마다 저 흠이 보여.','여기 파인 데부터 메워 보자.'],
  '해시계':['해시계 그림자는 왜 짧아질까?','해시계 그림자가 아까보다 짧아!','그림자 끝에 돌을 놓아 보자.','해가 높아질수록 짧아지네.','해가 기울 때도 재 보자.'],
  '물레방아':['물레방아가 왜 자꾸 멎을까?','물레방아가 또 저기서 멈췄어.','물받이마다 물이 차는지 보자.','저쪽 물받이에서 물이 새네.','저 틈만 막으면 되겠는데?'],
  '증기 기관':['증기 기관이 왜 힘을 못 쓸까?','증기 기관 옆에서 새는 소리 들어 봐.','저 관이 이어진 자리 좀 봐.','어, 틈으로 김이 새고 있어.','저기서 압력이 빠져나가나 봐.'],
  '전구':['전구가 왜 자꾸 깜빡일까?','저 전구, 바람이 불면 깜빡여.','선이 흔들릴 때를 잘 봐.','선이 흔들릴 때마다 불이 꺼져.','연결이 느슨해졌나 봐.'],
  '태양 전지':['태양 전지 전류가 왜 줄었지?','태양 전지에 그늘이 조금 졌어.','그늘이 걷힐 때 수치를 보자.','와, 햇빛이 드니까 수치가 뛰네.','그늘이 안 지는 곳으로 옮기자.'],
  '별빛':['별빛이 왜 주기적으로 약해질까?','저 별빛, 또 잠깐 어두워졌어.','밝기가 떨어진 시각을 맞춰 보자.','어두워지는 간격이 똑같네.','별 앞을 도는 행성이 있는 걸까?']
}
const localFind=Object.keys(studies)
const material=(w,c)=>clean(c.subject)||localFind[w.era]||localFind[0]
function study(w,c){
  const name=material(w,c)
  return Object.hasOwn(studies,name)?studies[name]:null
}
const clean=s=>typeof s==='string'?s.trim().replace(/\s+/g,' '):''
function ending(noun){
  const code=noun.normalize('NFC').at(-1)?.charCodeAt(0)-0xac00
  return code>=0&&code<11172?code%28:-1
}
function call(p,q){
  if(p.parents?.includes(q.id))return q.sex==='여'?'엄마, ':'아빠, '
  if(q.id!=null&&p.partnerId===q.id)return '여보, '
  const name=clean(q.name)
  if(!name)return ''
  const tail=ending(name)
  return name+(tail<0?'':tail?'아':'야')+', '
}
const object=noun=>noun+(ending(noun)>0?'을':'를')
const subject=noun=>noun+(ending(noun)>0?'이':'가')
const season=w=>seasons[Math.floor((w.time||0)/15)%4]
const lowFood=w=>w.food<Math.max(2,(w.people?.length||0)*2)
const tired=p=>p.energy<25||p.mood==='sleepless'
const hurt=p=>p.health<60||p.mood==='trauma'
const tense=p=>p.stress>60||p.mood==='anxious'

// A memory records what the speaker actually received. It belongs to
// this encounter, not to whichever occupation the giver has today.
const memories={
  meal:'먹을 걸 나눠 줬어',
  shelter:'집 짓는 걸 거들어 줬어',
  care:'옆에 있어 줬어',
  song:'노래를 불러 줬어',
  craft:'새 걸 가르쳐 줬어',
  ritual:'같이 기도해 줬어',
  grudge:'먼저 손 내밀어 줬어',
  thanks:'먼저 날 챙겨 줬어',
  pass:'내게도 손을 내밀었어'
}
const gift=c=>c.topic==='pass'||c.topic==='thanks'
const feeds=(w,recipient)=>recipient.hunger>42&&w.food>=1
function recall(w,recipient,ctx){
  const source=ctx.topic==='pass'?clean(ctx.sourceName):''
  const giver=ctx.topic==='thanks'?'네가 ':subject(source)+' '
  const deed=Object.hasOwn(memories,ctx.oldTopic)?memories[ctx.oldTopic]:'도와줬어'
  const memory=source||ctx.topic==='thanks'?giver+deed:'나도 도움을 받았어'
  const link=source?source+' 덕에':ctx.topic==='thanks'?'네 덕에':'도움받고'
  const short=source?source+'처럼':ctx.topic==='thanks'?'이번엔':'이젠'
  return feeds(w,recipient)?[
    memory+'. 한입 먹을래?',
    memory+'. 배고프지?',
    link+' 힘이 났어. 이거 먹어.',
    short+' 나도 나눌게. 먹어 봐.',
    '@끼니 걸렀어? 내 몫 좀 나눠 줄게.',
    '나도 신세 졌지. 배고프면 이거 먹어.'
  ]:[
    memory+'. 곁에 있을까?',
    memory+'. 얘기할까?',
    link+' 맘이 놓였어. 네 얘긴 어때?',
    short+' 나도 들어 줄게.',
    '@나도 기대 봤거든. 내 옆에 앉을래?',
    '나도 신세 졌지. 네 걱정도 들려줘.'
  ]
}
function acceptGift(w,p,c){
  const back=c.topic==='thanks'
  return feeds(w,p)?[
    p.hunger>70&&'응, 배가 고파서 다리에 힘이 안 들어.',
    back?'그날이 기억나? 그럼 한입 받을게.':'응, 배고픈 걸 어떻게 알았어?',
    p.trait==='kind'&&'그럼 한입만. 너 먹을 것도 남겨 둬.',
    '응. 아까부터 배에서 소리가 나.',
    '한입 얻어먹을게. 마침 출출했어.',
    '고마워. 나도 모르게 침이 고이네.'
  ]:[
    p.griefUntil>w.time&&'응. 그 사람이 자꾸 생각나.',
    tense(p)&&'응. 자꾸 마음이 조급해져.',
    tired(p)&&'응. 잠깐만 어깨 좀 빌려 줘.',
    back?'그때 일을 기억하다니. 옆에 있어 줘.':'응. 나도 누가 좀 들어 줬으면 했어.',
    '네 옆이면 좀 마음이 놓일 것 같아.',
    '그럼 잠깐만 내 얘기도 들어 줘.',
    '고마워. 말없이 같이 있어도 될까?'
  ]
}

function propose(w,p,q,c){
  const weather=w.rainUntil>w.time?'비':season(w)
  const home=w.homes?.[p.homeId-1]
  switch(c.topic){
    case 'meal':return [
      lowFood(w)&&'먹을 게 줄었어. 같이 구해 볼래?',
      p.hunger>72&&'꼬르륵… 들렸어? 먹을 거 좀 있어?',
      p.priority==='family'&&p.children?.length&&'아이들 먹을 것부터 구할까?',
      weather==='겨울'&&'추우니까 더 허기져. 먹을 거 찾을까?',
      p.trait==='curious'&&'새들이 뭘 쪼는지 같이 볼래?',
      '@나랑 한 끼 마련해 볼래?','배에서 북소리가 나. 같이 먹을까?','이 근처에 먹을 게 있을까?']
    case 'shelter':return [
      home?.progress>=.9&&'우리 집 거의 다 됐어. 마무리 좀 도와줘.',
      weather==='비'&&'비가 들이쳐. 지붕 좀 같이 봐 줄래?',
      p.priority==='family'&&'우리 식구 누울 자리 좀 같이 넓힐까?',
      p.trait==='diligent'&&'집터부터 같이 다질까? 손이 모자라.',
      weather==='겨울'&&'웃풍 들기 전에 벽부터 같이 세울까?',
      '@우리 집 짓는 것 좀 거들어 줄래?','집 짓다 손이 하나 모자라서 왔어.',
      '집터에 잠깐 와 줄래? 둘이 해야겠어.']
    case 'song':return [
      p.griefUntil>w.time&&'그리운 사람 생각나. 같이 노래할래?',
      weather==='비'&&'빗소리에 맞춰서 한 곡 해 볼까?',
      weather==='여름'&&'매미가 저렇게 부르는데 우리도 질까?',
      p.trait==='brave'&&'누가 더 멀리 노랫소릴 보낼까?',
      p.trait==='devout'&&'하늘에도 들리게 한 곡 부를까?',
      '@노래할 건데 같이 할래?','나 혼자 부르기엔 좀 쑥스러워. 같이 할래?',
      '새 가락이 떠올랐어. 같이 불러 보자.']
    case 'craft':{
      const detail=study(w,c),find=material(w,c)
      return [
        detail&&detail[p.trait==='curious'?0:1],
        detail&&'@'+detail[p.trait==='curious'?1:0],
        '@'+object(find)+' 같이 살펴볼래?',
        object(find)+' 더 가까이서 볼래?',
        '내가 뭘 발견했는지 보러 올래?']
    }
    case 'care':return [
      p.griefUntil>w.time&&'빈자리가 자꾸 보여. 내 옆에 좀 있어 줘.',
      hurt(p)&&'아직 아파. 곁에 있어 줄래?',
      p.mood==='sleepless'&&'밤을 또 꼬박 새웠어. 얘기 좀 할까?',
      tense(p)&&'가슴이 자꾸 뛰어. 잠깐 손잡아 줄래?',
      tired(p)&&'걸음이 자꾸 처지네. 좀 기대도 될까?',
      '@지금은 혼자 있기 싫어.','나 잠깐만 네 옆에 앉아도 될까?',
      '마음이 무거워. 들어 줄 수 있어?']
    case 'ritual':return [
      lowFood(w)&&'다들 배불리 먹게 함께 빌어 볼까?',
      p.priority==='family'&&'우리 식구들 무사하라고 같이 빌자.',
      weather==='봄'&&w.era>0&&'싹이 잘 나길 빌자. 같이 갈래?',
      p.trait==='devout'&&'혼자 빌던 소원이 있어. 같이 빌어 줄래?',
      '@제사 지내러 같이 갈래?','우리 마을을 위해 잠깐 같이 빌자.',
      '하늘에 고맙다고 인사하러 갈까?']
    case 'grudge':return [
      p.trait==='brave'&&'먼저 말할게. 그날 내가 심했어.',
      p.trait==='kind'&&'그때 내 말에 마음 많이 상했지?',
      p.trait==='curious'&&'그날 넌 무슨 말을 하려던 거야?',
      p.partnerId===q.id&&'여보, 계속 이렇게 지낼 순 없잖아.',
      '그때 일, 우리 다시 얘기해 볼까?',
      '@우리 언제까지 눈 피하고 살 거야?',
      '싸운 뒤로 네 말이 계속 맴돌아.']
    case 'pass':case 'thanks':return recall(w,q,c)
    default:return ['@잠깐 얘기할까?','네 생각이 궁금해.']
  }
}

// Consent has a different meaning for an offer, a request, and an apology.
const yes={
  meal:['좋아. 반씩 나누자.','같이 먹어야 맛있지.','그래. 한 끼는 어떻게든 되겠지.'],
  shelter:['나도 손이 둘이나 있는걸.','어느 쪽을 잡으면 돼?','좋아. 집터로 가 보자.'],
  song:['네가 먼저 시작하면 내가 따라갈게.','박자는 내가 맞춰 볼게.','좋지. 대신 틀려도 웃지 마.'],
  craft:['가까이서 보자. 내가 뭘 보면 돼?','뭔데? 나도 궁금해졌어.','그래. 나도 같이 살펴볼게.'],
  care:['얼마든지. 말 안 해도 괜찮아.','내가 여기 있을게.','기대. 안 넘어지게 잡아 줄게.'],
  ritual:['그래. 나도 빌 게 있거든.','함께라면 하늘도 듣겠지.','내 몫의 기도도 보탤게.'],
  grudge:['나도 그날 네 말을 끝까지 못 들었어.','네가 먼저 와 줘서 고마워.','그래. 이번엔 내가 들을게.']
}
function answer(w,p,q,c){
  if(c.reply==='yes'){
    if(gift(c))return acceptGift(w,p,c)
    const help=c.topic==='care'||c.topic==='meal'
    return [
      help&&p.trait==='kind'&&'그럼. 혼자 애쓰는 걸 어떻게 봐.',
      c.topic==='shelter'&&p.trait==='diligent'&&'소매부터 걷자. 어디서 시작할까?',
      c.topic==='ritual'&&p.trait==='devout'&&'안 그래도 같이 빌 사람을 찾았어.',
      c.topic==='care'&&p.job==='healer'&&'여기 앉아 봐. 어디가 불편해?',
      c.topic==='song'&&p.trait==='brave'&&'좋아! 마을 끝까지 들리게 부르자.',
      c.topic==='craft'&&p.trait==='curious'&&'그게 나도 궁금했어. 같이 알아보자.',
      ...(yes[c.topic] instanceof Array?yes[c.topic]:['그래. 같이 하자.'])]
  }
  if(c.reply==='snap')return [
    gift(c)&&feeds(w,p)&&'내가 굶고 다닌다고 누가 그래?',
    tense(p)&&'나도 터지기 직전이야. 그만해!',
    p.hunger>70&&!gift(c)&&'빈속에 그런 얘기가 귀에 들어오겠어?',
    c.topic==='grudge'&&'이제 와서 그 얘길 왜 또 꺼내?',
    (c.topic==='pass'||c.topic==='thanks')&&'내가 그렇게 못 미더워?',
    tired(p)&&'눈도 못 뜨겠는데 또 무슨 일이야!',
    '내 사정은 묻지도 않네!','@그쯤 해. 나도 한계야.',
    '한 번쯤은 나도 좀 내버려 둬!']
  const later=c.reply==='later'
  return [
    gift(c)&&feeds(w,p)&&(later?'이따가 먹어도 돼?':'배고파도 네 몫까진 못 받아.'),
    gift(c)&&!feeds(w,p)&&(later?'나중에 조용히 얘기할까?':'오늘은 혼자 있고 싶어.'),
    c.topic==='grudge'&&(later?'아직은 힘들어. 시간을 좀 줘.':'아직 그날 얘긴 하고 싶지 않아.'),
    hurt(p)&&(later?'몸이 좀 나으면 그때 보자.':'지금은 내 몸도 가누기 힘들어.'),
    tired(p)&&(later?'눈 좀 붙이고 다시 얘기할까?':'너무 지쳐서 지금은 못 하겠어.'),
    p.hunger>=65&&!gift(c)&&c.topic!=='meal'&&(later?'한입만 먹고 나면 안 될까?':'밥부터 먹어야겠어. 미안해.'),
    c.topic==='meal'&&w.food<1&&(later?'나도 빈손이야. 좀 더 찾아볼까?':'지금은 나도 빈손이야.'),
    gift(c)&&(later?'그 마음, 나중에 받아도 돼?':'마음만 받을게. 고마워.'),
    later&&p.priority==='family'&&'집에 한 번만 들렀다 올게.',
    !later&&p.trait==='kind'&&'도와주고 싶은데 여력이 없어.',
    !later&&c.topic==='shelter'&&'나도 아직 집안일이 안 끝났어.',
    !later&&c.topic==='song'&&'오늘은 노래할 기분이 아니야.',
    !later&&c.topic==='craft'&&'오늘은 통 집중이 안 돼.',
    !later&&c.topic==='care'&&'지금은 내 마음도 뒤죽박죽이야.',
    !later&&c.topic==='ritual'&&'오늘은 혼자 빌고 싶어.',
    ...(later?['조금 있다가 다시 볼래?','지금 하던 일만 마치면 안 될까?','잠깐만 숨 돌리고 와도 돼?']:
      ['오늘은 어렵겠어.','미안해. 이번엔 빠질게.','내가 할 수 있는 일이 아닌 것 같아.'])]
}

// On turns three and four, the first speaker makes a concrete suggestion
// and the listener has the last word.
const together={
  meal:[['둘 몫으로 나누자.','배가 먼저 대답하네. 꼬르륵!','반씩이면 충분해.'],['작은 쪽은 내가 먹을게.','한입씩 천천히 먹자.','잘 먹고 나면 힘이 나겠지.']],
  shelter:[['내가 먼저 들어 볼게.','둘이 합을 맞춰 보자.','비뚤어지면 알려 줘.'],['하나, 둘에 맞춰 들자.','한쪽은 내가 맡을게.','이쪽은 내가 단단히 잡을게.']],
  song:[['그럼 시작한다. 하나, 둘…','내가 고개를 끄덕이면 들어와.','끝소리는 조금 길게 해 보자.'],['라라라… 어때, 잘 맞지?','좋아. 두 번째 소리는 내 차례야.','둘이 부르니 멀리까지 들리네!']],
  craft:[['각자 본 걸 하나씩 말해 보자.','같은 걸 봐도 다르게 보일지 몰라.','어제랑 뭐가 달라 보이는지 봐 줘.'],['아, 그런 데까지는 못 봤네!','잠깐, 저쪽에서도 한번 볼게.','어? 보던 쪽을 바꾸니 다르네.']],
  care:[['고마워. 이제야 숨이 좀 쉬어져.','조금만 이렇게 있어 줘.','네 목소리를 들으니 안심이 돼.'],['천천히 숨 쉬자. 나랑 같이.','서두르지 마. 여기 있을게.','이제 혼자 마음에 담아 두지 마.']],
  ritual:[['나는 마을의 평안을 빌고 싶어.','두 손 모으고 눈을 감자.','네 소원도 꼭 이루어지면 좋겠어.'],['우리 목소리가 닿기를.','다 같이 무사하게 해 주세요.','오늘도 무사히 보내게 해 주세요.']]
}
const endings={
  promise:[['그럼 나중에 다시 만날까?','지금은 기다릴게. 잊지는 마.','다음에 만나면 다시 얘기하자.'],['응. 내가 먼저 찾아갈게.','약속할게. 잊지 않아.','그때는 내가 먼저 말 걸게.']],
  refuse:[['알겠어. 더 조르지 않을게.','오늘은 여기까지 하자.','그런 줄 몰랐어. 붙잡지 않을게.'],['이해해 줘서 고마워.','그래. 너도 무리하지 마.','다음에 보면 웃으면서 인사하자.']],
  clash:[['내가 언제 억지로 시켰어?','말을 꼭 그렇게 해야 해?','네 사정만 중요한 거야?'],['지금은 더 말하고 싶지 않아.','서로 할 말만 하잖아!','됐어. 오늘은 그만 보자.']],
  peace:[['그날 내 말이 너무 날카로웠지. 미안해.','나도 네 입장을 먼저 물어볼걸.','우리 이제 그만 풀자.'],['응. 이제 눈 피하고 다니지 말자.','나도 미안했어. 이리 와.','손 내밀어 봐. 우리 화해하자.']],
  compromise:[['그럼 우리 둘 다 좀 쉬자.','우리 잠깐 앉았다 갈까?','이 얘긴 접고 같이 숨 좀 돌리자.'],['응. 잠깐이면 될 것 같아.','좋아. 옆자리 좀 내줘.','잠깐 쉬는 건 나도 찬성이야.']]
}
const promises={
  meal:['그럼 다음 끼니는 같이 먹자.','그래. 내 몫도 좀 남겨 둘게.'],
  shelter:['네 손이 필요한 곳은 남겨 둘게.','응. 이따 집터로 찾아갈게.'],
  song:['그때까지 가락을 잊으면 안 되겠네.','그럼 연습해 둘게. 나중에 꼭 부르자.'],
  craft:['그럼 다음에 같이 살펴보자.','눈에 띄는 게 있으면 꼭 알려 줄게.'],
  care:['조금 진정되면 다시 얘기할까?','다음에 만나면 꼭 얘기해 줘.'],
  ritual:['네가 빌고 싶은 것도 생각해 둬.','그래. 그땐 나도 같이 빌게.'],
  grudge:['마음 정리되면 그때 얘기하자.','다음에는 피하지 않고 들을게.'],
  thanks:['그럼 신세는 나중에 갚을게.','그래. 그땐 나도 기댈게.'],
  pass:['도움이 필요해지면 꼭 말해 줘.','응. 꼭 기억해 뒀다가 부탁할게.']
}
function conclude(w,p,q,c,last){
  const topic=c.topic,decision=c.outcome
  if(decision==='agree'&&gift(c)){
    const meal=feeds(w,last?p:q)
    if(!last)return meal?[
      topic==='thanks'?'이번 끼니는 내가 챙길게.':'나도 도움받았거든. 든든히 먹어.',
      '자, 여기. 천천히 씹어 먹어.',
      '이건 네 몫이야. 남김없이 먹어.',
      '얼른 먹어. 난 이만큼이면 충분해.'
    ]:[
      topic==='thanks'?'그때 네가 그랬듯 나도 옆에 있을게.':'그때 나도 누가 곁에 있어 좋았어.',
      '서두르지 마. 난 어디 안 가.',
      '말하지 않아도 돼. 여기 있을게.',
      '마음이 좀 놓일 때까지 같이 있자.'
    ]
    const source=clean(c.sourceName)
    return [
      topic==='pass'&&source&&!w.dead?.some(r=>r.id===c.sourceId)&&object(source)+' 만나면 고맙다고 전할게.',
      meal?'이제야 속이 든든해. 고마워.':'이제야 어깨에 힘이 좀 풀리네.',
      meal?'이 한입이 이렇게 맛있을 줄이야.':'한결 가벼워졌어. 고마워.',
      topic==='pass'?'나도 누군가에게 이 마음 전할게.':'앞으론 서로 어려울 때 돕자.'
    ]
  }
  if(decision==='agree'&&topic==='meal'&&w.food<1)
    return last?['좋아. 내가 이쪽을 살필게.','눈에 띄는 게 있으면 서로 부르자.']:['흩어져서 먹을 걸 찾아보자.','내가 먼저 둘러볼게.']
  const choices=decision==='agree'?together[topic]:endings[decision]
  const options=Array.isArray(choices)?choices[Number(last)]:endings[topic==='grudge'?'peace':'refuse'][Number(last)]
  if(decision==='agree'&&topic==='craft'){
    const detail=study(w,c)
    if(detail)return last?[detail[3],detail[4],...options]:[detail[2],...options]
  }
  const promise=decision==='promise'&&Object.hasOwn(promises,topic)&&promises[topic][Number(last)]
  if(!last)return [
    promise,
    decision==='promise'&&c.reply==='later'&&'그래. 조금 더 기다릴게.',
    decision==='clash'&&p.trait==='brave'&&'나도 할 말은 해야겠어!',
    decision==='compromise'&&w.rainUntil>w.time&&'비 좀 피하면서 쉬었다 갈까?',
    decision==='compromise'&&season(w)==='여름'&&'그늘에서 같이 쉬었다 갈까?',
    decision==='refuse'&&c.reply==='snap'&&'알았어. 네가 힘든 걸 몰랐네.',
    decision==='refuse'&&topic==='grudge'&&'그래. 마음이 아직 안 풀릴 수도 있지.',
    decision==='refuse'&&topic==='song'&&'혼자서 조용히 흥얼거려 볼게.',
    decision==='clash'&&topic==='grudge'&&'그때도 지금도 넌 내 말을 안 듣네.',
    decision==='peace'&&p.trait==='kind'&&'그날 네 표정이 자꾸 생각났어. 미안해.',
    ...options]
  return [
    decision==='promise'&&p.trait==='diligent'&&'약속은 꼭 지킬게.',
    promise,
    decision==='agree'&&topic==='song'&&season(w)==='여름'&&'어라, 듣느라 매미까지 조용해졌어!',
    decision==='agree'&&topic==='meal'&&p.trait==='kind'&&'넌 좀 더 먹어. 난 이만큼이면 돼.',
    decision==='compromise'&&tired(p)&&'발이 먼저 멈췄네. 잠깐 쉬자.',
    decision==='peace'&&p.partnerId===q.id&&'여보, 오늘은 같이 집에 가자.',
    ...options]
}

// History is newest first. A different name doesn't make a line new.
function lastUsed(recent,plain,source){
  let tail=''
  if(source&&plain.startsWith(source)){
    if(plain.startsWith(subject(source)+' ')||plain.startsWith(object(source)+' '))tail=plain.slice(source.length+1)
    else tail=plain.slice(source.length)
  }
  return recent.findIndex(old=>typeof old==='string'&&(
    old===plain||old.endsWith(', '+plain)||(tail&&old.endsWith(tail))))
}

export function say(w,p,q,beat,ctx){
  const options=(beat===0?propose(w,p,q,ctx):beat===1?answer(w,p,q,ctx):
    conclude(w,p,q,ctx,beat===3)).filter(Boolean)
  const variant=Number.isFinite(ctx.variation)?Math.abs(Math.trunc(ctx.variation)):0
  // The four turns should not always land on the same row.
  const index=variant+Math.floor(variant/(beat+2))
  const n=options.length
  const contextual=n>3
  const start=contextual?index%(n-3):index%n
  const recent=Array.isArray(ctx.recent)?ctx.recent:[]
  const address=call(p,q)
  const source=ctx.topic==='pass'?clean(ctx.sourceName):''
  let best,oldest=-1
  for(let i=0;i<n;i++){
    const text=options[(start+i)%n]
    const direct=text[0]==='@'
    const plain=direct?text.slice(1):text
    const withName=address+plain
    const line=direct&&withName.length<=26?withName:plain
    if(line.length>26)continue
    const used=lastUsed(recent,plain,source)
    if(used<0)return line
    if(used>oldest){oldest=used;best=line}
  }
  return best||'잠깐, 다시 얘기해 볼까?'
}
