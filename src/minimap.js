// Gangnam's avenue axis runs along local -Z. Keep both map views north-up.
// Rasterize the street plan once. Only markers and labels change while driving.
import {plaza,furniture} from './plaza-layout.js'
const extent = {left:-500,right:625,top:-790,bottom:600}
const tile = {left:-880,top:-990,width:1760,height:1840,scale:1.5}
const dark = '#10161e'
const chalk = '#f2f4fb'
const cyan = '#55e4ff'
const mint = '#6effca'
const gold = '#ffcf32'
const tau = Math.PI*2
const clamp = (n,a,b) => Math.max(a,Math.min(b,n))

function polyline(c,points) {
  c.moveTo(points[0],points[1])
  for(let i=2;i<points.length;i+=2) c.lineTo(points[i],points[i+1])
}

function streetPlan(data) {
  const surface=document.createElement('canvas')
  surface.width=tile.width*tile.scale
  surface.height=tile.height*tile.scale
  const c=surface.getContext('2d',{alpha:false})
  c.scale(tile.scale,tile.scale)
  c.translate(-tile.left,-tile.top)
  c.fillStyle='#19212b'
  c.fillRect(tile.left,tile.top,tile.width,tile.height)
  c.fillStyle='#222b36'
  for(const rings of data.blocks) {
    c.beginPath()
    for(const ring of rings) { polyline(c,ring); c.closePath() }
    c.fill('evenodd')
  }
  c.lineJoin=c.lineCap='round'
  c.lineWidth=.92
  c.strokeStyle='#161e28'
  for(const [footprint,height] of data.buildings) {
    c.beginPath()
    polyline(c,footprint)
    c.closePath()
    c.fillStyle=height>65?'#485563':height>30?'#3d4958':'#333f4c'
    c.fill()
    c.stroke()
  }
  const roads=[...data.roads].sort((a,b)=>a[0]-b[0])
  for(const outline of [true,false]) {
    for(const [width,,points] of roads) {
      c.beginPath()
      polyline(c,points)
      c.lineWidth=width*.85+(outline?2.2:0)
      c.strokeStyle=outline?'#141b24':width>=18?'#acb6c0':width>=10?'#8b98a6':'#667585'
      c.stroke()
    }
  }
  c.strokeStyle='#748493'
  c.lineWidth=1.35
  for(const [width,,points] of roads) if (width>=18) {
    c.beginPath()
    polyline(c,points)
    c.stroke()
  }
  c.save()
  c.translate(plaza.x,plaza.z)
  c.rotate(-plaza.yaw)
  c.fillStyle='#849099'
  c.fillRect(-plaza.width/2,-plaza.depth/2,plaza.width,plaza.depth)
  c.restore()
  for(const piece of furniture){
    c.save()
    c.translate(piece.x,piece.z)
    c.rotate(-piece.yaw)
    c.fillStyle=piece.height>.5?'#507a65':'#b68e69'
    c.fillRect(-piece.w/2,-piece.d/2,piece.w,piece.d)
    c.restore()
  }
  return surface
}

function disk(c,x,y,r,fill,edge,weight=1.5) {
  c.beginPath()
  c.arc(x,y,r,0,tau)
  c.fillStyle=fill
  c.fill()
  if(edge) {
    c.lineWidth=weight
    c.strokeStyle=edge
    c.stroke()
  }
}

function polygon(c,pts,fill,edge,weight=1.5) {
  c.beginPath()
  polyline(c,pts)
  c.closePath()
  c.fillStyle=fill
  c.fill()
  if(edge) {
    c.lineWidth=weight
    c.strokeStyle=edge
    c.stroke()
  }
}

function text(c,x,y,value,size,color,align='center') {
  c.font='700 '+size+'px "Noto Sans KR Variable", "Malgun Gothic", sans-serif'
  c.textAlign=align
  c.textBaseline='middle'
  c.lineWidth=3.4
  c.strokeStyle='#0d131cdb'
  c.strokeText(value,x,y)
  c.fillStyle=color
  c.fillText(value,x,y)
}

function compass(c,x,y) {
  disk(c,x,y,12,'#101820ef','#dce4ef79',1)
  polygon(c,[x,y-9,x+3,y-4,x-3,y-4],chalk)
  c.fillStyle=chalk
  c.font='bold 10px Arial'
  c.textAlign='center'
  c.textBaseline='middle'
  c.fillText('N',x,y+3)
}

function driver(c,x,y,yaw,full) {
  c.save()
  c.translate(x,y)
  c.rotate(-yaw)
  if (full) c.scale(1.18,1.18)
  const arrow=[0,-11,8.5,8,-0,4.5,-8.5,8]
  disk(c,0,0,17,'#ffcf3228')
  polygon(c,arrow,gold,dark,4.5)
  polygon(c,arrow,gold,'#fffbe5',1.45)
  c.restore()
}

const stations = [
  [0,0,'강남역','2','#27b867'],
  [0,-774,'신논현역','9','#bc9c59']
]
const avenues = [
  [0,-390,'강남대로',true],[0,325,'강남대로',true],
  [-283,0,'서초대로'],[316,0,'테헤란로'],
  [-283,-774,'사평대로'],[316,-774,'봉은사로'],
  [-283,586,'사임당로'],[316,586,'역삼로']
]
const districtNames = [[-249,-360,'서초동'],[329,-360,'역삼동']]

export function makeMap(data) {
  const plan=streetPlan(data)
  return function draw(canvas,player,remotes=[],destination=null,full=false) {
    const c=canvas.getContext('2d')
    const dpr=2, w=canvas.width/dpr, h=canvas.height/dpr
    if(!w||!h) return
    const mobile=w<205
    const cx=full?(extent.left+extent.right)/2:player.x
    const cz=full?(extent.top+extent.bottom)/2:player.z
    const guided=destination?.actor&&player.mode==='walk'
    const span=guided?clamp(Math.hypot(destination.x-player.x,destination.z-player.z)*3.65,50,118):118
    const scale=full?Math.min(w/1260,h/1510):w/(player.mode==='walk'?span:280)
    const X=x=>w/2+(x-cx)*scale, Y=z=>h/2+(z-cz)*scale
    const px=X(player.x), py=Y(player.z)
    const within=(x,y,pad=0)=>x>pad&&x<w-pad&&y>pad&&y<h-pad
    c.save()
    c.setTransform(dpr,0,0,dpr,0,0)
    c.lineJoin=c.lineCap='round'
    c.fillStyle=dark
    c.fillRect(0,0,w,h)
    c.drawImage(plan,X(tile.left),Y(tile.top),tile.width*scale,tile.height*scale)
    if(full) {
      c.fillStyle='#050b14b8'
      c.beginPath()
      c.rect(0,0,w,h)
      c.rect(X(extent.left),Y(extent.top),1125*scale,1390*scale)
      c.fill('evenodd')
      c.strokeStyle='#c7d5e05c'
      c.lineWidth=1
      c.setLineDash([3,5])
      c.strokeRect(X(extent.left),Y(extent.top),1125*scale,1390*scale)
      c.setLineDash([])
      for(const [x,z,name] of districtNames) {
        text(c,X(x),Y(z),name,w<420?13:17,'#bdcbd9')
      }
    }
    for(const [x,z,name,vertical] of avenues) {
      let a=X(x),b=Y(z)
      const size=full?11:10
      if (!full) {
        if (vertical && Math.abs(cz-z)<235) b=h*.22
        if (!vertical && Math.abs(cx-x)<215) a=w*(x>0?.76:.24)
        if(mobile||Math.hypot(a-px,b-py)<38) continue
      }
      if (!within(a,b,vertical?23:12) || (a>w-48&&b<38)) continue
      c.save()
      c.translate(a,b)
      if(vertical) c.rotate(-Math.PI/2)
      text(c,0,0,name,size,'#e8eef7')
      c.restore()
    }
    for (const [x,z,name,number,color] of stations) {
      let a=X(x),b=Y(z)
      if (!within(a,b,-3)) continue
      const size=full?13:mobile?10:11
      const labelWidth=name.length*size+24
      if (Math.hypot(a-px,b-py)<22) b+=(py>h*.5?-25:25)
      const left=a+labelWidth>w-8 || (a+labelWidth>w-42&&b<45)
      a=clamp(a,11,w-11)
      b=clamp(b,11,h-11)
      disk(c,a,b,8.3,color,chalk,1.5)
      c.fillStyle='white'
      c.font='bold 12px Arial'
      c.textAlign='center'
      c.textBaseline='middle'
      c.fillText(number,a,b+.6)
      text(c,a+(left?-13:13),b,name,size,chalk,left?'right':'left')
    }
    if (player.mode==='walk' && Number.isFinite(player.carX) && Number.isFinite(player.carZ)) {
      const x=X(player.carX),y=Y(player.carZ)
      if(within(x,y)&&Math.hypot(x-px,y-py)>12) {
        disk(c,x,y,8,dark,gold)
        c.font='bold 11px Arial'
        c.textAlign='center'
        c.textBaseline='middle'
        c.fillStyle=gold
        c.fillText('P',x,y+.5)
      }
    }
    if(guided){
      c.save()
      c.beginPath()
      c.moveTo(px,py)
      const turns=destination.turns||[]
      for(const t of turns)c.lineTo(X(t.x),Y(t.z))
      c.lineTo(X(destination.x),Y(destination.z))
      c.strokeStyle='#092531dc';c.lineWidth=4.8;c.stroke()
      c.setLineDash([3.2,4.2])
      c.strokeStyle=cyan;c.lineWidth=2.3;c.stroke()
      c.setLineDash([])
      if(!full)for(const t of turns)disk(c,X(t.x),Y(t.z),3.1,cyan,dark,1.2)
      c.restore()
    }
    for(const peer of remotes) {
      const x=X(peer.x), y=Y(peer.z)
      if(!within(x,y)) continue
      disk(c,x,y,7,'#55f7c529')
      disk(c,x,y,4.3,mint,dark,1.65)
      if(!full&&peer.name&&Math.hypot(px-x,py-y)>35&&x<w-42) text(c,x+9,y,peer.name,10,mint,'left')
    }
    if (destination) {
      const x=X(destination.x),y=Y(destination.z)
      if(within(x,y,10)) {
        disk(c,x,y,10,'#42cde535')
        disk(c,x,y,6.5,dark,cyan,2.3)
        disk(c,x,y,2.6,cyan)
        if (full&&destination.name) text(c,x,y-18,destination.name,12,cyan)
      } else {
        const dx=x-px, dy=y-py
        const r=Math.min((w*.5-13)/Math.abs(dx),(h*.5-13)/Math.abs(dy))
        c.save()
        c.translate(px+dx*r,py+dy*r)
        c.rotate(Math.atan2(dy,dx))
        polygon(c,[7,0,-4,-6,-4,6],cyan,dark,2)
        c.restore()
      }
    }
    driver(c,px,py,player.yaw||0,full)
    compass(c,w-20,20)
    c.restore()
    if(full) return (x,y)=>({
      x:clamp(cx+(x/dpr-w*.5)/scale,extent.left,extent.right),
      z:clamp(cz+(y/dpr-h*.5)/scale,extent.top,extent.bottom)
    })
  }
}
