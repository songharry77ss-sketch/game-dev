import {drawBust} from './villagers.js'

// The same rig, hair, age and clothes as in the world. Never serialize the
// image into the save or keep an atlas for each generation of the island.
export function portrait(p){
  return '<canvas width="152" height="152" class="portrait'+(p.diedAt!=null?' departed':'')+'" data-resident="'+p.id+'" aria-hidden="true"></canvas>'
}
const stills=new Map()
function still(p,era,mood){
  const key=[p.id,era,p.job,p.sex,p.age<3?p.age:p.age<8?'child':p.age<16?'youth':p.age>=60?'elder':'adult',p.activity==='hospital',mood].join('/')
  let canvas=stills.get(key)
  if(!canvas){
    canvas=document.createElement('canvas')
    canvas.width=canvas.height=112
    // A still portrait shouldn't catch the subject in the middle of a blink.
    const period=3.18+.43*(p.id%5)
    const time=period+1.75-(p.id*.873%period)
    drawBust(canvas.getContext('2d'),p,era,{time,expression:mood})
    if(stills.size>=96)stills.delete(stills.keys().next().value)
    stills.set(key,canvas)
  }
  return canvas
}
export function paintPortraits(root,map,w,now){
  const list=root.querySelectorAll('canvas[data-resident]')
  if(!list.length)return
  const frame=Math.floor(w.time*10)
  let expensive=0
  const bounds=root.querySelector('.content')?.getBoundingClientRect()
  for(const canvas of list){
    const id=+canvas.dataset.resident
    const live=map.people.get(id)
    const p=live?.p??w.dead.find(q=>q.id===id)
    if(!p)continue
    const archive=p.diedAt!=null
    const profile=!!canvas.closest('.profile,.watch')
    const animate=profile&&!archive
    const era=archive?p.diedEra??w.era:w.era
    const face=live?.face
    const mood=archive?'neutral':face?.expression||'neutral'
    const stamp=[era,p.job,p.age,mood,p.activity==='hospital',animate?frame:0,!!face?.speaking&&animate].join('/')
    if(canvas.pose===stamp)continue
    if(!profile){
      const rect=canvas.getBoundingClientRect()
      if(!rect.width||bounds&&(rect.bottom<bounds.top-30||rect.top>bounds.bottom+30))continue
    }
    const ctx=canvas.getContext('2d')
    if(animate){
      if(canvas.last!=null&&now-canvas.last<80&&canvas.mood===mood)continue
      drawBust(ctx,p,era,face??{time:w.time,expression:mood})
      canvas.last=now
    }else{
      const count=stills.size
      const source=still(p,era,mood)
      ctx.clearRect(0,0,canvas.width,canvas.height)
      ctx.drawImage(source,0,0,canvas.width,canvas.height)
      if(count!==stills.size||count>=96)expensive++
    }
    canvas.mood=mood
    canvas.pose=stamp
    // Spread the first paint of long directories over several frames.
    if(expensive>=2)break
  }
}
