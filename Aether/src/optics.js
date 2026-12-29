import {drawVillager} from './villagers.js'

// A single, reusable close-up plate. Only the distant landscape is softened.
// Footprints, plants, dust, villagers and all interaction targets stay in world space.
let previous, backdrop, pass
function surface(width,height){
  const canvas=document.createElement('canvas')
  canvas.width=width; canvas.height=height
  return canvas.getContext('2d')
}
export function closePlate(image,width,height){
  if(previous!==image){
    backdrop??=surface(width,height)
    const c=backdrop
    c.save()
    c.filter='blur(1px)'
    c.drawImage(image,0,0,width,height)
    c.restore()
    previous=image
  }
  return backdrop.canvas
}

export function passingOpacity(a,size,subject,partner){
  const d=q=>{
    if(!q||a.y<q.y)return 0
    return Math.max(0,1-Math.abs(a.x-q.x)/(size*.45))*Math.min(1,Math.max(0,1.65-(a.y-q.y)/size*1.7))
  }
  // Two speakers leave a narrow gap. Soften passers-by crossing it
  // on either side of the conversation, including the far shoulder.
  let across=0
  if(partner?.action==='talk'&&subject.action==='talk'){
    across=1.8*(1-Math.hypot(a.x-(subject.x+partner.x)*.5,a.y-(subject.y+partner.y)*.5)/size)
  }else if(a.action==='walk'||a.action==='scared'){
    // A cot spans the frame. Protect the whole rail, including the hands,
    // equally from each seat and before and after the healer arrives.
    const bed=subject.bedside?.patient||
      (subject.action==='hospital'&&partner?.action==='visit'?subject:
       subject.action==='visit'&&partner?.action==='hospital'?partner:null)
    if(bed&&a.p.treatId!==bed.id&&a.p.visitId!==bed.id){
      const x=(a.x-bed.x)/size,y=(a.y-bed.y)/size
      // The walker's feet pass below the tilted rail before their head clears it.
      across=Math.min(.92-Math.abs(x),y+.31,1.13+.18*x-y)/.28
    }
  }
  if(across>=1)return 0
  const block=Math.max(d(subject),d(partner))
  const gap=Math.max(0,across)
  return (1-.83*Math.min(1,block*1.55))*(1-gap*gap*(3-2*gap))
}

// The observer sees the same walkers as the map. Only the in-focus group
// occupies the near layer, and its members retain their natural depth order.
// A distant conversation partner might still be on the other side of town.
export function focusGroup(subject,partner,scale){
  if(!subject||scale<=2.5)return
  const group=subject.bedside
  if(group)return [group.patient,group.healer,group.visitor].filter(Boolean).sort((a,b)=>a.y-b.y)
  if(!partner||partner===subject)return [subject]
  return partner.y<subject.y?[partner,subject]:[subject,partner]
}

// Cull in world units before asking the canvas for a matrix or drawing
// blessing effects. Include a generous margin for carried tools and shadows.
export function inFrame(a,size,view,scale){
  const margin=size*1.28
  return Math.abs(a.x-view.x)<=view.w/(2*scale)+margin&&Math.abs(a.y-view.y)<=view.h/(2*scale)+margin
}

// Render passing neighbours at a shorter focal distance. Preserve the same
// foot position, animation sample and light as in the main scene.
export function passing(c,a,size,action,era,subject,partner,m=c.getTransform()){
  const x=a.x*m.a+m.e,y=a.y*m.d+m.f, margin=size*m.a*1.15
  if(x < -margin||y < -margin||x>c.canvas.width+margin||y>c.canvas.height+margin)return
  const opacity=passingOpacity(a,size,subject,partner)
  if(!opacity)return
  // A small out-of-focus figure doesn't need the same mesh as a speaker.
  // The 74px budget also shares the much larger village pose cache.
  const k=Math.min(m.a,74/size)
  pass??=surface(232,190)
  pass.setTransform(1,0,0,1,0,0)
  pass.clearRect(0,0,232,190)
  pass.setTransform(k,0,0,k,116,114)
  drawVillager(pass,a.p,0,0,size,a.frame,action,a.pivot||a.dir,era,a.face)
  c.save()
  c.globalAlpha*=opacity
  c.drawImage(pass.canvas,a.x-116/k,a.y-114/k,232/k,190/k)
  c.restore()
}
