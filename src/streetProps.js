import * as THREE from 'three';
import { plantTrees } from './foliage.js';

const PI = Math.PI;
const pavement = 0.15;
const steel = 0x87959e, iron = 0x39444c, charcoal = 0x242f37, silver = 0xc3cacc;

function seededRandom(seed) {
  return () => {
    seed = (Math.imul(1664525, seed) + 1013904223) >>> 0;
    return seed / 4294967296;
  };
}

function canvas(size) {
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const texture = new THREE.CanvasTexture(c);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 4;
  return [c.getContext('2d'), texture];
}

// One metre of cut granite. The same fine inclusions and patches of
// moisture modulate albedo, surface relief and the width of the highlights.
function stationStone() {
  const rand = seededRandom(11027);
  const w = 384, h = 192, pixels = new Uint8Array(w * h * 4);
  const chips = Float32Array.from({length: w * h / 9}, () => rand() ** 2 - 1/3);
  for (let x = 0; x < w; x++) {
    const runoff = rand() ** 7;
    const tide = .1 + .036*Math.sin(x*.075) + .023*Math.cos(x*.21) + rand()*.033;
    for (let y = 0; y < h; y++) {
      const index = (y * w + x) * 4, v = y / h;
      const i = Math.floor((x+rand())/3) % (w/3), j = Math.floor((y+rand())/3);
      const grain = 45*(rand()-.5) + 43*chips[j*w/3+i] + (rand() < .078 ? -58 : 0);
      const wet = 23*Math.max(0, 1-v/tide) + 15*runoff*v**3;
      const value = Math.round(154 + grain - wet);
      pixels[index] = value + 3;
      pixels[index+1] = value + 1;
      pixels[index+2] = value - 3;
      pixels[index+3] = 255;
    }
  }
  const map = new THREE.DataTexture(pixels, w, h);
  map.colorSpace = THREE.SRGBColorSpace;
  map.minFilter = THREE.LinearMipmapLinearFilter;
  map.magFilter = THREE.LinearFilter;
  map.generateMipmaps = true;
  map.anisotropy = 4;
  map.needsUpdate = true;
  return new THREE.MeshStandardMaterial({
    map, roughnessMap: map, bumpMap: map, bumpScale: .0008
  });
}

// A one-metre normal tile for the glass. Water beads and a few thin
// trails bend the reflected street without drawing extra transparent layers.
function rainBeads() {
  const rand = seededRandom(7531), size = 384;
  const pixels = new Uint8Array(size * size * 4);
  for (let i=0; i<pixels.length; i+=4) {
    pixels[i] = pixels[i+1] = 128;
    pixels[i+2] = pixels[i+3] = 255;
  }
  for (let bead=0; bead<880; bead++) {
    const x = rand()*size, y = rand()*size, r = .6+rand()**2*1.2;
    const length = 1 + rand()**9*13;
    for (let j=Math.floor(y-r); j<y+r*length; j++) {
      const dy = (j-y)/(r*(j>y ? length : 1));
      for (let i=Math.floor(x-r); i<x+r; i++) {
        const dx = (i-x)/r, weight = 1-dx*dx-dy*dy;
        if (weight<=0) continue;
        const index = ((j+size)%size*size+(i+size)%size)*4;
        const slope = 177*Math.sqrt(weight);
        pixels[index] = 128+slope*dx;
        pixels[index+1] = 128+slope*dy;
      }
    }
  }
  const map = new THREE.DataTexture(pixels, size, size);
  map.wrapS = map.wrapT = THREE.RepeatWrapping;
  map.minFilter = THREE.LinearMipmapLinearFilter;
  map.magFilter = THREE.LinearFilter;
  map.generateMipmaps = map.needsUpdate = true;
  return map;
}

// Chamfered edges catch strips of daylight on the polished metalwork.
function trimProfile() {
  const points = [[-.42,-.5],[.42,-.5],[.5,-.42],[.5,.42],
    [.42,.5],[-.42,.5],[-.5,.42],[-.5,-.42]];
  const profile = new THREE.Shape(points.map(([x,y]) => new THREE.Vector2(x,y)));
  return new THREE.ExtrudeGeometry(profile, {depth:1,bevelEnabled:false})
    .translate(0,0,-.5).rotateX(-PI/2);
}

// Low, clipped shrubs in the concrete planters.
function foliageTexture() {
  const [ctx, texture] = canvas(512), rand = seededRandom(292);
  for (let i = 0; i < 80; i++) {
    const a = rand() * PI * 2, r = 209 * Math.sqrt(rand());
    const x = 256 + Math.cos(a) * r, y = 256 + Math.sin(a) * r;
    ctx.strokeStyle = '#777264';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(256, 266);
    ctx.quadraticCurveTo(256 + 0.55 * (x - 256), (y + 276) / 2, x, y);
    ctx.stroke();
    for (let j = 0; j < 16; j++) {
      const t = 1 - j * 0.037;
      const bx = 256 + (x - 256) * t + (rand() - 0.5) * 50;
      const by = 266 + (y - 266) * t + (rand() - 0.5) * 50;
      const v = Math.floor(162 + rand() * 70 + (256 - by) * 0.095);
      ctx.fillStyle = 'rgb(' + v + ',' + v + ',' + (v - 6) + ')';
      ctx.beginPath();
      ctx.ellipse(bx, by, 6 + rand() * 6, 3 + rand() * 4, a + rand() * 2 - 1, 0, PI * 2);
      ctx.fill();
    }
  }
  return texture;
}

// Reuse the same spray of leaves on the solid interior, so even a close look
// between branches shows clusters of leaves. Wrap clusters at the UV seams.
function canopyTexture(foliage) {
  const [ctx, texture] = canvas(512), rand = seededRandom(385);
  ctx.fillStyle = '#687064';
  ctx.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 72; i++) {
    const x = rand() * 512, y = rand() * 512, w = 118 + rand() * 121;
    ctx.globalAlpha = 0.54 + rand() * 0.46;
    for (let l = x - 512; l < 512; l += 512) {
      for (let top = y - 512; top < 512; top += 512) {
        if (l + w > 0 && top + w > 0) ctx.drawImage(foliage.image, l, top, w, w);
      }
    }
  }
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  texture.repeat.set(3, 2);
  return texture;
}

function shadowTexture() {
  const [ctx, texture] = canvas(128);
  const g = ctx.createRadialGradient(64, 64, 8, 64, 64, 64);
  g.addColorStop(0, 'rgba(9,21,31,0.55)');
  g.addColorStop(0.6, 'rgba(9,21,31,0.21)');
  g.addColorStop(1, 'rgba(9,21,31,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 128, 128);
  return texture;
}

// Pack the printed signs in a single atlas. All the signs in the district
// share one geometry and one material, including the individual exit numbers.
function signage(exits) {
  const size = 2048, [c, texture] = canvas(size);
  const labels = new Map();
  let x = 3, y = 3, row = 0;
  function paint(key, w, h, background, draw) {
    if (labels.has(key)) return;
    if (x + w + 3 > size) { x = 3; y += row + 6; row = 0; }
    if (y + h + 3 > size) return;
    labels.set(key, [x / size, 1 - (y + h) / size, (x + w) / size, 1 - y / size]);
    c.save();
    c.translate(x, y);
    c.fillStyle = background;
    c.fillRect(-2, -2, w + 4, h + 4);
    c.beginPath();
    c.rect(0, 0, w, h);
    c.clip();
    draw();
    c.restore();
    row = Math.max(row, h);
    x += w + 6;
  }
  function text(s, x, y, px, color = '#fff', align = 'center', weight = 700) {
    c.textAlign = align;
    c.textBaseline = 'middle';
    c.font = weight + ' ' + px + 'px "Malgun Gothic","Apple SD Gothic Neo",sans-serif';
    c.fillStyle = color;
    c.fillText(s, x, y);
  }
  function disc(x, y, r, color, label, px) {
    c.fillStyle = color;
    c.beginPath();
    c.arc(x, y, r, 0, 2 * PI);
    c.fill();
    if (label) text(label, x, y + 1, px);
  }
  const blue = '#1554a0', green = '#009e56', red = '#bd263a';
  const yellow = '#ffca22', navy = '#17263d';
  const routes = ['140', '144', '145', '360', '400', '420', '470', '471', '4212', '4312', '9404', '9700'];
  paint('timetable', 290, 488, '#f7f8f4', () => {
    c.fillStyle = blue; c.fillRect(0, 0, 290, 66);
    text('강남역', 16, 22, 26, '#fff', 'left');
    text('Gangnam Station', 16, 48, 14, '#fff', 'left');
    text('BUS', 253, 33, 22);
    for (let i = 0; i < routes.length; i++) {
      const h = i * 34 + 72;
      const tint = i < 8 ? blue : i < 10 ? green : red;
      c.fillStyle = i % 2 ? '#edf0ed' : '#fff';
      c.fillRect(7, h, 276, 30);
      c.fillStyle = tint;
      c.fillRect(7, h, 66, 30);
      text(routes[i], 40, h + 16, 19);
      text(i < 8 ? '간선' : i < 10 ? '지선' : '광역', 95, h + 16, 14, tint);
      text('강남역', 198, h + 8, 12, '#203247');
      c.fillStyle = tint;
      c.fillRect(122, h + 20, 153, 2);
      for (let k = -4; k <= 4; k++) {
        const x = 198 + k * 19;
        disc(x, h + 21, k ? 3 : 6, tint, '', 1);
        disc(x, h + 21, k ? 1.5 : 3.5, k ? '#fff' : yellow, '', 1);
      }
    }
  });
  paint('poster', 288, 484, navy, () => {
    const sky = c.createLinearGradient(0, 40, 0, 455);
    sky.addColorStop(0, '#133e73'); sky.addColorStop(0.6, '#96769b');
    sky.addColorStop(0.77, '#f4a373'); sky.addColorStop(1, '#3d5272');
    c.fillStyle = sky; c.fillRect(0, 0, 288, 484);
    disc(211, 260, 41, '#ffe7b8', '', 1);
    const rand = seededRandom(1070);
    for (let i = 0; i < 35; i++) {
      const h = rand() * 100;
      c.fillStyle = i < 20 ? '#344b6e' : '#1a2f48';
      c.fillRect(i * 9, 364 - h, 8 + rand() * 24, h);
      c.fillStyle = '#edc18c';
      for (let k = 0; k < 6; k++) c.fillRect(i * 9 + 3, 361 - rand() * h, 3, 2);
    }
    c.fillStyle = '#192f4c';
    c.fillRect(83, 199, 3, 156); c.fillRect(79, 229, 11, 20); c.fillRect(77, 244, 15, 4);
    text('서울의 저녁', 22, 59, 43, '#fff', 'left');
    text('한강에서 만나요', 23, 111, 31, '#fff', 'left', 500);
    text('S E O U L', 144, 450, 20);
  });
  paint('bus', 188, 312, blue, () => {
    c.fillStyle = '#fff';
    c.fillRect(35, 32, 118, 92);
    c.fillRect(39, 115, 20, 22); c.fillRect(129, 115, 20, 22);
    c.fillStyle = blue; c.fillRect(44, 47, 100, 46);
    disc(55, 109, 8, blue, '', 1); disc(133, 109, 8, blue, '', 1);
    text('강남역', 94, 177, 38);
    text('Gangnam Stn.', 94, 214, 21);
    c.fillStyle = '#fff'; c.fillRect(0, 244, 188, 68);
    text('BUS', 94, 281, 40, blue);
  });
  paint('metro', 164, 264, navy, () => {
    text('강남', 82, 48, 54); text('Gangnam', 82, 103, 27);
    disc(82, 166, 39, green, '222', 30);
    c.fillStyle = red; c.fillRect(0, 216, 164, 48);
    text('D07', 82, 242, 29);
  });
  for (const { number } of exits) paint('number' + number, 128, 152, yellow, () => {
    text(String(number), 64, 62, String(number).length > 1 ? 89 : 105, navy, 'center', 900);
    text('출구 Exit', 64, 129, 22, navy);
  });
  for (const { number } of exits) paint('station' + number, 432, 82, navy, () => {
    c.fillStyle = yellow; c.fillRect(0, 0, 78, 82);
    text(String(number), 38, 43, 52, navy, 'center', 900);
    text('강남', 129, 42, 39); text('Gangnam', 243, 47, 25);
    disc(341, 41, 28, green, '222', 20);
    disc(401, 41, 28, red, 'D07', 20);
  });
  paint('stop', 510, 80, '#234257', () => {
    c.fillStyle = blue; c.fillRect(0, 0, 100, 80);
    text('BUS', 50, 42, 32); text('강남역', 190, 42, 46);
    text('Gangnam Station', 381, 48, 26);
  });
  for (const [ko, en] of [['강남대로', 'Gangnam-daero'], ['테헤란로', 'Teheran-ro'], ['서초대로', 'Seocho-daero']]) {
    paint(ko, 360, 108, '#12559a', () => {
      c.strokeStyle = '#eaeff1'; c.lineWidth = 3; c.strokeRect(4, 4, 352, 100);
      text(ko, 180, 37, 42); text(en, 180, 81, 26);
    });
  }
  // An eye-level line diagram is still readable when the top lightbox
  // is out of frame. Draw it once into the existing station sign atlas.
  paint('transfer11', 288, 496, '#e6e9e6', () => {
    c.fillStyle = navy; c.fillRect(0, 0, 288, 130);
    c.fillStyle = yellow; c.fillRect(12, 16, 98, 98);
    text('11', 61, 64, 78, navy, 'center', 900);
    text('강남역', 189, 48, 42);
    text('Gangnam', 189, 92, 29);
    for (const [tint, name, stops, y] of [
      [green, '2호선', ['교대', '강남', '역삼'], 138],
      [red, '신분당선', ['신논현', '강남', '양재'], 300],
    ]) {
      text(name, 20, y+26, 24, tint, 'left');
      c.fillStyle = tint; c.fillRect(0, y+66, 288, 13);
      for (let i=0; i<3; i++) {
        const x = 40 + i*104;
        disc(x, y+72, i===1?22:16, tint, '', 1);
        disc(x, y+72, i===1?16:10, '#fff', '', 1);
        if (i===1) disc(x, y+72, 8, navy, '', 1);
        text(stops[i], x, y+115, 22, navy);
      }
    }
    c.fillStyle=navy; c.fillRect(0, 451, 288, 45);
    text('강남대로  Gangnam-daero', 144, 474, 18);
  });
  // The tall dark blade is read from the pavement, the broad lightbox
  // from across the street. Both use unused space in the existing atlas.
  paint('pillar11', 248, 864, '#22272c', () => {
    const gold = '#ffc352', white = '#f2f2e9';
    const panel = c.createLinearGradient(0, 0, 248, 35);
    panel.addColorStop(0, '#343b41'); panel.addColorStop(.26, '#262a30');
    panel.addColorStop(1, '#191f26');
    c.fillStyle = panel; c.fillRect(0, 0, 248, 864);
    c.lineWidth = 2; c.strokeStyle = '#586066'; c.strokeRect(4, 4, 240, 856);
    c.fillStyle = gold; c.fillRect(70, 24, 108, 108);
    c.fillStyle = '#272c31';
    c.beginPath(); c.roundRect(91, 40, 66, 64, 12); c.fill();
    c.fillRect(112, 35, 24, 8);
    for (const s of [-1, 1]) {
      disc(124 + s * 20, 92, 6, gold, '', 1);
      c.strokeStyle = '#272c31'; c.lineWidth = 7;
      c.beginPath(); c.moveTo(124 + s * 17, 102); c.lineTo(124 + s * 29, 119); c.stroke();
    }
    c.fillStyle = gold; c.fillRect(98, 55, 52, 24); c.fillRect(110, 45, 28, 4);
    text('11', 124, 207, 139, gold, 'center', 900);
    for (const [i, ch] of [...'강남역'].entries()) text(ch, 124, 321 + i * 95, 87, white);
    text('Gangnam', 124, 593, 39, white);
    text('Station', 124, 634, 37, white, 'center', 500);
    for (const [y, tint, line, size] of [[714, '#157147', '2', 52], [808, '#a53038', '신분당', 23]]) {
      disc(124, y, 42, white, '', 1); disc(124, y, 38, tint, line, size);
    }
  });
  paint('autumn', 240, 402, '#1a3537', () => {
    const field = c.createLinearGradient(0, 110, 150, 402);
    field.addColorStop(0, '#183839'); field.addColorStop(1, '#537266');
    c.fillStyle = field; c.fillRect(0, 0, 240, 402);
    text('가을 산책', 18, 44, 39, '#f6e8c5', 'left', 900);
    text('강남대로의 은행나무 길', 20, 89, 17, '#f6e8c5', 'left', 500);
    const random = seededRandom(979);
    for (let i = 0; i < 23; i++) {
      const r = 12 + random() * 39;
      c.save(); c.translate(240 * random(), 163 + 195 * random()); c.rotate(random() * 6.28);
      c.fillStyle = ['#c47635', '#eab348', '#fcc841', '#ffde78'][i % 4];
      c.fillRect(-1, -.5 * r, 2, .96 * r);
      c.beginPath(); c.moveTo(0, 0);
      for (let j = -14; j <= 14; j++) {
        const a = j * .088, size = r * (1 - .26 * Math.exp(-j*j*.7) - .055 * random());
        c.lineTo(size * Math.sin(a), -size * Math.cos(a));
      }
      c.closePath(); c.fill(); c.restore();
    }
    c.fillStyle = '#173531'; c.fillRect(0, 358, 240, 44);
    text('G A N G N A M    /    S E O U L', 120, 380, 12, '#fff1ca');
  });
  paint('heading11', 864, 164, '#18263a', () => {
    c.fillStyle = '#f5c449'; c.fillRect(9, 9, 146, 146);
    text('11', 82, 68, 106, '#172334', 'center', 900);
    text('출구  Exit', 82, 131, 25, '#172334');
    text('강남역', 288, 81, 70);
    text('Gangnam', 509, 86, 43);
    disc(687, 82, 53, green, '222', 39);
    disc(800, 82, 53, red, 'D07', 38);
    c.fillStyle = '#637183'; c.fillRect(177, 150, 668, 2);
  });
  paint('arrival', 620, 94, '#111b21', () => {
    for (const [i, route] of ['140', '420', '4212'].entries()) {
      const x = 14 + i * 202;
      c.fillStyle = i === 2 ? '#4ab171' : '#5c94d8'; c.fillRect(x, 14, 8, 66);
      text(route, x + 20, 49, 36, '#efefcc', 'left');
      text((3 + i*3) + '분', x + 184, 49, 36, '#ffb646', 'right');
    }
    c.fillStyle = 'rgba(7,15,19,.35)';
    for (let y=0; y<94; y+=4) c.fillRect(0, y, 620, 1);
    for (let x=0; x<620; x+=4) c.fillRect(x, 0, 1, 94);
  });
  paint('frost', 792, 40, '#d0d8d5', () => {
    c.fillStyle = '#edf0ec'; c.fillRect(0, 2, 792, 3); c.fillRect(0, 35, 792, 3);
    for (const s of [-1, 1]) {
      c.fillStyle = '#859799';
      for (let i=0; i<16; i++) c.fillRect(391 + s * (112 + i*18), 16, 9, 9);
    }
    // Leave the centre clear for the narrow mullion behind each band.
    text('강남역', 337, 20, 24, '#385559');
    text('Gangnam', 455, 20, 21, '#385559');
  });
  return { texture, labels };
}

function crownGeometry() {
  const g = new THREE.IcosahedronGeometry(1, 1);
  const p = g.getAttribute('position'), colors = [];
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
    const r = 1 + 0.14 * Math.cos(14 * x + 9 * z + 6 * y);
    p.setXYZ(i, x * r, y * r, z * r);
    const v = 0.75 + y * 0.23;
    colors.push(v, v, v);
  }
  g.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  return g;
}

/** Segments follow the curb, and each normal points toward the buildings. */
export function addStreetProps(scene, segments, exits = [], solids = []) {
  const group = new THREE.Group();
  group.name = '강남로 가로시설';
  const rand = seededRandom(5525);
  const atlas = signage(exits);
  const solid = new THREE.MeshStandardMaterial({ roughness: 0.67, metalness: 0.18 });
  const trees = [];
  const boxGeom = new THREE.BoxGeometry();
  const plane = new THREE.PlaneGeometry();
  const batch = (geometry, material, shadow = true) => ({ geometry, material, shadow, transforms: [], colors: [] });
  const boxes = batch(boxGeom, solid);
  const poles = batch(new THREE.CylinderGeometry(1, 1, 1, 8, 1, true), solid);
  const steelFinish = new THREE.MeshStandardMaterial({
    roughness: .215, metalness: .55, envMapIntensity: 1.4
  });
  const trim = batch(trimProfile(), steelFinish);
  const rails = batch(new THREE.CylinderGeometry(1, 1, 1, 12), steelFinish);
  const stone = batch(boxGeom, stationStone());
  const strips = batch(boxGeom,new THREE.MeshBasicMaterial(),false);
  const glass = batch(boxGeom, new THREE.MeshStandardMaterial({
    normalMap: rainBeads(), normalScale: new THREE.Vector2(.45,.45),
    roughness: .078, metalness: .32,
    transparent: true, opacity: .245, depthWrite: false
  }), false);
  // Keep the view through both walls clear. At a grazing angle the
  // environment reflected by the wet panes contributes more than the view.
  glass.material.onBeforeCompile = shader => {
    shader.vertexShader = shader.vertexShader.replace('#include <uv_vertex>', `
      #include <uv_vertex>
      vec3 panelSize = vec3(length(instanceMatrix[0].xyz),
        length(instanceMatrix[1].xyz), length(instanceMatrix[2].xyz));
      vNormalMapUv *= vec2(abs(normal.x) > .5 ? panelSize.z : panelSize.x,
        abs(normal.y) > .5 ? panelSize.z : panelSize.y);
    `);
    shader.fragmentShader = shader.fragmentShader.replace('#include <opaque_fragment>', `
      float grazing = 1.0 - abs(dot(normalize(vViewPosition), normal));
      diffuseColor.a += .31 * grazing * grazing;
      outgoingLight += .65 * reflectedLight.indirectSpecular;
      #include <opaque_fragment>
    `);
  };
  const foliage = foliageTexture();
  const crowns = batch(crownGeometry(), new THREE.MeshLambertMaterial({
    map: canopyTexture(foliage), vertexColors: true
  }));
  const leaves = batch(plane, new THREE.MeshLambertMaterial({
    map: foliage, side: THREE.DoubleSide, alphaTest: 0.42
  }), false);
  const shadows = batch(plane, new THREE.MeshBasicMaterial({
    map: shadowTexture(), transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1
  }), false);
  const positions = [], uvs = [], indices = [];
  const part = new THREE.Object3D();
  const Y = new THREE.Vector3(0, 1, 0), direction = new THREE.Vector3();
  let ox, oz, nx, nz, yaw;
  function frame(x, z, normalX, normalZ) {
    ox = x; oz = z; nx = normalX; nz = normalZ;
    yaw = Math.atan2(nx, nz);
  }
  // All measurements below are relative to the surface of the sidewalk.
  function obstacle(t,d,w,depth,height) {
    solids.push({x:ox+nz*t+nx*d,z:oz-nx*t+nz*d,w,d:depth,height,yaw})
  }
  function place(t, h, d) {
    part.position.set(ox + nz * t + nx * d, pavement + h, oz - nx * t + nz * d);
  }
  function add(b, color) {
    part.updateMatrix();
    b.transforms.push(part.matrix.clone());
    b.colors.push(color);
  }
  function block(t, h, d, w, height, depth, color, target = boxes) {
    place(t, h, d);
    part.scale.set(w, height, depth);
    part.rotation.set(0, yaw, 0);
    if (target === trim && w > height) {
      part.scale.set(height, w, depth);
      part.rotateZ(PI/2);
    }
    add(target, color);
  }
  function rod(t, h, d, t2, h2, d2, radius, color = steel, target = poles) {
    place((t + t2) / 2, (h + h2) / 2, (d + d2) / 2);
    const x = t2 - t, z = d2 - d;
    direction.set(nz * x + nx * z, h2 - h, -nx * x + nz * z);
    part.scale.set(radius, direction.length(), radius);
    part.quaternion.setFromUnitVectors(Y, direction.normalize());
    add(target, color);
  }
  function shadow(t, d, w, depth) {
    place(t, 0.012, d);
    part.scale.set(w, depth, 1);
    part.rotation.set(-PI / 2, yaw, 0, 'YXZ');
    add(shadows, 0xffffff);
  }
  function sign(key, t, h, d, w, height, angle) {
    const uv = atlas.labels.get(key);
    if (!uv) return;
    place(t, h, d);
    const { x, y, z } = part.position;
    const dx = Math.cos(yaw + angle) * w * 0.5, dz = -Math.sin(yaw + angle) * w * 0.5;
    const b = y - height * 0.5, a = y + height * 0.5, base = positions.length / 3;
    positions.push(x - dx, b, z - dz, x + dx, b, z + dz, x + dx, a, z + dz, x - dx, a, z - dz);
    uvs.push(uv[0], uv[1], uv[2], uv[1], uv[2], uv[3], uv[0], uv[3]);
    indices.push(base, base + 1, base + 2, base, base + 2, base + 3);
  }

  function tree(t) {
    obstacle(t,1.02,.42,.42,3.6);
    const d = 1.02;
    trees.push({x:ox+nz*t+nx*d, z:oz-nx*t+nz*d, yaw});
    // Preserve the placement sequence of existing benches and street lights
    // while the tree meshes use their own separate seed.
    for (let i=0;i<252;i++) rand();
    shadow(t, d, 2.55, 2.1);
    block(t, 0.02, d, 1.47, 0.04, 1.47, iron);
    block(t, 0.04, d, 1.29, 0.018, 1.29, 0x544337);
    for (const s of [-1, 1]) {
      block(t + s * 0.69, 0.047, d, 0.075, 0.03, 1.44, steel);
      block(t, 0.047, d + s * 0.69, 1.3, 0.03, 0.075, steel);
    }
  }

  function lamp(t, streetName) {
    obstacle(t,.67,.27,.27,8.7);
    const d = 0.67;
    shadow(t, d, 1.45, 1.25);
    block(t, 0.085, d, 0.46, 0.17, 0.46, 0x8d9391);
    rod(t, 0.16, d, t, 0.95, d, 0.165, iron);
    rod(t, 0.9, d, t, 8.72, d, 0.093, 0x687784);
    for (const h of [0.94, 1.1, 7.72]) rod(t, h, d, t, h + 0.064, d, 0.117, silver);
    rod(t, 8.7, d, t, 9.13, 0.28, 0.094, 0x687784);
    rod(t, 9.12, 0.29, t, 9.36, -0.54, 0.085, 0x687784);
    rod(t, 9.36, -0.51, t, 9.39, -2.13, 0.072, 0x687784);
    rod(t, 7.81, d, t, 9.35, -1.1, 0.037, steel);
    block(t, 9.37, -2.39, 0.42, 0.16, 0.94, iron);
    block(t, 9.27, -2.45, 0.37, 0.07, 0.75, 0xfaf4dc);
    if (streetName) {
      block(t, 4.33, 1.65, 0.095, 0.57, 1.92, steel);
      for (const s of [-1, 1]) sign(streetName, t + s * 0.05, 4.33, 1.65, 1.88, 0.55, s * PI * 0.5);
    }
  }

  function bench(t, d, facing = 1) {
    obstacle(t,d,1.98,.55,.72);
    shadow(t, d, 2.75, 1.09);
    for (const s of [-1, 1]) {
      block(t + s * 0.74, 0.21, d, 0.074, 0.42, 0.43, iron);
      block(t + s * 0.74, 0.6, d - facing * 0.246, 0.068, 0.52, 0.053, iron);
    }
    for (let i = 0; i < 5; i++) block(t, 0.447, d - 0.198 + i * 0.099, 1.98, 0.067, 0.085, 0x9c6340);
    for (let i = 0; i < 2; i++) block(t, 0.656 + i * 0.133, d - facing * 0.207, 1.98, 0.118, 0.046, 0xa87047);
  }

  function rail(t, length) {
    obstacle(t+length/2,.265,length,.08,.92);
    const d = 0.265;
    for (const h of [0.33, 0.89]) rod(t, h, d, t + length, h, d, 0.043, steel);
    const count = Math.ceil(length / 2.25);
    for (let i = 0; i <= count; i++) {
      const x = t + length * i / count;
      block(x, 0.46, d, 0.086, 0.92, 0.088, iron);
      block(x, 0.785, d - 0.05, 0.067, 0.088, 0.02, 0xf1b82b);
      if (i < count) {
        const q = x + length / count * 0.5;
        for (const offset of [-0.18, 0, 0.18]) block(q + offset, 0.61, d, 0.037, 0.53, 0.037, steel);
      }
    }
  }

  // Street side of exit 11, starting beyond the last tree grate. Posts
  // and collars stay on the kerb side of the station and its number pillar.
  function stationBarrier() {
    const d = .265, pitch = 2.06, start = -8.0-5*pitch, end = start + 11*pitch;
    obstacle((start+end)/2,d,end-start+.1,.1,.95);
    rod(start-.045,.918,d,end+.045,.918,d,.032,0xe4e2d9,rails);
    for (let i=0; i<=11; i++) {
      const t = start+i*pitch;
      rod(t,.022,d,t,.89,d,.044,0xc6cbc9,rails);
      rod(t,.002,d,t,.036,d,.073,steel,rails);
      rod(t,.803,d,t,.847,d,.045,0x77838a,rails);
      rod(t,.852,d,t,.891,d,.048,0xe8e7de,rails);
      if(i<5){
        rod(t,.415,d,t+pitch,.415,d,.019,0xa1afb3,rails);
        rod(t,.708,d,t,.755,d,.045,0x343b41,rails);
        rod(t,.754,d,t,.795,d,.045,0xe0ae46,rails);
      }
      shadow(t,d,.51,.42);
    }
  }

  function planter(t) {
    obstacle(t,.94,2.62,.92,.84);
    shadow(t, 0.94, 3.62, 1.5);
    block(t, 0.25, 0.94, 2.58, 0.5, 0.84, 0xb4b0a6);
    block(t, 0.49, 0.94, 2.64, 0.083, 0.89, 0xd5d1c6);
    for (let i = 0; i < 5; i++) {
      const x = t + i * 0.48 - 0.96;
      block(x, 0.61, 0.94, 0.39, 0.28 + rand() * 0.17, 0.405, 0x638345, crowns);
      for (let k = 0; k < 3; k++) {
        place(x, 0.77, 0.94 + (k - 1) * 0.24);
        part.rotation.set(-0.43, yaw + rand() - 0.5, rand() * PI, 'YXZ');
        part.scale.set(0.88, 0.78, 1);
        add(leaves, k === 1 ? 0x8ab250 : 0x69a14b);
      }
    }
  }

  // Gangnam Station's slip lanes leave short triangular pedestrian islands.
  // Their curbs are too short for the regular stretches of street furniture.
  function crossingEdge(width) {
    const yellow = 0xe8b638;
    const tiles = Math.round(width / 0.3);
    for (let i = 0; i < tiles; i++) {
      block((i + 0.5) * 0.3 - width / 2, 0.017, 0.48, 0.287, 0.028, 0.57, yellow);
    }
    for (let i = 0; i <= 2; i++) {
      const t = (i - 1) * (width / 2 - 0.1);
      obstacle(t,.89,.17,.17,.86);
      shadow(t, 0.89, 0.62, 0.62);
      rod(t, 0, 0.89, t, 0.84, 0.89, 0.082, charcoal);
      rod(t, 0.64, 0.89, t, 0.73, 0.89, 0.085, yellow);
      block(t, 0.855, 0.89, 0.149, 0.031, 0.149, iron);
    }
  }

  function intersectionIslands() {
    for (const s of [-1, 1]) {
      frame(18, 24 * s, 1, 0);
      crossingEdge(5.4);
      tree(-s * 5.65);
      frame(24, 14.5 * s, 0, s);
      crossingEdge(5.4);
      tree(s * 9.4);
      frame(-22.8, 14.5 * s, 0, s);
      crossingEdge(3.6);
      frame(-18, 18.65 * s, -1, 0);
      planter(-1.41 * s);
    }
    frame(18, 52.45, 1, 0);
    tree(0);
    lamp(-3.9);
    frame(26.21, 39.21, 0.759, 0.651);
    rail(-5.45, 10.9);
    planter(-2.08);
    frame(45.25, 21.98, 0.557, 0.83);
    tree(0);
    frame(-47.05, 14.5, 0, 1);
    tree(0);
    bench(-4.26, 0.96);
  }

  function shelter(t) {
    obstacle(t,2.22,5.3,.13,2.78);
    for(const s of [-1,1])obstacle(t+s*2.6,1.39,.13,1.52,2.65);
    const glassColor = 0x93babe;
    shadow(t, 1.5, 7.4, 2.76);
    block(t, 2.7, 1.39, 5.63, 0.145, 1.99, iron);
    block(t, 2.78, 1.39, 5.38, 0.049, 1.85, silver);
    block(t, 2.54, 0.47, 5.63, 0.24, 0.16, 0x273947);
    block(t, 2.69, 0.39, 5.63, 0.054, 0.024, 0x47bac7);
    // Recess the route display into the fascia, keeping the bench beneath
    // the continuous strip light and the existing glass wall.
    sign('stop', t - 1.22, 2.55, 0.38, 1.42, 0.226, PI);
    sign('arrival', t + 1.18, 2.54, .381, 1.41, .214, PI);
    block(t, 2.621, 1.74, 4.99, .035, .122, 0xfff5da);
    block(t, .22, 2.22, 5.23, .046, .067, steel);
    for (const x of [-2.6, -0.9, 0.9, 2.6]) {
      block(t + x, 1.35, 2.22, 0.099, 2.71, 0.108, iron);
      block(t + x, 2.58, 1.37, 0.089, 0.099, 1.78, iron);
    }
    block(t, 1.39, 2.22, 5.2, 2.34, 0.036, glassColor, glass);
    block(t, 1.04, 2.22, 5.22, 0.073, 0.052, 0xc4d5d6);
    sign('stop', t, 2.565, 2.283, 1.43, .224, 0);
    block(t, 2.565, 2.22, 1.52, .26, .119, charcoal);
    for (const s of [-1, 1]) {
      block(t + s * 2.6, 1.33, 1.39, 0.08, 2.24, 1.52, iron);
      for (const end of [-1, 1]) {
        block(t + s * 2.6, 1.33, 1.39 + end * .65, .112, 2.17, .051, steel);
      }
      sign('timetable', t + s * 2.554, 1.33, 1.39, 1.22, 2.06, -s * PI / 2);
      sign(s > 0 ? 'poster' : 'autumn', t + s * 2.646, 1.33, 1.39, 1.22, 2.06, s * PI / 2);
      bench(t + s * 1.12, 1.76, -1);
    }
    rod(t + 3.38, 0, 0.69, t + 3.38, 3.1, 0.69, 0.056, iron);
    block(t + 3.38, 2.89, 0.69, 0.598, 0.98, 0.129, 0x173958);
    for (const s of [-1, 1]) sign('bus', t + 3.38, 2.89, 0.69 + s * 0.068, 0.58, 0.96, s > 0 ? 0 : PI);
  }

  function entrance(exit) {
    const { x, z, number } = exit;
    const main = Number(number) === 11;
    frame(x, z, exit.nx, exit.nz);
    // Open the stairway toward the station intersection.
    const side = Math.sign(x * nz - z * nx) || 1;
    const d = 2.34, granite = 0x909695, greenGlass = 0xacc7c1;
    const heading = main ? 'heading11' : 'station' + number;
    if (main) stationBarrier();
    shadow(0, d, 12.25, 5.68);
    block(0, 0.02, d, 8.81, 0.039, 2.89, 0x12191e);
    block(-side * 4.78, 0.019, d, 0.53, 0.039, 2.83, 0xeaba32);
    for (let i = 0; i < 21; i++) {
      const v = (1 - i / 21) ** 2;
      const t = side * (-4.24 + i * .325);
      // The existing pavement stays intact. A shallow flight of shaded
      // treads and contrasting nosings fades into the recessed dark floor.
      if (main && i < 17) {
        const top = .065 - i*.0014;
        block(t + side*.15, top-.015, d, .31, .03, 2.8, new THREE.Color(0x747876).multiplyScalar(v));
        block(t, top, d, .041, .009, 2.81, new THREE.Color(i===0?0xeec150:0xc3c7c5).multiplyScalar(v));
      } else {
        block(t, .042, d, .044, .018, 2.83, new THREE.Color(0xabb4b3).multiplyScalar(v));
      }
    }
    for (const s of [-1, 1]) {
      const q = d + s * 1.48;
      if (!main) block(0, 0.33, q, 8.94, 0.66, 0.22, granite);
      block(0, 0.682, q, 8.98, 0.08, 0.257, silver, main ? trim : boxes);
      if (main) {
        // Short granite panels with a recessed joint and damp lower edge.
        block(0, .364, q, 8.93, .59, .208, 0x545859);
        for (let i=-4; i<4; i++) {
          const left = Math.max(i*1.18, -4.47), right = Math.min((i+1)*1.18, 4.47);
          const tint = new THREE.Color(0xf6f6f5).multiplyScalar(.94+.053*Math.sin(i*14.2+s));
          block((left+right)/2,.37,q,right-left-.01,.54,.22,tint,stone);
        }
        block(0, .052, q, 8.96, .103, .233, 0x45494b);
        block(0, .632, q, 8.95, .022, .23, 0x50585e);
        block(0, .711, q + s*.123, 8.96, .018, .019, 0xe1e3de, trim);
        block(0, .745, q, 8.51, .048, .09, 0x3b494d);
        block(0, 2.937, q, 8.51, .047, .091, 0x213338);
        for (const t of [-3.18,-1.06,1.06,3.18]){
          block(t, 1.94, q, .016, 2.44, .049, 0x659085);
          for (const h of [.854,2.42]) block(t,h,q,.095,.069,.105,silver,trim);
        }
        // Stainless steel upper rail, slim brackets and frosted safety
        // bands. Both sides are legible through the opposite glass panel.
        rod(-4.25, 1.18, q-s*.074, 4.25, 1.18, q-s*.074, .027, silver, rails);
        // A round handhold on the pavement side, with returned ends so
        // nothing projects into the passage beyond the entrance footprint.
        if (s > 0) {
          const outer = q+.167;
          rod(-4.19,1.038,outer,4.19,1.038,outer,.026,0xe2e2da,rails);
          for (const end of [-1,1]) {
            rod(end*4.176,1.038,outer,end*4.24,1.038,outer-.06,.026,silver,rails);
            rod(end*4.24,1.038,outer-.048,end*4.24,1.038,q+.053,.026,silver,rails);
          }
          for(const t of [-2.12,0,2.12]) {
            block(t,.97,q+.076,.061,.092,.028,steel,trim);
            rod(t,.967,q+.082,t,.967,outer,.013,silver,rails);
            rod(t,.959,outer,t,1.025,outer,.013,silver,rails);
          }
        }
        for (const k of [-1.5, -.5, .5, 1.5]) {
          for (const dir of [-1,1]) {
            sign('frost', k*2.12, 1.321, q+dir*.026, 2.03, .102, dir>0?0:PI);
          }
        }
        block(0, 2.983, q-s*.24, 7.86, .061, .14, charcoal);
        for(const k of [-3,-1,1,3]){
          block(k*.98, 2.945, q-s*.24, 1.907, .027, .118, 0xfff4dd,strips);
          block(k*.98, .926, q-s*.096, 1.907, .017, .016, 0xffe5bc,strips);
        }
        block(0, 3.155, q+s*.139, 9.32, .031, .016, 0x18242e);
      }
      block(0, 1.92, q, 8.5, 2.39, 0.04, greenGlass, glass);
      if (!main) block(0, 1.29, q, 8.5, 0.085, 0.052, 0xd8e2df);
      for (const a of [-4.24, -2.12, 0, 2.12, 4.24]) {
        block(a, 1.9, q, .097, 2.45, .13, main?0x647477:iron,main?trim:boxes);
        // Each transverse beam spans both sides. Draw it just once.
        if (s < 0) block(a, 3.04, d, .083, .109, 3.25, steel);
        if (main) {
          block(a, 1.854, q+s*.069, .061, 2.23, .009, 0xa0aca9,trim);
          block(a, .813, q, .136, .175, .154, 0x556264,trim);
          block(a, 1.18, q-s*.069, .048, .047, .078, steel);
        }
      }
      const railD=q-s*.169;
      rod(-side*4.42,.93,railD,side*1.4,.14,railD,main?.028:.038,silver,main?rails:poles);
      if (main) {
        rod(-side*4.42,.93,railD,-side*4.42,.74,railD,.028,silver,rails);
        rod(-side*4.42,.74,railD,-side*4.42,.69,q,.028,silver,rails);
        for(const a of [-3.82,-2.32,-.82,.68]){
          const h=.93-(a+4.42)*(.79/5.82);
          rod(side*a,h,railD,side*a,h-.09,q,.019,steel,rails);
        }
      }
      block(0, 3.095, q + s * 0.056, 9.36, 0.25, 0.16, main?0x58656f:0x394756,main?trim:boxes);
      block(-side * 2.77, 2.79, q + s * 0.086, 2.92, 0.563, 0.15, 0x17263d);
      sign(heading, -side * 2.77, 2.79, q + s * 0.171, 2.88, 0.547, s > 0 ? 0 : PI);
    }
    block(0, 3.174, d, 9.3, 0.068, 3.1, 0x71a2ad, glass);
    for (const s of [-1, 0, 1]) block(0, 3.22, d + s * 1.57, 9.49, 0.082, 0.106, silver,main?trim:boxes);
    block(4.3 * side, 1.85, d, 0.09, 2.45, 2.97, greenGlass, glass);
    block(4.3 * side, 0.33, d, 0.19, 0.66, 3.04, main?0xf6f6f5:granite,main?stone:boxes);
    block(-4.6 * side, 2.919, d, 0.131, 0.641, 3.37, charcoal);
    sign(heading, -4.674 * side, 2.919, d, 3.32, 0.631, -side * PI / 2);
    const p = -5.23 * side;
    block(p, 1.95, 0.98, 0.64, 3.9, 0.64, main?0x242a30:0x192637);
    block(p, 3.938, 0.98, 0.66, 0.73, 0.66, main?0x242a30:0xffc72c);
    if (main) {
      block(p, .062, .98, .706, .122, .706, steel);
      block(p, .138, .98, .677, .037, .677, charcoal);
      for(const h of [.703,2.092]) block(p,h,.98,.648,.022,.648,steel);
      block(p, 4.321, .98, .674, .037, .674, iron);
      for (const i of [-1,1]) for (const j of [-1,1]){
        block(p+i*.318, 2.208, .98+j*.318, .024, 4.181, .024, 0x464f55);
      }
    }
    for (let k = 0; k < 4; k++) {
      const a = k * PI / 2;
      const s = Math.sin(a), c = Math.cos(a);
      if (main) {
        sign('pillar11', p+.334*s, 3.204, .98+.334*c, .621, 2.174, a);
        block(p+.33*s,1.601,.98+.33*c,.564*Math.abs(c)+.024*Math.abs(s),.947,
          .564*Math.abs(s)+.024*Math.abs(c),silver);
        sign('transfer11',p+.345*s,1.601,.98+.345*c,.526,.905,a);
      } else {
        sign('number' + number, p + .336*s, 3.94, .98 + .336*c, .638, .713, a);
        sign('metro', p + .324*s, 3.018, .98 + .324*c, .624, 1.01, a);
      }
    }
  }

  for (const exit of exits) entrance(exit);
  const stops = [];
  for (const s of segments) {
    frame((s.x1 + s.x2) / 2, (s.z1 + s.z2) / 2, s.nx, s.nz);
    const length = Math.hypot(s.x2 - s.x1, s.z2 - s.z1);
    if (!(length > 5)) continue;
    const low = -length / 2, high = length / 2;
    const reserved = [];
    if(nx===1&&Math.abs(ox-18)<.5){
      for (const z of [-54,-116,-167,-220,-270,-320,-376,-427,-478,-529,-580,-631,-682,-733])reserved.push([oz-z,1.35])
      reserved.push([oz+62,3.8])
    }
    for (const e of exits) {
      if (Math.abs((e.x - ox) * nx + (e.z - oz) * nz) < 4.4) {
        reserved.push([(e.x - ox) * nz - (e.z - oz) * nx, 6.2]);
      }
    }
    function free(t, r) {
      return t - r > low && t + r < high && reserved.every(([x, radius]) => Math.abs(t - x) > radius + r);
    }
    // Space shelters at intervals across separate blocks as well as long curbs.
    const northSouth = Math.abs(nx) > 0.85;
    const street = northSouth ? '강남대로' : ox > 0 ? '테헤란로' : '서초대로';
    if (length > 47 && (northSouth || Math.abs(oz) < 40)) {
      for (let t = low + (length < 90 ? length * 0.58 : 49 + rand() * 22); t < high; t += 329) {
        const x = ox + nz * t, z = oz - nx * t;
        if (Math.hypot(x, z) > 395 || !free(t, 5.3) ||
          stops.some(b => Math.hypot(x - b.x, z - b.z) < 203 && b.nx * nx + b.nz * nz > 0.8)) continue;
        shelter(t);
        stops.push({ x, z, nx, nz });
        reserved.push([t, 4.6]);
      }
    }
    const nearest = Math.hypot(ox + low * nz, oz - low * nx) < Math.hypot(ox + high * nz, oz - high * nx) ? low : high;
    const step = Math.max(1, Math.ceil((length - 10) / 35));
    let posted = false;
    for (let i = 0; i <= step; i++) {
      const t = nearest * (1 - 2 * i / step) * (1 - Math.min(0.7, 9 / length));
      if (!free(t, 1.25)) continue;
      const showSign = !posted && Math.hypot(ox + nz * t, oz - nx * t) < 90;
      lamp(t, showSign ? street : null);
      reserved.push([t, 1.2]);
      posted = true;
    }
    for (let t = low + 6 + rand() * 5; t < high; t += 10.4 + rand() * 4.2) {
      if (!free(t, 2.3)) continue;
      tree(t);
      reserved.push([t, 1.42]);
    }
    for (let t = low + 7 + rand() * 4; t < high; t += 22 + rand() * 17) {
      if (!free(t, 1.72)) continue;
      if (rand() < 0.53) planter(t);
      else bench(t, 0.94);
    }
    if (length > 23) {
      for (let t = low + 1.3; t + 8.3 < high; t += 38 + rand() * 24) {
        if (stops.some(b => Math.hypot(ox + nz * (t + 4) - b.x, oz - nx * (t + 4) - b.z) < 9.3)) continue;
        if (nx === 1 && Math.abs(ox - 18) < .5 && Math.abs(oz - (t + 4.15) + 62) < 7.4) continue;
        rail(t, 8.3);
      }
    }
  }
  intersectionIslands();
  // Fill the gap along the curb between the steps and the vent. Keep the
  // full width of the exit, tactile strip and the pedestrian flow clear.
  for(const z of [-77.12,-65.68]){
    if(trees.some(t=>Math.abs(t.x-19.02)<1.5&&Math.abs(t.z-z)<3.3))continue;
    if(solids.some(o=>Math.abs(o.x-19.02)<.85&&Math.abs(o.z-z)<1.35))continue;
    frame(18,z,1,0);
    tree(0);
  }
  plantTrees(group, trees, scene.userData.breeze);
  for (const [name, b] of Object.entries({ boxes, poles, crowns, leaves, shadows, trim, rails, stone, glass, strips })) {
    if (!b.transforms.length) continue;
    const mesh = new THREE.InstancedMesh(b.geometry, b.material, b.transforms.length);
    mesh.name = 'Street ' + name;
    if(b===strips)mesh.userData.night=on=>mesh.material.color.setScalar(on?1.95:.69)
    mesh.castShadow = b.shadow;
    mesh.receiveShadow = b !== shadows;
    const color = new THREE.Color();
    b.transforms.forEach((m, i) => {
      mesh.setMatrixAt(i, m);
      mesh.setColorAt(i, color.set(b.colors[i]));
    });
    mesh.computeBoundingSphere();
    group.add(mesh);
  }
  if (positions.length) {
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
    geo.setIndex(indices);
    const signs = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ map: atlas.texture }));
    signs.name = 'Station signs';
    group.add(signs);
  }
  scene.add(group);
  return group;
}
