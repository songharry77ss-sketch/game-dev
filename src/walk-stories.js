// Match Exit 11 with eleven metres on foot. Track actual position so a
// held key against a wall, a teleport or waiting for the partner won't count.
export const storyDistance=11
export const stories={
  manbok:'이상하네. 같이 걸으니까 손이 안 떨려요. 첫 곡은 그쪽 보고 불게요.',
  fortune:'두 분이 같은 길을 가는 카드가 나왔어요. 어머, 지금 우리 얘기네.',
  streamer:'방송 껐어요. 이 길에서 제일 웃긴 얘기는 둘만 알고 있자고요.',
  yeoul:'첫 소절 정했어요. 열한 번 출구, 두 사람 발소리로 시작할게요.',
  danbi:'두 선수, 나란히 결승선을 통과합니다! 오늘은 공동 1위네요.'
}

export function startStory(player){
  let x=player.x,z=player.z,meters=0,done=false
  return {
    get meters(){return meters},
    get done(){return done},
    step(p,friend,dt,available){
      if(done)return false
      const move=Math.hypot(p.x-x,p.z-z)
      x=p.x;z=p.z
      if(!friend||p.mode!=='walk'||p.grounded===false||p.y>.45||!(dt>0&&dt<=.1))return false
      if(Math.hypot(friend.x-x,friend.z-z)>3.25||move>dt*7+.06)return false
      if(p.speed>.28)meters=Math.min(storyDistance,meters+Math.min(move,dt*2.5))
      if(!available||meters<storyDistance-1e-6)return false
      meters=storyDistance
      done=true
      return true
    }
  }
}
