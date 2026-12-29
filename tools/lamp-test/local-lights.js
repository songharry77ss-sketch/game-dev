import {ShaderChunk} from 'three'

// In this city the plaza lamps and the headlights cover only a small part
// of a frame. Three computes an exact zero beyond their cutoff. Skip the
// expensive material response in those fragments, including in reflections.
// Experimental local comparison only. Do not include in shipped builds.
export function limitLocalLights(){
  const chunk=ShaderChunk.lights_fragment_begin
  const end=chunk.indexOf('#if ( NUM_SUN_LIGHTS > 0 ) && defined( RE_Direct )')
  if(end<0)return
  const local=chunk.slice(0,end)
  if(local.match(/\n\s*RE_Direct\( directLight,/g)?.length!==2)return
  ShaderChunk.lights_fragment_begin=local.replaceAll('RE_Direct( directLight,',
    'if ( directLight.visible ) RE_Direct( directLight,')+chunk.slice(end)
}
