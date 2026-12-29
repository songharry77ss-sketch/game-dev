// Every villager is assembled on a 28 x 26 pixel grid. The coordinates on the
// map mark the soles of the boots, so a bobbing head never moves the shadow.
const W = 28, H = 26, FEET = 24

const inks = {
  '#': '#281e32', e: '#211829', r: '#ed866d', o: '#a94d49',
  W: '#fffae0', w: '#f7e7c9', i: '#d6c7b5', I: '#9285a4',
  g: '#9a5127', G: '#e39631', Y: '#ffcc53', y: '#fff391',
  j: '#66576c', J: '#9eb2c9', A: '#dcfcff', Q: '#fff',
  m: '#743627', M: '#ae6544', N: '#eea665',
  z: '#782e42', Z: '#d34244', R: '#ff6861',
  l: '#265c4d', L: '#56aa4f', P: '#baf456',
}
const skin = [
  ['#b56146', '#e69261', '#ffbd80', '#ffdda5'],
  ['#b7604d', '#f79c6e', '#ffcb99', '#ffe1b7'],
  ['#914537', '#c87347', '#e99a5b', '#ffc885'],
  ['#b86253', '#e59274', '#ffc09c', '#ffe3bf'],
  ['#753b33', '#9b5039', '#c9754b', '#e99d66']
]
const hair = [
  ['#3c2531', '#68332b', '#994b2b', '#d98240'],
  ['#25223a', '#343452', '#464969', '#766488'],
  ['#3f2237', '#702e31', '#b44729', '#f8873e'],
  ['#241b2b', '#382337', '#513442', '#975755'],
  ['#713532', '#a95323', '#e19129', '#ffd16b'],
  ['#302339', '#502d39', '#773b32', '#c26c42'],
  ['#4d495f', '#978c8d', '#ccc7bf', '#fff7e5']
]
const clothes = {
  farmer:     ['#683127', '#aa5129', '#e78229', '#ffce5a'],
  woodcutter: ['#6c1b34', '#ad2933', '#ee4739', '#ff8f57'],
  priest:     ['#452455', '#633484', '#975cce', '#e3b1ff'],
  scholar:    ['#1a2950', '#2a4986', '#3e7fc0', '#6ec7ef'],
  healer:     ['#164141', '#1b7360', '#21ae77', '#6fef9e']
}

// Hair h,a,b,c / skin s,t,u,v / clothing d,D,B,C, darkest to lightest.
const faces = {
  down: [
    '....######....',
    '..##abbbbb##..',
    '.#abbbbbbbba#.',
    '.#abbbbbbbba#.',
    '#aabbbbbbbbaa#',
    '#haaaaaaaaaah#',
    '#hsttttttttsh#',
    '#htuvvvvvvuth#',
    '#htuvvvvvvuth#',
    '#tuvvvvvvvvut#',
    '#tuvvvvvvvvut#',
    '.#tuvvvvvvut#.',
    '..#stuuuuts#..',
    '....######....'
  ],
  right: [
    '....######....',
    '..##abbbbb##..',
    '.#abbbbbbbba#.',
    '.#abbbbbbbba#.',
    '#aabbbbbbbbaa#',
    '#haaaaaaaaahh#',
    '#haaaahhatttt#',
    '#haabahatvvu#.',
    '#haaahhtuvvvt#',
    '#haattsuvvvvu#',
    '#hhsttuvvvvvv#',
    '.#hhhtuvvvvut#',
    '..##hstuuuut#.',
    '....########..'
  ],
  up: [
    '....######....',
    '..##abbbbb##..',
    '.#abbbbccbbb#.',
    '.#abbccbbccba#',
    '#abccbbbbbbba#',
    '#abbbbabbabba#',
    '#aabbbaabbaah#',
    '#haabaabaabah#',
    '#haaaaahaahah#',
    '#thhhahhhhhat#',
    '#thhhhhhhaaht#',
    '.#hahhhhhhhh#.',
    '..##ahhahh##..',
    '....######....'
  ]
}
const fringes = [
  [
    '.....####..#..',
    '...#bbbcbb#b#.',
    '.##bbcbbbbbb#.',
    '.#bccbbabbba##',
    '#abbbbbbaabba#',
    '#hbbbaaaaaha#.',
    '#haaaahhahtth#',
    '#ahhahtht...a#',
    '.h..h.......h.'
  ], [
    '.....###......',
    '...##bcbb#....',
    '.#bbbbbbbb#...',
    '.#bcbabbcbbba.',
    '#abcaabbbccba#',
    '#abbahabbbbaa#',
    '#haahtthaabah#',
    '#ahht...thhha#',
    '.h.........th.'
  ], [
    '..............',
    '...#bbcbbb#...',
    '.#bbccbbbbbb#.',
    '.#bccbbbbccba.',
    '#abbbbabbabba#',
    '#abbaabbabbba#',
    '#haaahaaahaah#',
    '#ahtt.ttt.tha#',
    '#at........ta#',
    '.h..........h.'
  ], [
    '..............',
    '....#bbbb#....',
    '.#bbcbbbbbbb#.',
    '.#bccbbabbcba.',
    '#abbbaahabbba#',
    '#abbaahtahbaa#',
    '#haahht..thaa#',
    '#aht......tha#',
    '#a..........a#',
    '#h..........h#'
  ]
]
const hats = {
  farmer: [
    '........####........',
    '......##yYYY##......',
    '....##yYYGYGYG##....',
    '...#yYYGYGGYGYGG#...',
    '..#YGGYGGYGGGGggg#..',
    '.#gggggggggggggggg#.',
    '#YYyYYYYYYYYYYYGYGG#',
    '.####gggggggggg####.'
  ],
  scholar: [
    '..############..',
    '.#jJJjjjjjjjjj#.',
    '.#jjj#jj####jj#.',
    '..#jj#########..',
    '..#j#jj######...',
    '.#jjjjjjjjjjjj#.',
    '.#######YY#####.',
    '.......#G#......'
  ],
  priest: [
    '.....##.....',
    '....#yY#....',
    '...#yYYG#...',
    'GGGGYBBYGGGG',
    'yyyyYCCYYYYY',
    'ggggGYYGgggg',
    '.....GG.....'
  ],
  woodcutter: ['ZRRZZZZZZZZZ', 'ZZZZZZZZZzzz', 'zzzzzzzzzzzz'],
  healer: ['WWWWWWWWWWwi', 'wwwwwwwwwiii', 'iiiiiiiiiiiI']
}
const torsos = {
  short: [
    '.########.',
    '.#CwBwiD#.',
    '.#BCwwBD#.',
    '.#BwBBBB#.',
    '.#mmYGmd#.',
    '#CBBdBBDd#',
    '#DDd#dDDd#',
    '.###.####.'
  ],
  long: [
    '.########.',
    '.#CwBwiD#.',
    '.#BCwwBD#.',
    '.#BwBBBD#.',
    '.#DDYGdd#.',
    '#CBBBBBDD#',
    '#BBwBBBBd#',
    '#DDiDDDDd#',
    '.########.'
  ],
  priest: [
    '.########.',
    '.#BwCwiB#.',
    '.#wBwwBi#.',
    '.#wwYYwi#.',
    '.#GGYGGd#.',
    '#CwwBwwiB#',
    '#BwBDwwiD#',
    '#DGGYGGGd#',
    '.########.'
  ],
  back: [
    '.########.',
    '.#CBBCBD#.',
    '.#CBBBBD#.',
    '.#BBBBBD#.',
    '.#mmGmmd#.',
    '#CBBBBBDd#',
    '#DDDDDDDd#',
    '.########.'
  ],
  side: [
    '...####...',
    '..#BCwDi#.',
    '..#BBBwD#.',
    '..#BBBwi#.',
    '..#mmmGg#.',
    '.#CBBBDD#.',
    '.#DDDDDd#.',
    '..######..'
  ]
}
const tools = {
  farmer: [
    '...##..',
    '..#AQ#.',
    '.#AJJ#.',
    '.#JJ#..',
    '.#j#...',
    '#M#....',
    '#N#....',
    '#M#....',
    '#m#....',
    '.#.....'
  ],
  woodcutter: [
    '..##....',
    '.#N####.',
    '#JjAAQA#',
    '#AjJJJA#',
    '.##jjJA#',
    '.#M###J#',
    '.#N#..#.',
    '.#M#....',
    '.#M#....',
    '.#m#....',
    '..#.....'
  ],
  healer: [
    '.###.',
    '.#N#.',
    '.#A#.',
    '#QAR#',
    '#RZZ#',
    '#ZZz#',
    '.###.'
  ],
  scholar: [
    '..#####',
    '.#WWWW#',
    '#GGGGg#',
    '#CDddg#',
    '#CBYBg#',
    '#CDBdg#',
    '#GGGgg#',
    '.#####.'
  ],
  priest: [
    '..#..',
    '.#A#.',
    '#QCC#',
    '#CBB#',
    '#YDY#',
    '.#Y#.',
    '.#G#.',
    '.#Y#.',
    '.#G#.',
    '.#G#.',
    '.#g#.',
    '.#G#.',
    '.#g#.',
    '..#..'
  ]
}

function appearance(person) {
  const id = person.id | 0
  const seed = Math.imul(id ^ (id >>> 16), 0x9e3779b9) >>> 0
  const girl = person.sex === '여'
  const kid = person.age < 16, elder = person.age >= 60
  const job = Object.hasOwn(clothes, person.job) ? person.job : 'farmer'
  const style = ((seed >>> 14) & 1) + (girl ? 2 : 0)
  const colour = elder ? 6 : (seed >>> 9) % 6
  const tint = (seed >>> 19) % 5
  const variant = (seed >>> 23) & 3
  const unhappy = person.happiness < 40 || person.health < 30
  return { job, kid, elder, girl, style, colour, tint, variant, unhappy }
}

function rasterize(ctx, avatar, facing, phase, mood, blink) {
  const { job, kid, elder, girl, style, colour, tint, variant, unhappy } = avatar
  const [h,a,b,c] = hair[colour]
  const [s,t,u,v] = skin[tint]
  const [d,D,B,C] = clothes[job]
  const palette = { ...inks, h,a,b,c,s,t,u,v,d,D,B,C }
  const stamp = (x, y, rows) => {
    for (let j = 0; j < rows.length; ++j) {
      const row = rows[j]
      for (let start = 0; start < row.length;) {
        const ink = row[start]
        let end = start + 1
        while (row[end] === ink) end++
        if (ink !== '.') {
          ctx.fillStyle = palette[ink]
          ctx.fillRect(x+start, y+j, end-start, 1)
        }
        start = end
      }
    }
  }
  const side = facing === 'right', back = facing === 'up'
  const work = mood === 'work', fleeing = mood === 'scared'
  const walk = mood === 'walk' || fleeing
  const impact = work && phase === 2
  const bob = walk ? phase % 2 : work ? [0,-1,1,1][phase] : phase
  const lean = (impact && side) ? 1 : 0
  const step = walk ? [0,1,0,-1][phase] : 0
  const x = 7 + lean, y = 2 + bob + (kid ? 2 : 0)
  const torsoY = 14 + (kid ? 1 : 0) + (impact ? 1 : 0)
  const prop = !kid && mood !== 'portrait' && !fleeing && (work || job === 'priest' || job === 'woodcutter')

  // Back hair and accessories fall behind the shoulders.
  if (girl && style === 2) {
    for (const offset of [-2, 12]) {
      if (side && offset > 0) continue
      stamp(x+offset,y+5, ['.##.', '#ca#', '#ba#', '#aa#', '#bh#', '#ha#', '#hh#', '#DB#', '#ab#', '#ah#', '.##.'])
    }
  } else if (girl || (kid && style === 1)) {
    stamp(x+(side ? -2 : 4), y-2, ['.####.', '#cbba#', '#bbba#', '#ahhh#', '.#GD#.'])
    if (girl) stamp(x-1,y+8, ['#ab#','#ah#','#ha#','#ab#','#ha#','#YG#','.##.'])
  }
  if (job === 'woodcutter' && !kid) {
    stamp(x-2, y+4, ['.###.', '#ZRZ#', '##ZZ#', '.#z#.', '#Z#..', '##...'])
  }

  // Feet alternate between heel strike and swing. A half-step does not
  // translate the sprite, which keeps movement in sync with the world path.
  for (const sign of [-1,1]) {
    const foot = (side ? 12 : 12+2*sign) + (side ? step*sign*3 : 0)
    stamp(foot, 21 - (step*sign > 0 ? 1 : 0), ['#di#', '#Mm#', '####'])
  }
  const robe = back ? 'back' : side ? 'side' : job === 'priest' ? 'priest' :
    girl || job === 'scholar' || job === 'healer' ? 'long' : 'short'
  stamp(9, torsoY, torsos[robe])
  if (back && !kid && (job === 'farmer' || job === 'woodcutter')) {
    stamp(11,16, ['.####.', '#NNNM#', '#mYmm#', '#MMMm#', '.####.'])
  }
  const toolX = side ? 20 : 19
  const toolY = work ? [0,-2,2,1][phase] : 0
  function drawTool() {
    const sprite = tools[job]
    stamp(toolX - (job === 'scholar' ? 3 : 0), 22 - sprite.length + toolY, sprite)
  }
  if (prop && back) drawTool()
  if (!side && !fleeing) {
    stamp(7, 16+step, ['.#..', '#CB#', '#BB#', '#Di#', '#ut#', '.##.'])
  }

  // Face, bangs and headgear.
  stamp(x, y, faces[facing])
  if (!side && !back) stamp(x, y, fringes[style])
  if (side) stamp(x+1, y+2, ['..abccbb...', '.abbcbbba..', 'abbbbbaaba.', '.aabbbaaha.', '..aahaah...'])
  if (!back) {
    for (const eye of side ? [9] : [3,9]) {
      stamp(x+eye, y+7, blink ? ['..','..','ee'] :
        fleeing ? ['WW','eW','eW'] : ['..','Qe','ee'])
      if (girl && !blink) stamp(x + (eye === 3 ? 2 : eye+2), y+8, ['e'])
      stamp(x+(eye === 3 ? 2 : side ? 8 : 10), y+10, ['rr'])
    }
    if (fleeing) stamp(x+(side ? 11 : 6),y+10,['ee','or'])
    else if (side) stamp(x+11,y+11,['oo'])
    else if (unhappy) stamp(x+5,y+10,['.oo.','o..o'])
    else stamp(x+5,y+10,variant === 2 ? ['..','.oo'] : ['o..o','.oo.'])
    if (elder && !girl) {
      stamp(x+(side ? 8 : 3),y+10,side ?
        ['.ccc.', 'cabb#', 'bab#.','ab#..'] :
        ['..cccc..', '.ccbbcc.', 'cbaaaabc', '.aaaaaa.', '..#hh#..'])
    }
  } else if (girl) {
    stamp(x+4, y+7, ['.####.', '#baab#', '#haah#', '.#YG#.', '.#ba#.', '.#ah#.', '..##..'])
  }
  if (!kid) {
    if (job === 'farmer') {
      if (variant === 3) stamp(x,y+1,['##...', '#YG#.', 'GYY#.', '.gGL#', '.#LP#'])
      else stamp(x-3,y-2,hats.farmer)
    }
    if (job === 'scholar') {
      if (variant !== 1) stamp(x-1,y-2,hats.scholar)
      else stamp(x+1,y+3,['CCBBBCBBBBBD','DDDDDDDDDDdd'])
      if (variant === 0 && !side && !back) stamp(x+1,y+7,['.ggg....ggg.','g...gggg...g','g...g..g...g','.ggg....ggg.'])
    }
    if (job === 'priest') {
      const band = back ? hats.priest.slice(3,6) : hats.priest
      if (variant === 2) stamp(x+1,y+4,['BBBCBYYBCBBD','DDDDDGGDDDDD'])
      else stamp(x+(side ? 2 : 1),y+(back ? 3 : 0),band)
    }
    if (job === 'woodcutter') stamp(x+1,y+3,variant === 2 ?
      ['YGGGGGGGGGGG','gggggggggggg'] : hats.woodcutter)
    if (job === 'healer') {
      if (variant !== 0) stamp(x+1,y+3,hats.healer)
      stamp(x+1,y+1,['.##..', '#PP##', '#LPPL', '.#LL#', '..#l.'])
    }
  } else {
    stamp(x+2, y+3, ['.Y.', 'YRY', '.Y.'])
  }
  if (girl && !back) {
    stamp(x+1,y+10,['Y','G'])
    stamp(x-1,y+4,['.R.','ZYR','.Z.'])
  }

  // Foreground hand and the working tool.
  if (fleeing) {
    stamp(4, 10+bob, ['.##..','#vu#.','#tt#.','.#w#.', '.#CB#','..#BB','...#D'])
    stamp(19, 10+bob, ['..##.', '.#vu#', '.#tt#', '.#w#.', '#BC#.', 'BB#..', 'D#...'])
  } else {
    const armX = side ? 12 + step : 17
    if (prop && !back) {
      stamp(armX, 16, side ? ['.###.....','#CCBB####','#BBDDwwwi','.########'] :
        ['.##..', '#CBB#', '#BDDi', '.###.'])
      drawTool()
      stamp(toolX, 17+toolY, ['.##.', '#vu#', '#tt#', '.##.'])
    } else {
      stamp(armX, 16-step, ['..#.', '#BC#', '#BB#', '#iD#', '#ut#', '.##.'])
    }
  }
}

// A bounded atlas keeps both the number of GPU textures and the memory used
// by old generations independent of play time.
const slots = new Map()
const columns = 32, capacity = columns*columns
let atlas, cursor = 0
function tile(ctx, person, facing, phase, mood, blink) {
  const p = appearance(person)
  const key = [p.job,p.kid,p.elder,p.style,p.colour,p.tint,p.variant,p.unhappy,facing,phase,mood,blink].join('/')
  const cached = slots.get(key)
  if (cached) return cached
  if (!atlas) {
    const sheet = ctx.canvas.ownerDocument?.createElement('canvas') ?? new OffscreenCanvas(W*columns,H*columns)
    sheet.width = W*columns
    sheet.height = H*columns
    atlas = sheet.getContext('2d')
  }
  const left = cursor % columns * W, top = Math.floor(cursor/columns) * H
  if (slots.size === capacity) slots.delete(slots.keys().next().value)
  cursor = (cursor+1)%capacity
  atlas.clearRect(left,top,W,H)
  atlas.save()
  atlas.beginPath()
  atlas.rect(left,top,W,H)
  atlas.clip()
  atlas.translate(left,top)
  rasterize(atlas,p,facing,phase,mood,blink)
  atlas.restore()
  const location = [left,top]
  slots.set(key,location)
  return location
}

export function drawVillager(ctx, person, x, y, height, time = 0, action = 'idle', direction = 'down') {
  const t = time + (person.id%97)*0.621
  const speed = action === 'scared' ? 11 : action === 'walk' ? 7.5 : 4
  const phase = action === 'idle' ? +(t%2.6 < 0.82) : Math.floor(t*speed) & 3
  const blink = action !== 'scared' && (t%4.3 < 0.13)
  const flip = direction === 'left'
  const [left,top] = tile(ctx,person,flip ? 'right' : direction,phase,action,blink)
  const scale = height / FEET * (person.age < 16 ? 0.83 : 1)
  ctx.save()
  ctx.translate(x,y)
  ctx.scale(flip ? -scale : scale,scale)
  ctx.imageSmoothingEnabled = false
  ctx.fillStyle = 'rgba(26,22,42,.28)'
  ctx.beginPath()
  ctx.ellipse(0,-0.25,7.75,2.1,0,0,2*Math.PI)
  ctx.fill()
  ctx.drawImage(atlas.canvas,left,top,W,H,-W/2,-FEET,W,H)
  ctx.restore()
}

export function drawPortrait(ctx, person, x, y, size) {
  const [left,top] = tile(ctx,person,'down',0,'portrait',person.health === 0)
  ctx.save()
  ctx.imageSmoothingEnabled = false
  ctx.drawImage(atlas.canvas,left+4,top+(person.age < 16 ? 2 : 0),20,20,x,y,size,size)
  ctx.restore()
}
