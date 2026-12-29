// A nursery assignment starts a journey. The actor, not the assignment
// clock, tells us when the adult is actually kneeling beside this child.
function particle(name,pair){
  const last=name.charCodeAt(name.length-1)-44032
  return name+pair[last>=0&&last<11172&&last%28?0:1]
}

export function careView(w,a,people){
  const seat=a?.careSeat
  if(!seat?.other)return null
  const other=people.get(seat.other)
  if(!other?.careSeat||other.careSeat.other!==a.id||other.careSeat.child===seat.child)return null
  const young=seat.child?a:other,older=seat.child?other:a
  const child=young.p,adult=older.p
  if(child.age>=3||adult.age<18||child.diedAt!=null||adult.diedAt!=null||
    child.admittedUntil>w.time||adult.admittedUntil>w.time||
    child.activity==='hospital'||adult.activity==='hospital')return null

  const role=!child.parents?.includes(adult.id)?'이웃':adult.sex==='여'?'엄마':adult.sex==='남'?'아빠':'부모'
  // The adult's seat is 18 px left and 9 px behind the child. A two-year-old
  // can take another 14 px of steps while still staying within arm's reach.
  const arrived=older.action==='tendBaby'&&Number.isFinite(older.atCradle)&&older.atCradle<=w.time&&
    older.atCradle>=0&&(older.caringFor==null||older.caringFor===child.id)&&!(older.scared>0||older.strike>0)&&
    Math.hypot(older.x-young.x,older.y-young.y)<=36
  const childName=child.name,adultName=adult.name
  const baby=child.age===0,eating=child.activity==='eat',hungry=child.hunger>=68
  const soothe=child.activity==='care'||child.health<60||child.mood&&child.mood!=='steady'
  const waiting=eating||hungry?baby?'응애…':'맘마…':soothe?baby?'으응…':'안아 줘…':
    baby?'새근새근…':child.age===1?'꼬물꼬물…':'누가 오려나?'
  const helper=role+' '+adultName
  const task=!arrived?'approach':eating?'meal':soothe?'comfort':hungry?'hungry':baby?'cradle':'steps'
  const result=(detail,thought)=>({arrived,childId:child.id,adultId:adult.id,role,task,detail,thought,childName,adultName})

  if(!arrived){
    if(seat.child)return result(particle(helper,'이가')+(baby?' 요람으로':' 집 앞으로')+' 오고 있어요.',waiting)
    const goal=eating||hungry?'먹을 걸 챙겨 줘야지.':soothe?'얼른 가서 달래 줘야지.':
      baby?particle(childName,'이가')+' 깼을까?':particle(childName,'이가')+' 기다리겠어.'
    return result(baby?childName+'의 요람으로 가고 있어요.':childName+'에게 가고 있어요.',goal)
  }

  if(seat.child){
    if(eating)return result(particle(helper,'이가')+' 곁에서 식사를 돕고 있어요.',baby?'으음…':'냠냠.')
    if(soothe)return result(particle(helper,'이가')+' 곁에서 달래 주고 있어요.',baby?'으응…':'안아 줘…')
    if(hungry)return result(particle(helper,'이가')+' 곁에 있어요. 배가 고파요.',waiting)
    if(baby)return result(helper+'의 목소리를 들으며 요람에서 쉬고 있어요.','옹알옹알…')
    return result(particle(helper,'과와')+' 집 앞에서 걸음마를 연습해요.',child.age===1?'아장아장…':'한 번 더!')
  }
  if(eating)return result(particle(childName,'이가')+' 먹는 걸 돕고 있어요.','천천히 먹어도 돼.')
  if(soothe)return result(particle(childName,'을를')+' 토닥이며 달래고 있어요.','마음이 놓일 때까지 같이 있자.')
  if(hungry)return result('배고픈 '+particle(childName,'을를')+' 챙기고 있어요.','배가 고팠구나. 조금만 기다려.')
  if(baby)return result(childName+'의 요람 곁을 지키고 있어요.',role==='이웃'?'손이 참 작고 따뜻하네.':'아가야, 편히 쉬렴.')
  return result(childName+' 곁에서 걸음마를 돕고 있어요.',young.action==='walk'?'천천히, 한 걸음씩.':'여기서 기다릴게.')
}

// A short line fits between two animated portraits on a small screen.
// Keep the full sentence in the daily view.
export function careCaption(care,p){
  const child=p.id===care.childId
  const name=child?care.role+' '+care.adultName:care.childName
  if(!care.arrived)return name+(child?' · 오는 중':'에게 가는 중')
  if(care.task==='meal')return name+' · 식사 중'
  if(care.task==='comfort')return name+' · 토닥토닥'
  if(care.task==='hungry')return name+' · 끼니 챙기기'
  if(care.task==='steps')return name+' · 걸음마'
  return name+(child?' 곁에서':'의 요람 곁에서')
}
