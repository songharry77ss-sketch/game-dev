import * as T from 'three'

// Three half-kilopixel garment panels and six smaller swatches. These share
// UVs across the skinned mesh, including normals and a small PBR lookup map.
const width=1536, height=768
const panels={
  jacket:[0,0,512,512,.71], sleeve:[512,0,512,512,.73], denim:[1024,0,512,512,.85],
  hood:[0,512,256,256,.91], bag:[256,512,256,256,.53], skin:[512,512,256,256,.59],
  hair:[768,512,256,256,.43], rib:[1024,512,256,256,.8],
  solid:[1280,512,128,256,.76], metal:[1408,512,128,256,.32,.72],
}

export function panelUV(panel,u,v) {
  const [x,y,w,h]=panels[panel]
  return [(x+4+u*(w-8))/width,(y+4+v*(h-8))/height]
}

// Each fold is a curved crease with a raised edge, a compressed shadow and
// a tapered end. Coordinates correspond to individual rings of the garment.
const folds={
  jacket:[
    [.15,.2,.18,.013,-.31,.029],[.25,.265,.21,.018,-.34,-.031],[.35,.35,.16,.009,-.48,.024],
    [.5,.237,.12,.013,.18,-.03],[.45,.66,.13,.015,.46,.014],[.41,.63,.12,.011,-.4,.02],
    [.63,.516,.24,.011,.46,-.033],[.664,.589,.22,.018,.52,.022],[.71,.39,.19,.013,-.33,.019],
    [.84,.315,.25,.019,.104,.044],[.756,.246,.17,.012,.15,.035],[.79,.215,.18,.009,.39,-.03],
    [.87,.176,.19,.013,.21,.015],[.71,.713,.21,.016,-.073,.04],[.856,.79,.19,.012,.23,-.033]
  ],
  sleeve:[
    [.44,.159,.34,.017,-.11,.04],[.57,.225,.31,.013,.169,-.044],[.3,.301,.36,.015,.108,.055],
    [.54,.375,.31,.024,.225,-.03],[.48,.45,.29,.011,.186,.053],[.43,.493,.19,.019,-.209,-.03],
    [.61,.56,.32,.015,-.21,.051],[.46,.602,.24,.009,.23,-.031],[.64,.655,.27,.016,-.2,.035],
    [.53,.707,.37,.009,-.156,.058],[.485,.752,.21,.015,.125,.004],[.41,.84,.29,.011,.183,-.03]
  ],
  denim:[
    [.5,.126,.41,.013,-.132,.03],[.378,.19,.361,.015,.137,.03],[.55,.227,.33,.012,-.043,-.049],
    [.58,.33,.24,.009,-.09,.014],[.49,.471,.3,.015,.19,.029],[.42,.537,.25,.019,-.067,.037],
    [.55,.576,.27,.012,.196,.013],[.438,.609,.29,.011,.144,-.017],[.49,.656,.22,.021,-.151,-.04],
    [.45,.69,.22,.009,-.125,-.046],[.48,.769,.29,.017,.158,-.073],[.39,.85,.29,.011,-.23,.03],
  ],
  hood:[[.43,.26,.31,.024,.285,.09],[.51,.49,.34,.026,.124,.15],[.54,.64,.31,.033,-.135,.055],[.69,.74,.19,.02,.07,-.03]]
}

function generate() {
  const pixels=new Uint8Array(width*height*4), normals=new Uint8Array(pixels.length)
  const pbr=new Uint8Array(48*24*4)
  const relief=new Float32Array(width*height)
  let seed=65489
  function random() {
    seed=(Math.imul(1664525,seed)+1013904223)>>>0
    return seed/4294967296-.5
  }
  const {sin,cos,abs,min,max,round}=Math
  const byte=n=>min(255,max(0,round(n)))
  for(const [name,[x0,y0,w,h,rough,metal=0]] of Object.entries(panels)){
    for(let y=y0/32;y<(y0+h)/32;y++) for(let x=x0/32;x<(x0+w)/32;x++){
      const k=(y*48+x)*4
      pbr[k+1]=byte(255*rough);pbr[k+2]=byte(255*metal);pbr[k+3]=255
    }
    const cotton=name==='hood', jeans=name==='denim', sleeve=name==='sleeve', coat=name==='jacket'
    const shade=new Float32Array(w*h)
    if(folds[name]) for(const [cx,cy,span,spread,slope,curve] of folds[name]) {
      for(let x=max(0,Math.floor((cx-span)*w));x<min(w,(cx+span)*w);x++){
        const u=x/w-cx, edge=1-u*u/(span*span)
        const mid=(cy+u*slope+curve*u*u/(span*span)+.0025*sin(u*35))*h
        const sigma=spread*h*(.43+.57*edge)
        for(let y=max(0,Math.floor(mid-3*sigma));y<min(h,mid+3*sigma);y++){
          const q=(y-mid)/sigma
          const groove=1/(1+q*q*3.4),ridge=1/(1+(q-1.27)**2*1.3)
          const along=edge*edge
          shade[y*w+x]+=along*(ridge*.24-groove*.39)
          relief[(y+y0)*width+x+x0]+=along*(ridge-groove)*sigma*.41
        }
      }
    }
    const warp=Array.from({length:w},()=>random())
    for(let y=0;y<h;y++){
      const row=random(),v=y/h
      for(let x=0;x<w;x++){
        const u=x/w,index=(y+y0)*width+x+x0,grain=random(),warpThread=warp[x]
        let l=1,b=0
        if(coat||sleeve||cotton||jeans){
          const weave=jeans?((x+2*y)%5-2):(((x>>1)+(y>>1))%2?1:-1)
          l+=shade[y*w+x]+grain*.119+row*.021+warpThread*.041+weave*.032
          b=grain*.16+weave*.032
          if(jeans){
            // Indigo fades over raised twill on the knees, seat and outside seam.
            const wash=cos(u*12.566)*(.105+.074*cos(v*23))+.046*sin(38*u+sin(v*10))
            l+=wash+.061*grain+.069*sin(10*v)
          }
          const edge=coat?min(u,1-u):abs(abs(u-.5)-.25)
          const seam=coat?abs(v-.715):sleeve?abs(v-.731):2
          const near=min(edge,seam)
          if(near<.004){l*=.64;b-=.19}
          else if(near<.011){l+=.107;b+=.14}
          else if(near<.016 && ((edge<seam?y:x)%6)<4){l+=.142;b+=.12}
        }else if(name==='bag'){
          const cross=(x+y)%4===1 || (x-y+256)%4===1
          l+=.2*grain+.066*warpThread+(cross?.075:-.056)
          b=grain*.18+(cross?.055:0)
        }else if(name==='skin'){
          l+=grain*.068+.038*sin(v*18+sin(23*u))+.021*sin(25*u+cos(v*10))
          b=grain*.068
        }else if(name==='hair'){
          const strand=warp[(x+round(3*sin(9*v)+5*sin(u*17+v*5))+256)%256]
          l+=strand*.63+grain*.052+.14*sin(u*37+v*8)
          b=strand*.3
        }else if(name==='rib'){
          const yarn=cos(x*1.257)
          l+=yarn*.169+grain*.1
          b=yarn*.168+grain*.059
        }
        relief[index]+=b
        const k=index*4
        pixels[k]=byte(l*197);pixels[k+1]=byte(l*197);pixels[k+2]=byte(l*197);pixels[k+3]=255
      }
    }
  }
  for(let i=0;i<relief.length;i++){
    const x=(relief[i-1]||0)-(relief[i+1]||0)
    const y=(relief[i-width]||0)-(relief[i+width]||0)
    const scale=127/Math.sqrt(1+x*x+y*y)
    normals[i*4]=round(128+x*scale)
    normals[i*4+1]=round(128+y*scale)
    normals[i*4+2]=round(128+scale)
    normals[i*4+3]=255
  }
  function texture(data) {
    const map=new T.DataTexture(data,width,height)
    map.generateMipmaps=true
    map.minFilter=T.LinearMipmapLinearFilter
    map.magFilter=T.LinearFilter
    map.anisotropy=2
    map.needsUpdate=true
    return map
  }
  const finish=new T.DataTexture(pbr,48,24)
  finish.needsUpdate=true
  return new T.MeshStandardMaterial({
    vertexColors:true,side:T.DoubleSide,color:new T.Color().setScalar(255/197),
    map:texture(pixels),normalMap:texture(normals),normalScale:new T.Vector2(.62,.62),
    roughness:1,metalness:1,roughnessMap:finish,metalnessMap:finish
  })
}

let cloth
export function avatarMaterial() {
  return cloth??=generate()
}
