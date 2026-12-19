// Céu físico (Rayleigh/Mie), ciclo dia/noite com o sol na posição real de Canapi (lat -9.1°),
// neblina, estrelas, chuva com relâmpagos e pista molhada.
import * as THREE from 'three';
import { Sky } from '../vendor/addons/Sky.js';
import { clamp, lerp, smoothstep, mulberry32 } from './util.js';
import { rainStreak, cloudTex } from './textures.js';

const LAT = -9.12 * Math.PI / 180;

export class Environment {
  constructor(scene, renderer) {
    this.scene = scene; this.renderer = renderer;
    this.sky = new Sky(); this.sky.scale.setScalar(45000); scene.add(this.sky);
    const u = this.sky.material.uniforms;
    u.turbidity.value = 6; u.rayleigh.value = 1.6; u.mieCoefficient.value = 0.004; u.mieDirectionalG.value = 0.8;
    this.sun = new THREE.DirectionalLight(0xffffff, 3);
    this.sun.castShadow = true;
    this.sun.shadow.mapSize.set(2048, 2048);
    const sc = this.sun.shadow.camera; sc.left = -70; sc.right = 70; sc.top = 70; sc.bottom = -70; sc.near = 1; sc.far = 600;
    this.sun.shadow.bias = -0.0004; this.sun.shadow.normalBias = 0.04;
    scene.add(this.sun, this.sun.target);
    this.hemi = new THREE.HemisphereLight(0xbfd8ff, 0x8a6a48, 0.9); scene.add(this.hemi);
    scene.fog = new THREE.Fog(0xcfd8e0, 300, 4200);
    this.sunDir = new THREE.Vector3();
    this.hour = 9; this.day = 1;
    this.rain = 0; this.rainTarget = 0; this.wet = 0; this.cloud = 0.1;
    this.flash = 0; this.nextFlash = 10;
    this.rnd = mulberry32(Date.now() & 0xffff);
    this._stars(); this._rain();
    // domo de nuvens
    const ct = cloudTex(); ct.repeat.set(3, 3);
    this.cloudMat = new THREE.MeshBasicMaterial({ map: ct, transparent: true, depthWrite: false, fog: false, side: THREE.BackSide, opacity: 0.8 });
    this.cloudDome = new THREE.Mesh(new THREE.SphereGeometry(20000, 32, 12, 0, Math.PI * 2, 0, Math.PI * 0.48), this.cloudMat);
    this.cloudDome.renderOrder = -1; scene.add(this.cloudDome);
    this.overMat = new THREE.MeshBasicMaterial({ color: 0x5d636b, transparent: true, depthWrite: false, fog: false, side: THREE.BackSide, opacity: 0 });
    this.overDome = new THREE.Mesh(new THREE.SphereGeometry(19000, 24, 10), this.overMat); this.overDome.renderOrder = -1; scene.add(this.overDome);
    this.pmrem = new THREE.PMREMGenerator(renderer);
    this.envTimer = 0;
    this.weatherTimer = 0;
  }
  _stars() {
    const n = 2500, pos = new Float32Array(n * 3), rnd = mulberry32(3);
    for (let i = 0; i < n; i++) {
      const th = rnd() * Math.PI * 2, ph = Math.acos(rnd() * 0.95);
      pos[i * 3] = Math.sin(ph) * Math.cos(th) * 30000; pos[i * 3 + 1] = Math.cos(ph) * 30000; pos[i * 3 + 2] = Math.sin(ph) * Math.sin(th) * 30000;
    }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    this.starMat = new THREE.PointsMaterial({ color: 0xffffff, size: 2, sizeAttenuation: false, transparent: true, opacity: 0, fog: false, depthWrite: false });
    this.stars = new THREE.Points(g, this.starMat); this.stars.frustumCulled = false; this.scene.add(this.stars);
  }
  _rain() {
    const n = 5000; this.rainN = n;
    const geo = new THREE.PlaneGeometry(0.03, 0.9);
    this.rainMat = new THREE.MeshBasicMaterial({ map: rainStreak(), transparent: true, depthWrite: false, opacity: 0.0, fog: true });
    this.rainMesh = new THREE.InstancedMesh(geo, this.rainMat, n);
    this.rainMesh.frustumCulled = false; this.rainMesh.count = 0;
    this.drops = new Float32Array(n * 4); const r = mulberry32(8);
    for (let i = 0; i < n; i++) { this.drops[i * 4] = (r() - 0.5) * 60; this.drops[i * 4 + 1] = r() * 30; this.drops[i * 4 + 2] = (r() - 0.5) * 60; this.drops[i * 4 + 3] = 0.8 + r() * 0.4; }
    this.scene.add(this.rainMesh);
  }
  get isNight() { return this.sunDir.y < -0.05; }
  get night() { return 1 - smoothstep(-0.12, 0.08, this.sunDir.y); }
  timeString() { const h = Math.floor(this.hour), m = Math.floor((this.hour - h) * 60); return String(h).padStart(2, '0') + ':' + String(m).padStart(2, '0'); }

  setWeather(rain) { this.rainTarget = rain; }

  update(dt, timeScale, camera, focus) {
    // tempo de jogo: timeScale minutos de jogo por segundo real
    this.hour += (dt * timeScale) / 60;
    if (this.hour >= 24) { this.hour -= 24; this.day++; }
    // clima aleatório: ~25% de chance por período de 3h de jogo
    this.weatherTimer -= dt * timeScale / 60;
    if (this.weatherTimer <= 0) {
      this.weatherTimer = 2 + this.rnd() * 3;
      const r = this.rnd();
      this.rainTarget = r < 0.7 ? 0 : r < 0.88 ? 0.45 : 1;
    }
    this.rain = lerp(this.rain, this.rainTarget, 1 - Math.exp(-dt * 0.15));
    this.cloud = Math.max(0.1, this.rain * 1.1);
    this.wet = clamp(this.wet + (this.rain > 0.1 ? dt * 0.02 * this.rain * 3 : -dt * 0.004), 0, 1);

    // posição solar (aproximação: declinação média, ângulo horário)
    const H = ((this.hour - 12) / 24) * Math.PI * 2;
    const dec = 0.2 * Math.sin((2 * Math.PI * (this.day + 284)) / 365) * 0.4;
    const alt = Math.asin(Math.sin(LAT) * Math.sin(dec) + Math.cos(LAT) * Math.cos(dec) * Math.cos(H));
    const az = Math.atan2(Math.sin(H), Math.cos(H) * Math.sin(LAT) - Math.tan(dec) * Math.cos(LAT));
    this.sunDir.set(-Math.sin(az) * Math.cos(alt), Math.sin(alt), Math.cos(az) * Math.cos(alt) * -1).normalize();
    const u = this.sky.material.uniforms;
    u.sunPosition.value.copy(this.sunDir);
    u.turbidity.value = lerp(2.6, 16, this.cloud); u.rayleigh.value = lerp(2.2, 0.5, this.cloud);
    const day = smoothstep(-0.08, 0.25, this.sunDir.y);
    const golden = smoothstep(0.35, 0.02, this.sunDir.y) * day;
    const overcast = 1 - this.cloud * 0.75;
    this.sun.intensity = day * 4.2 * overcast;
    this.sun.color.setRGB(1, lerp(0.97, 0.72, golden), lerp(0.92, 0.5, golden));
    this.hemi.intensity = lerp(0.06, 0.5, day) * lerp(1, 1.3, this.cloud) + 0.03;
    this.hemi.color.setRGB(lerp(0.25, 0.75, day), lerp(0.3, 0.84, day), lerp(0.5, 1.0, day));
    this.hemi.groundColor.setRGB(lerp(0.05, 0.55, day), lerp(0.05, 0.42, day), lerp(0.08, 0.3, day));
    this.renderer.toneMappingExposure = lerp(0.42, 0.62, day) * lerp(1, 0.85, this.cloud) + this.flash * 1.5;
    // neblina
    const fogDay = new THREE.Color().setRGB(lerp(0.66, 0.6, this.cloud), lerp(0.74, 0.63, this.cloud), lerp(0.86, 0.66, this.cloud));
    fogDay.multiplyScalar(lerp(1, 0.6, this.rain));
    const fogNight = new THREE.Color(0x0b0f18);
    const fc = fogNight.lerp(fogDay, day);
    if (golden > 0) fc.lerp(new THREE.Color(0.95, 0.7, 0.5), golden * 0.35);
    this.scene.fog.color.copy(fc);
    this.scene.fog.near = lerp(260, 60, this.rain); this.scene.fog.far = lerp(4500, 900, this.rain) * lerp(0.6, 1, day);
    this.starMat.opacity = this.night * (1 - this.cloud);
    this.cloudDome.position.copy(camera.position); this.overDome.position.copy(camera.position);
    this.cloudDome.rotation.y += dt * 0.002;
    this.cloudMat.color.setRGB(lerp(0.15, 1, day) * (1 - this.cloud * 0.45), lerp(0.15, 0.97, day) * (1 - this.cloud * 0.45), lerp(0.2, 0.95, day) * (1 - this.cloud * 0.4));
    if (golden > 0) this.cloudMat.color.lerp(new THREE.Color(1, 0.65, 0.45), golden * 0.5);
    this.cloudMat.opacity = 0.55 + this.cloud * 0.45;
    this.overMat.opacity = smoothstep(0.25, 0.9, this.cloud) * 0.92; this.overMat.color.setRGB(lerp(0.05, 0.42, day), lerp(0.05, 0.45, day), lerp(0.07, 0.5, day));
    // sombra acompanha o jogador
    this.sun.position.copy(focus).addScaledVector(this.sunDir.y > 0 ? this.sunDir : new THREE.Vector3(0, 1, 0), 300);
    this.sun.target.position.copy(focus);
    // relâmpagos
    this.flash = Math.max(0, this.flash - dt * 4);
    if (this.rain > 0.7) { this.nextFlash -= dt; if (this.nextFlash < 0) { this.flash = 1; this.nextFlash = 6 + this.rnd() * 20; this.onThunder && this.onThunder(); } }
    // chuva ao redor da câmera
    const n = Math.floor(this.rainN * this.rain);
    this.rainMesh.count = n; this.rainMat.opacity = 0.55 * Math.min(1, this.rain * 2) * lerp(0.4, 1, day);
    if (n > 0) {
      const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), s = new THREE.Vector3(1, 1, 1), p = new THREE.Vector3();
      const camY = camera.rotation.y; q.setFromEuler(new THREE.Euler(0, Math.atan2(camera.position.x - focus.x, camera.position.z - focus.z), 0));
      for (let i = 0; i < n; i++) {
        const d = this.drops; d[i * 4 + 1] -= dt * 14 * d[i * 4 + 3];
        if (d[i * 4 + 1] < -2) d[i * 4 + 1] += 30;
        let x = d[i * 4] + 0, z = d[i * 4 + 2];
        // envolve em torno da câmera
        x = ((x - camera.position.x) % 60 + 90) % 60 - 30 + camera.position.x;
        z = ((z - camera.position.z) % 60 + 90) % 60 - 30 + camera.position.z;
        p.set(x, camera.position.y - 8 + d[i * 4 + 1], z);
        m4.compose(p, q, s); this.rainMesh.setMatrixAt(i, m4);
      }
      this.rainMesh.instanceMatrix.needsUpdate = true;
      void camY;
    }
    // mapa de ambiente (reflexos) atualizado de vez em quando
    this.envTimer -= dt;
    if (this.envTimer <= 0) {
      this.envTimer = 8;
      if (this.envRT) this.envRT.dispose();
      const tmp = new THREE.Scene(); const s2 = this.sky.clone(); tmp.add(s2);
      this.envRT = this.pmrem.fromScene(tmp, 0, 1, 100000);
      this.scene.environment = this.envRT.texture;
      this.scene.environmentIntensity = lerp(0.04, 0.35, day);
    }
  }
}
