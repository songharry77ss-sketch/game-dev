// The lines currently have subtitles and no recorded dialogue. Derive a
// silent performance from the written syllables, independent of scene time.
const vowelGap=[.94,.67,.92,.64,.83,.55,.85,.58,.56,.72,.59,.52,.54,.46,.64,.54,.44,.5,.37,.41,.42]
const rounded=[0,0,.08,.05,.09,0,.15,.09,.97,.74,.62,.61,.88,1,.82,.7,.76,.96,.24,.18,0]
const clamp=t=>Math.min(1,Math.max(0,t))
function ease(t){
  const s=clamp(t)
  return s*s*(3-2*s)
}
export const replySeconds=2.45

export function planLine(text){
  const keys=[]
  let t=0,emphasis=1
  for(const ch of text){
    const code=ch.charCodeAt(0)-0xac00
    if(code<0||code>11171){
      if(ch===' '){t+=.21;emphasis=Math.max(.46,emphasis)}
      else if('?!…,.;'.includes(ch)){
        const last=keys.at(-1)
        if(last)last.accent=Math.max(last.accent,ch==='!'?1:ch==='?'?.8:.43)
        t+=ch===','?1.13:1.92
        emphasis=.87
      }
      continue
    }
    const onset=Math.floor(code/588),vowel=Math.floor(code/28)%21,coda=code%28
    const closed=onset===6||onset===7||onset===8||onset===17 // ㅁ ㅂ ㅃ ㅍ
    const end=coda===16||coda===17||coda===26
    const length=.89+(coda?.18:0)+.17*emphasis
    keys.push({t:t+.52*length,length,closed,end,open:vowelGap[vowel],round:rounded[vowel],accent:emphasis})
    emphasis*=.39
    t+=length
  }
  // Leave time for a soft closure on both ends, even when E is repeated.
  return {keys,rate:(t+.85)/replySeconds}
}

export function sampleLine(plan,seconds,out){
  let weight=0,gap=0,round=0,accent=0,seal=0
  if(plan&&seconds>0&&seconds<replySeconds){
    const t=seconds*plan.rate-.41
    for(const key of plan.keys){
      const dt=t-key.t
      if(dt>2.9)continue
      if(dt< -2.1)break
      // Adjacent syllables share the same movement of the jaw. Lips
      // anticipate a rounded vowel and close before a bilabial consonant.
      const phase=dt/key.length
      const w=1-ease(Math.abs(phase)/1.04)
      gap+=key.open*w
      weight+=w
      round+=key.round*(1-ease(Math.abs(phase+.12)/1.08))
      if(key.closed)seal=Math.max(seal,1-ease(Math.abs(phase+.44)/.43))
      if(key.end)seal=Math.max(seal,1-ease(Math.abs(phase-.48)/.39))
      accent=Math.max(accent,key.accent*(1-ease(Math.abs(dt-.28)/2.55)))
    }
  }
  out.open=clamp(gap/Math.max(1,weight))*(1-.965*seal)*(.81+.19*accent)
  out.round=clamp(round)*(1-.62*seal)
  out.seal=seal
  out.accent=accent
  return out
}
