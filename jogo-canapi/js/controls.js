// Controles: toque (celular), inclinação do aparelho (giroscópio) e teclado.
import { clamp, damp } from './util.js';

export class Controls {
  constructor(root) {
    this.throttle = 0; this.brake = 0; this.steer = 0; this.reverse = false;
    this.raw = { thr: 0, brk: 0, steer: 0 };
    this.keys = {};
    this.mode = localStorage.getItem('cd_ctrl') || 'touch'; // touch | tilt
    this.tiltZero = 0; this.tilt = 0;
    this.actions = {};
    this._keys(); this._touch(root);
  }
  on(name, fn) { this.actions[name] = fn; }
  fire(n) { this.actions[n] && this.actions[n](); }
  _keys() {
    addEventListener('keydown', (e) => {
      if (e.target.tagName === 'INPUT') return;
      this.keys[e.code] = true;
      const map = { KeyH: 'horn', KeyL: 'light', KeyC: 'camera', KeyM: 'map', KeyP: 'phone', Escape: 'menu', KeyE: 'interact', KeyR: 'respawn', KeyT: 'turbo' };
      if (map[e.code] && !e.repeat) this.fire(map[e.code]);
      if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) e.preventDefault();
    });
    addEventListener('keyup', (e) => { this.keys[e.code] = false; });
  }
  _touch(root) {
    const pad = root.querySelector('#steerPad'), knob = root.querySelector('#steerKnob');
    const gas = root.querySelector('#btnGas'), brk = root.querySelector('#btnBrake');
    let steerId = null, sx = 0;
    const padW = () => pad.getBoundingClientRect().width / 2;
    pad.addEventListener('pointerdown', (e) => { steerId = e.pointerId; pad.setPointerCapture(e.pointerId); const r = pad.getBoundingClientRect(); sx = r.left + r.width / 2; this._steerTouch(e.clientX - sx, padW(), knob); e.preventDefault(); });
    pad.addEventListener('pointermove', (e) => { if (e.pointerId === steerId) this._steerTouch(e.clientX - sx, padW(), knob); });
    const endS = (e) => { if (e.pointerId === steerId) { steerId = null; this.raw.steer = 0; knob.style.transform = 'translateX(0px)'; } };
    pad.addEventListener('pointerup', endS); pad.addEventListener('pointercancel', endS);
    // pedais analógicos: quanto mais alto no botão, mais acelera
    const pedal = (el, key) => {
      let id = null;
      const set = (e) => { const r = el.getBoundingClientRect(); const f = clamp(1 - (e.clientY - r.top) / r.height, 0, 1); this.raw[key] = clamp(0.35 + f * 0.9, 0, 1); el.style.setProperty('--p', this.raw[key]); };
      el.addEventListener('pointerdown', (e) => { id = e.pointerId; el.setPointerCapture(id); set(e); el.classList.add('on'); e.preventDefault(); if (navigator.vibrate && key === 'brk') navigator.vibrate(8); });
      el.addEventListener('pointermove', (e) => { if (e.pointerId === id) set(e); });
      const end = (e) => { if (e.pointerId === id) { id = null; this.raw[key] = 0; el.classList.remove('on'); el.style.setProperty('--p', 0); } };
      el.addEventListener('pointerup', end); el.addEventListener('pointercancel', end);
    };
    pedal(gas, 'thr'); pedal(brk, 'brk');
    root.querySelectorAll('[data-act]').forEach((b) => b.addEventListener('pointerdown', (e) => { e.preventDefault(); e.stopPropagation(); this.fire(b.dataset.act); }));
    addEventListener('deviceorientation', (e) => {
      if (e.beta == null) return;
      // em paisagem, inclinar o celular como um volante = beta (ou gamma dependendo da rotação)
      const ang = screen.orientation ? screen.orientation.angle : window.orientation || 0;
      let t = ang === 90 ? e.beta : ang === -90 || ang === 270 ? -e.beta : e.gamma;
      this.tilt = t;
    });
  }
  async enableTilt() {
    if (typeof DeviceOrientationEvent !== 'undefined' && DeviceOrientationEvent.requestPermission) {
      try { await DeviceOrientationEvent.requestPermission(); } catch (e) { /* negado */ }
    }
    this.tiltZero = this.tilt; this.mode = 'tilt'; localStorage.setItem('cd_ctrl', 'tilt');
  }
  disableTilt() { this.mode = 'touch'; localStorage.setItem('cd_ctrl', 'touch'); }
  _steerTouch(dx, w, knob) { const v = clamp(dx / (w * 0.85), -1, 1); this.raw.steer = -Math.sign(v) * Math.pow(Math.abs(v), 1.25); knob.style.transform = `translateX(${v * w * 0.7}px)`; }
  update(dt) {
    const k = this.keys;
    let thr = this.raw.thr, brk = this.raw.brk, st = this.raw.steer;
    if (k.KeyW || k.ArrowUp) thr = Math.max(thr, k.ShiftLeft ? 0.5 : 1);
    if (k.KeyS || k.ArrowDown || k.Space) brk = Math.max(brk, 1);
    const kl = (k.KeyA || k.ArrowLeft ? 1 : 0) - (k.KeyD || k.ArrowRight ? 1 : 0);
    if (kl) st = kl * 1;
    else if (this.mode === 'tilt' && this.raw.steer === 0) st = clamp(-(this.tilt - this.tiltZero) / 28, -1, 1);
    this.reverse = !!(k.KeyS || k.ArrowDown || this.raw.brk > 0);
    // suavização (gatilho analógico)
    this.throttle = damp(this.throttle, thr, thr > this.throttle ? 7 : 12, dt);
    this.brake = damp(this.brake, brk, brk > this.brake ? 10 : 14, dt);
    this.steer = kl ? damp(this.steer, st, 4.5, dt) : damp(this.steer, st, 12, dt);
  }
}
