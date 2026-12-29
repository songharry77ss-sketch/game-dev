// Positions relative to a kneeling worker, in cm. A handful leaves the palm
// at the angle at which it was thrown. It does not follow the hand back.
const {cos,sin}=Math
const reachAt=phase=>(1-cos(phase))*.5
export function sowingHand(phase){
  const reach=reachAt(phase),throwing=sin(phase)
  return [-10+38*reach+6*throwing,31+20*reach+6*throwing,51-10*reach+5*throwing]
}

export function seedFlight(phase,index){
  const at=1.63+index*.077
  const t=(phase-at)/1.08
  if(t<0||t>1)return null
  const [x,y,z]=sowingHand(at)
  return [x+t*(8+index*1.67),y+t*(13+6*cos(index*4)),z*(1-t*t)+6*t*(1-t)]
}

export function fieldHand(task,side,phase){
  const reach=reachAt(phase),swing=sin(phase)
  switch(task){
    case 'sow':return side===1?sowingHand(phase):[-27,27+1.2*swing,47-2*reach]
    case 'tend':return side===1?[11,32+13*reach,49-25*reach]:[-10,31+11*reach,44-23*reach]
    case 'bundle':return [side===-1?-10:8+6*swing,33+12*reach,47-26*reach]
    case 'harvest':
      // Gather a standing bunch with one hand. Pull the sickle across its
      // base, then bring the cut stalks up as the blade comes back out.
      return side===1?[19+12*swing,29+10*reach,48-29*reach]:[-7+3*reach,32+15*reach,55-29*reach]
    default:return side===1?[9,33+17*reach,44-35*reach]:[-13,28+12*reach,49-23*reach]
  }
}
