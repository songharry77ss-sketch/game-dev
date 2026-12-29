// End-to-end route using only keys, pointer clicks and the visible HUD.
// node Ithaca/Tests/arena-story.cjs [--cpu]
const { chromium } = require('playwright');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const { tmpdir } = require('node:os');
const { resolve } = require('node:path');
const { pathToFileURL } = require('node:url');
const source = resolve(__dirname,'../Troy-3D.html');
const output = fs.mkdtempSync(resolve(tmpdir(),'ithaca-route-'));
const cpu = process.argv.includes('--cpu');
const start = Date.now();
const log = (...args)=>console.log('['+((Date.now()-start)/1000).toFixed(1)+'s]',...args);

// Read a complete standalone build in case the author regenerates it mid-run.
async function snapshot() {
  const copy = resolve(output,'Troy-3D.html');
  for(let attempt=0;attempt<12;attempt++) {
    const data=fs.readFileSync(source);
    if (data.length>100000 && data.subarray(-128).toString().includes('</html>')) {
      fs.writeFileSync(copy,data);
      log('Build',data.length,'bytes. Temporary captures:',output);
      return copy;
    }
    await new Promise(done=>setTimeout(done,250));
  }
  throw Error('Incomplete Troy-3D.html');
}

async function play(file,software) {
  const browser = await chromium.launch({
    channel:'msedge', headless:true,
    args:software?['--enable-unsafe-swiftshader','--use-angle=swiftshader']:[]
  });
  const page = await browser.newPage({viewport:{width:880,height:510}});
  page.setDefaultTimeout(30000);
  const errors=[];
  page.on('pageerror',err=>{ errors.push(err.message); log('Page error:',err.message); });
  page.on('console',msg=>{ if(msg.type()==='error') log('Console:',msg.text().slice(0,350)); });
  const shot=async name=>{
    const path=resolve(output,name+'.jpg');
    await page.screenshot({path,type:'jpeg',quality:88,timeout:30000});
  };
  // Every observation below reads the player's interface, never scene state.
  const hud=()=>page.evaluate(()=>{
    const byId=id=>document.getElementById(id);
    const marker=byId('waypoint').getBoundingClientRect();
    const context=byId('context');
    const pct=id=>Math.round(100*byId(id).getBoundingClientRect().width/byId(id).parentElement.clientWidth);
    return {
      mode:document.body.dataset.mode, goal:byId('goal').innerText,
      prompt:context.getClientRects().length?context.innerText:'',
      waypoint:marker.width?byId('waypoint').innerText:'',
      dx:marker.width?Math.round(marker.left+marker.width/2-innerWidth/2):0,
      y:Math.round(marker.top), hp:pct('hp'), stamina:pct('sp'),
      enemies:['e0','e1'].map(id=>byId(id).getBoundingClientRect().width?
        Math.round(100*byId(id).lastElementChild.getBoundingClientRect().width/byId(id).clientWidth):0),
      fps:byId('performance').innerText.split('\n')[0]
    };
  });
  const key=page.keyboard;
  const mode=name=>page.locator('body[data-mode="'+name+'"]').waitFor({timeout:60000});
  const waitPrompt=async pattern=>{
    await page.locator('#context').filter({hasText:pattern}).waitFor();
    log('Prompt:',(await hud()).prompt);
  };
  const held=new Set();
  const change=async (code,down)=>{
    if (held.has(code)===down) return;
    if (down) {await key.down(code);held.add(code);}
    else {await key.up(code);held.delete(code);}
  };
  const release=async()=>{for(const code of held) await change(code,false);};

  async function battle() {
    for(let attempt=0;attempt<3;attempt++) {
      const entered=Date.now();
      await change('w',true);
      await page.waitForTimeout(410);
      await change('w',false);
      let lastLog=0, presses=0;
      const seen=[false,false];
      while(Date.now()-entered<95000) {
        const s=await hud();
        s.enemies.forEach((pct,i)=>{ if(pct>0) seen[i]=true; });
        if (s.mode==='lost') break;
        if (/다몬/.test(s.goal)) {
          assert.ok(s.hp>0,'The hero must survive the fight');
          assert.deepEqual(seen,[true,true],'Both enemy bars must have appeared');
          assert.deepEqual(s.enemies,[0,0],'Both enemies must be gone');
          log('Duel cleared', {attempt:attempt+1,presses,hp:s.hp,fps:s.fps});
          return;
        }
        assert.equal(s.mode,'play','Unexpected mode in combat');
        if(Date.now()-lastLog>4000) {
          log('Duel', {hp:s.hp, stamina:s.stamina, enemies:s.enemies, fps:s.fps});
          lastLog=Date.now();
        }
        // A short burst of light strikes leaves room to regenerate stamina.
        if(s.stamina>11 || presses<3) {
          await key.press(attempt===1 && presses%5===0 ? 'q':'j');
          presses++;
        }
        await page.waitForTimeout(125);
      }
      const end=await hud();
      if (end.mode!=='lost') throw Error('Combat stalled: '+JSON.stringify(end));
      log('Defeated, retry',attempt+1);
      await shot('defeat-'+attempt);
      await page.locator('#continue').click();
      await mode('play');
    }
    throw Error('Three combat losses');
  }

  async function approach(label) {
    const began=Date.now();
    let logAt=0;
    try {
      while(Date.now()-began<90000) {
        const s=await hud();
        assert.equal(s.mode,'play','Unexpected mode while walking');
        if (s.prompt) {
          log('Reached',label,s.prompt);
          return;
        }
        if (Date.now()-logAt>3500) {
          log('Walking to',label,{marker:s.waypoint,dx:s.dx,y:s.y,fps:s.fps});
          logAt=Date.now();
        }
        // The shoulder camera offsets the hero slightly left of centre.
        const x=s.dx+17;
        const turn=Math.abs(x)>24;
        await change('a',turn && x<0);
        await change('d',turn && x>0);
        await change('w',Math.abs(x)<130);
        await page.waitForTimeout(80);
      }
      throw Error('No interaction prompt at '+label);
    } finally {await release();}
  }

  try {
    log('Opening Edge',software?'software rendering':'default rendering');
    await page.goto(pathToFileURL(file).href,{timeout:75000});
    await mode('ready');
    await key.press('F3');
    await page.locator('#enter').click();
    await mode('play');
    await page.waitForTimeout(500);
    await shot('01-beach');
    await battle();
    await page.locator('#waypoint').filter({hasText:/다몬/}).waitFor();
    await shot('02-victory');
    await approach('다몬');
    await waitPrompt(/0\s*\/\s*2/);
    await shot('03-signal');
    await page.locator('#context').click();
    await waitPrompt(/1\s*\/\s*2/);
    await key.press('e');
    await waitPrompt(/밧줄/);
    await change('e',true);
    await page.locator('#goal').filter({hasText:/승선/}).waitFor();
    await release();
    log('Damon freed');
    await shot('04-freed');
    await approach('승선');
    await waitPrompt(/승선/);
    await shot('05-ship');
    await change('e',true);
    await mode('won');
    await release();
    const ending=await page.locator('#story').innerText();
    assert.match(ending,/다몬/);
    assert.match(ending,/집으로/);
    await shot('06-ending');
    assert.deepEqual(errors,[]);
    log('PASS',ending.replace(/\s+/g,' '));
  } catch(err) {
    log('Stopped at',await hud().catch(()=>null));
    await shot('failure').catch(()=>{});
    throw err;
  } finally { await browser.close(); }
}

(async()=>{
  const file=await snapshot();
  try {await play(file,cpu);}
  finally { fs.rmSync(file,{force:true}); }
})().catch(err=>{console.error(err);process.exitCode=1;});
