// Motoboy Canapi — laço principal, carregamento do mundo real, câmera, HUD e regras.
import * as THREE from 'three';
import { Terrain } from './terrain.js';
import { RoadNetwork } from './roads.js';
import { Buildings } from './buildings.js';
import { Vegetation } from './vegetation.js';
import { Environment } from './sky.js';
import { BikePhysics } from './bike.js';
import { BikeModel } from './bikeModel.js';
import { Controls } from './controls.js';
import { AudioEngine } from './audio.js';
import { Traffic } from './traffic.js';
import { setAniso } from './textures.js';
import { BIKES } from './data.js';
import * as G from './game.js';
import { UI } from './ui.js';
import { clamp, lerp, damp, fmtMoney, fmtDist, wrapAngle } from './util.js';

const $ = (s) => document.querySelector(s);
const QUALITY = {
  baixa: { pr: 0.75, shadow: 1024, view: 2500, bld: 380, roads: 700, veg: 280, vegD: 0.5, traffic: 6, shadows: true },
  media: { pr: 1.0, shadow: 2048, view: 4000, bld: 600, roads: 1100, veg: 420, vegD: 0.8, traffic: 10, shadows: true },
  alta: { pr: 1.5, shadow: 4096, view: 7000, bld: 900, roads: 1600, veg: 650, vegD: 1.0, traffic: 16, shadows: true },
};

const world = { toast: null };
let st, Q, renderer, scene, camera, terrain, roads, buildings, veg, env, bike, model, controls, audio, traffic, eco, ui;
let camMode = 0, headlight = false, coatOn = false;
const camPos = new THREE.Vector3(), camLook = new THREE.Vector3();

async function loadAll() {
  const bar = $('#loadBar i'), txt = $('#loadTxt');
  const step = (p, t) => { bar.style.width = p + '%'; txt.textContent = t; };
  step(5, 'Baixando mapa de Canapi (OpenStreetMap + Google Open Buildings)…');
  const [mapData, terrBuf, povoados] = await Promise.all([
    fetch('assets/map/map.json').then((r) => r.json()),
    fetch('assets/map/terrain.bin').then((r) => r.arrayBuffer()),
    fetch('assets/map/povoados.json').then((r) => r.json()),
  ]);
  $('#credits').innerHTML = mapData.meta.attribution.join(' · ');
  step(30, 'Baixando imagem de satélite Sentinel-2…');
  st = G.load(); Q = QUALITY[st.settings.quality] || QUALITY.media;
  const satUrl = Q === QUALITY.baixa ? 'assets/map/sat_lo.jpg' : 'assets/map/sat_hi.jpg';
  const satImg = await new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = rej; i.src = satUrl; });
  const lo = await new Promise((res) => { const i = new Image(); i.onload = () => res(i); i.src = 'assets/map/sat_lo.jpg'; });
  const c = document.createElement('canvas'); c.width = lo.width; c.height = lo.height; const cx = c.getContext('2d'); cx.drawImage(lo, 0, 0);
  const satData = cx.getImageData(0, 0, c.width, c.height);
  world.satSmall = lo;
  step(50, 'Montando relevo (Copernicus DEM)…');
  renderer = new THREE.WebGLRenderer({ canvas: $('#gl'), antialias: Q !== QUALITY.baixa, powerPreference: 'high-performance', preserveDrawingBuffer: !!window.__CAPTURE });
  renderer.setPixelRatio(Math.min(devicePixelRatio, Q.pr));
  renderer.setSize(innerWidth, innerHeight);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.shadowMap.enabled = Q.shadows; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  setAniso(Math.min(8, renderer.capabilities.getMaxAnisotropy()));
  scene = new THREE.Scene();
  camera = new THREE.PerspectiveCamera(62, innerWidth / innerHeight, 0.1, 50000);
  const satTex = new THREE.Texture(satImg); satTex.colorSpace = THREE.SRGBColorSpace; satTex.anisotropy = renderer.capabilities.getMaxAnisotropy(); satTex.needsUpdate = true;
  terrain = new Terrain(mapData.meta.terrain, terrBuf, satTex);
  scene.add(terrain.group);
  step(65, 'Traçando as ruas reais…');
  await tick();
  const places = povoados;
  roads = new RoadNetwork(mapData, terrain, places);
  step(78, 'Levantando 16 mil casas…');
  await tick();
  buildings = new Buildings(mapData.buildings, terrain, roads);
  veg = new Vegetation(terrain, roads, buildings, satData, mapData.meta.sat); veg.density = Q.vegD;
  env = new Environment(scene, renderer);
  env.sun.shadow.mapSize.set(Q.shadow, Q.shadow);
  env.hour = st.hour; env.day = st.day;
  Object.assign(world, { buildings, roads, places, pois: mapData.pois, terrain, boundary: mapData.boundary });
  step(88, 'Preparando a moto…');
  audio = new AudioEngine(); world.audio = audio;
  eco = new G.Economy(st, world);
  traffic = new Traffic(scene, roads, terrain); traffic.setDensity(Q.traffic);
  controls = new Controls($('#hud'));
  setupBike(true);
  ui = new UI({ get st() { return st; }, world, eco, controls, audio, env, bikeApi, saveNow, setQuality, resetGame });
  world.toast = (m, k) => ui.toast(m, k);
  bindActions();
  // pré-carrega o entorno
  for (let i = 0; i < 40; i++) { terrain.update(bike.pos.x, bike.pos.z, Q.view, 4); roads.update(scene, bike.pos.x, bike.pos.z, Q.roads, 3); buildings.update(scene, bike.pos.x, bike.pos.z, Q.bld, 3); veg.update(scene, bike.pos.x, bike.pos.z, Q.veg, 3); if (i % 5 === 0) { step(88 + i / 4, 'Construindo a cidade…'); await tick(); } }
  step(100, 'Pronto!');
  addEventListener('resize', onResize);
  env.onThunder = () => audio.thunder();
  return true;
}
const tick = () => new Promise((r) => setTimeout(r, 0));

function setupBike(first) {
  const spec = G.effectiveSpec(st);
  const bs = st.bikes[st.current];
  const old = bike;
  bike = new BikePhysics(spec);
  bike.fuel = bs.fuel; bike.odometer = bs.odo * 1000 % 1e9;
  if (old && !first) { bike.pos.copy(old.pos); bike.heading = old.heading; }
  else if (st.pos) { bike.place(st.pos.x, st.pos.z, st.pos.h, terrain); }
  else { const p = eco.shop; const rp = roads.nearestRoadPoint(p.x, p.z); bike.place(rp.x, rp.z, rp.heading, terrain); }
  bike.onCrash = onCrash;
  bike.onShift = () => audio.shift();
  bike.onBump = (v) => { audio.beep([120], 0.08, 'sawtooth', Math.min(0.4, v * 0.08)); if (navigator.vibrate) navigator.vibrate(30); };
  if (model) { scene.remove(model.root); model.dispose(); }
  const lk = G.look(st); lk.coatOn = coatOn;
  model = new BikeModel(spec, lk); scene.add(model.root);
  model.root.traverse((o) => { if (o.isMesh) o.castShadow = true; });
}
const bikeApi = { rebuild: () => setupBike(false), get bike() { return bike; }, get model() { return model; } };

function saveNow() {
  const bs = st.bikes[st.current]; bs.fuel = bike.fuel; bs.odo = Math.floor(bike.odometer / 1000);
  st.hour = env.hour; st.day = env.day;
  if (!bike.crashed) st.pos = { x: bike.pos.x, z: bike.pos.z, h: bike.heading };
  G.save(st);
}
function setQuality(q) { st.settings.quality = q; saveNow(); location.reload(); }
function resetGame() { G.resetSave(); location.reload(); }

function bindActions() {
  controls.on('camera', () => { camMode = (camMode + 1) % 4; ui.toast(['Câmera: perseguição', 'Câmera: baixa/esportiva', 'Câmera: visão do capacete', 'Câmera: cinema'][camMode]); });
  controls.on('light', () => { headlight = !headlight; $('#btnLight').classList.toggle('on', headlight); });
  controls.on('horn', () => { audio.start(); audio.honk(); });
  controls.on('phone', () => ui.open('phone'));
  controls.on('map', () => ui.open('map'));
  controls.on('menu', () => ui.open('menu'));
  controls.on('coat', () => {
    const c = G.gearItem(st, 'capa');
    if (c.id === 'nenhuma') { ui.toast('Você não tem capa de chuva. Compre uma na Moto Peças!', 'warn'); return; }
    if (bike.kmh > 3) { ui.toast('Pare a moto para vestir a capa.', 'warn'); return; }
    coatOn = !coatOn; $('#btnCoat').classList.toggle('on', coatOn); setupBike(false); ui.toast(coatOn ? 'Capa de chuva vestida 🧥' : 'Capa de chuva guardada');
  });
  controls.on('interact', () => interact && interact.fn());
  controls.on('respawn', () => respawnOnRoad());
  $('#interact').addEventListener('pointerdown', (e) => { e.stopPropagation(); interact && interact.fn(); });
  $('#btnGetUp').addEventListener('click', getUp);
  document.addEventListener('visibilitychange', () => { if (document.hidden) saveNow(); });
  window.addEventListener('pagehide', () => saveNow());
}

// ------------------------------------------------------------------- tombos
let crashData = null;
function onCrash(info) {
  audio.crash(); if (navigator.vibrate) navigator.vibrate([80, 40, 160]);
  const spec = bike.spec, prot = G.protection(st);
  const sev = clamp(info.severity / 20, 0.05, 1.6);
  const bs = st.bikes[st.current];
  const bikeDmg = Math.round(clamp(sev * 22 * (1 - spec.armor), 2, 60));
  bs.health = Math.max(0, bs.health - bikeDmg);
  const inj = Math.round(clamp(sev * 40 * (1 - prot) * (st.equipped.capacete === 'nenhum' ? 2 : 1), 0, 100));
  st.injury = clamp(st.injury + inj, 0, 100);
  eco.crashFood();
  crashData = { info, bikeDmg, inj, t: 0, riderVel: new THREE.Vector3(Math.sin(bike.heading) * bike.v * 0.8, 2 + sev * 2, Math.cos(bike.heading) * bike.v * 0.8), spin: (Math.random() - 0.5) * 6 };
  // o piloto se solta da moto
  const r = model.rider.root; const wp = new THREE.Vector3(); r.getWorldPosition(wp);
  scene.attach(r); crashData.rider = r;
  setTimeout(() => {
    $('#crashReason').textContent = info.reason + ` (${Math.round(info.speed * 3.6)} km/h)`;
    const hosp = st.injury >= 60;
    const items = [`🔧 Dano na moto: −${bikeDmg}% (estado: ${bs.health}%)`, `🩹 Ferimentos: +${inj}% ${prot > 0.4 ? '(equipamentos te protegeram!)' : '(use equipamento melhor!)'}`];
    if (eco.active.some((o) => o.stage === 'deliver')) items.push('🍔 A comida na bag foi danificada');
    if (hosp) items.push(`🚑 Ferimento grave: atendimento na Unidade de Saúde (R$ 180,00)`);
    $('#crashList').innerHTML = items.map((i) => `<li>${i}</li>`).join('');
    $('#crash').hidden = false;
  }, 2200);
}
function getUp() {
  $('#crash').hidden = true;
  if (crashData && crashData.rider) { model.resetRider(); }
  if (st.injury >= 60) {
    st.money -= 180; st.injury = 20; st.history.unshift({ t: Date.now(), txt: 'Atendimento médico', v: -180 });
    const rp = roads.nearestRoadPoint(eco.hospital.x, eco.hospital.z); bike.place(rp.x, rp.z, rp.heading, terrain); env.hour += 2;
    ui.toast('🚑 Você foi atendido e liberado. Pegue leve!', 'warn');
  } else respawnOnRoad(true);
  crashData = null; setupBike(false);
  saveNow();
}
function respawnOnRoad(afterCrash) {
  const rp = roads.nearestRoadPoint(bike.pos.x, bike.pos.z, 2000);
  if (rp) bike.place(rp.x, rp.z, afterCrash ? bike.heading : rp.heading, terrain);
}

// ------------------------------------------------------------------- interação com locais
let interact = null;
function updateInteract() {
  const p = bike.pos; interact = null;
  const near = (o, r = 14) => Math.hypot(p.x - o.x, p.z - o.z) < r;
  if (bike.kmh < 4) {
    if (near(eco.shop, 16)) interact = { label: '🛠️ Entrar na Moto Peças & Oficina', fn: () => ui.open('shop') };
    for (const f of eco.fuel) if (near(f, 18)) interact = { label: '⛽ Abastecer', fn: () => ui.open('fuel') };
  }
  const el = $('#interact');
  if (interact) { el.hidden = false; el.textContent = interact.label; } else el.hidden = true;
}

// ------------------------------------------------------------------- câmera
function updateCamera(dt) {
  const b = bike, h = b.heading;
  const fwd = new THREE.Vector3(Math.sin(h), 0, Math.cos(h));
  const speed = Math.abs(b.v);
  let target = new THREE.Vector3(), look = new THREE.Vector3();
  const base = crashData ? crashData.rider.position : b.pos;
  const shake = Math.min(0.03, speed * 0.0006) * (b.surface === 'offroad' || b.surface === 'dirt' ? 3 : b.surface === 'paving_stones' ? 2 : 0.5);
  if (window.__camOverride) { const o = window.__camOverride; camera.position.set(...o.pos); camera.up.set(0, 1, 0); camera.lookAt(...o.look); camera.fov = o.fov || 55; camera.updateProjectionMatrix(); return; }
  if (camMode === 2 && !crashData) {
    // visão do capacete: cabeça do piloto
    const head = new THREE.Vector3(); model.rider.head.getWorldPosition(head);
    target.copy(head).addScaledVector(fwd, 0.12); look.copy(target).addScaledVector(fwd, 10); look.y -= 0.9;
    camera.position.copy(target);
    camera.up.set(-Math.cos(h) * Math.sin(b.lean) * 0.8, 1, Math.sin(h) * Math.sin(b.lean) * 0.8).normalize();
    camera.lookAt(look);
    camera.position.y += (Math.random() - 0.5) * shake;
    camera.fov = damp(camera.fov, 78 + speed * 0.25, 3, dt);
  } else if (camMode === 3 && !crashData) {
    // cinema: câmera lateral orbitando
    const t = performance.now() / 6000;
    target.set(b.pos.x + Math.cos(t) * 7, b.pos.y + 1.6, b.pos.z + Math.sin(t) * 7);
    camPos.lerp(target, 1 - Math.exp(-dt * 3)); camera.position.copy(camPos);
    camera.up.set(0, 1, 0); camera.lookAt(b.pos.x, b.pos.y + 0.9, b.pos.z);
    camera.fov = damp(camera.fov, 45, 3, dt);
  } else {
    const dist = camMode === 1 ? 3.2 : 4.6 + speed * 0.035, ht = camMode === 1 ? 1.15 : 1.9;
    target.copy(base).addScaledVector(fwd, -dist); target.y = Math.max(terrain.height(target.x, target.z) + 0.6, base.y + ht);
    if (camPos.distanceTo(target) > 40) { camPos.copy(target); camLook.copy(base); }
    camPos.x = damp(camPos.x, target.x, 7, dt); camPos.z = damp(camPos.z, target.z, 7, dt); camPos.y = damp(camPos.y, target.y, 5, dt);
    camera.position.copy(camPos);
    camera.position.y += (Math.random() - 0.5) * shake;
    look.copy(base).addScaledVector(fwd, 3); look.y += 0.9;
    camLook.lerp(look, 1 - Math.exp(-dt * 10));
    camera.up.set(-Math.cos(h) * Math.sin(b.lean) * 0.25, 1, Math.sin(h) * Math.sin(b.lean) * 0.25).normalize();
    camera.lookAt(camLook);
    camera.fov = damp(camera.fov, 60 + speed * 0.35, 3, dt);
  }
  camera.updateProjectionMatrix();
  $('#visor').classList.toggle('on', camMode === 2 && st.equipped.capacete !== 'nenhum' && st.equipped.capacete !== 'aberto');
}

// ------------------------------------------------------------------- HUD
let hudT = 0;
function updateHUD(dt) {
  hudT -= dt; if (hudT > 0) return; hudT = 0.1;
  $('#money').textContent = fmtMoney(st.money); $('#money').style.color = st.money < 0 ? '#ff5b5b' : '#7dff8a';
  $('#time').textContent = env.timeString(); $('#day').textContent = env.day;
  $('#weather').textContent = env.rain > 0.7 ? '⛈️' : env.rain > 0.2 ? '🌧️' : env.night > 0.5 ? '🌙' : env.cloud > 0.3 ? '⛅' : '☀️';
  const rating = st.ratingN ? st.ratingSum / st.ratingN : 5;
  $('#rating').textContent = `★ ${rating.toFixed(1).replace('.', ',')} · Nível ${G.level(st.xp)} · ${st.deliveries} entregas`;
  $('#spd').textContent = Math.round(bike.kmh);
  $('#gear').textContent = bike.spec.cvt ? 'D' : bike.v < 0.3 && controls.throttle < 0.05 ? 'N' : bike.gear;
  $('#rpmBar i').style.width = clamp(bike.rpm / bike.spec.redline, 0, 1) * 100 + '%';
  $('#fuelBar i').style.width = (bike.fuel / bike.spec.tank) * 100 + '%';
  $('#surf').textContent = ({ asphalt: 'Asfalto', paving_stones: 'Calçamento (paralelepípedo)', dirt: 'Estrada de terra', gravel: 'Cascalho', sand: 'Areia', offroad: 'Fora da estrada — caatinga' })[bike.surface] + (env.wet > 0.3 ? ' · molhado' : '');
  $('#street').textContent = (bike.roadName || '') + ' · ' + eco.placeLabel(bike.pos.x, bike.pos.z);
  $('#icoAbs').hidden = !bike.absActive; $('#icoWet').hidden = st.wet < 0.2; $('#icoWet').textContent = '💧 ' + Math.round(st.wet * 100) + '%';
  const bs = st.bikes[st.current]; $('#icoHealth').textContent = `🔧 ${bs.health}% · 🩹 ${100 - st.injury}%`;
  const badge = $('#offerBadge'); badge.hidden = !eco.offers.length; badge.textContent = eco.offers.length;
  if (bike.fuel < bike.spec.tank * 0.12 && !world._fuelWarn) { world._fuelWarn = true; ui.toast('⛽ Reserva! Procure um posto (ícone ⛽ no mapa).', 'warn'); }
  if (bike.fuel > bike.spec.tank * 0.2) world._fuelWarn = false;
  // tarefa atual + seta
  const t = eco.target(bike.pos.x, bike.pos.z);
  const task = $('#task');
  if (t) {
    task.hidden = false;
    const d = Math.hypot(t.x - bike.pos.x, t.z - bike.pos.z);
    $('#taskTitle').textContent = (t.kind === 'pickup' ? '📦 Retirar: ' : `${t.o.food.icon} Entregar: `) + (t.kind === 'pickup' ? t.label : t.o.client);
    const left = Math.max(0, t.o.timeLimit - t.o.elapsed);
    $('#taskSub').textContent = `${t.kind === 'deliver' ? t.label + ' · ' : ''}${fmtDist(d)} · ⏱ ${Math.ceil(left * G.TIME_SCALE)} min${t.kind === 'deliver' ? ` · 🍽 ${Math.round(t.o.cond)}%${t.o.food.hot ? ' 🌡' + Math.round(t.o.temp) + '%' : ''}` : ''}`;
    const ang = Math.atan2(t.x - bike.pos.x, t.z - bike.pos.z) - bike.heading;
    $('#taskArrow').style.transform = `rotate(${-wrapAngle(ang) * 180 / Math.PI - 90}deg)`;
    if (!world.route || world.routeTarget !== t.o.id + t.kind || world.routeAge > 6) {
      world.route = roads.route(bike.pos.x, bike.pos.z, t.x, t.z); world.routeTarget = t.o.id + t.kind; world.routeAge = 0;
    }
  } else { task.hidden = true; world.route = null; }
  world.routeAge = (world.routeAge || 0) + 0.1;
  ui.drawMinimap(bike, world.route, t);
  updateInteract();
}

// ------------------------------------------------------------------- marcadores 3D (destino, blitz)
const markers = new THREE.Group();
let beacon, blitzGroup;
function setupMarkers() {
  scene.add(markers);
  const g = new THREE.CylinderGeometry(1.6, 1.6, 60, 24, 1, true);
  beacon = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ color: 0xff8a2e, transparent: true, opacity: 0.25, depthWrite: false, side: THREE.DoubleSide, fog: false }));
  markers.add(beacon);
  const ring = new THREE.Mesh(new THREE.RingGeometry(3.5, 4.2, 40), new THREE.MeshBasicMaterial({ color: 0xffa040, transparent: true, opacity: 0.8, side: THREE.DoubleSide }));
  ring.rotation.x = -Math.PI / 2; beacon.add(ring); ring.position.y = -29.8; beacon.userData.ring = ring;
  // blitz: viatura + cones + luz giroflex
  blitzGroup = new THREE.Group();
  const car = new THREE.Mesh(new THREE.BoxGeometry(1.8, 1.3, 4.3), new THREE.MeshStandardMaterial({ color: 0xf4f4f4 })); car.position.y = 0.8; blitzGroup.add(car);
  const stripe = new THREE.Mesh(new THREE.BoxGeometry(1.82, 0.25, 4.32), new THREE.MeshStandardMaterial({ color: 0x15357a })); stripe.position.y = 0.7; blitzGroup.add(stripe);
  blitzGroup.userData.red = new THREE.PointLight(0xff0000, 0, 30); blitzGroup.userData.red.position.set(-0.4, 1.8, 0);
  blitzGroup.userData.blue = new THREE.PointLight(0x2050ff, 0, 30); blitzGroup.userData.blue.position.set(0.4, 1.8, 0);
  blitzGroup.add(blitzGroup.userData.red, blitzGroup.userData.blue);
  for (let i = 0; i < 6; i++) { const c = new THREE.Mesh(new THREE.ConeGeometry(0.18, 0.7, 10), new THREE.MeshStandardMaterial({ color: 0xff5a10 })); c.position.set(-2.5, 0.35, -6 + i * 2.2); blitzGroup.add(c); }
  const cop = new THREE.Mesh(new THREE.CapsuleGeometry(0.25, 1.1, 4, 8), new THREE.MeshStandardMaterial({ color: 0x3a4a3a })); cop.position.set(-1.6, 0.85, 3); blitzGroup.add(cop);
  blitzGroup.visible = false; scene.add(blitzGroup);
}
function updateMarkers(dt) {
  const t = eco.target(bike.pos.x, bike.pos.z);
  beacon.visible = !!t;
  if (t) {
    beacon.position.set(t.x, terrain.height(t.x, t.z) + 30, t.z);
    beacon.material.color.set(t.kind === 'pickup' ? 0xff8a2e : 0x3fd16a); beacon.userData.ring.material.color.copy(beacon.material.color);
    beacon.material.opacity = 0.18 + Math.sin(performance.now() / 300) * 0.06;
  }
  if (eco.blitz) {
    blitzGroup.visible = true;
    const rp = roads.nearestRoadPoint(eco.blitz.x, eco.blitz.z);
    if (rp) { blitzGroup.position.set(rp.x + Math.cos(rp.heading) * 5, terrain.height(rp.x, rp.z), rp.z - Math.sin(rp.heading) * 5); blitzGroup.rotation.y = rp.heading; }
    const ph = Math.floor(performance.now() / 160) % 2; blitzGroup.userData.red.intensity = ph ? 12 : 0; blitzGroup.userData.blue.intensity = ph ? 0 : 12;
  } else blitzGroup.visible = false;
}

// ------------------------------------------------------------------- loop
let last = performance.now(), saveT = 0, running = false, frame = 0;
function loop(now) {
  requestAnimationFrame(loop);
  const dt = Math.min(0.05, (now - last) / 1000); last = now;
  if (!running) return;
  const paused = ui.isOpen && ui.pauses;
  controls.update(dt);
  const inp = { throttle: crashData ? 0 : controls.throttle, brake: controls.brake, steer: controls.steer, reverse: controls.reverse };
  if (!paused) {
    const coat = G.gearItem(st, 'capa');
    bike.step(dt, inp, { terrain, roads, buildings, veg, traffic, wet: env.wet * (1 - (bike.spec.wetBonus || 0) * 3), assist: st.settings.assist, gearDrag: coatOn ? coat.drag || 0 : 0 });
    env.update(dt, G.TIME_SCALE, camera, bike.pos);
    traffic.night = env.night; traffic.update(dt, bike);
    eco.update(dt, { bike, hour: env.hour, rain: env.rain, coatOn, night: env.night > 0.5, headlight, toast: (m, k) => ui.toast(m, k), flash: () => ui.flash(), onOffer: () => { audio.notify(); } });
    eco.arrive(dt, bike, { progress: (p, l) => ui.progress(p, l), toast: (m, k) => ui.toast(m, k), audio, saveNow });
    roads.setWet(env.wet); roads.setNight(env.night); buildings.nightU.value = env.night; terrain.uniforms.uWet.value = env.wet * 0.8;
    if (env.night > 0.4 && !headlight && !world._lightHint) { world._lightHint = true; ui.toast('🌙 Anoiteceu: ligue o farol (💡).', 'warn'); }
  }
  // crash: piloto voando
  if (crashData) {
    const r = crashData.rider, dtc = paused ? 0 : dt;
    crashData.riderVel.y -= 9.81 * dtc;
    r.position.addScaledVector(crashData.riderVel, dtc);
    const gy = terrain.height(r.position.x, r.position.z);
    if (r.position.y < gy) { r.position.y = gy; crashData.riderVel.multiplyScalar(0.6); crashData.riderVel.y = Math.abs(crashData.riderVel.y) * 0.3; crashData.spin *= 0.7; }
    r.rotation.x += crashData.spin * dtc; r.rotation.z += crashData.spin * 0.5 * dtc;
    bike.lean = damp(bike.lean, Math.sign(crashData.info.lean || 1) * 1.45, 5, dtc);
    bike.pos.y = terrain.height(bike.pos.x, bike.pos.z);
    const sl = Math.max(0, Math.abs(bike.v) - dtc * 6); bike.v = Math.sign(bike.v) * sl;
    bike.pos.x += Math.sin(bike.heading) * bike.v * dtc; bike.pos.z += Math.cos(bike.heading) * bike.v * dtc;
  }
  model.update(bike, dt, inp, { headlight: headlight || (env.night > 0.5 && false), lightLevel: bike.spec.light });
  model.rider.coat.visible = coatOn;
  audio.update(bike, inp, { exhaust: bike.spec.loud, rain: env.rain, fpv: camMode === 2, helmetQuiet: st.equipped.capacete === 'nenhum' ? 1.4 : 0.8 });
  updateCamera(dt);
  // streaming do mundo (orçamento por quadro)
  frame++;
  terrain.update(bike.pos.x, bike.pos.z, Q.view, 1);
  if (frame % 2 === 0) roads.update(scene, bike.pos.x, bike.pos.z, Q.roads, 1);
  else buildings.update(scene, bike.pos.x, bike.pos.z, Q.bld, 1);
  if (frame % 3 === 0) veg.update(scene, bike.pos.x, bike.pos.z, Q.veg, 1);
  updateMarkers(dt);
  updateHUD(dt);
  saveT += dt; if (saveT > 15) { saveT = 0; saveNow(); }
  renderer.render(scene, camera);
}
function onResize() { renderer.setSize(innerWidth, innerHeight); camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix(); }

loadAll().then(() => {
  setupMarkers();
  $('#btnPlay').hidden = false; $('#loadTxt').textContent = 'Toque em JOGAR. Celular na horizontal. Dica: tela cheia fica melhor!';
  requestAnimationFrame(loop);
  const start = () => {
    $('#splash').hidden = true; $('#hud').hidden = false; running = true; audio.start();
    if (document.documentElement.requestFullscreen && matchMedia('(pointer:coarse)').matches) document.documentElement.requestFullscreen().catch(() => {});
    if (screen.orientation && screen.orientation.lock) screen.orientation.lock('landscape').catch(() => {});
    if (st.tutorial) ui.open('tutorial');
  };
  $('#btnPlay').onclick = start;
  window.__game = { get bike() { return bike; }, get terrain() { return terrain; }, get roads() { return roads; }, get env() { return env; }, get eco() { return eco; }, get st() { return st; }, start, setCam: (m) => { camMode = m; }, controls, get ui() { return ui; }, setup: () => setupBike(false),
    sim: (sec, inp) => { const dt = 1 / 60; for (let t = 0; t < sec; t += dt) bike.step(dt, Object.assign({ throttle: 0, brake: 0, steer: 0, reverse: false }, inp), { terrain, roads, buildings, veg, traffic, wet: env.wet, assist: st.settings.assist, gearDrag: 0 }); return bike; } };
}).catch((e) => { console.error(e); $('#loadTxt').textContent = 'Erro ao carregar: ' + e.message; });
if ('serviceWorker' in navigator && location.protocol !== 'file:') navigator.serviceWorker.register('sw.js').catch(() => {});
