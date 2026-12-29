import assert from 'node:assert/strict'
import test from 'node:test'
import {Sound} from '../src/audio.js'

test('Muted walking and camera controls never create an audio output device',()=>{
  const old=globalThis.AudioContext
  let starts=0
  try{
    globalThis.AudioContext=class{constructor(){starts++;throw Error('No device')}}
    const audio=new Sound()
    audio.mute(true)
    for(let i=0;i<12;i++)audio.enable()
    assert.equal(starts,0)
    audio.mute(false)
    audio.enable()
    assert.equal(starts,1)
    assert.equal(audio.ctx,null)
  }finally{
    if(old===undefined)delete globalThis.AudioContext
    else globalThis.AudioContext=old
  }
})
