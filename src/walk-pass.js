// Print only the stories earned at the instant of the click. Never put
// a player name, local path, browser identifier or unseen line on the pass.
export async function saveWalkPass(entries,street){
  const count=entries.filter(e=>e.line).length
  if(!count)return
  await Promise.all(entries.map(e=>e.portrait.decode()))
  await document.fonts.ready
  const canvas=document.createElement('canvas')
  canvas.width=1080;canvas.height=1920
  const c=canvas.getContext('2d',{alpha:false})
  const ink='#101b2d',gold='#ffd03c',white='#faf8f3',aqua='#76edcb'
  const hangul=(size,bold=700)=>bold+' '+size+'px "Noto Sans KR Variable",sans-serif'
  const display=size=>'italic 800 '+size+'px "Barlow Condensed",sans-serif'
  function label(text,x,y,font,color,width,align='left'){
    c.fillStyle=color;c.font=font;c.textAlign=align
    c.fillText(text,x,y,width)
  }
  function block(x,y,w,h,r,color){
    c.fillStyle=color;c.beginPath();c.roundRect(x,y,w,h,r);c.fill()
  }
  function quote(text,x,y){
    const words=('“'+text+'”').split(' ')
    c.font=hangul(33,600)
    const total=c.measureText(words.join(' ')).width
    // Split at the most balanced word boundary without breaking a word.
    let at=words.length,score=Infinity
    if(total>666)for(let j=1;j<words.length;j++){
      const w=c.measureText(words.slice(0,j).join(' ')).width
      const cost=Math.abs(total/2-w)+(/[.!?]$/.test(words[j-1])?0:70)
      if(cost<score){score=cost;at=j}
    }
    label(words.slice(0,at).join(' '),x,y,hangul(33,600),ink,666)
    if(at<words.length)label(words.slice(at).join(' '),x,y+49,hangul(33,600),ink,666)
  }
  block(0,0,1080,1920,0,ink)
  if(street?.naturalWidth){
    c.drawImage(street,0,0,1080,608)
    const veil=c.createLinearGradient(0,0,0,608)
    veil.addColorStop(0,'#0c17274d');veil.addColorStop(.24,'#0c172759')
    veil.addColorStop(.68,'#101b2de9');veil.addColorStop(1,ink)
    c.fillStyle=veil;c.fillRect(0,0,1080,608)
  }
  block(42,18,173,58,8,'#0c1626f2');block(48,24,46,46,3,gold)
  label('11',71,60,display(38),ink,42,'center')
  label('강남역',108,58,hangul(28,850),white,95)
  label('나의 산책 수첩',62,351,hangul(91,900),white,706)
  label(count+' / 5',1010,351,display(92),gold,224,'right')
  label(count===5?'다섯 사람의 이야기를 모두 모았어요.':'한 사람과 11m씩, 같이 걸으며 들은 이야기',67,425,hangul(34,600),white,940)
  for(const [i,e] of entries.entries()){
    const y=494+239*i,done=!!e.line
    block(60,y,960,218,24,done?white:'#213046')
    const x=182,cy=y+109
    c.save()
    c.beginPath();c.arc(x,cy,83,0,2*Math.PI);c.clip()
    if(done)c.drawImage(e.portrait,x-83,cy-83,166,166)
    else{
      c.fillStyle=ink;c.fillRect(x-83,cy-83,166,166)
      label('0'+(i+1),x,cy+23,display(70),'#8294ae',140,'center')
    }
    c.restore()
    label(e.name,304,y+(done?67:97),hangul(40,850),done?ink:'#cfdaea',506)
    if(done){
      block(869,y+25,108,52,26,ink)
      label('11 m',922,y+64,display(36),gold,82,'center')
      quote(e.line,304,y+124)
    }else label(e.clue,304,y+151,hangul(31,500),'#a9bcd5',656)
  }
  label('GANGNAM',62,1796,display(71),white,436)
  label('CITY',72+c.measureText('GANGNAM').width,1796,display(71),gold,186)
  label(count===5?'산책 완료':'다음엔 누구랑 걸을까?',1012,1792,hangul(34,750),aqua,466,'right')
  label('게임 속 인물과 나눈 이야기',64,1861,hangul(24,500),'#abbcd2',458)
  label('지도 © OpenStreetMap 기여자',1014,1861,hangul(24,500),'#abbcd2',482,'right')
  const blob=await new Promise(resolve=>canvas.toBlob(resolve,'image/jpeg',.953))
  if(!blob)throw Error('JPEG encoder unavailable')
  const url=URL.createObjectURL(blob)
  const a=document.createElement('a')
  a.download='Gangnam-11m-'+count+'-of-5.jpg'
  a.href=url
  a.click()
  setTimeout(()=>URL.revokeObjectURL(url),60000)
}
