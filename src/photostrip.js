// Draw the four real camera views immediately. The WebGL drawing buffer is
// reused for the next lens. Only the packed print survives until editor close.
const W=1080,H=1920,x=44,w=992,h=389
const top=i=>205+i*405
const ink='#101920',gold='#ffcf44',paper='#fffdf7'
const names=[['함께','11번 출구'],['만복','단소 연주자'],['여울','래퍼'],['단비','캐스터']]

export function exposeStrip(session,dark){
  const negative=document.createElement('canvas')
  negative.width=W;negative.height=H
  const ctx=negative.getContext('2d',{alpha:false})
  ctx.fillStyle=ink;ctx.fillRect(0,0,W,H)
  ctx.imageSmoothingQuality='high'
  session.shoot(dark,(i,scene)=>{
    const sy=i?.036*scene.height:0
    ctx.drawImage(scene,0,sy,scene.width,scene.width*h/w,x,top(i),w,h)
  })
  return negative
}

export function printStrip(canvas,source,dark,waving,other,portion){
  if(canvas.width!==W)canvas.width=W
  if(canvas.height!==H)canvas.height=H
  const ctx=canvas.getContext('2d')
  ctx.save()
  ctx.resetTransform()
  ctx.drawImage(source,0,0)
  const cut=other?Math.round(w*portion):dark?0:w
  const sky=cut===0?'밤':cut===w?'낮':'낮과 밤'
  function text(s,left,y,sz,weight,color,en=false,right=false){
    ctx.font=(en?'italic ':'')+weight+' '+sz+'px '+(en?'"Barlow Condensed"':'"Noto Sans KR Variable"')
    ctx.fillStyle=color;ctx.textAlign=right?'right':'left'
    ctx.letterSpacing=sz*(en?.012:-.04)+'px'
    ctx.fillText(s,left,y)
    return ctx.measureText(s).width
  }
  function box(x,y,w,h,color){ctx.fillStyle=color;ctx.fillRect(x,y,w,h)}
  text('GANGNAM CITY',45,66,46,800,paper,true)
  const end=40+text(waving?'여기 봐요!':'산책 네 컷',40,166,96,900,gold)
  ctx.lineCap='round';ctx.strokeStyle=gold;ctx.lineWidth=8
  for(let i=-1;i<=1;i++){
    const a=i*.66-.44,r=i===0?55:44
    ctx.beginPath()
    ctx.moveTo(end+18+Math.cos(a)*19,121+Math.sin(a)*19)
    ctx.lineTo(end+18+Math.cos(a)*r,121+Math.sin(a)*r)
    ctx.stroke()
  }
  box(943,60,93,93,gold)
  text('11',956,129,62,900,ink)
  text('강남역',920,103,44,900,paper,false,true)
  text('GANGNAM STATION',920,150,32,800,paper,true,true)
  for(const [i,[name,role]] of names.entries()){
    const y=top(i)
    if(other){
      const a=dark?x:x+cut,b=dark?cut:w-cut
      if(b)ctx.drawImage(other,a,y,b,h,a,y,b,h)
      if(cut>0&&cut<w)box(x+cut-1,y,2,h,'#fff9e1dc')
    }
    const shade=ctx.createLinearGradient(x,y+h,x+270,y+h-146)
    shade.addColorStop(0,'rgba(5,13,20,.93)')
    shade.addColorStop(1,'rgba(5,13,20,0)')
    box(x,y,w,h,shade)
    text(role,x+26,y+h-87,30,700,gold)
    text(name,x+24,y+h-24,56,900,paper)
    ctx.save()
    ctx.translate(31,y+2);ctx.rotate(Math.PI/2)
    text('0'+(i+1),0,0,25,800,gold,true)
    ctx.restore()
    box(1051,y+2,10,10,gold);box(1051,y+h-12,10,10,gold)
  }
  text('강남역 11번 출구   /   '+sky,44,1877,27,700,paper)
  text('지도 © OpenStreetMap 기여자',1036,1877,26,500,paper,false,true)
  ctx.restore()
}
