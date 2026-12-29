// node tools/app-icons.mjs   ·   Original offline Canvas artwork for 에테르 섬.
import { chromium } from 'playwright'
import { existsSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

const local = join(process.env.LOCALAPPDATA || '', 'ms-playwright', 'chromium_headless_shell-1234',
  'chrome-headless-shell-win64', 'chrome-headless-shell.exe')
const browser = await chromium.launch(existsSync(local) ? { executablePath:local } : {})
try {
  const page = await browser.newPage({ offline:true })
  for (const [name, size] of [['192',192], ['512',512], ['maskable',512], ['touch',180]]) {
    const url = await page.evaluate(paint, {name, size})
    const bytes = Buffer.from(url.split(',')[1], 'base64')
    const output = new URL('../public/aether-' + name + '.png', import.meta.url)
    writeFileSync(output, bytes)
    console.log(output.pathname.split('/').pop(), bytes.length)
  }
} finally {
  await browser.close()
}

function paint({name, size}) {
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = 2048
  const c = canvas.getContext('2d')
  const mask = name === 'maskable'
  c.scale(4,4)
  c.lineCap = c.lineJoin = 'round'
  if (!mask && name !== 'touch') {
    c.beginPath()
    c.roundRect(0,0,512,512,104)
    c.clip()
  }
  // Important contours fit a 236-unit radius. Android may clip everything
  // outside 40% of the icon width, so inset the mark while bleeding the sky.
  if (mask) {
    c.translate(256,256)
    c.scale(.86,.86)
    c.translate(-256,-256)
  }
  const tau = 2 * Math.PI
  function palette(g,colors) {
    colors.forEach((v,i)=>g.addColorStop(i/(colors.length-1),v))
    return g
  }
  function vertical(a,b,...colors) {
    return palette(c.createLinearGradient(0,a,0,b),colors)
  }
  function radial(x,y,r,...colors) {
    return palette(c.createRadialGradient(x,y,0,x,y,r),colors)
  }
  function disk(x,y,r,color) {
    c.beginPath()
    c.arc(x,y,r,0,tau)
    c.fillStyle=color
    c.fill()
  }
  function draw(path,color,width=0) {
    const p = new Path2D(path)
    if (width) {
      c.lineWidth=width
      c.strokeStyle=color
      c.stroke(p)
    } else {
      c.fillStyle=color
      c.fill(p)
    }
  }
  function glint(x,y,r,color) {
    c.save()
    c.translate(x,y)
    c.scale(.75*r,r)
    draw('M0 -1 Q.13 -.13 1 0 Q.13 .13 0 1 Q-.13 .13 -1 0 Q-.13 -.13 0 -1',color)
    c.restore()
  }

  // The dawn above the strait.
  c.fillStyle = vertical(-40,365,'#070e27','#09223e','#0b4958','#629080')
  c.fillRect(-60,-60,632,632)
  disk(256,134,241,radial(256,134,241,'#38a9ad9c','#1b667940','#155d6700'))
  disk(242,321,219,radial(242,321,219,'#ffeda1','#ffac3a98','#f0872600'))
  for (const r of [98,105]) {
    c.beginPath()
    c.arc(256,134,r,-2.77,-.37)
    c.strokeStyle = r===105?'#fbe5ab77':'#fbe5ab35'
    c.lineWidth=1
    c.stroke()
  }
  for (const [x,y,r] of [[136,76,12],[392,187,10],[97,215,7],[339,70,6],[74,147,4],[416,100,5]]) {
    glint(x,y,r,'#ffe3a2')
  }
  let state=315
  for(let i=0;i<84;i++) {
    state=(state*16807)%2147483647
    const x=state%512, y=(state>>10)%236
    if (Math.abs(x-256) > 80 || y < 165) disk(x,y,.58+(state%17)/17,'#fff4ce84')
  }

  // Four carved golden points around the blue stone from the game's favicon.
  const star='M256 26 L292 98 401 134 292 170 256 242 220 170 111 134 220 98Z'
  draw(star,'#061e30a6',11)
  draw(star,vertical(26,242,'#fff1a0','#ffd04c','#f49224'))
  draw('M256 26V134L220 98Z','#fff9c7')
  draw('M256 26L292 98 256 134Z',vertical(26,105,'#ffe282','#fa9923'))
  draw('M256 134L292 98 401 134Z','#fff1ac')
  draw('M401 134L292 170 256 134Z',vertical(134,170,'#ffbc46','#e47216'))
  draw('M256 134V242L220 170Z','#fff1a0')
  draw('M256 134L220 170 111 134Z',vertical(134,170,'#ffdf66','#ff9f20'))
  draw('M111 134L220 98 256 134Z','#ffeb80')
  draw(star,'#ffefaa',3.6)
  disk(256,134,44,vertical(90,178,'#b86818','#efac27','#fff1af'))
  disk(256,134,38,vertical(96,172,'#042d5c','#067eae','#4ef6dc'))
  disk(256,134,34,radial(242,111,54,'#74fffa','#1cc2ed','#075781','#074074'))
  draw('M231 119Q248 93 272 111Q248 105 231 119Z','#b8fffb8a')
  glint(244,121,13,'#e1fff5')

  // Sun, clouds and overlapping island slopes.
  disk(236,342,84,vertical(258,354,'#fffecd','#ffdd75','#ff9835'))
  draw('M-50 229Q90 232 147 249 Q89 240 29 244Z M103 284 Q143 278 212 286 Q155 283 103 284Z M359 262 Q444 233 553 239 L559 250 Q459 240 359 262Z','#ffe3a35c')
  draw('M-60 300L10 249 39 277 55 271 95 299 113 286 156 312 170 305 236 345 346 304 356 314 424 267 449 280 492 255 583 300V389H-60Z','#1b696c')
  draw('M-60 290L27 303 54 292 111 323 125 318 190 353 368 307 404 337 506 289 572 279V390H-60Z','#0b4252')
  c.fillStyle=vertical(342,538,'#279c9f','#084057','#06172d')
  c.fillRect(-60,342,632,230)
  draw('M-54 344H566V354Q279 344 -54 356Z','#7ad2c4')
  const land='M55 369Q132 361 164 333Q176 322 201 332Q225 345 247 332Q298 290 354 326Q391 350 459 365Q402 393 55 369Z'
  draw(land,'#051d2b')
  function pine(x,y,h) {
    c.save()
    c.translate(x,y)
    c.scale(1.14*h,h)
    draw('M0 -1 Q.06 -.82 .166 -.704 L.094 -.718 Q.143 -.591 .25 -.481 L.15 -.508 Q.203 -.36 .324 -.244 Q.168 -.25 .035 -.309 L.047 0H-.05L-.038 -.307Q-.18 -.226 -.31 -.236Q-.197 -.363 -.153 -.493L-.237 -.47Q-.135 -.594 -.091 -.711L-.16 -.695Q-.062 -.825 0 -1Z','#051d2b')
    c.restore()
  }
  pine(159,352,92)
  pine(309,347,151)
  pine(382,357,83)
  draw('M159 260Q165 277 176 287L170 285Q165 278 159 260Z M170 286Q177 298 185 308L177 304Z M309 196Q300 224 281 242L292 237Q304 217 309 196Z M293 240Q280 260 268 276L281 271Z M283 270Q273 292 256 312L269 303Z',vertical(196,312,'#ebae451a','#ffbe6570'))
  c.save()
  c.clip(new Path2D(land))
  draw('M107 364Q128 361 164 333 Q172 329 188 331 Q160 332 154 346 L131 354Z M213 344Q237 343 271 319 L291 315 Q260 328 241 350Z','#248b87')
  draw('M270 328Q330 306 390 360 L365 352 346 356 317 337 296 340 307 332Z','#104355')
  c.restore()

  // Two ribbons of surf and a final gleam in the reflection.
  draw('M48 370 Q144 360 237 368 Q371 383 453 363 Q391 395 257 388 Q150 380 48 370Z','#90f5da')
  draw('M91 411 Q161 386 240 403 Q343 427 430 393 Q382 445 236 426 Q138 400 91 411Z','#28bdba')
  draw('M141 455 Q195 425 263 439 Q312 450 377 436 Q354 469 248 461 Q194 450 141 455Z','#379ca6')
  draw('M171 369 Q222 364 324 376 Q244 387 171 369Z M194 404 Q247 400 303 412 Q236 421 194 404Z','#fff4b1')
  glint(255,449,28,'#ffdf76')

  const icon=document.createElement('canvas')
  icon.width=icon.height=size
  const out=icon.getContext('2d')
  out.imageSmoothingQuality='high'
  out.drawImage(canvas,0,0,size,size)
  return icon.toDataURL('image/png')
}
