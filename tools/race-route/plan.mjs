// Only held controls and frame counts, shared by the physics and UI checks.
// Wait at the first turn so cross traffic has cleared Gangnam intersection.
export function plan(ms){
  const round=duration=>Math.round(duration/ms)
  const [gas,coast]=ms===90?[17,18]:ms===80?[20,19]:[round(1550),round(1550)]
  const turn=[[gas,['KeyW','KeyA']],[coast,['KeyA']]]
  return [
    [round(19800),['KeyW']],[round(12000),['Space']],...turn,
    [round(29700),['KeyW']],[round(4000),['Space']],...turn,
    [round(15000),['KeyW']]
  ]
}
