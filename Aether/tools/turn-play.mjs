import {chromium} from 'playwright'
import assert from 'node:assert/strict'
import {existsSync,mkdirSync,writeFileSync} from 'node:fs'
import {readSlot} from './read-slot.mjs'
import {createWorld,getPerson,advance} from '../src/sim.js'
import {pack,defaults,SAVE_KEY,unpack} from '../src/save.js'
const chrome=process.env.LOCALAPPDATA+'/ms-playwright/chromium_headless_shell-1234/chrome-headless-shell-win64/chrome-headless-shell.exe'
const browser=await chromium.launch(existsSync(chrome)?{executablePath:chrome}:{})
const url=process.argv[2]==='portable'?new URL('../에테르 섬.html',import.meta.url).href:process.argv[2]||'http://127.0.0.1:5275/'
const baseline=process.argv.includes('baseline')
const study=process.argv.includes('--study')
const memory=process.argv.includes('--memory')||study
const out='studio/turns/'+(study?(baseline?'old-rig/':'work-rig/'):memory?'하늘/':baseline?'before-':'')
mkdirSync(memory?out:'studio/turns',{recursive:true})
try{
  const page=await browser.newPage(memory?{viewport:{width:432,height:768},isMobile:true,hasTouch:true,deviceScaleFactor:study?1.5:2.5}:{viewport:{width:1366,height:768},hasTouch:true})
  page.setDefaultTimeout(18000)
  const errors=[]
  page.on('pageerror',e=>{errors.push(e.message);console.log(e.message.slice(0,90))})
  const first=createWorld(277);advance(first,346);assert.equal(first.era,1)
  await page.addInitScript(([key,value])=>{
    if(!localStorage.getItem(key))localStorage.setItem(key,value)
    if(sessionStorage.reset){localStorage.setItem(key,sessionStorage.reset);sessionStorage.removeItem('reset')}
    let now=1000
    const q=[]
    performance.now=()=>now
    window.requestAnimationFrame=f=>q.push(f)
    window.go=secs=>{while(secs>.00001){
      const d=Math.min(.125,secs)
      now+=1000*d
      q.splice(0).forEach(f=>f(now))
      secs-=d
    }}
  },[SAVE_KEY,pack(first,{...defaults,music:false,sfx:false,paused:true,offline:false})])
  const tick=dt=>page.evaluate(t=>window.go(t),dt)
  const btn=id=>page.locator('[data-act="'+id+'"]:visible').last()
  const click=async id=>{if(page.viewportSize().width<700)await btn(id).tap();else await btn(id).click();await tick(.25)}
  const snap=async name=>{await page.waitForTimeout(160);await tick(.125);await page.screenshot({path:out+name+'.png'})}
  const state=async()=>unpack(await readSlot(page)).w
  const home=page.locator('#household')
  const reset=async(at,seed=277)=>{
    const w=createWorld(seed);advance(w,at)
    await page.evaluate(v=>sessionStorage.reset=v,pack(w,{...defaults,music:false,sfx:false,paused:true,offline:false}))
    await page.reload();await page.waitForTimeout(360);await tick(.5)
  }
  const visit=async(id,key)=>{await click('people');await click('person:'+id);await click('home:'+key)}
  await page.goto(url,{timeout:60000});await page.waitForTimeout(360);await tick(.4)

  const watch=page.locator('#tracker')
  const trial=async name=>{
    await snap(name)
    console.log(name,'tracker',await watch.isVisible(),(await watch.innerText()).split('\n').join('/'))
  }
  if(memory){
    // Review an entire work cycle in the shipping camera, including the
    // bottom of the swing. Grab these frames from the running game canvas.
    const cycle=async id=>{
      const {image,motion}=await page.evaluate(()=>{
        const board=document.createElement('canvas'),world=document.querySelector('#world')
        const c=board.getContext('2d',{willReadFrequently:true})
        board.width=4*255;board.height=3*285
        let first,motion=0
        for(let k=0;k<12;k++){
          window.go(.15)
          const x=k%4*255,y=Math.floor(k/4)*285
          c.drawImage(world,.09*world.width,.15*world.height,.82*world.width,.69*world.height,x,y,254,284)
          const px=c.getImageData(x+50,y+42,154,158).data
          if(!first)first=px
          let changed=0
          for(let i=0;i<px.length;i+=4)if(Math.abs(px[i]-first[i])+Math.abs(px[i+1]-first[i+1])+Math.abs(px[i+2]-first[i+2])>60)changed++
          motion=Math.max(motion,changed/(px.length/4))
        }
        return {image:board.toDataURL('image/jpeg',.92).split(',')[1],motion}
      })
      writeFileSync(out+'poses-'+id+'.jpg',Buffer.from(image,'base64'))
      await page.screenshot({path:out+'whole-'+id+'.png'})
      console.log(id,'motion in centre',Math.round(motion*100)+'%')
      if(!baseline)assert(motion>.06,'no visible worker in centre')
    }
    const follow=async(id,at)=>{
      await reset(at,228)
      await click('people');await click('person:'+id);await click('follow:'+id)
      await click('witness:'+id);await click('pause');await tick(study?6.5:id===11?7.375:8.125)
      const caption=(await page.locator('#witness').innerText()).split('\n').join('/')
      console.log(caption)
      if(!baseline)assert(caption.includes(id===11?'서진/슬픔/수확하는 중/하늘아, 네가 심은 게 다 익었어.':'하늘/차분함/씨를 뿌리는 중/이제 비가 오면 좋겠어.'))
      if(study&&id===11&&!baseline){
        await tick(1)
        await click('pause')
        const frozen=(await state()).time
        const past=await page.locator('#witness .words').innerText()
        assert.equal(past,'하늘아, 네가 심은 게 다 익었어.')
        for(const [width,height] of [[320,568],[568,320],[1366,768],[432,768]]){
          await page.setViewportSize({width,height});await page.waitForTimeout(160)
          await tick(.8);await snap('remember-'+width)
          const words=page.locator('#witness .words')
          assert.equal(await words.innerText(),past)
          assert(await words.evaluate(el=>{
            const box=el.getBoundingClientRect()
            return box.bottom<=innerHeight&&box.left>=0&&box.right<=innerWidth&&el.scrollWidth<=el.clientWidth+1
          }))
          assert.equal((await state()).time,frozen)
        }
        console.log('Paused field close-up and captions fit 320, 568, 1366 and 432')
        // Reopen the original recorded instant for matched motion samples.
        await reset(at,228)
        await click('people');await click('person:'+id);await click('follow:'+id)
        await click('witness:'+id);await click('pause');await tick(6.5)
      }
      if(study)await cycle(id)
    }
    await follow(12,814);await snap('1-파종')
    await tick(3);await click('pause')
    assert.equal((await state()).homes[6].plot.farmerId,12)
    await reset(862,228)
    assert.equal(getPerson(await state(),12).diedAt,862)
    await visit(11,7);await click('story:11:12');await snap('2-이별')
    await follow(11,951);await snap('3-수확')
    await tick(3);await click('pause')
    const l=(await state()).logs.find(e=>e.homeId===7)
    assert.deepEqual([l.sowerId,l.personId,l.food],[12,11,30])
    await click('depart');await visit(11,7);await click('story:12:11');await snap('4-두사람')
    await page.reload()
    await page.waitForTimeout(310);await tick(.5)
    assert.deepEqual((await state()).logs.find(e=>e.homeId===7),l)
    await visit(11,7);await click('story:12:11')
    assert.match(await page.locator('#shared [data-kind=harvest]').first().innerText(),/하늘이 심은 곡식을 서진이 거뒀습니다. 식량 \+30/)
    console.log('After reload',await page.locator('#shared .milestones').innerText().then(s=>s.slice(0,150)))
    assert.deepEqual(errors,[])
  }else{
  await visit(17,1);await click('plot:1');await trial('first')
  await click('pause');await tick(4);await trial('pair')
  await tick(2);await trial('fruit')
  await tick(4.625);await page.waitForTimeout(230);await tick(.875)
  await click('pause');await trial('after')
  console.log('time',(await state()).time,'era',(await state()).era)
  if(baseline){
    await visit(17,1);await click('plot:1');await trial('reelected')
    await click('eras');await click('preview:8');await tick(.55);await click('leavePreview');await trial('previewed')
    await click('people');await click('person:17');await click('follow:17');await trial('child')
  }else{
    const tracking=async(act,era)=>{
      assert(await watch.isVisible())
      assert(await watch.locator('[data-act="'+act+'"]').isVisible())
      assert(await page.locator('.century').isHidden())
      if(era)assert((await page.locator('#eraArrival').innerText()).includes(era))
    }
    await tracking('home:1','청동기')
    assert.match(await watch.innerText(),/태오 → 하람/)
    await click('eras');await click('preview:8');await tick(.6);await click('leavePreview')
    await tick(.8);await trial('previewed');await tracking('home:1')
    assert.match(await watch.innerText(),/식량 \+31/)
    await click('home:1')
    assert.equal(await home.locator('.harvestPair canvas').count(),2)
    await snap('harvest')
    await click('story:17:1');await snap('story')
    const entry=page.locator('#shared [data-kind=harvest]')
    assert.match(await entry.innerText(),/태오가 심은 곡식을 하람이 거뒀습니다. 식량 \+31/)
    await click('pair:17:1');await tick(.6);await click('depart');await trial('return')
    await tracking('home:1')
    await page.reload();await page.waitForTimeout(360);await tick(.5)
    const saved=(await state()).logs.find(l=>l.homeId===1)
    assert.deepEqual([saved.sowerId,saved.personId,saved.food],[17,1,31])
    await click('logs');await click('story:17:1')
    assert.match(await entry.innerText(),/식량 \+31/)
    for(const [width,height,at,act,target,era] of [
      [320,568,354,'plot:1','home:1','청동기'],[568,320,354,'plot:1','home:1','청동기'],
      [568,320,354,'locate:1','home:1','청동기'],[390,844,354,'follow:17','watch:17','청동기'],
      [390,844,734,'plot:5','home:5','철기']
    ]){
      await page.setViewportSize({width,height});await reset(at)
      if(act.startsWith('follow')){await click('people');await click('person:17')}
      else await visit(17,at>600?5:1)
      await click(act);await click('pause');await tick(4);await click('pause')
      await tick(.7);await trial(act.replace(':','-')+'-'+width);await tracking(target,era)
      assert.equal((await state()).time,at+4.25)
      assert(await page.locator('#eraArrival').isVisible())
      const fits=await page.locator('#eraArrival').evaluate(el=>el.scrollWidth<=el.clientWidth&&el.scrollHeight<=el.clientHeight)
      assert(fits)
    }
    await reset(354)
    await click('pause');await tick(4);await click('pause')
    assert(await page.locator('.century').isVisible())
    await reset(961,228)
    await visit(11,7);await click('story:12:11');await snap('memory')
    assert.match(await entry.first().innerText(),/식량 \+30/)
    assert(await page.locator('#shared [data-kind=death]').isVisible())
    assert.deepEqual(errors,[])
    console.log('Era transitions, preview, harvest, family, reload and memorial passed')
  }
  }
}finally{await browser.close()}
