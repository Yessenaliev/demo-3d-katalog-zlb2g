/* Общий движок показа: свет, небо, площадка, съёмка. Каждая страница задаёт свою подачу. */
import * as THREE from 'three';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {DRACOLoader} from 'three/addons/loaders/DRACOLoader.js';
import {EffectComposer} from 'three/addons/postprocessing/EffectComposer.js';
import {RenderPass} from 'three/addons/postprocessing/RenderPass.js';
import {UnrealBloomPass} from 'three/addons/postprocessing/UnrealBloomPass.js';
import {OutputPass} from 'three/addons/postprocessing/OutputPass.js';
export {THREE};

export const $ = id => document.getElementById(id);
export const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
export const mix = (a, b, t) => a + (b - a) * t;
export const sstep = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
export const fade = (a, b, x, f = .025) => sstep(a - f, a + f, x) * (1 - sstep(b - f, b + f, x));
export const V = (x, y, z) => new THREE.Vector3(x, y, z);
export const CONTACT = 'https://wa.me/77753219818';
export const SNAP = location.search.includes('snap');
export const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;

/* ---------- «лук»: набор параметров света и неба, между двумя можно плавно переходить ---------- */
const LOOK0 = {top:'#06080b', hor:'#171b20', gnd:'#0b0d10', fog:'#12161b', glow:0, keyI:3.1, keyC:'#fff0dd', keyP:[-6, 11, 9], rimI:1.6, rimC:'#a9c3ff', envI:.5, fillI:.25, fillC:'#8d9bb5', frontI:0, exp:1.05, bloom:.14, groundC:'#6a6c6e', fogNear:22, fogFar:80, lamp:0};
export const look = o => Object.assign({}, LOOK0, o);
const tmpA = new THREE.Color(), tmpB = new THREE.Color();
export function mixLook(a, b, t) {
  const o = {};
  for (const k in a) {
    const x = a[k], y = b[k];
    if (typeof x === 'number') o[k] = mix(x, y, t);
    else if (Array.isArray(x)) o[k] = x.map((v, i) => mix(v, y[i], t));
    else o[k] = '#' + tmpA.set(x).lerp(tmpB.set(y), t).getHexString();
  }
  return o;
}

/* ---------- окружение для бликов ---------- */
function envScene(kind) {
  const s = new THREE.Scene();
  const wall = kind === 'day' ? 0x59616c : 0x0a0b0d;
  const room = new THREE.Mesh(new THREE.BoxGeometry(34, 16, 34), new THREE.MeshBasicMaterial({color:wall, side:THREE.BackSide}));
  room.position.y = 7; s.add(room);
  const panel = (w, h, pos, k, col = 0xffffff) => {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({color:new THREE.Color(col).multiplyScalar(k), side:THREE.DoubleSide}));
    m.position.set(...pos); m.lookAt(0, 1.4, 0); s.add(m); return m;
  };
  if (kind === 'day') {
    panel(34, 34, [0, 15, 0], 4.2, 0xcfe0ff).rotation.set(Math.PI / 2, 0, 0);   // небо
    panel(12, 9, [-9, 8, 9], 9, 0xfff0d8);                                       // солнце
    panel(34, 12, [0, 3, -16], 2.2, 0xdbe6ff);
    panel(34, 12, [16, 3, 0], 1.6, 0xdbe6ff);
    panel(34, 34, [0, .02, 0], .55, 0x8a8372).rotation.set(-Math.PI / 2, 0, 0);
  } else {
    panel(16, 7, [-5, 12.5, 7], 9, 0xfff0dc);
    panel(3.2, 11, [-14.5, 5.5, -1], 6, 0xcfe0ff);
    panel(3.2, 11, [14.5, 5.5, -4], 5, 0xffe2bf);
    panel(24, 2.4, [0, 4.5, -15.5], 4, 0xffffff);
    panel(30, 30, [0, .02, 0], .45, 0x9a9a95).rotation.set(-Math.PI / 2, 0, 0);
  }
  return s;
}

/* ---------- текстура площадки ---------- */
const GROUNDS = {
  concrete:{base:'#6d6e6c', blot:.04, noise:15, tile:14},
  grass:{base:'#59753f', blot:.09, noise:22, tile:26},
  asphalt:{base:'#4c4d50', blot:.05, noise:26, tile:18},
  snow:{base:'#e6ebf2', blot:.05, noise:7, tile:22},
  sand:{base:'#a79a80', blot:.05, noise:20, tile:20}
};
export function groundTex(kind) {
  const d = GROUNDS[kind] || GROUNDS.concrete, c = document.createElement('canvas'); c.width = c.height = 1024; const g = c.getContext('2d');
  g.fillStyle = d.base; g.fillRect(0, 0, 1024, 1024);
  for (let i = 0; i < 90; i++) {
    const x = Math.random() * 1024, y = Math.random() * 1024, r = 40 + Math.random() * 190, a = .02 + Math.random() * d.blot, l = Math.random() < .5 ? 255 : 0;
    const gr = g.createRadialGradient(x, y, 0, x, y, r); gr.addColorStop(0, `rgba(${l},${l},${l},${a})`); gr.addColorStop(1, `rgba(${l},${l},${l},0)`); g.fillStyle = gr; g.fillRect(0, 0, 1024, 1024);
  }
  const im = g.getImageData(0, 0, 1024, 1024), p = im.data;
  for (let i = 0; i < p.length; i += 4) { const n = (Math.random() - .5) * d.noise; p[i] += n; p[i + 1] += n; p[i + 2] += n; }
  g.putImageData(im, 0, 0);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(d.tile, d.tile); t.anisotropy = 8; return t;
}

/* ---------- сцена ---------- */
export function createStage(o = {}) {
  o = Object.assign({composer:true, env:'studio', ground:'concrete', shadow:8, fov:30, bias:1.2, ratio:1.6, near:.1, groundR:150}, o);
  const canvas = o.canvas || $('gl');
  const renderer = new THREE.WebGLRenderer({canvas, antialias:!o.composer, powerPreference:'high-performance', preserveDrawingBuffer:SNAP});
  renderer.setPixelRatio(Math.min(devicePixelRatio, o.ratio));
  renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 0;
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(o.fov, 1, o.near, 400);
  scene.fog = new THREE.Fog(0x12161b, 22, 80);
  const pm = new THREE.PMREMGenerator(renderer);
  scene.environment = pm.fromScene(envScene(o.env), .03).texture; pm.dispose();

  const sky = {top:new THREE.Color(), hor:new THREE.Color(), gnd:new THREE.Color()};
  const skyMat = new THREE.ShaderMaterial({
    side:THREE.BackSide, depthWrite:false, fog:false,
    uniforms:{top:{value:sky.top}, hor:{value:sky.hor}, gnd:{value:sky.gnd}, glow:{value:0}, sun:{value:new THREE.Vector2(-.55, -.85)}},
    vertexShader:'varying vec3 d;void main(){d=normalize(position);gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
    fragmentShader:'varying vec3 d;uniform vec3 top,hor,gnd;uniform float glow;uniform vec2 sun;void main(){float y=d.y;vec3 c=y>0.?mix(hor,top,pow(smoothstep(0.,.7,y),.65)):mix(hor,gnd,smoothstep(0.,-.25,y));float az=pow(max(0.,dot(normalize(vec2(d.x,d.z)),normalize(sun))),3.);c+=vec3(.55,.28,.16)*glow*az*exp(-abs(y)*5.5);gl_FragColor=vec4(c,1.);}'
  });
  const dome = new THREE.Mesh(new THREE.SphereGeometry(200, 32, 16), skyMat); dome.renderOrder = -1; scene.add(dome);
  const ground = new THREE.Mesh(new THREE.CircleGeometry(o.groundR, 64), new THREE.MeshStandardMaterial({map:groundTex(o.ground), roughness:.88, metalness:0}));
  ground.rotation.x = -Math.PI / 2; ground.position.y = -.05; ground.receiveShadow = true; scene.add(ground);

  const key = new THREE.DirectionalLight(0xfff0dd, 3); key.castShadow = true; key.shadow.mapSize.set(2048, 2048);
  Object.assign(key.shadow.camera, {left:-o.shadow, right:o.shadow, top:o.shadow, bottom:-o.shadow, near:1, far:60}); key.shadow.bias = -.0003; key.shadow.normalBias = .02; key.shadow.radius = 4;
  scene.add(key);
  const rim = new THREE.DirectionalLight(0xa9c3ff, 1.5); rim.position.set(9, 5, -11); scene.add(rim);
  const fill = new THREE.HemisphereLight(0x8d9bb5, 0x1a1a1c, .25); scene.add(fill);
  const front = new THREE.DirectionalLight(0xc9d6ff, 0); front.position.set(3, 4.5, 14); scene.add(front);
  const lamps = [];

  let composer = null, bloom = null;
  if (o.composer) {
    composer = new EffectComposer(renderer, new THREE.WebGLRenderTarget(4, 4, {type:THREE.HalfFloatType, samples:4}));
    composer.addPass(new RenderPass(scene, camera));
    bloom = new UnrealBloomPass(new THREE.Vector2(256, 256), .2, .7, .9); composer.addPass(bloom);
    composer.addPass(new OutputPass());
  }

  const st = {THREE, renderer, scene, camera, composer, bloom, key, rim, fill, front, ground, sky, skyMat, lamps, W:1, H:1, glowMats:[], glowMul:1, started:0, exp:1.05, o};

  st.addLamp = (pos, color = 0xffc98a, dist = 7) => { const l = new THREE.PointLight(color, 0, dist, 1.7); l.position.copy(pos); scene.add(l); lamps.push(l); return l; };
  st.setLook = l => {
    sky.top.set(l.top); sky.hor.set(l.hor); sky.gnd.set(l.gnd); skyMat.uniforms.glow.value = l.glow;
    scene.fog.color.set(l.fog); scene.fog.near = l.fogNear; scene.fog.far = l.fogFar;
    key.intensity = l.keyI; key.color.set(l.keyC); key.position.set(...l.keyP);
    rim.intensity = l.rimI; rim.color.set(l.rimC);
    scene.environmentIntensity = l.envI; fill.intensity = l.fillI; fill.color.set(l.fillC); front.intensity = l.frontI;
    ground.material.color.set(l.groundC);
    if (bloom) bloom.strength = l.bloom;
    st.exp = l.exp; st.glowMul = mix(.45, 2.4, clamp(l.lamp));
    for (const m of st.glowMats) m.emissiveIntensity = (m.userData.glow || 1) * st.glowMul;
    for (const p of lamps) p.intensity = (p.userData.max || 9) * l.lamp;
  };

  st.resize = () => {
    const W = innerWidth, H = innerHeight; st.W = W; st.H = H;
    renderer.setSize(W, H, false);
    if (composer) { composer.setPixelRatio(renderer.getPixelRatio()); composer.setSize(W, H); }
    camera.aspect = W / H;
    const base = o.fov * Math.PI / 180, hf = 2 * Math.atan(Math.tan(base / 2) * o.bias);
    camera.fov = W / H >= o.bias ? o.fov : Math.min(78, 2 * Math.atan(Math.tan(hf / 2) / (W / H)) * 180 / Math.PI);
    camera.updateProjectionMatrix(); st.onResize && st.onResize();
  };
  addEventListener('resize', st.resize); st.resize();

  const loader = new GLTFLoader();
  loader.setDRACOLoader(new DRACOLoader().setDecoderPath('https://cdn.jsdelivr.net/npm/three@0.170.0/examples/jsm/libs/draco/gltf/'));
  st.load = async url => {
    const g = await loader.loadAsync(url), parts = {}, mats = {}, meshes = [];
    scene.add(g.scene);
    g.scene.traverse(n => {
      if (n.name.startsWith('part_')) parts[n.name.slice(5)] = n;
      if (n.isMesh) { n.castShadow = true; n.receiveShadow = true; meshes.push(n); mats[n.material.name] = n.material; if (n.material.map) n.material.map.anisotropy = 8; }
    });
    for (const m of Object.values(mats)) if (m.emissiveIntensity > 1.01 || /Led|Lamp|Screen|Glow/.test(m.name)) { m.userData.glow = m.emissiveIntensity; st.glowMats.push(m); }
    st.model = {root:g.scene, parts, mats, meshes};
    window.__dbg = {parts:Object.keys(parts), mats:Object.keys(mats)};
    document.body.classList.add('ready'); st.started = performance.now();
    return st.model;
  };
  st.fail = () => { $('msg').textContent = location.protocol === 'file:' ? 'Из файла 3D не открывается. Запустите локальный сервер.' : 'Не получилось загрузить модель. Обновите страницу.'; };

  /* отладка: ?cam=x,y,z,tx,ty,tz ставит камеру; работает после обновления страницы */
  const dbgCam = new URLSearchParams(location.search).get('cam');
  let last = performance.now();
  st.start = update => {
    const frame = now => {
      requestAnimationFrame(frame);
      const dt = Math.min(.1, (now - last) / 1000); last = now;
      update(dt, now);
      if (dbgCam) { const a = dbgCam.split(',').map(Number); camera.position.set(a[0], a[1], a[2]); camera.lookAt(a[3], a[4], a[5]); }
      const w = st.started ? clamp((now - st.started) / 2200) : 0;
      renderer.toneMappingExposure = st.exp * (w * w * (3 - 2 * w));
      st.render();
    };
    requestAnimationFrame(frame);
  };
  st.render = () => composer ? composer.render() : renderer.render(scene, camera);

  /* подписи-метки, привязанные к точкам модели */
  st.placeSpots = (spots, visible = () => 1) => {
    for (const s of spots) {
      const v = s.p.clone().project(camera), o2 = v.z < 1 && Math.abs(v.x) < 1.05 && Math.abs(v.y) < 1.05 ? visible(s) : 0;
      s.e.style.opacity = o2; if (o2 > .01) s.e.style.transform = `translate(${(v.x * .5 + .5) * st.W}px,${(-v.y * .5 + .5) * st.H}px)`;
    }
  };
  return st;
}

/* прокрутка страницы как «время»: u от 0 до 1 с лёгкой инерцией */
export function scrollTime() {
  const s = {u:0, target:0, free:false};
  const bounds = () => Math.max(1, document.documentElement.scrollHeight - innerHeight);
  addEventListener('scroll', () => { if (!s.free) s.target = clamp(scrollY / bounds()); }, {passive:true});
  s.target = clamp(scrollY / bounds());
  s.tick = dt => { s.u = (SNAP || calm) ? s.target : s.u + (s.target - s.u) * (1 - Math.exp(-dt * 4.2)); return s.u; };
  s.set = v => { s.target = s.u = v; };
  return s;
}

/* кривая камеры по ключевым точкам [позиция, цель] в равных долях времени */
export function rail(keys) {
  const p = new THREE.CatmullRomCurve3(keys.map(k => k[0]), false, 'centripetal'), t = new THREE.CatmullRomCurve3(keys.map(k => k[1]), false, 'centripetal');
  return (u, cam, sway = true, now = 0) => {
    cam.position.copy(p.getPoint(clamp(u)));
    if (sway && !calm) { const s = now / 1000; cam.position.x += Math.sin(s * .37) * .03; cam.position.y += Math.sin(s * .5) * .018; }
    const tg = t.getPoint(clamp(u)); cam.lookAt(tg); cam.userData.target = tg;
  };
}

/* общие мелочи интерфейса: главы и кнопка связи */
export function wireCommon(title) {
  if (!$('back')) { const b = document.createElement('a'); b.id = 'back'; b.href = '../'; b.setAttribute('aria-label', 'Назад ко всем подачам'); b.innerHTML = '← <span>Назад</span>'; ($('ui') || document.body).prepend(b); }
  const a = $('cLink'); if (a) { a.href = CONTACT; a.addEventListener('click', () => { a.href = `${CONTACT}?text=${encodeURIComponent('Здравствуйте! Пишу по демо 3D-каталога: ' + title + '.')}`; }); }
}
export function chapters(u) {
  for (const c of document.querySelectorAll('.chap')) { const o = fade(+c.dataset.a, +c.dataset.b, u); c.style.opacity = o; c.style.transform = `translateY(${(1 - o) * 14}px)`; c.style.visibility = o < .01 ? 'hidden' : 'visible'; }
  const b = document.querySelector('#bar i'); if (b) b.style.height = (u * 100) + '%';
  const h = $('hint'); if (h) h.style.opacity = 1 - sstep(0, .03, u);
}

/* облако частиц (дождь, снег, пар) */
export function particles({count, area, speed, size, color, opacity = .8, drift = 0, rise = false, sizeAtt = true}) {
  const geo = new THREE.BufferGeometry(), pos = new Float32Array(count * 3), vel = new Float32Array(count);
  for (let i = 0; i < count; i++) { pos[i * 3] = (Math.random() - .5) * area[0]; pos[i * 3 + 1] = Math.random() * area[1]; pos[i * 3 + 2] = (Math.random() - .5) * area[2]; vel[i] = .6 + Math.random() * .8; }
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  const mat = new THREE.PointsMaterial({color, size, transparent:true, opacity, depthWrite:false, sizeAttenuation:sizeAtt});
  const pts = new THREE.Points(geo, mat); pts.frustumCulled = false;
  pts.userData.step = dt => {
    const a = geo.attributes.position.array;
    for (let i = 0; i < count; i++) {
      a[i * 3 + 1] += (rise ? 1 : -1) * speed * vel[i] * dt; a[i * 3] += drift * vel[i] * dt;
      if (rise ? a[i * 3 + 1] > area[1] : a[i * 3 + 1] < 0) { a[i * 3 + 1] = rise ? 0 : area[1]; a[i * 3] = (Math.random() - .5) * area[0]; a[i * 3 + 2] = (Math.random() - .5) * area[2]; }
    }
    geo.attributes.position.needsUpdate = true;
  };
  return pts;
}
