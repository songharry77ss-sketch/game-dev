import * as T from 'three'
import {textures} from './street-art.js'
import {Surface,Cubes,canvasTexture,edges,rng,white} from './geometry.js'

import {facadeMaterial,shopMaterial} from './facade.js'

const rand=rng(34),pick=a=>a[Math.floor(rand()*a.length)]
const stores=[
  ['온누리약국','#faf9ef','#008c68'],['나무안과의원','#1c5670','#fff'],['바른치과','#f0f3f7','#14374b'],
  ['커피공방','#1e382d','#f3ece1'],['신한 서점','#ddd5b5','#25272b'],['HAIR  •  ROOM','#212226','#f6e8c9'],
  ['한강 부동산','#e9c250','#101827'],['강남역 어학원','#1d477e','#fff'],['백년설렁탕','#8b261e','#fff'],
  ['CAFE 113','#f1eee1','#1a1c18'],['우리은행','#086cb4','#fff'],['K  노래연습장','#672c91','#fff'],
  ['올리브 마켓','#394a2e','#d8f172'],['SEOUL FIT','#242327','#fdec4c'],['서울 김밥','#ee8c13','#212329'],
  ['BOOK  PARK','#d9d9cd','#151718'],['강남정형외과','#eff5ef','#004887'],['MUSE','#111316','#fff'],
  ['CITY  HOTEL','#333333','#d8b889'],['24시 편의점','#06a06e','#fff'],['BBQ  HOUSE','#cc3735','#ffeecc'],
  ['리더스 유학','#0b3c86','#fff'],['한빛증권','#efeee2','#d14816'],['한솔 피부과','#e0d5ce','#371f21'],
  ['THE  CLINIC','#fff','#242733'],['FRESH  BOWL','#edb82f','#20372b'],['안경나라','#003369','#fff'],
  ['이층 사진관','#f2f2ef','#35322f'],['강남 스튜디오','#9c2242','#fff'],['BRUNCH','#302f36','#ffcfa0'],
  ['디지털 플라자','#1744a0','#effaff'],['바른약국','#f6f6ee','#ce3030'],
]
const upstairs=[1,7,11,13,16,21,22,23,24,26,27,28]
function storefronts(){
  return canvasTexture(2048,2048,c=>{
    stores.forEach(([s,bg,fg],i)=>{
      c.save();c.translate(i%4*512,Math.floor(i/4)*256)
      const rect=(x,y,w,h,color)=>{c.fillStyle=color;c.fillRect(x,y,w,h)}
      const cafe=[3,8,9,14,20,25,29].includes(i),goods=[0,4,12,15,19,30,31].includes(i)
      const trim=cafe?'#372721':pick(['#192029','#191e1e','#3b4145','#3f3e3a'])
      const grad=c.createLinearGradient(0,68,0,248)
      grad.addColorStop(0,'#211e1d')
      grad.addColorStop(.23,cafe?'#8b6d4f':'#c7bdab')
      grad.addColorStop(.24,cafe?'#584133':'#887e70')
      grad.addColorStop(.66,cafe?'#302420':'#6f6c63')
      grad.addColorStop(.68,cafe?'#937350':'#b9ad9a')
      grad.addColorStop(1,'#292929')
      rect(0,65,512,190,grad)
      for(let j=0;j<6;j++){
        const x=j*84+16
        rect(x,84,54,4,'#ffefce')
        rect(78+x*.7,99,32,2,'#ffefce')
        if(cafe){
          rect(x+14,70,2,45,'#25201c')
          rect(x+9,115,12,8,'#ffdb8d')
          rect(x+3,112,24,6,'#332924')
          rect(x,178,54,5,'#1d1a14')
          rect(x+23,183,5,34,'#1c1a17')
          for(const u of [x-14,x+46]){
            rect(u,190,21,5,'#423329');rect(u,163,3,55,'#33291d');rect(u+17,191,3,29,'#33291d')
          }
        }else if(goods){
          for(let level=0;level<5;level++){
            const y=126+level*17
            for(let j=0;j<11;j++){
              const h=7+9*rand()
              rect(x+j*6,y-h,5,h,pick(['#eee7d8','#99815a','#c2bcb0','#677c82','#a54639','#ecebe2']))
              rect(x+j*6,y-h+2,5,2,'#2426276e')
            }
            rect(x-1,y,68,2,'#3b3b34');rect(x-1,y+2,68,1,'#f5dca8')
          }
        }else{
          rect(x+4,117,45,39,'#eee4ce')
          rect(x+8,121,37,31,pick(['#516c75','#857162','#53624e','#977b68']))
          rect(x-11,167,82,24,'#695a4b')
          rect(x-11,167,82,3,'#e5dcbd')
          rect(x+18,151,23,15,'#242832')
        }
      }
      for(let k=0;k<8;k++){
        const x=k*64
        rect(x,68,64,176,pick(['#20364752','#1a293a3b','#2437442d']))
        rect(x,68,64,54+rand()*35,'#a6b9c328')
        rect(x,68,4,179,trim);rect(x+4,68,1,179,'#d1dce299')
        if(k<3||k>4)rect(x,222,64,23,trim)
      }
      rect(0,105,512,3,trim)
      rect(190,109,133,4,trim)
      for(const x of [245,265])rect(x,166,3,25,'#d0c9b8')
      rect(0,244,512,10,'#323234')
      rect(0,247,512,2,'#d0cac0')
      c.fillStyle=bg;c.fillRect(1,2,510,65)
      c.fillStyle=fg;c.font=cafe?'bold 43px Georgia, Malgun Gothic, serif':'900 47px Arial, Malgun Gothic, sans-serif';c.textAlign='center'
      c.shadowColor='#04081555';c.shadowOffsetX=1;c.shadowOffsetY=2;c.shadowBlur=3
      c.fillText(s,256,51,453)
      c.fillStyle='#0004';c.fillRect(0,67,512,6)
      c.restore()
    })
  })
}
function tile(index,cols,rows,frac=1){
  const u=index%cols/cols,v=1-(Math.floor(index/cols)+1)/rows
  return [u+.002,v+(1-frac)/rows+.002,u+1/cols-.002,v+1/rows-.002]
}

// Select the interior only, preserving the individually painted tenant
// signs. Use the upper-floor clinic, studio and reading room for offices.
function shopWindow(kind){
  const [index,upper]=kind===2?[0,true]:[1,16,23,24].includes(kind)?[2,true]:
    [0,31].includes(kind)?[0,false]:[3,8,9,11,14,20,25,29].includes(kind)?[1,false]:
    [4,7,10,15,18,21,22,27,28].includes(kind)?[2,true]:
    kind===13?[1,true]:[5,17,26].includes(kind)?[3,true]:[2,false]
  const [u,v,r,t]=tile(index,2,2)
  if(upper)return [u+.025,t-.177,r-.044,t-.057]
  return [u+.003,v+.004,r-.003,v+.209]
}

// Match the roof equipment to the actual polygon. A small penthouse is
// placed only where the centroid has clearance from every parapet.
function roofDetail(decor,l,h,cladding){
  let x=0,z=0,inside=false,r=Infinity
  for(let i=0;i<l.length;i+=2){x+=l[i];z+=l[i+1]}
  x/=l.length/2;z/=l.length/2
  edges(l,(a,b,c,d)=>{
    const dx=c-a,dz=d-b
    if((b>z)!==(d>z)&&x<(z-b)*dx/dz+a)inside=!inside
    const t=Math.max(0,Math.min(1,((x-a)*dx+(z-b)*dz)/(dx*dx+dz*dz||1)))
    r=Math.min(r,Math.hypot(x-a-dx*t,z-b-dz*t))
  })
  if(!inside||r<2.4)return
  const w=Math.min(19,r*1.2),d=w*.65,rise=h>50?4.6:2.55
  decor.box(x,h+rise*.5,z,w,rise,d,cladding)
  decor.box(x,h+rise,z,w+.42,.36,d+.42,0xc6ced0)
  if(h>40){
    for(const k of [-1,1]){
      decor.box(x,h+rise*.67,z+k*d*.51,w*.9,1.6,.18,0x333f46)
      for(let j=0;j<3;j++)decor.box(x,h+rise*.67+j*.42-.42,z+k*(d*.51+.1),w*.9,.095,.17,0x919b9e)
    }
    decor.box(x+w*.31,h+rise+2,z,.14,4,.14,0xa8acac)
  }
}

function blades(){
  const words=['피부과','스시','영어학원','안경','필라테스','한의원','카페','치과','약국','닭갈비','서점','곱창']
  return canvasTexture(1536,512,c=>{
    c.textAlign='center';c.textBaseline='middle'
    words.forEach((word,i)=>{
      const x=i*128,light=i%3===0
      c.fillStyle=light?'#f9f2df':['#0c4578','#92261d','#14714a','#243142'][i%4]
      c.fillRect(x,0,128,512)
      c.fillStyle=light?'#1c2c47':'#fffceb'
      c.fillRect(x+17,415,94,3)
      c.font='900 68px "Malgun Gothic", sans-serif'
      for(let j=0;j<word.length;j++)c.fillText(word[j],x+64,206+(j-(word.length-1)/2)*91)
      c.font='bold 46px Arial'
      c.fillText(['3F','2F','5F','1F'][i%4],x+64,463)
    })
  })
}
export function addBuildings(scene,data,night){
  const walls=Array.from({length:8},()=>new Surface()),roofs=new Surface(),shops=new Surface(),retail=new Surface(),ad=new Surface(),decor=new Cubes()
  const signs=new Surface(),trim=new Cubes(),lamps=new Cubes()
  const random=rng(705)
  const metal=[0xa1b2b2,0xd5c8b2,0xcaced2,0x545f6d,0xeee1d0,0xb0a293,0x8d877a,0xcfd7da]
  const atlas=storefronts()
  const shopsTex=textures.load('/shops.png')
  shopsTex.colorSpace=T.SRGBColorSpace;shopsTex.anisotropy=8
  const ads=textures.load('/ads.png')
  ads.colorSpace=T.SRGBColorSpace;ads.anisotropy=4
  for(const [id,[l,h,name]] of data.buildings.entries()){
    const x=l[0],z=l[1]
    const main=Math.min(Math.abs(x),Math.abs(z))<96
    const variant=name==='메리츠타워'?7:h>76?pick([0,2,3,6,7]):Math.floor(rand()*8)
    const style=name.includes('삼성')&&name.includes('서초')?3:name==='미진프라자'?3:name==='대각빌딩'?6:name==='이즈타워'?7:
      name==='강남센터빌딩'?1:id===209?5:id===1364?2:id===208?0:variant
    const floors=Math.max(1,Math.round(h/(3.25+rand()*.9)))
    const f=rand()*.3+.74, tint=new T.Color(f,f*.997,f*.989)
    const base=tint.clone().multiplyScalar(.44)
    const edgeColor=metal[style]
    roofs.roof([l],h,new T.Color(0x838588))
    if(main&&h>16&&Math.hypot(x,z)<340)roofDetail(decor,l,h,edgeColor)
    const phase=Math.floor(random()*8)
    edges(l,(a,b,c,d)=>{
      const dx=c-a,dz=d-b,w=Math.hypot(dx,dz)
      if(w<.12)return
      const nx=-dz/w,nz=dx/w,mx=(a+c)*.5,mz=(b+d)*.5
      const yaw=Math.atan2(-dz,dx)
      const face=(Math.abs(mx)<85&&nx*mx<0)||(Math.abs(mz)<85&&nz*mz<0)
      const edge=walls[style], bays=Math.max(1,Math.round(w/[1.62,1.58,1.38,1.85,2,1.64,1.83,1.57][style]))
      const u=bays/16,v=phase/8
      const podium=h>12?8.5:Math.min(h,4.8)
      const levels=Math.max(1,floors-(h>12?2:1))
      const storey=(h-podium)/levels
      edge.quad(a,b,c,d,0,podium,[0,v,u,v+(h>12?.25:.125)],base,tint)
      if(h>podium)edge.quad(a,b,c,d,podium,h,[0,v,u,v+levels/8],tint)
      if(w<4)return
      if(main)decor.box(mx,h-.24,mz,w,.48,.45,edgeColor,yaw)
      if(w>5 && (!main||!face)&&rand()<.43)return
      function section(sheet,start,end,lo,hi,uv,offset=.12){
        sheet.quad(a+nx*offset+dx*start,b+nz*offset+dz*start,a+nx*offset+dx*end,b+nz*offset+dz*end,lo,hi,uv)
      }
      const close=Math.hypot(mx,mz)<225&&face
      // Local u follows the face, depth is positive toward the street.
      function box(u,y,depth,width,rise,thick,color,layer=trim){
        layer.box(a+dx*u+nx*depth,y,b+dz*u+nz*depth,width,rise,thick,color,yaw)
      }
      const count=Math.max(1,Math.round(w/9))
      const premium=h>12&&face&&main&&w>=7
      for(let k=0;k<count;k++){
        let kind=(id*7+k*11+Math.round(Math.abs(mx-mz)))%32
        if(kind===19)kind=3
        const left=k/count,right=(k+1)/count,mid=(k+.5)/count
        if(!premium){
          if(h>4.6&&Math.hypot(mx,mz)<115&&w>=5){
            section(retail,left,right,.16,3.49,shopWindow(kind),.124)
            section(shops,left,right,3.49,Math.min(4.8,h),tile(kind,4,8,.258),.149)
            box(mid,3.49,.221,w/count,.094,.32,0x202329)
            box(mid,1.468,.18,.042,2.436,.08,0x202329)
          }else section(shops,left,right,.16,Math.min(4.8,h),tile(kind,4,8))
          continue
        }
        // Separate the two shop floors and lease them independently.
        const ground=(id+k+Math.round(Math.abs(mz)))%4
        const upper=(id*3+2*k+Math.round(Math.abs(mx)))%4
        const low=tile(ground,2,2),high=tile(upper,2,2)
        low[3]=low[1]+.303
        high[1]=high[3]-.182
        const generic=(id+k+Math.floor(Math.abs(mx)))%3===1
        if(generic&&close){
          section(retail,left,right,.16,3.74,shopWindow(kind),.182)
          section(shops,left,right,3.74,5.06,tile(kind,4,8,.258),.225)
        }else section(generic?shops:retail,left,right,.16,5.06,generic?tile(kind,4,8):low,.186)
        if((k+phase)%3!==1)section(retail,left,right,5.12,8.4,high,.168)
        else section(shops,left,right,7.42,8.4,tile(upstairs[(kind+phase)%upstairs.length],4,8,.25),.18)
        if(!close)continue
        const span=w/count
        const front=generic?3.74:3.62
        box(mid,5.07,.225,span,.17,.58,0x242b2e)
        box(mid,.235,.24,span,.17,.4,0x3a3b3c)
        box(mid,front,.43,span-.12,.095,.65,0x242931)
        box(mid,front-.064,.69,span-.23,.035,.09,0xb9b7b3)
        if(Math.hypot(mx,mz)<142){
          const frame=ground===1&&!generic?0x473327:0x20282c
          const warm=ground===1||ground===3||kind===9
          const halfDoor=generic?.113:[.129,.128,.153,.146][ground]
          box(mid,.217,.441,span-.16,.052,.12,0x91989b)
          // Inset door jambs, metal pull handles and frosted corner posts.
          for(const side of [-1,1]){
            const at=mid+side*.068/w
            box(at,1.308,.337,.026,.621,.026,0xb2a78d)
            for(const y of [1.071,1.552])box(at,y,.286,.027,.026,.11,frame)
            if(!generic)box(mid+side*halfDoor/count,1.89,.208,.049,3.28,.073,frame)
            box(mid+side*.482/count,1.89,.216,.094,3.31,.087,frame)
            box(mid+side*.481/count,1.89,.267,.018,3.3,.021,0xaaadb0)
          }
          box(mid,1.465,.222,.046,2.45,.049,frame)
          box(mid,.265,.258,2*halfDoor*span,.088,.11,frame)
          if(!generic)box(mid,2.675,.242,2*halfDoor*span,.055,.09,frame)
          if((k+id)%2===0){
            box(mid,front-.084,.613,span-.51,.048,.076,warm?0xffd296:0xfff6e4,lamps)
          }else for(const t of [-.391,-.211,0,.211,.391]){
            box(mid+t/count,front-.072,.492,.19,.049,.165,frame)
            box(mid+t/count,front-.104,.492,.142,.023,.111,warm?0xffd699:0xf3f8ff,lamps)
          }
        }
        if(generic){
          for(const side of [-1,1])box(mid+side*.113/count,1.94,.234,.067,3.36,.126,0x17252e)
          box(mid,2.66,.232,span*.23,.081,.121,0x20292b)
        }
        if((k+id)%3===0){
          const u=left+.104/count,lo=5.65,hi=9.75
          const uv=tile((id+5*k)%12,12,1)
          box(u,(lo+hi)/2,1.14,.21,hi-lo+.12,1.19,0x21262c)
          for(const y of [lo+.38,hi-.38])box(u,y,.46,.145,.15,1.04,0x494d52)
          for(const side of [-1,1]){
            const pos=u+side*.112/w
            const x=a+pos*dx,z=b+pos*dz,inner=side===1?1.68:.61,outer=2.29-inner
            signs.quad(x+nx*inner,z+nz*inner,x+nx*outer,z+nz*outer,lo,hi,uv)
          }
        }
      }
      if(!main||!face)return
      decor.box(mx,premium?8.55:4.95,mz,w,.28,1.22,edgeColor,yaw)
      if(premium){
        for(let shop=0;shop<=count;shop++)decor.box(a+dx*shop/count,4.3,b+dz*shop/count,.25,8.45,.84,0x6d7274,yaw)
      }
      if(h>12&&w>5){
        const rise=h-podium
        const interval=close?[4,2,1,5,3,4,2,2][style]:4
        const thickness=[.115,.5,.098,.135,.38,.27,.23,.18][style]
        for(let j=0;j<=bays;j+=interval){
          box(j/bays,h-rise*.5,.095,thickness,rise,close?.49:.31,edgeColor)
          if(close&&style===6)box(j/bays,h-rise*.5,.35,.047,rise,.035,0xd7ba90)
        }
        if(close){
          box(.5,h-.62,.09,w,.73,.5,0x252f35)
          box(.5,h+.13,.13,w+.22,.31,.77,edgeColor,decor)
          box(.5,h-.91,.225,w,.1,.29,edgeColor)
          for(let j=1;j<levels;j++){
            const y=podium+storey*j
            if(j%10===0&&levels>12){
              box(.5,y+.55,.21,w,1.35,.45,0x1a242c)
              for(let k=0;k<4;k++)box(.5,y+k*.34,.48,w,.073,.19,edgeColor)
            }else if(style===3||style===4||style===7||j%3===0){
              const s=name==='GT타워'?Math.sin(j*.38)*1.5+1.6:.1
              box(.5,y,s,w,style===4?.49:.16,style===3?.68:.47,edgeColor)
              if(style===3||style===7)box(.5,y-.15,.093,w,.12,.24,0x162731)
            }
          }
        }
      }
      if(h>20&&rand()<.45){
        for(let k=0;k<Math.min(3,count);k++){
          const low=(premium?9.5:5.5)+k*4.1
          section(shops,.03,.03+Math.min(9/w,.9),low,low+1.44,tile(Math.floor(rand()*32),4,8,.255),.36)
        }
      }
      const hero=name==='이즈타워'&&w>15&&nx<0?0:
        name==='대각빌딩'&&nx>0&&nz<0&&w>18?2:
        name==='미진프라자'&&nx<0&&w>18?1:
        (mx< -28&&mx> -32&&mz< -70&&mz> -94&&w>16)?1:
        (mx>27&&mx<31&&mz< -88&&mz> -114&&w>18)?3:-1
      if(hero!==-1 || (h>35&&w>13&&rand()<.126&&Math.hypot(mx,mz)>150)){
        const width=Math.min(w*.96,h*.52,26),low=hero>=0?10.8:11,high=low+width*1.06
        decor.box(mx+nx*.54,(low+high)/2,mz+nz*.54,width+.55,high-low+.55,.72,0x171f25,yaw)
        section(ad,.5-.5*width/w,.5+.5*width/w,low,high,tile(hero>=0?hero:Math.floor(rand()*4),2,2),.94)
      }
    })
  }
  for(let i=0;i<8;i++)walls[i].build(scene,facadeMaterial(i,night),true)
  roofs.build(scene,new T.MeshLambertMaterial({vertexColors:true,side:T.DoubleSide}),true)
  shops.build(scene,shopMaterial(atlas,night,true))
  retail.build(scene,shopMaterial(shopsTex,night))
  const glow=new T.MeshBasicMaterial({color:new T.Color(1.37,1.29,1.17)})
  const canopy=lamps.build(scene,false,glow)
  if(canopy)canopy.userData.night=on=>glow.color.setScalar(on?3.68:1.38)
  ad.build(scene,new T.MeshBasicMaterial({map:ads}))
  signs.build(scene,new T.MeshBasicMaterial({map:blades()}))
  trim.build(scene,false)
  decor.build(scene)
}
