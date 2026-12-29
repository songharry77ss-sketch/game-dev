// Studio silhouettes use the unmodified player rig. The street frames use
// the actual game and normal inputs, independent of the studio renderer.
import {chromium} from 'playwright'
import {createServer} from 'vite'
import {mkdirSync,readFileSync,writeFileSync} from 'node:fs'
import assert from 'node:assert/strict'
const flag=s=>process.argv.includes('--'+s)
const out='tools/running/'+(flag('before')?'before':'after')
const baseline='tools/checkpoints/20261227-0254'
mkdirSync(out,{recursive:true})
const dev=await createServer({logLevel:'error',server:{host:'127.0.0.1',port:5211,watch:null,hmr:false},
  plugins:[{name:'study-base',enforce:'pre',
  transformIndexHtml:{order:'pre',handler(html){return flag('before')?readFileSync(baseline+'/index.html','utf8'):html}},
  transform(src,path){
    const match=path.match(/\/src\/([\w-]+\.(?:js|css))$/)
    if(flag('before')&&match&&!path.includes('/node_modules/'))return readFileSync(baseline+'/src/'+match[1],'utf8')
  }}]})
await dev.listen()
const url=dev.resolvedUrls.local[0]
const browser=await chromium.launch({channel:'chrome'})
try{
  const p=await browser.newPage({viewport:{width:1280,height:800},reducedMotion:'reduce'})
  const errors=[]
  p.on('pageerror',e=>{errors.push(e.message);console.log(e.message.slice(0,200))})
  await p.route('**/studio.html',r=>r.fulfill({body:'<!DOCTYPE html><body></body>',contentType:'text/html'}))
  await p.goto(url+'studio.html')
  const metrics=await p.evaluate(async()=>{
    const T=await import('/node_modules/three/build/three.module.js')
    const {makeAvatar}=await import('/src/avatar.js')
    const actor=makeAvatar()
    const bones=name=>actor.getObjectByName(name+'.R')
    const ankle=bones('ankle'),hand=bones('hand'),elbow=bones('elbow')
    const renderer=new T.WebGLRenderer({antialias:true})
    renderer.setSize(232,310)
    const scene=new T.Scene(),camera=new T.OrthographicCamera(-.78,.78,1.04,-1.04,.02,14)
    const light=new T.DirectionalLight(0xffe4c6,3.25)
    scene.background=new T.Color(0xa6b6c0)
    light.position.set(3,5,2)
    scene.add(new T.HemisphereLight(0xd0e4ff,0xffd5b9,1.62),light,actor)
    const sheet=document.createElement('canvas')
    sheet.width=6*232;sheet.height=3*310
    const ctx=sheet.getContext('2d')
    const tick=(speed,dt)=>{actor.userData.animate(dt,speed,true);actor.updateMatrixWorld(true)}
    const range=arr=>[Math.min(...arr),Math.max(...arr)].map(x=>+x.toFixed(3))
    const project=(node,x=0,y=0,z=0)=>new T.Vector3(x,y,z).applyMatrix4(node.matrixWorld)
    const reports={}
    for(const speed of [1.55,5.65]){
      for(let i=0;i<195;i++)tick(speed,1/120)
      const heel=[],handY=[],handX=[],elbowX=[],handZ=[],slip=[],arm=[],air=[]
      const toe=[[-.204,.014],[-.188,.007],[-.145,.002],[.066,.002],[.09,.005],[.097,.008]]
      let prev
      for(let i=0;i<480;i++){
        tick(speed,1/240)
        const samples=toe.map(([z,y])=>project(ankle,0,y-.094,z))
        const foot=samples.reduce((a,b)=>a.y<b.y?a:b)
        heel.push(foot.y)
        if(prev&&foot.y<.01&&prev[samples.indexOf(foot)].y<.01){
          const prevPoint=prev[samples.indexOf(foot)]
          slip.push(Math.abs(240*(foot.z-prevPoint.z)-speed))
        }
        prev=samples
        const h=project(hand),e=project(elbow)
        handY.push(h.y);handX.push(h.x);handZ.push(h.z);elbowX.push(e.x)
        arm.push(bones('elbow').rotation.x*180/Math.PI)
        air.push(foot.y>.013?1:0)
      }
      const avg=a=>a.reduce((v,k)=>k+v,0)/a.length
      reports[speed]={ground:range(heel),handY:range(handY),handX:range(handX),handZ:range(handZ),elbowX:range(elbowX),
        flex:range(arm),groundFraction:+(1-avg(air)).toFixed(3),meanSlip:+avg(slip).toFixed(3)}
    }
    for(let row=0;row<3;row++){
      const speed=row?5.65:1.55, dt=1/(row?1.7303:.98065)/6
      for(let i=0;i<180;i++) tick(speed,1/120)
      camera.position.set(row===2?1.8:4,.96,row===2?3.5:0)
      camera.lookAt(0,.96,0)
      for(let i=0;i<6;i++){
        for(let j=0;j<16;j++) tick(speed,dt/16)
        renderer.render(scene,camera)
        ctx.drawImage(renderer.domElement,i*232,row*310)
      }
    }
    return {reports,jpg:sheet.toDataURL('image/jpeg',.958).split(',')[1]}
  })
  console.log(metrics.reports)
  writeFileSync(out+'/poses.jpg',Buffer.from(metrics.jpg,'base64'))
  writeFileSync(out+'/metrics.json',JSON.stringify(metrics.reports,null,2))
  if(!flag('studio')){
    await p.addInitScript(()=>{
      localStorage.setItem('gangnam:mute','1')
      localStorage.setItem('gangnam:quality','high')
      let render,t=1000,hold=false
      const raf=window.requestAnimationFrame.bind(window)
      window.requestAnimationFrame=fn=>{if(!hold)return raf(()=>fn(t));render=fn;return 1}
      window.stopLoop=async()=>{hold=true;await new Promise(r=>raf(()=>raf(r)))}
      window.run=n=>{for(let i=0;i<n;i++)render(t+=1000/30)}
    })
    await p.goto(url)
    await p.waitForSelector('#loader',{state:'hidden',timeout:60000})
    await p.waitForTimeout(1000)
    await p.evaluate(()=>stopLoop())
    const id=async (n,name)=>{
      await p.evaluate(n=>run(n),n)
      await p.screenshot({path:out+'/'+name+'.jpg',quality:96})
    }
    await p.keyboard.press('h')
    await p.keyboard.down('Shift')
    await p.keyboard.down('w')
    await id(49,'run')
    await p.keyboard.up('w')
    await p.keyboard.down('d')
    await id(9,'corner')
    await id(20,'side')
    await p.keyboard.press('Space')
    await id(10,'jump')
    await p.keyboard.up('d')
    await p.keyboard.up('Shift')
    await id(55,'stop')
  }
  assert.deepEqual(errors,[])
}finally{await browser.close();await dev.close()}
