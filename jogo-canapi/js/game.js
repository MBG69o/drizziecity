// Estado do jogo, salvamento, economia, pedidos de entrega, postos, oficina, blitz e radar.
import { BIKES, MODS, GEAR, FOODS, RESTAURANTS, FUEL_PRICE, PAINTS } from './data.js';
import { mulberry32, clamp, fmtMoney, fmtDist } from './util.js';

const SAVE_KEY = 'canapi_delivery_v1';
export const TIME_SCALE = 1 / 3; // minutos de jogo por segundo real (1 dia = 72 min)

export function defaultState() {
  const equipped = {}, owned = {};
  for (const [k, cat] of Object.entries(GEAR)) { equipped[k] = cat.items[0].id; owned[k] = [cat.items[0].id]; }
  equipped.capacete = 'aberto'; owned.capacete.push('aberto');
  return {
    v: 1, money: 300, day: 1, hour: 8.5, xp: 0, deliveries: 0, earned: 0, ratingSum: 0, ratingN: 0,
    bikes: { mosquito110: newBikeState('mosquito110') }, current: 'mosquito110',
    owned, equipped, injury: 0, wet: 0,
    pos: null, fines: 0, history: [],
    settings: { quality: matchMedia('(pointer:coarse)').matches ? 'media' : 'alta', assist: true, sound: true, camera: 0, hudScale: 1 },
    tutorial: true,
  };
}
export function newBikeState(id, paint) {
  const mods = {}; for (const k of Object.keys(MODS)) mods[k] = 'orig';
  return { mods, ownedMods: Object.fromEntries(Object.keys(MODS).map((k) => [k, ['orig']])), paint: paint || (BIKES[id].price === 0 ? 'vermelho' : 'preto'), health: BIKES[id].price === 0 ? 82 : 100, fuel: BIKES[id].tank * 0.6, odo: BIKES[id].price === 0 ? 31480 : 0 };
}
export function load() {
  try { const s = JSON.parse(localStorage.getItem(SAVE_KEY)); if (s && s.v === 1) return Object.assign(defaultState(), s); } catch (e) { /* save corrompido */ }
  return defaultState();
}
export function save(st) { try { localStorage.setItem(SAVE_KEY, JSON.stringify(st)); } catch (e) { /* cheio */ } }
export function resetSave() { localStorage.removeItem(SAVE_KEY); }

export const level = (xp) => Math.floor(Math.sqrt(xp / 60)) + 1;
export const gearItem = (st, cat) => GEAR[cat].items.find((i) => i.id === st.equipped[cat]) || GEAR[cat].items[0];
export const modItem = (bs, cat) => MODS[cat].items.find((i) => i.id === bs.mods[cat]) || MODS[cat].items[0];

// especificação efetiva da moto com as modificações instaladas
export function effectiveSpec(st) {
  const id = st.current, base = BIKES[id], bs = st.bikes[id];
  const s = JSON.parse(JSON.stringify(base));
  let power = 0, econ = 0, brake = 0, agility = 0, grip = 0, susp = 0, final = 0, rpm = 0;
  for (const cat of Object.keys(MODS)) {
    const it = modItem(bs, cat);
    power += it.power || 0; econ += it.econ || 0; brake += it.brake || 0; agility += it.agility || 0; grip += it.grip || 0; susp += it.susp || 0; final += it.final || 0; rpm += it.rpm || 0;
    if (it.abs) s.abs = true;
    if (cat === 'pneus' && it.road) { s.tyreGrip = { road: base.tyreGrip.road * it.road / 0.98, dirt: base.tyreGrip.dirt * it.dirt / 0.98 }; s.wetBonus = it.wet || 0; }
  }
  // moto desgastada perde rendimento
  const wear = clamp(bs.health / 100, 0.3, 1);
  s.powerMul = (1 + power) * (0.85 + 0.15 * wear);
  s.econMul = 1 + econ; s.brakeFront *= 1 + brake; s.brakeRear *= 1 + brake;
  s.agility = (s.agility || 1) * (1 + agility); s.gripMul = 1 + grip; s.suspK *= 1 + susp * 0.2; s.suspC *= 1 + susp;
  s.finalDrive *= 1 + final; s.redline += rpm;
  const bag = gearItem(st, 'bag'); s.extraMass = bag.id === 'bauterm' ? 9 : bag.id === 'bau' ? 6 : 2;
  s.loud = modItem(bs, 'escape').loud || 0;
  s.light = modItem(bs, 'farol').light || 1;
  s.armor = modItem(bs, 'protecao').armor || 0;
  return s;
}
export function look(st) {
  const bs = st.bikes[st.current]; const p = PAINTS.find((x) => x.id === bs.paint) || PAINTS[0];
  const coat = gearItem(st, 'capa');
  return {
    paint: p.hex, matte: p.matte, exhaust: modItem(bs, 'escape').loud || 0, armor: modItem(bs, 'protecao').armor > 0, aux: bs.mods.farol === 'milha',
    bag: st.equipped.bag, helmet: gearItem(st, 'capacete').model ? st.equipped.capacete === 'aberto' ? 'aberto' : gearItem(st, 'capacete').model : 'nenhum',
    helmetColor: gearItem(st, 'corCapacete').hex, visor: st.equipped.viseira, jacket: gearItem(st, 'jaqueta').hex, pants: gearItem(st, 'calca').hex,
    gloves: st.equipped.luvas, boots: st.equipped.botas, jacketId: st.equipped.jaqueta, raincoat: coat.id, raincoatColor: coat.hex, coatOn: false,
  };
}
export function protection(st) {
  let p = gearItem(st, 'capacete').prot * 0.45;
  for (const c of ['jaqueta', 'calca', 'luvas', 'botas']) p += gearItem(st, c).prot * 0.55 / 1.4;
  return clamp(p, 0, 0.92);
}

// ------------------------------------------------------------------- mundo econômico
export class Economy {
  constructor(st, world) {
    this.st = st; this.w = world; this.rnd = mulberry32(Date.now() & 0xfffff);
    this.offers = []; this.active = []; this.offerTimer = 2;
    this._setupPlaces();
  }
  _setupPlaces() {
    const { buildings, roads, places } = this.w;
    // restaurantes: prédios perto do centro, de frente para a rua
    const cand = buildings.list.filter((b) => Math.hypot(b.cx, b.cz) < 650 && b.area > 50 && b.area < 600);
    cand.forEach((b) => buildings._front(b));
    const good = cand.filter((b) => b.roadDist < 9).sort((a, b) => Math.hypot(a.cx, a.cz) - Math.hypot(b.cx, b.cz));
    const r = mulberry32(7); this.restaurants = [];
    const used = [];
    for (const def of RESTAURANTS) {
      let b = null;
      for (let t = 0; t < 60 && !b; t++) { const c = good[Math.floor(r() * Math.min(good.length, 140))]; if (c && used.every((u) => Math.hypot(u.cx - c.cx, u.cz - c.cz) > 60)) b = c; }
      if (!b) b = good[used.length];
      if (!b) break;
      used.push(b);
      this.restaurants.push({ ...def, b, x: b.doorX, z: b.doorZ });
    }
    // restaurante de beira de estrada no Carié (BR-316)
    const carie = places.find((p) => p.n === 'Carié');
    if (carie) {
      const cb = buildings.list.filter((b) => Math.hypot(b.cx - carie.x, b.cz - carie.z) < 500 && b.area > 60).map((b) => (buildings._front(b), b)).filter((b) => b.roadDist < 10)[0];
      if (cb) this.restaurants.push({ name: 'Restaurante Parada do Carié (BR-316)', foods: [2, 8, 6], open: [6, 22], b: cb, x: cb.doorX, z: cb.doorZ });
    }
    // clientes: casas de frente para rua
    this.homes = buildings.list.filter((b) => b.area > 25 && b.area < 400);
    // postos (OSM) + oficina/loja
    this.fuel = this.w.pois.filter((p) => p.k === 'fuel').map((p) => { const rp = roads.nearestRoadPoint(p.x, p.z, 80); return { x: rp ? rp.x : p.x, z: rp ? rp.z : p.z, name: 'Posto de combustível' }; });
    const shopB = good.find((b) => !used.includes(b) && b.area > 120) || good[0];
    this.shop = { name: 'Moto Peças & Oficina do Motoboy', x: shopB.doorX, z: shopB.doorZ, b: shopB };
    const hospB = good.find((b) => !used.includes(b) && b !== shopB && b.area > 200) || good[1];
    this.hospital = { name: 'Unidade de Saúde', x: hospB.doorX, z: hospB.doorZ };
    // blitz e radar na BR-316 / AL
    this.blitz = null; this.blitzTimer = 60 + this.rnd() * 120;
    this.radars = [];
    const br = roads.roads.filter((rd) => (rd.ref || '').includes('BR-316') || rd.t === 'trunk');
    for (const rd of br) {
      const mid = rd.i[rd.i.length >> 1]; const x = roads.nx[mid], z = roads.nz[mid];
      if (Math.hypot(x, z) < 1500 && this.radars.every((q) => Math.hypot(q.x - x, q.z - z) > 600)) this.radars.push({ x, z, limit: 60, last: 0 });
    }
  }
  placeLabel(x, z) {
    let best = null, bd = 1e18;
    for (const p of this.w.places) { const d = (p.x - x) ** 2 + (p.z - z) ** 2; if (d < bd) { bd = d; best = p; } }
    if (!best) return 'Canapi';
    if (best.n === 'Canapi' && Math.sqrt(bd) < 1800) return 'Centro - Canapi';
    return (best.t === 'sitio' ? '' : best.t === 'hamlet' || best.t === 'village' ? 'Povoado ' : '') + best.n;
  }
  rural(x, z) { return Math.hypot(x, z) > 2200; }
  openNow(rest, h) { const [a, b] = rest.open; return b > a ? h >= a && h < b : h >= a || h < b; }

  makeOffer(px, pz, hour, rain) {
    const st = this.st, rnd = this.rnd;
    const open = this.restaurants.filter((r) => this.openNow(r, hour));
    if (!open.length) return null;
    const rest = open[Math.floor(rnd() * open.length)];
    const ruralChance = 0.18 + Math.min(0.25, level(st.xp) * 0.02);
    let home;
    for (let t = 0; t < 30; t++) {
      const h = this.homes[Math.floor(rnd() * this.homes.length)];
      const d = Math.hypot(h.cx - rest.x, h.cz - rest.z);
      const wantRural = rnd() < ruralChance;
      if ((wantRural && d > 2500 && d < 22000) || (!wantRural && d > 250 && d < 2400)) { home = h; break; }
    }
    if (!home) return null;
    this.w.buildings._front(home);
    if (home.roadDist > 40) return null;
    const food = FOODS[rest.foods[Math.floor(rnd() * rest.foods.length)]];
    const dist = Math.hypot(home.cx - rest.x, home.cz - rest.z) * 1.3;
    const km = dist / 1000;
    let pay = 6.5 + km * 2.1 + (this.rural(home.cx, home.cz) ? 6 : 0);
    if (food.heavy) pay += 6;
    if (rain > 0.3) pay *= 1.4;
    if (hour >= 22 || hour < 6) pay *= 1.25;
    const premium = gearItem(st, 'celular').premium && rnd() < 0.3;
    if (premium) pay *= 1.5;
    pay = Math.round(pay * 2) / 2;
    const etaReal = 45 + dist / 8.5 + (this.rural(home.cx, home.cz) ? 60 : 0); // segundos reais
    return {
      id: Math.floor(rnd() * 1e9), rest, home, food, dist, pay, premium, timeLimit: etaReal * 1.7,
      street: this.w.roads.streetName(home.doorX, home.doorZ) || 'Estrada vicinal', place: this.placeLabel(home.cx, home.cz),
      number: 10 + Math.floor(rnd() * 990), client: CLIENTS[Math.floor(rnd() * CLIENTS.length)], expires: 40 + rnd() * 40,
    };
  }
  capacity() { return gearItem(this.st, 'bag').cap + (BIKES[this.st.current].storage || 0); }

  update(dt, ctx) {
    const st = this.st;
    // novas ofertas no celular
    this.offerTimer -= dt;
    const maxOff = gearItem(st, 'celular').offers;
    for (const o of this.offers) o.expires -= dt;
    this.offers = this.offers.filter((o) => o.expires > 0);
    if (this.offerTimer < 0 && this.offers.length < maxOff) {
      this.offerTimer = 8 + this.rnd() * 14;
      const o = this.makeOffer(ctx.bike.pos.x, ctx.bike.pos.z, ctx.hour, ctx.rain);
      if (o) { this.offers.push(o); ctx.onOffer && ctx.onOffer(o); }
    }
    // pedidos ativos: condição e temperatura da comida
    const bag = gearItem(st, 'bag');
    for (const o of this.active) {
      o.elapsed += dt;
      if (o.stage === 'deliver') {
        const g = ctx.bike.gForce;
        if (g > 0.5) o.cond -= (g - 0.5) * 22 * o.food.fragile * (1 - bag.shock) * dt;
        if (ctx.bike.surface === 'offroad' || ctx.bike.surface === 'dirt') o.cond -= Math.abs(ctx.bike.v) * 0.006 * o.food.fragile * (1 - bag.shock) * dt;
        if (ctx.rain > 0.2 && bag.id !== 'bau' && bag.id !== 'bauterm') o.cond -= ctx.rain * 0.12 * dt;
        if (o.food.hot || o.food.cold) o.temp -= dt * (100 / (240 * (1 + bag.ins * 3)));
        o.cond = Math.max(0, o.cond); o.temp = Math.max(0, o.temp);
      }
    }
    // capa de chuva / piloto molhado
    const coat = gearItem(st, 'capa');
    if (ctx.rain > 0.15) st.wet = clamp(st.wet + ctx.rain * (1 - (ctx.coatOn ? coat.rain : 0)) * dt * 0.012, 0, 1);
    else st.wet = clamp(st.wet - dt * 0.004, 0, 1);
    // radar
    for (const r of this.radars) {
      const d = Math.hypot(ctx.bike.pos.x - r.x, ctx.bike.pos.z - r.z);
      if (d < 18 && performance.now() - r.last > 15000) {
        const kmh = ctx.bike.kmh, ex = kmh / r.limit;
        r.last = performance.now();
        if (ex > 1.1) { const val = ex <= 1.2 ? 130.16 : ex <= 1.5 ? 195.23 : 880.41; this.fine(val, `Radar: ${Math.round(kmh)} km/h numa via de ${r.limit} km/h`); ctx.flash && ctx.flash(); }
      }
    }
    // blitz
    this.blitzTimer -= dt;
    if (!this.blitz && this.blitzTimer < 0) {
      this.blitzTimer = 240 + this.rnd() * 300;
      const cands = this.w.roads.roads.filter((r) => r.s === 'asphalt' && r.len > 300);
      const rd = cands[Math.floor(this.rnd() * cands.length)];
      if (rd) {
        const n = rd.i[Math.floor(rd.i.length / 2)]; const x = this.w.roads.nx[n], z = this.w.roads.nz[n];
        if (Math.hypot(x - ctx.bike.pos.x, z - ctx.bike.pos.z) > 300 && Math.hypot(x - ctx.bike.pos.x, z - ctx.bike.pos.z) < 3500) this.blitz = { x, z, t: 300, state: 'idle' };
      }
    }
    if (this.blitz) {
      const b = this.blitz; b.t -= dt;
      const d = Math.hypot(ctx.bike.pos.x - b.x, ctx.bike.pos.z - b.z);
      if (b.state === 'idle' && d < 45) { b.state = 'stop'; b.timer = 9; ctx.toast && ctx.toast('🚨 BLITZ! Encoste a moto e pare (velocidade 0).', 'warn'); }
      if (b.state === 'stop') {
        b.timer -= dt;
        if (ctx.bike.kmh < 1.5 && d < 30) { b.state = 'done'; this.inspect(ctx); }
        else if (d > 60 || b.timer < 0) { b.state = 'done'; this.fine(293.47, 'Evadiu-se da fiscalização (fugiu da blitz)'); }
      }
      if (b.t < 0 || (b.state === 'done' && d > 200)) this.blitz = null;
    }
  }
  inspect(ctx) {
    const st = this.st; const issues = [];
    if (st.equipped.capacete === 'nenhum') issues.push([293.47, 'Conduzir moto sem capacete (gravíssima, 7 pontos)']);
    if (ctx.night && !ctx.headlight) issues.push([130.16, 'Farol apagado à noite']);
    if (modItem(st.bikes[st.current], 'escape').loud === 2) issues.push([195.23, 'Escapamento adulterado (ruído acima do permitido)']);
    if (st.bikes[st.current].health < 25) issues.push([195.23, 'Veículo em mau estado de conservação']);
    if (st.equipped.botas === 'chinelo') issues.push([130.16, 'Calçado que não se firma nos pés (chinelo)']);
    if (!issues.length) { ctx.toast && ctx.toast('👮 Blitz: "Tudo certo, pode seguir. Bom trabalho!"', 'ok'); st.xp += 5; return; }
    for (const [v, m] of issues) this.fine(v, m);
  }
  fine(v, msg) { this.st.money -= v; this.st.fines += v; this.w.toast && this.w.toast(`🧾 Multa ${fmtMoney(v)} — ${msg}`, 'bad'); this.w.audio && this.w.audio.beep([400, 300], 0.2, 'square'); this.st.history.unshift({ t: Date.now(), txt: 'Multa: ' + msg, v: -v }); }

  accept(o) {
    if (this.active.length >= this.capacity()) return 'Sua bag está cheia! Compre uma bag/baú maior para levar mais pedidos.';
    this.offers = this.offers.filter((x) => x !== o);
    Object.assign(o, { stage: 'pickup', elapsed: 0, cond: 100, temp: 100, hold: 0 });
    this.active.push(o); return null;
  }
  cancel(o) { this.active = this.active.filter((x) => x !== o); this.st.ratingSum += 1; this.st.ratingN += 1; }
  // próximo destino (o mais próximo entre as etapas pendentes)
  target(px, pz) {
    let best = null, bd = 1e18;
    for (const o of this.active) {
      const t = o.stage === 'pickup' ? { x: o.rest.x, z: o.rest.z, o, kind: 'pickup', label: o.rest.name } : { x: o.home.doorX, z: o.home.doorZ, o, kind: 'deliver', label: `${o.street}, ${o.number} — ${o.place}` };
      const d = (t.x - px) ** 2 + (t.z - pz) ** 2; if (d < bd) { bd = d; best = t; }
    }
    return best;
  }
  // checa chegada nos pontos (parado perto da porta)
  arrive(dt, bike, ctx) {
    for (const o of this.active) {
      const tx = o.stage === 'pickup' ? o.rest.x : o.home.doorX, tz = o.stage === 'pickup' ? o.rest.z : o.home.doorZ;
      const d = Math.hypot(bike.pos.x - tx, bike.pos.z - tz);
      if (d < 14 && bike.kmh < 3) {
        o.hold += dt; ctx.progress(o.hold / 2.2, o.stage === 'pickup' ? 'Retirando o pedido…' : 'Entregando ao cliente…');
        if (o.hold > 2.2) { o.hold = 0; if (o.stage === 'pickup') { o.stage = 'deliver'; ctx.toast(`${o.food.icon} Pedido retirado em ${o.rest.name}. Leve até ${o.place}!`, 'ok'); ctx.audio.notify(); } else this.complete(o, ctx); return; }
        return;
      } else o.hold = Math.max(0, o.hold - dt * 2);
    }
    ctx.progress(0);
  }
  complete(o, ctx) {
    const st = this.st;
    const late = Math.max(0, o.elapsed - o.timeLimit) / o.timeLimit;
    let stars = 5 - late * 4 - (100 - o.cond) / 25 - ((o.food.hot || o.food.cold) ? (100 - o.temp) / 45 : 0) - st.wet * 1.5;
    if (st.equipped.capacete === 'articulado') stars += 0.2;
    stars = clamp(Math.round(stars * 2) / 2, 1, 5);
    let tip = stars >= 4.5 ? o.pay * (0.1 + this.rnd() * 0.35) : stars >= 4 ? o.pay * 0.08 * this.rnd() : 0;
    if (ctx.rain > 0.3 && stars >= 4) tip += 3 + this.rnd() * 5;
    tip = Math.round(tip * 2) / 2;
    const condPenalty = o.cond < 40 ? o.pay * 0.5 : 0;
    const total = o.pay + tip - condPenalty;
    st.money += total; st.earned += total; st.deliveries++; st.ratingSum += stars; st.ratingN++; st.xp += Math.round(10 + o.dist / 150 + stars * 3);
    st.history.unshift({ t: Date.now(), txt: `${o.food.icon} ${o.food.name} → ${o.place}`, v: total, stars });
    if (st.history.length > 60) st.history.length = 60;
    this.active = this.active.filter((x) => x !== o);
    ctx.audio.cash();
    ctx.toast(`✅ Entregue! ${'★'.repeat(Math.floor(stars))}${stars % 1 ? '½' : ''} · ${fmtMoney(o.pay)}${tip ? ' + gorjeta ' + fmtMoney(tip) : ''}${condPenalty ? ' − ' + fmtMoney(condPenalty) + ' (comida estragada)' : ''}`, 'money');
    ctx.saveNow();
  }
  crashFood() { const bag = gearItem(this.st, 'bag'); for (const o of this.active) if (o.stage === 'deliver') o.cond = Math.max(0, o.cond - 45 * (1 - bag.shock) * o.food.fragile - 5); }

  refuel(liters) { const bs = this.st.bikes[this.st.current]; const tank = BIKES[this.st.current].tank; const l = Math.min(liters, tank - bs.fuel); const cost = l * FUEL_PRICE; if (cost > this.st.money) return 'Dinheiro insuficiente'; this.st.money -= cost; bs.fuel += l; return null; }
  repairCost() { const bs = this.st.bikes[this.st.current]; return Math.round((100 - bs.health) * (18 + BIKES[this.st.current].cc * 0.12)); }
}
const CLIENTS = ['Dona Maria', 'Seu João', 'Cícera', 'Josefa', 'Francisco', 'Severino', 'Antônia', 'Raimundo', 'Luzia', 'Damião', 'Rita', 'José Carlos', 'Edileuza', 'Galego', 'Neguinho', 'Tonho', 'Socorro', 'Valdeci', 'Marinalva', 'Cosme', 'Aparecida', 'Zé de Lia', 'Pedrinho', 'Jailson', 'Fabiana', 'Givaldo'];
export { fmtMoney, fmtDist };
