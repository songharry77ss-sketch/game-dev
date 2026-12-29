function outerwear(g,torso,id,width,head){
  const {jacket,skin,trim}=g.style
  const full=id===0||id===3
  const shell=id===0||id===2
  const shirt=[
    [-.073,.196,.139],[-.054,.197,.141],[-.035,.196,.14],[-.015,.205,.147],
    [.014,.207,.148],[.067,.197,.138],[.151,full?.186:.174,full?.134:.121],
    [.237,full?.189:.178,.13],[.301,.193,.142],[.373,.202,.147],
    [.418,.207,.14],[.46,.213,.124],[.488,.215,.112],[.509,.199,.101],
    [.534,.15,.087],[.561,.103,.072],[.574,.059,.056]
  ]
  // Compute seams, appliqués and clothing from the same surface. This keeps
  // the details sewn onto the curved panel even in a close conversation.
  function surface(a,y){
    const [w,d]=section(shirt,y),side=sin(a),face=cos(a)
    const ease=id===1?0:.34*(1-smoothstep(y,-.04,.13))*side**2
    const tension=abs(side)**1.5
    // The waist bunches against the rib knit. Two folds fan up from the
    // side of the belt, while the upper panel pulls towards the armhole.
    const lateral=abs(side),reach=smoothstep(lateral,.14,.85)
    const waist=.009*crease((y-.017+.024*sin(3*a+.8))/.014)
      +.007*crease((y-.086-.078*side+.026*sin(4*a))/.018)
      +.006*crease((y-.176+.116*lateral-.028*side-.015*face)/.015)*reach
    const dart=.16*tension+.022*side
    const shoulder=reach*(.008*crease((y-.244-dart)/.018)
      +.005*crease((y-.335-.57*dart+.021*face)/.014)
      +.004*crease((y-.511+.108*tension-.014*side)/.014))
    // Suppress large ripples along the centre fastening and under the
    // webbing. All appliqués, including the pocket, follow this indentation.
    const placket=(id===0||id===1||id===2)?max(0,face)**36:0
    const strap=face>0?clamp(.213-.79*y,-.145,.155):clamp(.378-1.17*y,-.145,.198)
    const pressure=id===0?Math.exp(-(((side*w*width-strap)/.035)**2))*smoothstep(y,.095,.171):0
    const pull=.0025*sin(10*a+6*y)+.0018*cos(17*a+sin(15*y)-3*y)
    const easeOut=smoothstep(y,-.053,.005)*(1-smoothstep(y,.475,.558))
    const give=id===1?.53:id===2?.61:1
    const wave=((pull+waist+shoulder)*give*(1-.53*placket)*(1-.7*pressure)-.0045*pressure)*easeOut
    const hem=id===1?0:(1-smoothstep(y,-.073,.033))*(.006*cos(3*a)+.004*sin(5*a-.43))
    const underarm=smoothstep(y,.16,.38)*(1-smoothstep(y,.39,.488))*tension*tension
    const neck=smoothstep(y,.461,.578)
    const binding=1-.19*Math.exp(-(((y+.033)/.009)**2))
    let shade=max(.4,.92+wave*23)*binding*(1-.46*underarm)*(1-.42*neck)*(1-.1*placket)
    if(id===0){
      shade*=1-.28*pressure
      shade*=1-.37*smoothstep(side,0,.37)*Math.exp(-(((y-.102)/.098)**2))*max(face,0)
      const raglan=(abs(side)*w*width-.135+.58*(y-.486))/.009
      shade*=1-.39*Math.exp(-raglan*raglan)*smoothstep(y,.404,.472)
    }
    if(id===3)shade*=1-.42*smoothstep(abs(side),.31,.6)
    if(id===2){
      const line=Math.sin(PI*(y+.037)/.085+.18*side)
      shade*=.68+.32*smoothstep(abs(line),.03,.51)
    }
    // Loft between the sewn channels, with narrow contact shadows in
    // each dimple. Keep X fixed for the strips sampled by front().
    const quilt=id===2?.011*abs(sin(PI*(y+.037)/.085+.18*side))**.7*(1-.65*placket):0
    return [side*w*width,y+hem,face*(d+wave+quilt)*(1+ease),shade]
  }
  function front(x,y,offset=.004){
    const w=section(shirt,y)[0]*width
    return surface(Math.asin(clamp(x/w,-.998,.998)),y)[2]+offset
  }
  function strip(points,w,color,lift=.004,emboss=.00075){
    const path=new T.CatmullRomCurve3(points.map(([x,y,z=0])=>new T.Vector3(x,y,z)))
    const n=max(6,Math.ceil(path.getLength()*119)),samples=path.getPoints(n)
    g.patch(torso,color,6,n,(u,v)=>{
      const i=Math.round(v*n),a=samples[max(0,i-1)],b=samples[min(n,i+1)],p=samples[i]
      const f=(u-.5)*w/max(.00001,hypot(b.x-a.x,b.y-a.y))
      const x=p.x+(b.y-a.y)*f,y=p.y-(b.x-a.x)*f
      const angle=Math.asin(clamp(x/(section(shirt,y)[0]*width),-.998,.998))
      const [,h,z,shade]=surface(angle,y)
      return [x,h,z+lift+emboss*sin(u*PI)+p.z,(.68+.32*sin(u*PI))*(.58+.48*shade)]
    },color===gold?3:1)
  }
  g.patch(torso,jacket,64,88,(u,v)=>surface((u*2-1)*PI,lerp(-.073,.574,v)),shell?4:1)
  const tail=id===3||id===4
  if(tail){
    g.patch(torso,id===3?0xc9c3b2:0x353038,56,6,(u,v)=>{
      const a=(2*u-1)*PI,[x,y,z,shade]=surface(a,-.073)
      const fall=(id===3?.039:.022)+.009*sin(4*a)+.007*cos(3*a)
      return [x*(.984-.024*v),y-fall+v*(fall+.018),z*(.97-.022*v),(.85-.54*v)*shade]
    })
  }
  // The throat narrows under the jaw. Skin follows the turn of the head
  // progressively, leaving its attachment at the clavicles in place.
  const build=[1.03,.91,.95,1.09,.92][id]
  g.patch(torso,skin,52,25,(u,v)=>{
    const a=2*PI*u,y=lerp(.512,.697,v),c=cos(a),s=sin(a)
    const tendon=Math.exp(-(((abs(s)-.21-.84*v)/.146)**2))*max(c,0)
    const throat=Math.exp(-(((v-.525)/.089)**2))*max(c,0)**10
    const shape=.0034*tendon+.0025*throat
    const lateral=.051*build+.035*(1-v)**3+.016*v**4+shape
    const depth=.052*build+.046*(v-.49)**2+shape
    const shade=(.34+.49*Math.exp(-(((v-.41)/.25)**2))+.065*tendon)
      *(1-.32*max(c,0)**2*smoothstep(v,.42,.65))
    return [s*lateral,y,c*depth+.014*v,shade,head,.86*smoothstep(v,.31,1)]
  },0)
  // A shallow oval stand with a turned-in edge. The front falls below
  // the throat and the rear rises above the nape.
  const neck=id===0?denim:id===3?jacket:id===1?0xe6d6b9:trim
  const tall=id===0||id===3,high=tall?.615:id===4?.603:.586
  function collar(u,v){
    const a=u*PI*2,face=max(0,cos(a)),fall=(tall?.042:id===4?.023:.017)*face**4
    const pleat=.002*sin(7*a+v*8)+.0016*cos(13*a+v*3)
    const turn=smoothstep(v,.74,1)
    const w=lerp(tall?.121:.094,id===4?.069:.084,v)+pleat-.028*turn
    const d=lerp(tall?.132:.11,id===4?.074:.085,v)+pleat-.028*turn
    const y=lerp(.531,high,min(1,v/.79))-fall-.009*turn+.003*sin(3*a+1)
    return [w*sin(a),y,d*cos(a)+.006,.87+pleat*26-.43*turn]
  }
  g.patch(torso,neck,56,16,collar,6)
  g.patch(torso,neck,56,3,(u,v)=>{
    const [x,y,z]=collar(u,0)
    const r=.7+.3*v
    return [x*r,y+.003*(1-v),z*r,.45+.25*v]
  })
  g.patch(torso,id===0?0x445068:id===4?jacket:neck,56,2,(u,v)=>{
    const [x,y,z]=collar(u,.677+v*.036)
    return [x*1.014,y,z*1.015,1.08]
  })
  if(id!==1){
    // Fold the bottom of the ribbing back under the sweatshirt.
    g.patch(torso,jacket,60,3,(u,v)=>{
      const [x,y,z]=surface(u*2*PI,-.073)
      const r=lerp(.72,1.017,v)
      return [x*r,y+.006*(1-v),z*r,.35+.32*v]
    })
    g.patch(torso,id===0?0x4e3932:jacket,60,6,(u,v)=>{
      const [x,y,z]=surface(u*2*PI,-.073+.037*v)
      return [x*1.017,y,z*1.018,.65+.15*v-.12*max(0,cos(v*PI*4))]
    },6)
    if(id===2)for(const s of both)strip([[s*.102,.527],[s*.149,.472],[s*.175,.413]],.0036,ink,.002)
  }
  if(id===0){
    // Waxed shoulder yoke and a storm flap with a second line of stitching.
    g.patch(torso,0x874531,60,14,(u,v)=>{
      const a=(2*u-1)*PI
      const [x,y,z,shade]=surface(a,lerp(.421+.025*sin(a)**2,.532,v))
      return [x*1.022,y,z*1.034,shade*(.69+.32*smoothstep(v,0,.25))]
    },4)
    for(const s of both){
      strip([[s*.01,.427],[s*.097,.433],[s*.154,.446]],.0018,0xc2805f,.007)
      strip([[s*.019,-.048],[s*.019,.516]],.017,0x8c4a2c,.006,.0017)
    }
    strip([[0,-.061],[0,.505]],.023,0x79391e,.007)
    strip([[0,-.062],[0,.505]],.011,0x2a2928,.0085)
    for(const s of both){
      strip([[s*.014,-.03],[s*.014,.49]],.0015,0xd2966b,.008)
      strip([[s*.142,.205],[s*.098,.084]],.022,0x803c22)
      strip([[s*.142,.205],[s*.098,.084]],.007,0x352c29,.006)
      strip([[s*.145,.206],[s*.101,.085]],.002,0xce8961,.009)
    }
    strip([[.048,.342],[.151,.337]],.104,0x8b4729,.004)
    strip([[.05,.345],[.148,.34]],.096,0xb5663d,.006,.003)
    strip([[.046,.384],[.155,.379]],.039,0x743c28,.011)
    strip([[.046,.391],[.155,.386]],.034,0xa55a35,.013,.002)
    strip([[.047,.378],[.154,.373]],.0016,0xe3a67e,.017)
    g.oval(torso,0x5b4b3c,.106,.386,front(.106,.386,.018),.006,.006,.003)
    for(let i=0;i<71;i++){
      const y=-.045+i*.0076
      g.box(torso,0xb5aca1,(i%2-.5)*.002,y,front(0,y,.01),.005,.003,.0018)
    }
    g.box(torso,0xa9afb5,0,.454,front(0,.454,.015),.013,.019,.01,.28)
    g.box(torso,0x393b40,0,.434,front(0,.434,.018),.008,.023,.004,.16)
    // One continuous webbing loop, from the front tab over the shoulder,
    // across the back and under the opposite arm to the side of the pouch.
    const strap=new T.CatmullRomCurve3([
      [.079,.152,.162],[.056,.193,.16],[.019,.242,.155],[-.027,.301,.156],
      [-.075,.361,.149],[-.118,.422,.129],[-.142,.476,.105],[-.149,.508,.081],
      [-.147,.533,.057],[-.146,.543,.031],[-.146,.546,0],[-.146,.543,-.031],
      [-.147,.533,-.057],[-.148,.508,-.081],[-.141,.47,-.107],[-.116,.43,-.129],
      [-.064,.376,-.148],[.001,.318,-.154],[.072,.257,-.137],[.133,.205,-.109],
      [.179,.174,-.072],[.202,.152,-.031],[.205,.142,.016],[.196,.137,.058],
      [.181,.134,.101],[.177,.132,.13]
    ].map(p=>new T.Vector3(...p)))
    const span=strap.getLength(),steps=Math.ceil(span/.01)
    const path=strap.getSpacedPoints(steps)
    const frames=path.map((p,i)=>{
      const tangent=path[min(i+1,steps)].clone().sub(path[max(i-1,0)]).normalize()
      const shoulder=smoothstep(p.y,.36,.449)*(1-smoothstep(p.y,.51,.54))
      const out=new T.Vector3(p.x*(3.6-shoulder),smoothstep(p.y,.443,.548),p.z*7.3)
      const across=tangent.clone().cross(out).normalize()
      const normal=across.clone().cross(tangent)
      return (x,z)=>p.clone().addScaledVector(across,x).addScaledVector(normal,z).toArray()
    })
    // Closed section with a rolled selvedge and two woven stitch lines.
    const web=[[-.023,-.001,.45],[-.022,.001,.74],[-.02,.002,.96],[-.018,.001,.62],
      [-.017,.0015,1.78],[-.016,.001,.87],[0,.002,.97],[.016,.001,.87],
      [.017,.0015,1.78],[.018,.001,.62],[.02,.002,.96],[.022,.001,.74],
      [.023,-.001,.45],[.021,-.003,.36],[-.021,-.003,.36],[-.023,-.001,.45]]
    g.patch(torso,0x292f38,web.length-1,steps,(u,v)=>{
      const [x,z,shade]=web[Math.round(u*(web.length-1))]
      return [...frames[Math.round(v*steps)](x,z),shade]
    })
    // Sewn return tab, captive ring and a double-bar length adjuster.
    const band=(color,start,end,w,z)=>{
      const first=Math.round(start*steps/span),count=max(1,Math.round((end-start)*steps/span))
      g.patch(torso,color,6,count*2,(u,v)=>{
        const f=first+v*count,i=Math.floor(f)
        const x=(2*u-1)*w,h=z+.0015*sin(u*PI)
        const a=frames[i](x,h),b=frames[i+1](x,h)
        return [...a.map((p,k)=>lerp(p,b[k],f-i)),.68+.32*sin(PI*u)]
      })
    }
    band(0x694333,.013,.064,.024,.004)
    band(0x181d23,.22,.253,.026,.003)
    const latch=(distance,wide)=>{
      const p=frames[Math.round(distance*steps/span)]
      const metal=wide?0x747777:0x9b8260
      const h=wide?.016:.008
      const before=frames[Math.round((distance-h)*steps/span)]
      const after=frames[Math.round((distance+h)*steps/span)]
      for(const s of both){
        const x=s*.025
        g.cord(torso,metal,[before(x,.005),p(x,.007),after(x,.005)],.0026)
      }
      for(const row of wide?[before,p,after]:[before,after]){
        g.cord(torso,metal,[row(-.025,.005),row(0,.009),row(.025,.005)],.0025)
      }
    }
    latch(.065,false)
    latch(.236,true)

    // The dome, outer pocket and both zips share the same rounded last.
    // Place the zip tape and sliders directly on it rather than on a plane.
    const bag=(x,y,z)=>[.107+x+.22*z,.107+y+.064*x,.147+z-.23*x]
    const radius=(a,b)=>max(0,1-abs(a)**5-abs(b)**5)**.2
    const dent=(x,y)=>.0017*sin(71*x+32*y)*cos(66*y)-.0012*cos(x*128-y*45)
    const faceAt=(x,y,lift=0)=>bag(x,y,.044*radius(x/.102,y/.079)+dent(x,y)+lift)
    const topAt=(x,z,lift=0)=>bag(x,.079*radius(x/.102,z/.044)+lift,z)
    g.patch(torso,0x252e37,40,20,(u,v)=>{
      const a=2*PI*(u-.5),h=PI*(v-.5)
      const soft=t=>Math.sign(t)*abs(t)**.4
      const x=.102*soft(sin(a))*soft(cos(h)),y=.079*soft(sin(h))
      const z=.044*soft(cos(a))*soft(cos(h))+dent(x,y)*max(0,cos(a))
      return [...bag(x,y,z),.82+.13*sin(6*a+3*h)+.11*sin(8*h-2*a)]
    },4)
    // Folded gusset and contrasting welts around the slip pocket.
    const pocket=(u,v,lift=0)=>{
      const x=(u*2-1)*(.081+.008*sin(v*PI))
      const y=lerp(-.061,.019,v)+.004*cos(2*PI*u)
      const puff=sin(u*PI)*sin(v*PI)
      return faceAt(x,y,.0015+.008*puff+lift)
    }
    g.patch(torso,0x303b46,24,14,(u,v)=>[
      ...pocket(u,v),.61+.35*sin(PI*u)*sin(PI*v)+.09*cos(15*u+6*v)
    ],4)
    for(const s of [0,1]){
      g.cord(torso,0x191e25,Array.from({length:7},(_,i)=>pocket(s,i/6,.0009)),.0019,1,6)
    }
    g.cord(torso,0x191e25,Array.from({length:9},(_,i)=>pocket(i/8,0,.001)),.0019,1,6)
    const zipAt=(u,top,offset,lift)=>{
      const x=(u*2-1)*.087
      return top?topAt(x,.006-offset,lift):faceAt(x,.026+.004*cos(PI*2*u)+offset,lift)
    }
    for(const top of [true,false]){
      g.patch(torso,0x14191e,40,4,(u,v)=>[
        ...zipAt(u,top,(v-.5)*.013,.002),.67+.28*abs(v*2-1)
      ],4)
      g.patch(torso,0x89867c,90,3,(u,v)=>[
        ...zipAt(u,top,(v-.5)*.0036,.0034),Math.round(u*90)%2?.27:1
      ],3)
      const u=top?.24:.87
      const p=zipAt(u,top,0,.005)
      g.box(torso,0x807869,...p,.012,top?.005:.009,top?.009:.005,0,.22,.064)
      const tab=top?[-.019,-.005,.025]:[.002,-.023,.004]
      const pull=t=>p.map((v,k)=>v+t*tab[k]+(k===2?.006*sin(t*PI):0))
      g.cord(torso,0xb59a72,[p,pull(.23),pull(.52)],.0017)
      g.box(torso,0x88583b,...pull(.81),.009,.021,.004,top?-.99:0,.22,top?-.62:.06)
    }
    g.patch(torso,0x906044,12,5,(u,v)=>[...pocket(.36+.28*u,.38+.25*v,.0014),.78+.18*sin(PI*v)])
    for(const u of [.383,.617])g.oval(torso,0xbda375,...pocket(u,.5,.002),.0015,.0015,.0012)
  }else if(id===1){
    g.patch(torso,0x4b333e,52,28,(u,v)=>{
      const a=(2*u-1)*PI,wave=.009*cos(8*a-2*v)+.004*sin(13*a+5*v)
      const w=lerp(.23,.18,v)+wave*(1-v),d=lerp(.177,.13,v)+wave*(1-v)
      return [sin(a)*w,lerp(-.191+.007*cos(5*a),.088,v),cos(a)*d,.89+wave*17]
    })
    strip([[0,.542],[0,.418]],.066,0xeee3c8)
    for(const s of both){
      const lapel=[[s*.076,.54],[s*.06,.48],[s*.038,.412],[0,.32]]
      strip(lapel,.051,0x885966,.008,.004)
      strip(lapel,.0026,trim,.013)
      strip([[s*.145,.146],[s*.082,.133]],.015,0x442038)
      strip([[s*.048,.517],[s*.029,.467],[0,.428]],.002,gold,.017)
    }
    g.oval(torso,gold,0,.419,front(0,.419,.02),.011,.015,.004)
    g.oval(torso,0x32786b,0,.419,front(0,.419,.023),.007,.011,.003)
    for(const y of [.315,.24,.165,.09])g.oval(torso,gold,0,y,front(0,y,.014),.01,.01,.005)
  }else if(id===3){
    // Cropped unzipped flight jacket. The front edges curl over a dark
    // facing. Both sides follow the underlying sweater's folded surface.
    function facing(a,v,lift=0){
      const y=lerp(-.042+.012*sin(4*a+.26*sin(a))+.01*sin(a),.541,v)
      const [x,h,z]=surface(a,y)
      const fold=.011*crease((y-.066+.045*sin(3*a))/.023)
        +.009*crease((y-.132-.093*sin(a*2))/.021)+.003*sin(12*a+8*y)
      const gather=smoothstep(v,.04,.115)*(1-smoothstep(v,.83,1))
      const depth=(.018+gather*(.009+fold))*(1-.35*smoothstep(v,.88,1))+lift
      const shade=(.92+fold*18)*(.69+.31*gather)*(1-.34*abs(sin(a))**6)
      return [x+depth*sin(a)*.7,h,z+depth*cos(a),shade]
    }
    function edge(s,v){
      return s*(.58+.064*sin(4*v+.57*s)+.029*cos(12*v+1.7*s)+.17*smoothstep(v,.79,1))
    }
    g.patch(torso,trim,72,76,(u,v)=>{
      const a=lerp(edge(1,v),2*PI+edge(-1,v),u)
      return facing(a,v)
    },4)
    // Keep the exposed binding, tape and metal teeth in separate ridges.
    for(const s of both){
      const tape=(c,lo,hi,rise,bulk,rows,kind=1)=>g.patch(torso,c,4,rows,(u,v)=>{
        const t=s===1?u:1-u
        const a=edge(s,v)+s*lerp(lo,hi,t)
        const lift=rise+bulk*(lo<-.02?t:sin(PI*t))
        const [x,y,z,b]=facing(a,v,lift)
        const teeth=kind===3?(Math.round(v*rows)%2?.42:1):1
        return [x,y,z,b*(.68+.32*sin(PI*u))*teeth]
      },kind)
      tape(0x171d23,-.102,.008,-.014,.018,76)
      tape(0x242935,0,.119,.003,.002,76)
      tape(0x92918a,.015,.037,.006,.0015,142,3)
      tape(0x656777,.089,.098,.005,.0005,76)
      g.patch(torso,0x232934,24,5,(u,v)=>{
        const b=.058*v,a=lerp(edge(s,b),PI*s,s===1?u:1-u)
        return facing(a,b,.003)
      },6)
      const pocket=(c,w,rise)=>g.patch(torso,c,6,21,(u,v)=>{
        const a=s*(.81+.29*v)+(u-.5)*w
        const [x,y,z,shade]=facing(a,.176+.207*v,rise+.002*sin(PI*u))
        return [x,y,z,shade*(.6+.4*sin(PI*u))]
      })
      pocket(0x1a222d,.16,.003)
      pocket(0x475260,.094,.005)
      const [px,py,pz]=facing(edge(s,.118),.118,.009)
      g.box(torso,0xa59b80,px,py,pz,.014,.026,.008,0,s*.48)
      g.box(torso,0x20242e,px,py-.019,pz+.004,.011,.027,.005,0,s*.48)
    }
    // A single gathered hood sweeps from the clavicles around the back,
    // with a folded rim, a shadowed lining and two independent drawcords.
    function hood(u,v){
      const a=(.18+1.64*u)*PI,c=cos(a),s=sin(a),back=(1-c)*.5
      const drape=sin(PI*v)
      const F=.009*sin(7*a+v*2)+.006*cos(11*a+5*v)+.004*sin(19*v+2*a)
      const w=lerp(.117,.105,v)+(.054+F)*drape
      const d=lerp(.146,.111,v)+(.049+F)*drape
      const low=.501-.111*back**3+.011*cos(3*a)
      const high=.562+.085*back+.011*sin(a*3)
      return [s*w,lerp(low,high,v),c*d+.023-.03*back,(.63+.33*v+F*19)*(.71+.29*drape)]
    }
    g.patch(torso,jacket,60,24,hood)
    g.patch(torso,0x233b42,60,5,(u,v)=>{
      const [x,y,z]=hood(u,1)
      return [x*(1-v*.4),y-.071*v,z*(1-v*.36),.84-.51*v]
    })
    for(const r of [.89,.96])g.patch(torso,r>.9?0x50757a:0x27474c,60,4,(u,v)=>{
      const [x,y,z,shade]=hood(u,r+v*.038)
      return [x*1.011,y,z*1.012,shade]
    })
    for(const s of both){
      const rim=s===1?0:1
      g.cord(torso,0x365962,Array.from({length:10},(_,i)=>hood(rim,i/9).slice(0,3)),.009)
      const [cx,cy,cz]=hood(rim,.44)
      g.shape(torso,new T.TorusGeometry(.007,.002,5,18),0x98958b,cx,cy,cz+.003,1,1,1)
      const h=.286+.028*s
      g.cord(torso,0x202c31,[[cx,cy,cz+.008],[s*.063,.464,.162],[s*.058,.368,.173],[s*.061,h,.17]],.0039)
      g.bar(torso,0xb5ae99,[s*.061,h,.17],[s*.061,h-.022,.17],.0038)
      strip([[s*.093,.526],[s*.079,.467],[s*.055,.405],[0,.345]],.0052,gold,.014,.002)
      strip([[s*.05,.167],[s*.077,.101],[s*.111,.071]],.013,0x29494f)
      strip([[s*.05,.167],[s*.077,.101],[s*.111,.071]],.002,0x608285,.006)
    }
    strip([[-.05,.167],[.05,.167]],.006,0x32555b)
    g.oval(torso,gold,0,.336,front(0,.336,.021),.018,.018,.004)
    g.oval(torso,0x88652d,0,.336,front(0,.336,.025),.012,.012,.002)
  }else if(id===4){
    // Contrasting side panels, double piping and a stitched collegiate number.
    for(const s of both){
      g.patch(torso,0x532a35,15,55,(u,v)=>{
        const a=1.55*s+(u-.5)*1.28
        const [x,y,z,b]=surface(a,lerp(-.035,.414,v))
        return [x*1.016,y,z*1.028,b]
      })
      strip([[s*.075,.538],[s*.04,.496],[0,.46]],.029,0x4d2532,.005)
      strip([[s*.075,.538],[s*.04,.496],[0,.46]],.012,trim,.007)
      strip([[s*.101,.545],[s*.137,.524],[s*.17,.489]],.018,0x532a35)
      strip([[s*.101,.545],[s*.137,.524],[s*.17,.489]],.006,trim,.008)
      const seam=[[s*.143,.39],[s*.127,.227],[s*.139,.097],[s*.148,-.018]]
      strip(seam,.006,0xb3716b,.006)
      strip(seam,.002,0xcc9284,.007)
    }
    // A shield patch sits on the chest, following the panel's curvature.
    // Both its piping and the embroidered star deform with the shoulder.
    for(const [r,color,h] of [[1,0x401e2d,.004],[.92,trim,.005],[.8,0x492638,.006]]){
      g.patch(torso,color,14,10,(u,v)=>{
        const f=u*2-1,x=.089+r*.029*f*(1-.22*(1-v)**4)
        const y=.427+r*(.026*(v*2-1)-.01*(1-f*f)*(1-v)**2+.002*f*f*v)
        return [x,y,front(x,y,h),.92+.13*cos(f*PI)]
      },6)
    }
    g.patch(torso,0xe8ba69,10,3,(u,v)=>{
      const a=PI*.5-u*PI*2,r=(Math.round(10*u)%2?.007:.017)*(.01+.99*v)
      const x=.089+r*cos(a),y=.428+r*sin(a)
      return [x,y,front(x,y,.008),1-.27*v]
    },6)
    for(const [color,w,h] of [[0x522030,.025,.004],[trim,.017,.007]]){
      strip([[-.038,.382],[.036,.382]],w,color,h)
      strip([[.03,.385],[-.02,.258]],w*1.22,color,h)
    }
    g.patch(torso,0x462636,56,3,(u,v)=>{
      const [x,y,z]=surface(u*PI*2,lerp(-.063,-.055,v))
      return [x*1.028,y,z*1.026]
    },6)
    for(const s of both){
      strip([[s*.084,.172],[s*.135,.225]],.008,0x672735,.006)
      strip([[s*.084,.172],[s*.135,.225]],.002,0x401e26,.007)
    }
  }else{
    g.oval(torso,trim,0,.325,-.147,.17,.235,.098)
    strip([[0,-.062],[0,.523]],.016,ink)
    for(const s of both){
      strip([[s*.129,.534],[s*.115,.433],[s*.134,.257],[s*.161,.143]],.037,trim,.008,.004)
      strip([[s*.129,.534],[s*.115,.433],[s*.134,.257],[s*.161,.143]],.004,0x566573,.013)
      strip([[s*.108,.184],[s*.08,.063]],.009,0x253549)
    }
    strip([[.029,.404],[.081,.396]],.014,ink)
    strip([[.034,.404],[.052,.401]],.007,0xf9979c,.006)
  }
}

function trousers(g,thigh,shin,torso,id){
  const fit=[1,.9,.96,1.06,.96][id],s=Math.sign(thigh.position.x)
  const joggers=id===3,jeans=id===4
  const bottom=joggers?-.748:-.773
  const cut=[[bottom,joggers?.055:.075,joggers?.064:.089],[-.724,joggers?.057:.074,joggers?.066:.087],
    [-.703,.078,.087],[-.679,.079,.089],[-.625,.071,.082,-.008],
    [-.539,.076,.086,-.008],[-.456,.077,.089,.007],[-.414,.077,.091,.006],
    [-.357,.081,.093],[-.191,.087,.106],[-.109,.084,.101],
    [-.074,.081,.094],[-.044,.077,.084],[0,.065,.071]]
  function leg(a,y,extra=0){
    const [w,d,off]=section(cut,y)
    const side=sin(a)*s,front=cos(a)
    // The cloth spanning the patella is taut. Excess cloth sits in a
    // pair of crossing folds behind it, tapering away at the side seam.
    const rise=sin(a*3+s)*.01
    const back=max(0,-front),cap=max(0,front)**2*Math.exp(-(((y+.425)/.057)**2))
    const knee=.005*crease((y+.352-.055*side+rise)/.021)
      +.008*crease((y+.406+.044*side+.013*s*front)/.016)
      +.007*crease((y+.464-.041*side+.01*sin(3*a))/.017)
      -.004*back*crease((y+.431+.011*side)/.013)
    const stack=.009*crease((y+.684+.012*sin(3*a)+.021*side)/.014)
      +.007*crease((y+.647-.027*side+rise)/.017)
      +.004*crease((y+.584+.045*side+.028*front)/.021)
    const free=smoothstep(y,bottom+.015,bottom+.063)*(1-smoothstep(y,-.255,-.104))
    const outside=max(0,side)**5
    const bias=.005*crease((y+.243+.056*side)/.022)
      +.004*crease((y+.185-.055*side+.009*s)/.013)*max(front,0)
    const seam=outside*.0018*sin(76*y+2*s)*cos(a*3+1.3*s)
    const ripple=(knee*(.8+.4*back-.45*max(0,front))+.83*stack+bias+seam
      +.0025*cos(6*a+8*y)+.0018*sin(11*a+11*y))*free
    // Lock the waistband to the shirt. Gradually hand the fabric back to
    // the thigh below the hem, even at full stride.
    const hip=y>-.34
    // Keep the shin's influence at zero before ownership transfers to the
    // pelvis. A flatter centre distributes compression behind the joint.
    const halfBend=.081+.016*back
    const bend=clamp(.5-(y+.425+.012*back)/(2*halfBend),0,1)
    const weight=smoothstep(bend,0,1)+3.1*back*(bend*(1-bend))**2*(1-2*bend)
    const k=hip?smoothstep(y,id===1?-.34:-.315,id===1?-.194:-.108):weight
    const occlusion=(1-.48*max(0,-side)**2*smoothstep(y,-.57,-.11))*(1-.48*smoothstep(y,-.18,-.078))
    const wash=jeans?.19*max(0,front)*smoothstep(y,-.62,-.42)+.13*cap+.054*outside:0
    const shade=max(.25,.88+wash+ripple*28-.16*back*Math.exp(-(((y+.43)/.043)**2)))
    return [(w*fit+ripple+extra)*sin(a),y,(d*fit+ripple+extra)*front+off+.006*cap,
      shade*occlusion,hip?torso:shin,k]
  }
  stitchedPanel(g,thigh,g.style.pants,s,86,(a,v,lift)=>leg(a,lerp(bottom,0,v),lift),jeans?5:1)
  const trim=(color,y,h,offset,kind)=>g.patch(thigh,color,28,4,(u,v)=>leg((u*2-1)*PI,y+h*v,offset),kind)
  trim(joggers?0x242429:g.style.pants,bottom,joggers?.041:.024,.0019,joggers?6:1)
  trim(jeans?0x796550:0x212126,bottom+.016,.002,.0028,1)
}

function sleeve(g,upper,fore,torso,s,id){
  const fit=[1,.84,.94,1.075,.92][id],color=id===2||id===3?g.style.trim:g.style.jacket
  const shell=id===0||id===3
  const cuff=[0x393431,0x442c37,g.style.trim,0x222935,0x552934][id]
  const cut=[[-.561,.039,.041],[-.549,.042,.043],[-.512,.043,.046],[-.496,.054,.055],
    [-.468,.063,.067],[-.404,.066,.072],[-.358,.071,.075],[-.302,.076,.078],
    [-.248,.071,.077],[-.131,.077,.081],[-.064,.078,.085],[-.023,.075,.084],
    [.001,.068,.077],[.018,.06,.069],[.032,.05,.057],[.047,.034,.039],[.059,.016,.023],[.066,.001,.002]]
  function surface(u,y,offset){
    const a=(u*2-1)*PI,[w,d]=section(cut,y)
    const cap=smoothstep(y,-.042,.069)
    const side=sin(a)*s,face=cos(a)
    // Carrying arm: a compressed crook, a rounded outside elbow and
    // ridges meeting the seam on the forearm. Keep the cuff close-fitting.
    const inside=max(0,face),outside=max(0,-face)
    const fold=Math.exp(-(((y+.298)/.061)**2))
    const slack=smoothstep(y,-.512,-.472)*(1-smoothstep(y,-.049,.022))
    const crook=inside*(s>0?1:.59)
    const elbow=.008*crease((y+.31+.048*side+.011*sin(3*a))/.015)
      +.007*crease((y+.256-.041*side+.01*s*face)/.015)
      +.007*crease((y+.359-.034*side-.012*face)/.015)
    const gathers=.008*crease((y+.475+.017*side+.011*cos(a*3))/.013)
      +.006*crease((y+.416-.039*side+.011*sin(a*3))/.017)
      +.005*crease((y+.159+.057*side+.024*cos(a*2))/.018)
    const shoulder=(.006*crease((y+.099+.071*side+.01*s*face)/.014)
      +.004*crease((y+.07-.045*face+.031*side)/.013))*(1-.7*max(0,side))
    const seam=y+.026+.012*face-.018*side
    const welt=.0022*crease(seam/.008)
    const r=slack*(.0021*cos(8*a+16*y)
      +(elbow*(.8+.47*crook-.48*outside)+gathers+shoulder)*(shell?1:.78))+welt
    const pad=fold*(s>0?.009:.005)
    const x=s*(.024*smoothstep(y,-.55,-.42)-.058*cap)+sin(a)*(w*fit+r+offset+.44*pad)
    const z=face*(d*fit+r+offset+pad*(outside-1.55*inside))
    const bi=y<-.16?fore:torso
    // Broaden the flexor side of the bend to avoid the inner faces
    // rolling over one another when a prop is raised to the mouth.
    const halfBend=.083+.054*inside
    const bend=clamp(.5-(y+.298)/(2*halfBend),0,1)
    const blend=y<-.16?smoothstep(bend,0,1)+3.5*inside*(bend*(1-bend))**2*(1-2*bend)
      :smoothstep(y,-.105,.032)*(.91-.09*side)
    const shade=max(.24,.91+27*r)*(1-.46*fold*crook)*(1-.44*max(0,-side))
      *(1-.25*Math.exp(-(((seam-.009)/.007)**2)))*(1-.19*Math.exp(-(((y+.506)/.008)**2)))
    return [x,y,z,shade,bi,blend]
  }
  const panel=(color,start,end,offset,rows,kind=1)=>g.patch(upper,color,28,rows,(u,v)=>surface(u,lerp(start,end,v),offset),kind)
  stitchedPanel(g,upper,color,s,84,(a,v,lift)=>surface(.5+a/(2*PI),lerp(-.561,.066,v),lift),shell?4:1)
  panel(cuff,-.561,-.509,.0016,5,6)
  g.patch(upper,cuff,28,3,(u,v)=>surface(u,-.561+(1-v)*.012,lerp(-.026,.0016,v)))
  panel(color,-.516,-.512,.0021,2)
  if(id===4){
    for(let i=0;i<2;i++){
      panel(g.style.trim,-.144+.016*i,-.135+.016*i,.0027,3)
      panel(g.style.trim,-.553+.01*i,-.548+.01*i,.0024,2)
    }
  }
  if(shell){
    if(s===-1){
      const label=(c,base,h,w,z)=>g.patch(upper,c,9,7,(u,v)=>{
        const a=-1.01+(u-.5)*w
        return surface(.5+a/(2*PI),base+h*v,z)
      })
      label(0x232a2d,-.142,.058,.85,.004)
      label(id===0?0xdda66d:0x9aa5a6,-.119,.009,.56,.005)
      label(0x7c8284,-.129,.003,.43,.005)
    }
  }
}
