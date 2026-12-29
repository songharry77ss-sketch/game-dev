import * as T from 'three'
import {Cubes,canvasTexture,Surface} from './geometry.js'

// A type and object exhibition. The subjects are printed on fixed panels.
export function fanGallery(scene,solids){
  const g=new T.Group(),metal=new Cubes(),faces=new Surface()
  g.position.set(35.6,.15,-56.6);g.rotation.y=-2.26
  const items=[
    ['단소 아저씨','지하철에서 시작된 밈','SUBWAY','#efc23e','#202122'],
    ['정상수','부산에서 시작한 랩','HIP HOP','#bce9ff','#153783'],
    ['감스트','팬과 함께하는 축구 중계','FOOTBALL','#c6f875','#05403b']
  ]
  const map=canvasTexture(1536,768,c=>{
    items.forEach(([name,tag,en,paper,ink],i)=>{
      c.save();c.translate(i*512,0)
      c.fillStyle=paper;c.fillRect(0,0,512,768)
      c.fillStyle=ink;c.strokeStyle=ink
      c.font='bold 23px "Malgun Gothic"'
      c.fillText('강남스퀘어   /   팬 기획전',35,53)
      c.fillText('0'+(i+1),435,53)
      c.fillRect(36,77,440,3)
      c.font='900 58px Arial';c.fillText(en,32,150,444)
      c.save();c.translate(256,350)
      c.lineWidth=11
      const disk=(x,y,r)=>{c.beginPath();c.arc(x,y,r,0,2*Math.PI);c.fill()}
      if(i===2){
        c.beginPath();c.arc(0,0,145,0,Math.PI*2);c.stroke()
        for(let j=0;j<5;j++){
          c.rotate(Math.PI*2/5)
          c.beginPath();c.moveTo(0,0);c.lineTo(0,-120);c.stroke()
          c.beginPath();c.moveTo(-49,-138);c.lineTo(0,-96);c.lineTo(49,-138);c.fill()
        }
        c.beginPath()
        for(let j=0;j<5;j++)c.lineTo(54*Math.sin(j*2*Math.PI/5),-54*Math.cos(j*2*Math.PI/5))
        c.fill()
      }else if(i===1){
        c.rotate(.56);disk(0,-67,96)
        c.fillRect(-39,26,78,33);c.fillRect(-27,65,54,123)
        c.fillStyle=paper
        for(let j=-3;j<4;j++)for(let k=-3;k<4;k++)if(j*j+k*k<12)disk(k*22,-66+j*22,5)
      }else{
        c.rotate(.85);c.fillRect(-27,-226,54,452)
        c.fillStyle=paper
        for(let n=0;n<5;n++)disk(0,35*n-58,10)
        for(const sign of [-1,1])for(const y of [200,214])c.fillRect(-28,y*sign,56,6)
      }
      c.restore()
      c.font='900 67px "Malgun Gothic"';c.fillText(name,33,630,448)
      c.font='bold 28px "Malgun Gothic"';c.fillText(tag,38,682)
      c.fillRect(36,711,440,2);c.font='bold 16px Arial';c.fillText('GANGNAM   /   FAN ARCHIVE',36,743)
      c.restore()
    })
  })
  for(let i=0;i<3;i++){
    const x=(i-1)*1.88
    metal.box(x,1.69,0,1.87,2.78,.13,0x23252c)
    metal.box(x,.14,0,1.77,.28,.34,0x363d42)
    metal.box(x,.3,0,1.86,.06,.29,0xa7afb6)
    faces.quad(x-.897,.07,x+.897,.07,.345,3.035,[i/3,0,(i+1)/3,1])
    faces.quad(x+.897,-.07,x-.897,-.07,.345,3.035,[i/3,0,(i+1)/3,1])
  }
  metal.build(g)
  faces.build(g,new T.MeshBasicMaterial({map,color:0xeaeaec}),false,false)
  scene.add(g)
  solids.push({x:g.position.x,z:g.position.z,w:5.66,d:.35,height:3.08,yaw:g.rotation.y})
}
