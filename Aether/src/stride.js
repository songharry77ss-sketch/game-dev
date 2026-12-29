// Rig coordinates are centimetres. A full cycle includes both steps.
export const rigHeight=139
export const adultContact=.54
export const adultReach=29
export function childReach(years){
  return years<2?7.1:years<3?9.6:10.7+(years-3)/12*10.93
}

// Horizontal distance in the map plane. The path follower accounts for
// foreshortening on the other axis. Children have their own unscaled rigs.
export function strideLength(person,height){
  const age=Math.floor(person.age)
  if(age<1)return 0
  const stride=age<16?4*childReach(age):2*adultReach/adultContact*(person.sex==='여'?.964:1)
  return stride*height/rigHeight
}
