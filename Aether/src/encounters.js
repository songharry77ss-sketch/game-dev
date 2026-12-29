import {mindView,prayerReply} from './sim.js'
import {keepingPromise,visitArrival,buildingBeat,buildingThought,harvestRemembrance,parentTitle,parentMoment,missingTimber,finishedWithHelp} from './minds.js'
import {nurseryDialogue,lessonDialogue} from './childhood.js'
import {verse} from './soul.js'
import {roadsideLine} from './roadLife.js'

const paired=(a,people)=>{
  const p=a.p
  if(a.road)return people.find(b=>b.id===(a.id===a.road.a?a.road.b:a.road.a))
  if(a.bedside)return a===a.bedside.patient?a.bedside.healer:a.bedside.patient
  if(a.lessonSeat||a.pupil){
    const other=people.find(q=>q.id===(a.lessonSeat?.other||a.pupil))
    return other&&a.action!=='walk'&&other.action!=='walk'?other:null
  }
  if(a.careSeat){
    const other=people.find(q=>q.id===a.careSeat.other)
    return other&&(a.action==='tendBaby'||other.action==='tendBaby')?other:null
  }
  if(p.activity==='hospital')return people.find(b=>b.p.visitId===p.id)
  const partner=p.visitId||p.talkId||p.companionId
  return partner?people.find(b=>b.id===partner):null
}
const encounters=[
  ['잠깐 같이 걸을래?','좋아. 오늘은 천천히 가자.','네 얘기를 더 듣고 싶어.'],
  ['널 만나면 시간이 참 빨리 가.','나는 종일 이때를 기다렸어.','내일도 여기서 보자.'],
  ['네 손이 차네. 잠깐 줘 봐.','금세 따뜻해졌어.','이대로 조금만 더 있자.'],
  ['오늘 많이 힘들었지?','같이 있으니까 좀 낫다.','집에 가서 푹 쉬자.']
]
const talkTurn=(w,p)=>Math.floor((w.time-p.activityStart-5)/3)
function sharedLine(w,a,b){
  const p=a.p,q=b?.p
  if(!q||!b||Math.hypot(a.x-b.x,a.y-b.y)>67)return null
  if(a.road)return roadsideLine(w,a,b)
  if(a.careSeat&&b.careSeat)return nurseryDialogue(w,a,b)
  if(a.lessonSeat||b.lessonSeat)return lessonDialogue(w,a,b)
  if(p.activity==='talk'&&a.action==='talk'&&b.action==='talk'){
    // Only the turn changes within a conversation. Avoid reevaluating
    // the full decision and friendship history on every animation frame.
    const turn=talkTurn(w,p)
    const stamp=w.talk?.topic+'/'+p.talkId+'/'+p.activityStart+'/'+turn
    if(a.turn!==stamp){a.line=mindView(w,p).line;a.turn=stamp}
    return {line:a.line,listen:!a.line}
  }
  if(a.action==='court'&&b.action==='court'){
    const slot=Math.floor((w.time-p.activityStart-(p.ordered?3:5))/2.65)
    if(slot<0||slot>2)return null
    const index=(Math.min(p.id,q.id)+Math.floor(p.activityStart))%2+(p.partnerId===q.id?2:0)
    const lead=p.id<q.id
    return lead===(slot!==1)?{line:encounters[index][slot]}:{listen:true}
  }
  if((a.action==='visit'&&b.action==='hospital')||(b.action==='visit'&&a.action==='hospital')){
    const visitor=a.action==='visit',t=visitor?p:q
    const patient=visitor?q:p
    const slot=Math.floor((w.time-visitArrival(t))/3)
    if(slot<0||slot>3)return null
    if(patient.age<3){
      if(visitor)return slot%2===0?{line:slot===0?'괜찮아, 여기 있어.':'조금만 더 자고 일어나자.'}:{listen:true}
      return patient.age===2&&slot===1?{line:'옆에 있어 줘.'}:{listen:true}
    }
    const parent=visitor&&parentTitle(t,patient)
    // Health changes every second. A turn must keep the same words for
    // both speakers, even if the player resumes halfway through it.
    if(parent&&slot===0)return {line:parent+', 많이 아프세요?'}
    if(parent&&slot===2)return {line:'제가 여기 있을게요. 편히 쉬세요.'}
    const lines=keepingPromise(t)?
      ['이번엔 내가 왔어.','그때 한 말, 기억하고 있었어?','네가 내 손을 잡아 줬잖아.','그럼 오늘은 내 손 좀 잡아 줘.']:
      ['왔어. 많이 아파?','잠깐만 옆에 있어 줄래?','천천히 쉬어. 기다릴게.','우리 같이 돌아가자.']
    return visitor===(slot%2===0)?{line:lines[slot]}:{listen:true}
  }
  return null
}
// The owner is already worrying on the way to the square. The neighbour
// hears about the leak on the first turn, before offering a practical fix.
function repairExpression(p,w){
  const talk=w.talk
  if(talk?.topic!=='repair'||p.energy<32||p.happiness<35||p.blessedUntil>w.time)return
  const owner=p.id===talk.a&&p.talkId===talk.b
  if(!owner&&(p.id!==talk.b||p.talkId!==talk.a))return
  if(!(p.activityStart<=w.time&&w.time<p.activityUntil))return
  const turn=talkTurn(w,p)
  if(turn<0)return owner?'worried':'neutral'
  if(turn===0)return 'worried'
  return turn===1?'neutral':'happy'
}
export function expression(p,w,line='',listening=false){
  if(p.admittedUntil>w.time||p.health<28)return p.health>68?'tired':'hurt'
  if(p.stunnedUntil>w.time)return 'surprised'
  if(p.age===0)return p.energy<35||p.activity==='rest'?'tired':listening?'happy':'neutral'
  const mourn=p.griefUntil>w.time
  if(mourn||p.mood==='low')return 'sad'
  if(p.energy<18||p.mood==='sleepless')return 'tired'
  if(p.mood==='trauma'||p.mood==='anxious'||p.stress>67)return 'worried'
  if(p.happiness<20&&p.stress>42)return 'angry'
  if(!line&&missingTimber(w,p))return 'worried'
  if(harvestRemembrance(w,p)?.close||/허전|그리워|그 사람 얘기|떠나갔|네가 심은 게 다 익었어/.test(line))return 'sad'
  if(/힘들|부족|모자라|무서|걱정|아프|괜찮|두렵|어떡|춥|바람이 세|아파|별로 없|말랐어|끼니를 놓|고여|가라앉지|지친|어지러워/.test(line))return 'worried'
  if(p.activity==='talk'){
    const face=repairExpression(p,w)
    if(face)return face
  }
  if(/고마|좋아|웃|보고 싶|기뻐|만나|재밌|맛있|함께|같이|따뜻/.test(line))return 'happy'
  if(/정말|어머|설마|깜짝|아하/.test(line))return 'surprised'
  if(p.activity==='visit')return 'worried'
  if(!line&&(parentMoment(w,p)||finishedWithHelp(w,p)))return 'happy'
  if(p.activity==='sing'||p.activity==='court'||p.blessedUntil>w.time)return 'happy'
  if(listening&&p.activity==='talk'&&w.time-p.activityStart<8&&['loss','ease','rest','meal','home'].includes(w.talk?.topic))return w.talk.topic==='loss'?'sad':'worried'
  if(listening&&p.happiness>50&&Math.sin((w.time+p.id)*2)>.23)return 'happy'
  if(p.activity==='rest'||p.energy<32)return 'tired'
  if(p.happiness<35)return 'sad'
  return p.happiness>74&&Math.sin(w.time*.83+p.id*1.74)>.34?'happy':'neutral'
}
export const feelings={neutral:'차분함',happy:'기쁨',sad:'슬픔',worried:'걱정',tired:'피곤함',hurt:'아픔',surprised:'놀람',angry:'분노'}
// The visitor remains seated while the healer takes the other side.
// Assign turns once for everyone so a switch of camera or a reload
// preserves the speaker and never plays two conversations over each other.
function bedsideTurns(list,w){
  for(const a of list)a.bedside=null
  for(const healer of list){
    if(healer.action!=='treat'||!healer.p.treatId)continue
    const patient=list.find(a=>a.id===healer.p.treatId&&a.action==='hospital')
    if(!patient||Math.hypot(patient.x-healer.x,patient.y-healer.y)>42)continue
    const visitor=list.find(a=>a.action==='visit'&&a.p.visitId===patient.id&&Math.hypot(a.x-patient.x,a.y-patient.y)<45)
    const beat=Math.floor((w.time-Math.ceil(healer.p.activityStart+4))/2)
    const turns=patient.p.age<3?
      [[healer,'이불을 잘 여며 줄게.'],[visitor||healer,'이제 좀 편안해 보이네.'],[healer,'푹 쉬렴.']]:
      [[healer,'상처 좀 볼게. 물도 가져왔어.'],[patient,'이제 좀 살 것 같아. 고마워.'],
        visitor?[visitor,'이제야 마음이 놓이네.']:[healer,'천천히 쉬어. 또 보러 올게.']]
    const [speaker,line]=turns[beat]??[]
    const group={patient,healer,visitor,speaker,line}
    healer.bedside=patient.bedside=group
    if(visitor)visitor.bedside=group
  }
}
export function perform(list,w,lotId,focus){
  bedsideTurns(list,w)
  const incident=w.road?.active
  for(const a of list){
    a.road=incident&&a.trip?.code==='road'&&a.trip.encounter===incident.since?incident:null
    const partner=a.lessonSeat?.other||a.pupil
    if(!partner||a.action==='walk'||partner!==a.tutorPair)a.atLesson=null
    if(partner&&a.action!=='walk')a.atLesson??=w.time
    a.tutorPair=partner
  }
  for(const a of list){
    const p=a.p
    const other=paired(a,list)
    const line=a.bedside?(a.bedside.speaker===a?{line:a.bedside.line}:{listen:true}):sharedLine(w,a,other)
    a.with=other?.id||0
    if(other&&line&&(a.lessonSeat||a.pupil)){
      const spear=a.pupil&&p.job==='farmer'&&w.era===0
      a.dir={x:(other.x-a.x)*(spear?.15:1),y:a.pupil?33:19}
    }
    const reply=a.reply=prayerReply(w,p)
    const building=a.action==='build'&&p.activity==='build'&&((lotId&&lotId===p.homeId)||a.id===focus)
    const passed=w.time-p.activityStart,left=p.activityUntil-w.time
    const firstBeat=building&&buildingBeat(p)
    // A long walk (including one after loading) must not use up the
    // builder's first sentence. Reserve the final five seconds for family.
    if(a.action!=='build'||p.activity!=='build')a.atBuild=null
    else if(a.atBuild==null||a.atBuild<p.activityStart)a.atBuild=w.time
    const voice=building&&((passed>=firstBeat&&left>5&&
      (passed<firstBeat+3.5||w.time-a.atBuild<3)&&!(p.griefUntil>w.time))||(left<=5&&left>.8))
    const onFarm=a.action!=='walk'&&a.action!=='scared'&&!other&&['sow','harvest','tend'].includes(p.activity)&&
      (p.homeId===lotId||a.id===focus)&&left>1&&left<=4
    // A rename, injury or death can change a field line even while paused.
    a.quote=reply?.line||line?.line||(voice?buildingThought(w,p):onFarm?mindView(w,p).thought:'')
    const listening=!reply&&!!line?.listen, singing=a.action==='sing'
    a.face={expression:reply?(reply.kind==='grant'?'happy':'sad'):expression(p,w,a.quote,listening),speaking:!!a.quote||singing,listening,time:w.time}
    if(p.activity==='hospital')a.face.hasVisitor=!!(a.bedside?.visitor||other?.p.visitId===p.id&&other.action==='visit')
    if(reply?.kind==='grant')a.face.lookUp=Math.min(1,(reply.until-w.time)/1.1)
    if(a.admiring){
      a.face.atRoof=true
      if(!reply)a.face.lookUp=Math.max(0,Math.min(.85,passed*1.4,(3-passed)*1.1))
    }
    if(!reply&&a.action==='walk'&&a.face.expression==='happy'){
      const moment=parentMoment(w,p)
      if(moment||finishedWithHelp(w,p)){
        const t=w.time-(moment?.at??p.activityStart)
        const f=Math.max(0,Math.min(1,t/.5,((moment?6:3.8)-t)/.6))
        if(f>0)a.face.lookBack=f*f*(3-2*f)
      }
    }
    if(a.lessonSeat||a.pupil)a.face.lesson=a.lessonSeat?'student':'mentor'
    if(a.lessonSeat)a.face.mentorJob=other?.p?.job
    if(!reply&&a.bedside&&p.health>60&&p.mood==='steady'&&!(p.griefUntil>w.time)){
      if(a.bedside.speaker===a.bedside.healer)a.face.expression=a===a.bedside.patient?'tired':'neutral'
      else if(a.bedside.speaker&&p.age>=3)a.face.expression='happy'
    }
    if(a.road&&!reply&&a.road.at!=null&&p.mood==='steady'&&p.health>50){
      const beat=Math.floor((w.time-a.road.at)/3)
      if(a.road.effect==='argue')a.face.expression=beat>0?'angry':'surprised'
      else if(a.road.effect==='reconcile')a.face.expression=beat<2?'worried':'happy'
      else if(a.road.id==='ember'||a.road.id==='bead')a.face.expression=beat===0?'surprised':beat<3?'worried':'happy'
      else if(a.road.outcome==='refuse')a.face.expression=p.id===a.road.a?'sad':'worried'
      else if(a.road.outcome==='promise'||a.road.reply==='later'&&beat===1)a.face.expression='worried'
      else if(a.road.topic==='care'&&beat<3)a.face.expression=p.id===a.road.a?'sad':'worried'
      else if(beat>=3)a.face.expression='happy'
    }
    if(a.action==='tendBaby'&&a.face.expression==='neutral')a.face.expression='happy'
    if(singing)a.lyric=verse(w,p)
    else a.lyric=''
  }
}
// The listener takes cues from their neighbour, even when the camera is distant.
export function drawWords(c,view,list){
  if(view.cinema||view.preview||view.observing||view.active||view.held)return
  const {scale:s,w,h}=view
  const maxWords=s<2.2?1:2
  const candidates=list.filter(a=>a.quote).sort((a,b)=>
    (b.p.homeId===view.lot?.id)-(a.p.homeId===view.lot?.id)||
    (b.id===view.focus||b.with===view.focus)-(a.id===view.focus||a.with===view.focus)||
    (!!b.road)-(!!a.road)||(b.p.activity==='talk')-(a.p.activity==='talk'))
  const boxes=[]
  for(const a of candidates){
    const x=(a.x-view.x)*s+w/2
    const stature=a.p.age<16?.54+.024*a.p.age:1
    const low=['visit','build','sow','tend','harvest','bundle'].includes(a.action)
    const y=(a.y-view.y-view.personHeight(a.y)*stature*(a.action==='hospital'?.5:low?.82:1))*s+h/2
    if(x<12||x>w-12||y>h-50||y<45)continue
    const size=w<610?12:s>3?16:14
    const cap=Math.min(w*.68,352),pad=13
    c.save()
    c.font='600 '+size+'px "Pretendard","Apple SD Gothic Neo","Malgun Gothic",sans-serif'
    c.textBaseline='middle';c.textAlign='center'
    let lines=[],line=''
    for(const word of a.quote){
      if(c.measureText(line+word).width>cap-2*pad){lines.push(line.trim());line=''}
      line+=word
    }
    lines.push(line.trim())
    const width=Math.ceil(Math.max(...lines.map(l=>c.measureText(l).width)))+pad*2
    const height=lines.length*(size+5)+13
    // Keep lines clear of the time controls and the vertical toolbar.
    const compact=h<=500||w<=890&&w>h
    const rail=compact?54:w<=600?68:92
    const left=Math.max(8,Math.min(w-width-rail,x-width/2))
    const bottom=y-(view.names||view.focus===a.id?31:15)
    const top=bottom-height,tip=Math.max(left+10,Math.min(x,left+width-10))
    const controlsBottom=compact?160:w<=600?250:w<=890?282:w<=1230?220:246
    const behindControls=top<controlsBottom&&left<(w<=600?312:397)
    const header=compact?55:w<=600?115:88
    if(behindControls||top<header||x>left+width+15||boxes.some(b=>Math.abs(b.x-x)<(b.width+width)/2+6&&Math.abs(b.y-top)<height+12)){
      c.restore();continue
    }
    const color='#fff9e9'
    c.shadowColor='#120d0a75';c.shadowBlur=10;c.shadowOffsetY=3
    c.fillStyle=color;c.beginPath();c.roundRect(left,top,width,height,11);c.fill()
    c.shadowColor='transparent';c.beginPath();c.moveTo(tip-6,bottom-1);c.lineTo(tip+6,bottom-1);c.lineTo(tip-2,bottom+7);c.closePath();c.fill()
    c.fillStyle='#201f18'
    for(let j=0;j<lines.length;j++)c.fillText(lines[j],left+width/2,top+7+(j+.5)*(size+5))
    c.restore()
    boxes.push({x,y:top,width})
    if(boxes.length===maxWords)break
  }
}
