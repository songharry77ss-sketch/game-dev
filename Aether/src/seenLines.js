import {yearOf,seasonOf,SEASONS} from './sim.js'

// This belongs to one visit through the lens, never to a save slot.
// Do not retain a live person, an entire canvas, or unpublished dialogue.
const limit=64
function add(scene,w,entry){
  const time=w.time
  const rows=scene.lines??=[]
  rows.push({...entry,era:w.era,date:yearOf(time)+'년 '+SEASONS[seasonOf(time)]})
  if(rows.length>limit)rows.shift()
}

export function seenNews(scene,w,item){
  if(scene.lines?.at(-1)?.key===item.key)return
  add(scene,w,{kind:'news',key:item.key,title:item.title,words:item.detail})
}

export function seenLine(scene,w,actor,kind,words){
  if(!words)return
  const {id,name,age,job,sex,activity}=actor.p
  const rows=scene.lines
  // A milestone can appear without a change in the spoken line.
  let i=(rows?.length||0)-1
  while(i>=0&&rows[i].kind==='news')i--
  const last=rows?.[i]
  if(last?.person.id===id&&last.person.name===name&&last.kind===kind&&last.words===words&&last.era===w.era)return
  const {expression,speaking,listening,lesson,mentorJob}=actor.face||{}
  add(scene,w,{kind,words,person:{id,name,age,job,sex,activity},face:{time:w.time,expression,speaking,listening,lesson,mentorJob}})
}
