// Física da motocicleta: motor com curva de torque, câmbio de 5/6 marchas com embreagem automática,
// transferência de carga, círculo de atrito por pneu, travamento de roda (com/sem ABS),
// inclinação em curva (tan φ = v²/(gR)), contra-esterço a baixa velocidade, empinar, derrapar,
// tombo (lowside/highside), suspensão massa-mola, aerodinâmica, rampa e consumo de combustível.
import * as THREE from 'three';
import { clamp, lerp, DEG, wrapAngle } from './util.js';
import { SURFACES } from './roads.js';

const G = 9.81;

export class BikePhysics {
  constructor(spec) {
    this.setSpec(spec);
    this.pos = new THREE.Vector3();
    this.heading = 0; // rad, 0 = +z
    this.v = 0; this.vLat = 0; this.yawRate = 0; this.vy = 0;
    this.lean = 0; this.leanVel = 0; this.steer = 0;
    this.pitch = 0; this.pitchVel = 0;
    this.rpm = 1300; this.gear = 1; this.shiftTimer = 0; this.clutch = 0;
    this.suspF = 0; this.suspFv = 0; this.suspR = 0; this.suspRv = 0;
    this.wheelRotF = 0; this.wheelRotR = 0;
    this.slipLong = 0; this.slipLat = 0; this.frontLock = 0; this.rearLock = 0; this.absActive = false;
    this.crashed = false; this.crashT = 0; this.crashInfo = null;
    this.fuel = spec.tank; this.odometer = 0; this.engineOn = true;
    this.surface = 'asphalt'; this.roadName = '';
    this.accel = new THREE.Vector3(); this.gForce = 0;
    this.airborne = false; this.footDown = 1;
    this.slope = 0; this.speedLimitHit = false;
    this.pushing = false;
  }
  setSpec(s) {
    this.spec = s;
    this.L = s.wheelbase; this.hCG = s.cgHeight; this.a = s.wheelbase * s.cgRear; // dist. CG - eixo traseiro
    this.mass = s.mass + 78 + (s.extraMass || 0);
  }
  place(x, z, heading, terrain) { this.pos.set(x, terrain.height(x, z), z); this.heading = heading; this.v = 0; this.vLat = 0; this.lean = 0; this.leanVel = 0; this.pitch = 0; this.yawRate = 0; this.crashed = false; this.gear = 1; }

  torqueAt(rpm) {
    const s = this.spec; const pk = s.peakTorqueRpm, rl = s.redline;
    let f;
    if (rpm < pk) f = 0.62 + 0.38 * Math.sin((clamp((rpm - 1000) / (pk - 1000), 0, 1) * Math.PI) / 2);
    else f = 1 - 0.28 * Math.pow((rpm - pk) / (rl - pk), 1.6);
    if (rpm > rl) f *= Math.max(0, 1 - (rpm - rl) / 400); // corte de giro
    return s.peakTorque * f * (s.powerMul || 1);
  }

  // env: {terrain, roads, buildings, veg, traffic, wet, mods}
  step(dt, input, env) {
    const sub = Math.ceil(dt / (1 / 120));
    const h = dt / sub;
    for (let i = 0; i < sub; i++) this._step(h, input, env);
  }

  _step(dt, inp, env) {
    const s = this.spec, T = env.terrain;
    if (this.crashed) { this.crashT += dt; this.v *= Math.exp(-dt * 1.2); return; }
    // ---------------------------------------------------------------- superfície
    const sq = env.roads.surfaceAt(this.pos.x, this.pos.z);
    this.surface = sq.surf; this.roadName = sq.road ? sq.road.n || (sq.road.ref || '') : '';
    const S = SURFACES[this.surface] || SURFACES.offroad;
    const tyre = s.tyreGrip[this.surface === 'asphalt' || this.surface === 'paving_stones' ? 'road' : 'dirt'];
    let mu = lerp(S.mu, S.muWet, env.wet) * tyre * (s.gripMul || 1);
    // ondulações / irregularidades aleatórias
    const bumpN = Math.sin(this.odometer * 1.7) * Math.sin(this.odometer * 0.63 + 1) * S.bump;
    mu *= 1 - Math.abs(bumpN) * 3;

    // ---------------------------------------------------------------- inclinação do terreno
    const fx = Math.sin(this.heading), fz = Math.cos(this.heading);
    const hF = T.height(this.pos.x + fx * this.L * 0.5, this.pos.z + fz * this.L * 0.5);
    const hR = T.height(this.pos.x - fx * this.L * 0.5, this.pos.z - fz * this.L * 0.5);
    this.slope = Math.atan2(hF - hR, this.L);

    // ---------------------------------------------------------------- motor e transmissão
    const r = s.wheelRadius;
    const gearR = s.gears[this.gear - 1] * s.finalDrive;
    const wheelRpm = (Math.abs(this.v) / (2 * Math.PI * r)) * 60;
    let thr = this.engineOn && this.fuel > 0 ? inp.throttle : 0;
    if (this.shiftTimer > 0) { this.shiftTimer -= dt; thr *= 0.15; }
    // embreagem automática: patina abaixo de ~2200 rpm em 1ª
    const engRpmFromWheel = wheelRpm * gearR;
    const launchRpm = 1300 + thr * (s.peakTorqueRpm * 0.55);
    let rpmTarget;
    if (engRpmFromWheel < launchRpm && this.gear === 1) { this.clutch = clamp(engRpmFromWheel / launchRpm, 0, 1); rpmTarget = lerp(launchRpm, engRpmFromWheel, this.clutch * this.clutch); }
    else { this.clutch = 1; rpmTarget = Math.max(1300, engRpmFromWheel); }
    this.rpm = lerp(this.rpm, rpmTarget, 1 - Math.exp(-dt * 18));
    if (!this.engineOn || this.fuel <= 0) this.rpm = lerp(this.rpm, 0, dt * 2);
    // câmbio automático sequencial
    if (this.shiftTimer <= 0 && this.engineOn) {
      const up = s.redline * (0.82 + thr * 0.1), down = s.peakTorqueRpm * (0.45 + thr * 0.2);
      if (this.rpm > up && this.gear < s.gears.length) { this.gear++; this.shiftTimer = s.shiftTime; this.onShift && this.onShift(1); }
      else if (this.gear > 1 && this.rpm < down) {
        const nr = engRpmFromWheel / s.gears[this.gear - 1] * s.gears[this.gear - 2];
        if (nr < s.redline * 0.88) { this.gear--; this.shiftTimer = s.shiftTime * 0.7; this.onShift && this.onShift(-1); }
      }
    }
    if (s.cvt) { // scooter automática (CVT)
      this.gear = 1;
      const ratio = clamp(lerp(s.cvt[0], s.cvt[1], Math.abs(this.v) / s.cvtSpeed), s.cvt[1], s.cvt[0]);
      const eRpm = Math.max(launchRpm, wheelRpm * ratio * s.finalDrive);
      this.rpm = lerp(this.rpm, Math.min(eRpm, s.redline), 1 - Math.exp(-dt * 10));
    }
    const effRatio = s.cvt ? clamp(lerp(s.cvt[0], s.cvt[1], Math.abs(this.v) / s.cvtSpeed), s.cvt[1], s.cvt[0]) * s.finalDrive : gearR;
    let Tq = this.torqueAt(this.rpm) * thr;
    const engBrake = (thr < 0.05 && this.clutch > 0.9 ? 1 : 0) * s.peakTorque * 0.12 * (this.rpm / s.redline);
    let Fdrive = ((Tq - engBrake) * effRatio * s.drivetrainEff) / r * (s.cvt ? 1 : this.clutch * 0.7 + 0.3);
    if (this.v < 0.3 && thr < 0.05) Fdrive = Math.max(0, Fdrive);

    // ---------------------------------------------------------------- cargas verticais (transferência)
    const m = this.mass;
    const ax = this.accel.x; // aceleração longitudinal do passo anterior
    let Nr = m * G * Math.cos(this.slope) * (this.L - this.a) / this.L + (m * ax * this.hCG) / this.L;
    let Nf = m * G * Math.cos(this.slope) - Nr;
    Nr = Math.max(0, Nr); Nf = Math.max(0, Nf);

    // ---------------------------------------------------------------- freios
    const brake = inp.brake;
    let Fbf = brake * s.brakeFront * (inp.rearOnly ? 0 : 1);
    let Fbr = brake * s.brakeRear;
    const latUse = Math.min(0.98, Math.abs(Math.tan(this.lean)) / Math.max(mu, 0.2)); // fração do atrito usada em curva
    const longCap = Math.sqrt(Math.max(0, 1 - latUse * latUse));
    const capF = mu * Nf * longCap, capR = mu * Nr * longCap;
    this.absActive = false;
    // assistência: piloto experiente modula o freio dianteiro no limite (sem travar)
    if (env.assist && !s.abs) Fbf = Math.min(Fbf, capF * 0.97);
    if (Fbf > capF) {
      if (s.abs) { Fbf = capF * 0.92; this.absActive = true; }
      else { this.frontLock += dt; Fbf = capF * 0.75; }
    } else this.frontLock = Math.max(0, this.frontLock - dt * 3);
    if (Fbr > capR) {
      if (s.abs) { Fbr = capR * 0.92; this.absActive = true; }
      else { this.rearLock += dt; Fbr = capR * 0.78; }
    } else this.rearLock = Math.max(0, this.rearLock - dt * 3);
    // tração traseira
    this.slipLong = 0;
    if (Fdrive > capR) { this.slipLong = clamp((Fdrive - capR) / (capR + 1), 0, 1); Fdrive = capR * 0.85; }

    // ---------------------------------------------------------------- resistências
    const vAbs = Math.abs(this.v), dir = Math.sign(this.v) || 1;
    const Faero = 0.5 * 1.18 * s.cdA * (1 + (env.gearDrag || 0)) * this.v * this.v * dir;
    const Froll = S.roll * m * G * (vAbs > 0.05 ? dir : 0) * (1 + (env.wet && this.surface === 'dirt' ? env.wet * 1.5 : 0));
    const Fgrav = m * G * Math.sin(this.slope);
    let Fbrake = (Fbf + Fbr) * (vAbs > 0.05 ? dir : 0);
    let Fnet = Fdrive - Faero - Froll - Fgrav - Fbrake;
    // parado com freio segura a moto
    if (vAbs < 0.3 && brake > 0.1 && Math.abs(Fdrive - Fgrav) < (Fbf + Fbr)) { Fnet = 0; this.v *= 0.8; }
    const effMass = m * 1.06;
    let aLong = Fnet / effMass;
    // empurrar para trás (de ré, andando)
    this.pushing = false;
    if (inp.brake > 0.5 && vAbs < 0.6 && inp.throttle < 0.05 && inp.reverse) { this.v = lerp(this.v, -1.1, dt * 2); aLong = 0; this.pushing = true; }
    else {
      this.v += aLong * dt;
      if (this.v < 0 && !inp.reverse && Fdrive >= 0 && Fgrav <= 0) this.v = Math.max(this.v, 0) ;
    }
    this.accel.x = lerp(this.accel.x, aLong, 1 - Math.exp(-dt * 10));

    // ---------------------------------------------------------------- empinar / stoppie
    const wheelieTorque = (m * aLong * this.hCG - m * G * this.a);
    if (wheelieTorque > 0 && aLong > 0) this.pitchVel += (wheelieTorque / (m * 0.6)) * dt * 2.2;
    const stoppie = (-aLong * m * this.hCG - m * G * (this.L - this.a));
    if (stoppie > 0) this.pitchVel -= (stoppie / (m * 0.6)) * dt * 2.2;
    this.pitchVel += -this.pitch * 30 * dt * (this.pitch > 0 ? 1 : 1.5) - this.pitchVel * 4 * dt;
    this.pitch += this.pitchVel * dt;
    if (this.pitch < 0 && stoppie <= 0) this.pitch = Math.max(this.pitch, -0.001) * 0.9;
    if (this.pitch > 0 && wheelieTorque <= 0 && this.pitch < 0.002) this.pitch = 0;
    this.pitch = clamp(this.pitch, -0.6, 1.4);
    if (this.pitch > 1.15) return this.crash('Empinou demais e caiu de costas!', 9);
    if (this.pitch < -0.5) return this.crash('Capotou por cima do guidão (freada brusca)!', 12);

    // ---------------------------------------------------------------- direção / inclinação
    const v = Math.max(0, this.v);
    const steerIn = inp.steer;
    this.steer = lerp(this.steer, steerIn, 1 - Math.exp(-dt * 8));
    const maxLean = s.maxLean * DEG;
    const lowW = clamp((v - 1.5) / 6, 0, 1); // baixa velocidade -> guidão; alta -> inclinação
    // alvo de inclinação: input * máximo, limitado pela física se o piloto exagerar (assistido)
    let leanTarget = this.steer * maxLean * lowW;
    if (env.assist) { const cap = Math.atan(mu * 0.92); leanTarget = clamp(leanTarget, -cap, cap); }
    const wn = lerp(9, 4.2, clamp(v / 35, 0, 1)) * (s.agility || 1);
    this.leanVel += (wn * wn * (leanTarget - this.lean) - 2 * 0.85 * wn * this.leanVel) * dt;
    this.lean += this.leanVel * dt;
    // yaw pela inclinação (curva coordenada) + guidão a baixa velocidade
    const yawLean = v > 0.5 ? (G * Math.tan(this.lean)) / Math.max(v, 2) : 0;
    const steerAngle = this.steer * 38 * DEG * (1 - lowW * 0.92);
    const yawSteer = (this.v * Math.tan(steerAngle)) / this.L;
    let yaw = lerp(yawSteer, yawLean, lowW);
    // demanda lateral x atrito disponível
    const aLatReq = v * yaw;
    const aLatCap = mu * G * Math.sqrt(Math.max(0.05, 1 - Math.pow(Math.min(1, Math.abs(aLong) / (mu * G)), 2)));
    this.slipLat = 0;
    if (Math.abs(aLatReq) > aLatCap && v > 3) {
      this.slipLat = clamp((Math.abs(aLatReq) - aLatCap) / aLatCap, 0, 2);
      const aLat = Math.sign(aLatReq) * aLatCap;
      yaw = aLat / Math.max(v, 1);
      this.vLat += (aLatReq - aLat) * dt * 0.6;
    }
    // roda traseira travada: rabeia
    if (this.rearLock > 0.15 && v > 2) { this.vLat += Math.sin(performance.now() / 180) * dt * 1.5 + this.lean * dt * 4; }
    this.vLat *= Math.exp(-dt * (this.slipLat > 0 ? 1.5 : 6));
    this.yawRate = yaw;
    this.heading = wrapAngle(this.heading + yaw * dt);

    // condições de tombo
    if (this.frontLock > 0.35 && v > 4 && Math.abs(this.lean) > 8 * DEG) return this.crash('Travou a roda dianteira na curva!', v);
    if (this.frontLock > 0.9 && v > 8) return this.crash('Roda dianteira travou (sem ABS)!', v);
    if (this.slipLat > 0.55 && Math.abs(this.lean) > 20 * DEG) return this.crash('Perdeu a aderência na curva (lowside)!', v);
    if (Math.abs(this.vLat) > 3.2 && v > 6) return this.crash('A traseira escapou!', v);
    if (Math.abs(this.lean) > 58 * DEG) return this.crash('Inclinou demais!', v);

    // ---------------------------------------------------------------- integra posição
    const vx = fx * this.v + Math.cos(this.heading) * this.vLat, vz = fz * this.v - Math.sin(this.heading) * this.vLat;
    const nx = this.pos.x + vx * dt, nz = this.pos.z + vz * dt;
    const ground = T.height(nx, nz) + (this.surface !== 'offroad' ? 0.06 + (sq.road ? sq.road.k * 0.012 : 0) : 0);
    // pulo: se o chão cair mais rápido que a moto
    this.vy -= G * dt;
    let ny = this.pos.y + this.vy * dt;
    if (!this.airborne && ny > ground && ny - ground < 0.12 + v * 0.012) { ny = ground; this.vy = (ground - this.pos.y) / dt; }
    if (ny <= ground) {
      const impact = -this.vy;
      if (this.airborne && impact > 7.5) { this.pos.set(nx, ground, nz); return this.crash('Aterrissou mal!', impact); }
      if (this.airborne && impact > 2) { this.suspFv -= impact * 0.8; this.suspRv -= impact * 0.8; }
      ny = ground; this.vy = Math.max(0, (ground - this.pos.y) / dt) * 0.95; this.airborne = false;
      if (this.vy > 0) { /* subindo pelo terreno */ }
    } else if (ny - ground > 0.25) this.airborne = true;
    const ox = this.pos.x, oz = this.pos.z;
    this.pos.set(nx, ny, nz);
    if (!T.inBounds(nx, nz)) { this.pos.x = ox; this.pos.z = oz; this.v *= -0.2; }
    const dist = Math.hypot(nx - ox, nz - oz);
    this.odometer += dist;
    // consumo (km/l), maior em giro alto
    const kmpl = s.kmpl * (s.econMul || 1);
    this.fuel = Math.max(0, this.fuel - (dist / 1000) / kmpl * (0.6 + 0.8 * thr * (this.rpm / s.redline)) - (this.engineOn ? dt * 0.00003 : 0));

    // ---------------------------------------------------------------- suspensão (molas + amortecedores)
    const bumpF = bumpN * 5 + (this.surface === 'offroad' ? Math.sin(this.odometer * 3.1) * 0.02 : 0);
    const kS = s.suspK, cS = s.suspC;
    this.suspFv += (-kS * (this.suspF - bumpF * 0.04 - (Nf / m - G * 0.5) * 0.004) - cS * this.suspFv) * dt;
    this.suspRv += (-kS * (this.suspR - bumpF * 0.03 - (Nr / m - G * 0.5) * 0.004) - cS * this.suspRv) * dt;
    this.suspF = clamp(this.suspF + this.suspFv * dt, -0.12, 0.08); this.suspR = clamp(this.suspR + this.suspRv * dt, -0.1, 0.06);

    // rodas
    const wr = this.v / r;
    this.wheelRotF += (this.frontLock > 0.1 ? 0 : wr) * dt;
    this.wheelRotR += (this.rearLock > 0.1 ? 0 : wr * (1 + this.slipLong * 2)) * dt;
    this.footDown = lerp(this.footDown, v < 1.2 && thr < 0.2 ? 1 : 0, dt * 6);
    if (v < 1.2) this.lean = lerp(this.lean, 0.08 * this.footDown * 0, dt * 4);

    // ---------------------------------------------------------------- colisões
    const R = 0.55;
    for (const pt of [[0, 0], [fx * 0.9, fz * 0.9]]) {
      const px = this.pos.x + pt[0], pz = this.pos.z + pt[1];
      const hit = env.buildings.collide(px, pz, R) || (env.veg && env.veg.collide(px, pz, R)) || (env.traffic && env.traffic.collide(px, pz, R));
      if (hit) {
        const vn = vx * hit.nx + vz * hit.nz;
        this.pos.x += hit.nx * hit.pen; this.pos.z += hit.nz * hit.pen;
        if (vn < -5.5) return this.crash(hit.car ? 'Bateu em um veículo!' : hit.b ? 'Bateu em uma parede!' : 'Bateu numa árvore!', -vn, hit);
        // raspa e perde velocidade
        this.v *= hit.car ? 0.5 : 0.65; this.vLat = 0;
        if (vn < -2) this.onBump && this.onBump(-vn);
      }
    }
    this.gForce = Math.hypot(aLong, v * this.yawRate) / G;
  }

  crash(reason, severity, hit) {
    if (this.crashed) return;
    this.crashed = true; this.crashT = 0;
    this.crashInfo = { reason, severity, speed: Math.abs(this.v), lean: this.lean, heading: this.heading, hit };
    this.onCrash && this.onCrash(this.crashInfo);
  }
  get kmh() { return Math.abs(this.v) * 3.6; }
}
