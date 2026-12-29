// Both the lit stone and the reflected street use the same ground coordinates.
// Moisture darkens the aggregate, smooths the wet spots and leaves the grout
// visible even at a grazing angle. tRoad is sampled in linear colour.
export const moistureGLSL=`
  uniform sampler2D tRoad;
  vec2 stoneMoisture(vec2 metres){
    float pool=texture2D(tRoad,metres*.084).g;
    float pores=texture2D(tRoad,metres*.295).r;
    // Water runs along the lower edge of the station footway. Broad
    // patches are broken into smaller puddles by the stone's roughness.
    float gutter=1.-smoothstep(.7,4.,abs(abs(metres.x)-18.));
    float film=smoothstep(.057,.179,pool+.037*sin(metres.x*1.19+metres.y*.72)
      +.047*sin(dot(metres,vec2(3.54,-2.98)))+.42*(pores-.14)+.029*gutter);
    return vec2(film,pores);
  }
`
