import {inclination,canBuild,feeling} from './choices.js'

// Model requests are ephemeral and local to one running world. The save
// contains only the words that have actually been spoken and real activities.
const minds=new WeakMap()
export function agency(w){return minds.get(w)}
export function connect(w){
  const state={meetings:new WeakMap(),solo:null,visits:new Map(),next:0}
  minds.set(w,state)
  return state
}
export function disconnect(w){minds.delete(w)}
export function opening(w,a,b){
  const intent=inclination(w,a,b)
  if(!intent)return []
  const {topic,thread}=intent
  if(thread||a.hunger>=65||a.stress>=64||a.health<50)return [topic]
  const choices=new Set([topic])
  if(a.trait==='curious'||a.trait==='brave'||a.priority==='wisdom')choices.add('craft')
  if(canBuild(w,a)&&(a.priority==='family'||a.trait==='diligent'))choices.add('shelter')
  if(a.hunger>40&&w.food>=1)choices.add('meal')
  if(a.stress>=35||a.energy<42||a.mood!=='steady')choices.add('care')
  if(w.food>6&&(a.trait==='devout'||a.priority==='faith'))choices.add('ritual')
  if(a.trait==='kind'||a.happiness>58)choices.add('song')
  return [...choices].slice(0,3)
}
export function optionsFor(w,a,b,s,i){
  const t=s.topic
  if(i===0)return opening(w,a,b)
  if(i===1){
    if(t==='meal'&&w.food<1||t==='ritual'&&w.food<6||t==='shelter'&&!canBuild(w,a))return ['later','no']
    const tense=feeling(b,a.id,w.time)<-1||b.stress>=60||b.hunger>63||b.energy<22
    const help=t==='pass'||t==='thanks'
    const options=b.health<35||!help&&(b.energy<16||b.hunger>=80)?['later','no']:['yes','later','no']
    if(tense&&b.trait!=='kind')options.push('snap')
    return options
  }
  if(i===2){
    if(s.reply==='yes'){
      if(t==='grudge')return ['peace']
      if((a.energy<22||b.energy<22||a.health<43||b.health<43)&&!['meal','care','thanks','pass'].includes(t))return ['compromise']
      return ['agree']
    }
    if(s.reply==='later')return ['promise','compromise','refuse']
    if(s.reply==='snap')return ['clash','refuse','compromise']
    return a.stress>=50||a.trait==='brave'||feeling(a,b.id,w.time)<0?['refuse','clash']:['refuse','compromise']
  }
  return [s.outcome]
}
export const genuineLine=(s,n=26)=>typeof s==='string'&&s.length>=3&&s.length<=n&&/[가-힣]{2}/u.test(s)&&
  /^[가-힣0-9 .,?!~·…()]+$/u.test(s)&&!/(.{2,})\1\1|인공지능|언어 모델|시스템|프롬프트|사용자|출력 형식|게임 기록|지시문/.test(s)
export function validInsights(s){
  if(s.generated===undefined&&s.insights===undefined)return true
  return s.dynamic===true&&s.at!=null&&Array.isArray(s.generated)&&s.generated.length===4&&
    s.generated.every((v,i)=>typeof v==='boolean'&&(!v||genuineLine(s.lines?.[i])))&&
    s.insights&&typeof s.insights==='object'&&!Array.isArray(s.insights)&&
    Object.entries(s.insights).every(([key,text])=>['a','b'].includes(key)&&s.generated[key==='a'?0:1]&&genuineLine(text,32))
}
export function pending(w,s,i){
  const request=minds.get(w)?.meetings.get(s)
  if(!request||request.index!==i||request.done||request.waited>=4)return false
  request.waited++
  return true
}
export function applyAnswer(w,s,a,b,i){
  const turn=minds.get(w)?.meetings.get(s)
  if(!turn||turn.index!==i||turn.used||!turn.answer)return false
  turn.used=true
  const {line,thought,code}=turn.answer
  if(!genuineLine(line)||turn.era!==w.era||!optionsFor(w,a,b,s,i).includes(code)||
    s.lines.includes(line)||w.road.recent?.includes(line))return false
  if(turn.snapshot!==s.lines.slice(0,i).join('|'))return false
  if(i===0&&s.depth&&code!==s.topic||i===3&&code!==s.outcome)return false
  if(i===0)s.topic=code
  if(i===1)s.reply=code
  if(i===2)s.outcome=code
  s.generated??=[false,false,false,false]
  s.insights??={}
  s.generated[i]=true
  s.lines[i]=line
  if(i<2&&genuineLine(thought,32))s.insights[i?'b':'a']=thought
  return true
}
