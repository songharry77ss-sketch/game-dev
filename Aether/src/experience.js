import {clamp,topics,canBuild,activePlan} from './choices.js'

function mind(p){
  return p.experience??={memories:[],plan:null,thread:null,recent:[]}
}
const tasks={build:'우리 집 짓기',assist:'이웃의 집짓기 돕기',rest:'쉬며 마음 추스르기',care:'몸과 마음 돌보기',sing:'노래 부르기',ritual:'제의 올리기',pray:'제의에 함께하기',farm:'먹을거리 마련하기',study:'발견한 것 살펴보기'}
function plan(w,p,q,s,task,reason){
  mind(p).plan={task,label:tasks[task],reason,target:q.id,started:null,expires:w.time+90,root:s.root,depth:s.depth,topic:s.topic}
}
function recall(w,p,q,s,feeling,thought){
  const m=mind(p)
  m.memories.unshift({id:q.id,at:w.time,topic:s.topic||'ember',title:s.title,feeling,thought,
    ...(s.generated?.[p.id===s.a?1:0]?{heard:s.lines[p.id===s.a?1:0]}:{}),root:s.root??w.time,depth:s.depth??0})
  m.memories.length=Math.min(8,m.memories.length)
  m.recent=s.lines.filter((_,i)=>i%2===(s.a===p.id?0:1)).concat(m.recent).slice(0,10)
}
// A passer-by may hear a real last line. No spreading private thoughts,
// rumours across the map or incidents while the island is closed.
export function overhear(w,walkers,s,a,b,remember,log){
  if(!walkers||!s.generated?.some(Boolean)||s.depth>=3)return
  const tension=['clash','refuse'].includes(s.outcome)
  const gift=s.outcome==='agree'&&['pass','thanks','meal','care'].includes(s.topic)
  const helper=gift&&['meal','care'].includes(s.topic)?b:a
  const focus=tension?a:gift?helper:b
  const other=focus===a?b:a
  let chosen,score=-Infinity
  for(const actor of walkers.values()){
    const p=actor.p
    if(!p||p===a||p===b||p.age<18||p.ordered||p.stunnedUntil>w.time||p.admittedUntil>w.time||
      p.talkId||p.lesson||p.visitId||p.companionId||p.treatId||actor.careSeat||!w.people.includes(p)||
      !['work','social'].includes(p.activity)||activePlan(p)||p.experience?.memories?.some(m=>m.seen&&w.time-m.at<85))continue
    const distance=Math.hypot(actor.x-s.x,(actor.y-s.y)*1.35)
    if(!(distance<=122))continue
    const interest=(p.trait==='kind'&&tension||p.trait==='curious'?40:0)+(p.partnerId===focus.id?60:0)
    if(interest-distance>score){score=interest-distance;chosen=p}
  }
  if(!chosen)return
  const p=chosen
  const name=focus.name
  const title=tension?'길에서 들은 말':gift?'나눔을 본 날':s.outcome==='peace'?'화해를 본 날':'지나가다 들은 약속'
  const thought=tension?name+' 표정이 안 좋았어. 무슨 일이었지?':
    gift?name+'처럼 나도 누군가를 도울 수 있을까?':
    s.outcome==='peace'?'먼저 말을 걸면 다시 가까워질 수 있구나.':
    name+' 곁을 지나다 둘이 나눈 얘기를 들었어.'
  const m=mind(p)
  const note={id:focus.id,seen:other.id,topic:s.topic,at:w.time,title,thought,feeling:gift?1:0,
    root:s.root,depth:s.depth+1,heard:s.lines[focus===a?2:3]}
  m.memories=[note,...m.memories].slice(0,8)
  remember(w,p,title+' · '+thought)
  log(w,'talk',p.name+' · '+thought,p.id)
  return p
}
export function fireside(w,a,b,s){
  recall(w,a,b,s,1,'다음에도 옆자리를 비워 둬야지.')
  recall(w,b,a,s,1,'함께 앉으니 밤이 짧았어.')
}
// A real meal or a moment of comfort in the ordinary daily routine
// can start an unexpected later visit. A failed meal cannot do so.
export function kindness(w,a,b,topic){
  if(!w.road||!a.links?.[0]?.kept)return
  const t=({loss:'care',ease:'care',meal:'meal'})[topic]
  if(!t)return
  const meal=t==='meal'
  const s={topic:t,title:meal?'나눠 먹은 한 끼':topic==='loss'?'떠나보낸 날':'속을 털어놓은 날',
    a:a.id,root:Math.max(0,w.time-9),depth:0,lines:[]}
  recall(w,a,b,s,meal?2:3,meal?'내가 끼니를 놓친 걸 알아줬어.':'내 속을 터놓고 말할 수 있었어.')
  recall(w,b,a,s,1,meal?'다음엔 끼니를 잘 챙기나 봐야지.':'나한테 먼저 얘기해 줘서 고마웠어.')
  if(!(mind(a).thread?.until>w.time))grateful(w,a,b,s)
}
function thread(w,p,q,s,kind,delay){
  const m=mind(p)
  if(s.depth>=3||m.thread?.until>w.time&&['promise','grudge'].includes(m.thread.kind)&&!['promise','grudge'].includes(kind))return
  m.thread={kind,target:q.id,source:q.id,topic:s.topic,root:s.root,depth:s.depth+1,at:w.time,after:w.time+delay,until:w.time+300}
}
function grateful(w,p,q,s){
  const pass=p.trait==='kind'||p.trait==='devout'||s.topic==='thanks'||s.topic==='pass'
  thread(w,p,q,s,pass?'pass':'thanks',23)
}
const settle=(p,amount)=>{p.stress=clamp(p.stress-amount);p.happiness=clamp(p.happiness+amount/2)}
export function consequence(w,s,a,b){
  const both=(one,two,da,db)=>{recall(w,a,b,s,da,one);recall(w,b,a,s,db,two)}
  const choose=(p,q,task,reason)=>plan(w,p,q,s,task,reason)
  const {topic:t,outcome:o}=s
  // Spend only the intention that brought this speaker here.
  if(s.depth&&mind(a).thread?.root===s.root)mind(a).thread=null
  if(o==='clash'){
    for(const [p,q] of [[a,b],[b,a]]){
      p.happiness=clamp(p.happiness-4);p.stress=clamp(p.stress+5)
      thread(w,p,q,s,'grudge',36)
    }
    both('그런 말까지 들어야 했나.','말이 너무 거칠게 나갔어.',-4,-2)
    choose(a,b,a.trait==='brave'?'farm':'rest','지금은 얼굴을 마주치고 싶지 않아.')
    return '말이 엇갈려 돌아섰습니다. 행복 −4'
  }
  if(o==='peace'){
    for(const [p,q] of [[a,b],[b,a]]){
      if(mind(p).thread?.target===q.id)mind(p).thread=null
      p.happiness=clamp(p.happiness+8);p.stress=clamp(p.stress-10)
    }
    both('먼저 말을 걸길 잘했어.','내 얘기도 들어 줬어.',5,4)
    if(b.trait==='kind')grateful(w,b,a,s)
    return '묵은 다툼을 풀었습니다. 행복 +8'
  }
  if(o==='promise'){
    thread(w,a,b,s,t==='grudge'?'grudge':'promise',22)
    both('때가 좋을 때 다시 물어보자.','다음엔 시간을 내 봐야지.',0,1)
    choose(b,a,b.hunger>60?'farm':'rest',b.hunger>60?'먹을 것부터 구해야겠어.':'기운을 차려야 약속을 지킬 텐데.')
    return '지금은 어렵다며 다음을 기약했습니다.'
  }
  if(o==='refuse'){
    both('한동안 다른 사람에게 부탁해야겠어.','나한테도 내 사정이 있잖아.',-2,0)
    choose(a,b,t==='meal'?'farm':t==='shelter'&&canBuild(w,a)?'build':t==='craft'?'study':'rest','아쉽지만 일단 혼자 해 보자.')
    return a.name+' 혼자 결정했습니다. '+activePlan(a).label
  }
  if(o==='compromise'){
    both('무리시키지 않길 잘했어.','재촉하지 않아서 고마워.',1,2)
    for(const [p,q] of [[a,b],[b,a]])choose(p,q,'rest','지금은 서로 쉴 시간이 필요해.')
    return '하던 일을 내려놓고 잠시 쉬기로 했습니다.'
  }
  if(t==='thanks'||t==='pass'){
    const meal=b.hunger>42&&w.food>=1
    if(meal){w.food--;b.hunger=clamp(b.hunger-20)}
    settle(b,12);settle(a,4)
    both(t==='pass'?'나도 받은 마음을 전했어.':'이제야 그때의 은혜를 갚았네.',meal?'배고픈 걸 어떻게 알았지?':'내 걱정을 함께 짊어져 줬어.',2,4)
    grateful(w,b,a,s)
    choose(a,b,meal?'farm':'sing',meal?'나눈 만큼 다시 구해 와야지.':'다른 이들 마음도 풀어 줄까?')
    if(b.energy<42)choose(b,a,'rest','한숨 돌리니 피곤이 몰려오네.')
    return b.name+(meal?'에게 한 끼를 건넸습니다. 허기 −20':'의 걱정을 덜어 줬습니다. 긴장 −12')
  }
  if(t==='meal'){
    w.food--;a.hunger=clamp(a.hunger-22);b.hunger=clamp(b.hunger-6)
    both('배가 고플 때 한 끼를 나눠 줬어.','내 몫을 조금 덜어 주길 잘했어.',4,2)
    choose(a,b,'farm','다음 한 끼는 내가 구해 올게.')
    grateful(w,a,b,s)
    return '한 끼를 나눴습니다. 식량 −1'
  }
  if(t==='care'){
    settle(a,14);settle(b,4)
    both('말없이 곁을 지켜 줬어.','기다려 주니 조금씩 표정이 풀렸어.',4,2)
    choose(a,b,a.health<62||a.mood!=='steady'?'care':'rest','마음을 털어놓으니 좀 쉬고 싶어졌어.')
    grateful(w,a,b,s)
    return '속마음을 털어놨습니다. 긴장 −14'
  }
  if(t==='shelter'){
    both('집터에 와 주기로 했어.','혼자 들기 어려워 보이더라.',1,1)
    choose(a,b,'build','함께라면 오늘은 지붕을 올릴 수 있겠어.')
    choose(b,a,'assist','먼저 가서 무거운 쪽을 잡아 주자.')
    return '둘이 한 집터에서 일하기로 했습니다.'
  }
  if(t==='craft'){
    both('내 생각에 귀를 기울여 줬어.','덕분에 궁금한 게 생겼어.',1,2)
    choose(a,b,'study',s.subject+'… 아까 한 얘기를 시험해 보자.')
    choose(b,a,'study','나라면 어떻게 했을까? 직접 해 봐야지.')
    return '각자 시험해 보고 발견을 나누기로 했습니다.'
  }
  if(t==='ritual'){
    both('내 소원을 함께 빌어 준대.','나도 마음을 보태기로 했어.',2,1)
    choose(a,b,'ritual','내가 제물을 챙겨 가야지.')
    choose(b,a,'pray','같은 곳에서 같은 소원을 빌어 보자.')
    return '하나의 제물을 함께 바치기로 했습니다.'
  }
  both('둘이 화음을 맞춰 보기로 했어.','내 목소리를 듣고 싶대.',2,2)
  choose(a,b,'sing','내가 먼저 첫 소절을 불러 볼까?')
  choose(b,a,'sing','낮은 가락은 내가 맡을게.')
  return '함께 노래하러 갑니다.'
}

export function pursue(w,begin,farmTask){
  for(const p of w.people){
    const goal=activePlan(p)
    if(!goal)continue
    const q=w.people.find(q=>q.id===goal.target)
    const team=goal.task==='assist'||goal.task==='pray'
    if(p.ordered||p.admittedUntil>w.time||p.stunnedUntil>w.time||w.time>=goal.expires||
      team&&(!q||activePlan(q)?.root!==goal.root||q.stunnedUntil>w.time||q.ordered)){
      if(goal.started!=null&&team&&p.activity==='work'&&!p.ordered)begin(w,p,'work')
      p.experience.plan=null
      continue
    }
    if(goal.started!=null||w.road?.active?.a===p.id||w.road?.active?.b===p.id)continue
    if(p.talkId||p.companionId||p.visitId||p.treatId||p.lesson)continue
    if(goal.task==='build'&&!canBuild(w,p)||goal.task==='ritual'&&w.food<6){
      p.experience.plan=null
      continue
    }
    const action=goal.task==='farm'?farmTask(w,w.homes[p.homeId-1]):team||goal.task==='study'?'work':goal.task
    begin(w,p,action)
    goal.started=w.time
    goal.expires=w.time+240
    if(team)p.activityUntil=w.time+180
    if(goal.task==='study')p.activityUntil=w.time+12
  }
}

export function cooperate(w,walkers,arrived,log,remember){
  if(!walkers)return
  for(const p of w.people){
    const plan=activePlan(p)
    if(plan?.task!=='assist'||plan.started==null)continue
    const a=walkers.get(plan.target),b=walkers.get(p.id),q=a?.p
    if(!q||q.activity!=='build'||!arrived(a,'build')||!arrived(b,'work')||
      a.trip.start!==q.activityStart||b.trip.start!==p.activityStart||Math.hypot(a.x-b.x,a.y-b.y)>145)continue
    plan.labour=(plan.labour||0)+1
    if(plan.labour%3!==0||q.activityUntil<=w.time+1)continue
    q.activityUntil--
    if(plan.labour!==3)continue
    const note=p.name+' 덕분에 '+q.name+'의 집짓기가 빨라졌습니다.'
    remember(w,q,note);remember(w,p,note);log(w,'talk',note,q.id)
    const s={...plan,a:q.id,lines:[],title:'함께 올린 기둥'}
    recall(w,q,p,s,3,'무거운 쪽을 말없이 받아 줬어.')
    grateful(w,q,p,s)
  }
}
export function completePlan(w,p,log,remember){
  const goal=activePlan(p)
  if(!goal||goal.started==null)return
  if(goal.task==='study'&&p.activity==='work'&&p.stunnedUntil<=w.time){
    const n=p.trait==='curious'||p.job==='scholar'?3:2
    w.knowledge+=n;w.totalKnowledge+=n
    const note='이웃과 나눈 생각을 시험했습니다. 지식 +'+n
    remember(w,p,note);log(w,'talk',p.name+' · '+note,p.id)
    const friend=w.people.find(q=>q.id===goal.target)
    if(friend&&p.trait==='curious')grateful(w,p,friend,goal)
  }
  p.experience.plan=null
}

export function validExperience(w,p){
  const m=p.experience
  if(m===undefined)return true
  const num=n=>Number.isSafeInteger(n)&&n>=0
  const stamp=n=>num(n)&&n<=w.time
  const other=id=>num(id)&&id>0&&id!==p.id&&id<w.nextId
  const str=s=>typeof s==='string'&&s.length<=90
  const trace=e=>e&&num(e.depth)&&e.depth<=3&&stamp(e.root)
  if(!m||!Array.isArray(m.memories)||m.memories.length>8||!m.memories.every(e=>trace(e)&&other(e.id)&&stamp(e.at)&&
    (topics.includes(e.topic)||e.topic==='ember')&&str(e.title)&&str(e.thought)&&(e.seen===undefined||other(e.seen)&&e.seen!==e.id)&&(e.heard===undefined||str(e.heard)&&e.heard.length<=26)&&Number.isInteger(e.feeling)&&Math.abs(e.feeling)<=5)||
    !Array.isArray(m.recent)||m.recent.length>10||!m.recent.every(str))return false
  const t=m.thread,g=m.plan
  if(t!==null&&(!trace(t)||!stamp(t.at)||!other(t.target)||!other(t.source)||!topics.includes(t.topic)||
    !['promise','grudge','pass','thanks'].includes(t.kind)||!num(t.after)||!num(t.until)||t.until<t.after))return false
  return g===null||!!(trace(g)&&other(g.target)&&Object.hasOwn(tasks,g.task)&&topics.includes(g.topic)&&str(g.label)&&str(g.reason)&&
    (g.started===null||stamp(g.started))&&num(g.expires)&&(g.labour===undefined||num(g.labour)))
}
