// Interface: notificações, minimapa GPS, celular (app de pedidos), mapa completo com satélite,
// loja (motos, peças, equipamentos, pintura), oficina, posto, menu de opções e tutorial.
import { BIKES, MODS, GEAR, PAINTS, FUEL_PRICE } from './data.js';
import * as G from './game.js';
import { fmtMoney, fmtDist, clamp } from './util.js';

const $ = (s) => document.querySelector(s);
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);

export class UI {
  constructor(ctx) {
    this.c = ctx; this.isOpen = false; this.pauses = false; this.kind = null;
    this.mm = $('#minimap').getContext('2d');
    $('#panelClose').addEventListener('click', () => this.close());
    $('#panel').addEventListener('pointerdown', (e) => { if (e.target.id === 'panel') this.close(); });
    this.mapView = { x: 0, z: 0, s: 0.08 };
  }
  get st() { return this.c.st; }
  toast(msg, kind = '') {
    const d = document.createElement('div'); d.className = 'toast ' + kind; d.textContent = msg;
    const box = $('#toasts'); box.prepend(d); while (box.children.length > 4) box.lastChild.remove();
    setTimeout(() => d.remove(), kind === 'money' ? 6000 : 4500);
  }
  progress(p, label) { const el = $('#progress'); if (!p) { el.hidden = true; return; } el.hidden = false; el.querySelector('i').style.width = clamp(p, 0, 1) * 100 + '%'; el.querySelector('span').textContent = label; }
  flash() { const v = $('#visor'); document.body.animate([{ filter: 'brightness(3)' }, { filter: 'none' }], 200); void v; }

  // ----------------------------------------------------------------- minimapa (GPS)
  drawMinimap(bike, route, target) {
    const ctx = this.mm, W = 220, R = this.c.world.roads, scale = 0.42; // px por metro
    ctx.save(); ctx.clearRect(0, 0, W, W);
    ctx.beginPath(); ctx.arc(W / 2, W / 2, W / 2, 0, Math.PI * 2); ctx.clip();
    ctx.fillStyle = '#2b2620'; ctx.fillRect(0, 0, W, W);
    const sat = this.c.world.satSmall, tm = this.c.world.terrain.m;
    ctx.translate(W / 2, W / 2 + 30); ctx.rotate(bike.heading + Math.PI); ctx.scale(scale, scale); ctx.translate(-bike.pos.x, -bike.pos.z);
    // satélite de fundo
    if (sat) { ctx.globalAlpha = 0.55; ctx.drawImage(sat, tm.x0, tm.z0, tm.x1 - tm.x0, tm.z1 - tm.z0); ctx.globalAlpha = 1; }
    const segs = R.segGrid.query(bike.pos.x, bike.pos.z, 330);
    ctx.lineCap = 'round';
    for (const pass of [0, 1]) for (const s of segs) {
      const w = s.road.w; const col = s.road.s === 'asphalt' ? '#f4d27a' : s.road.s === 'paving_stones' ? '#e8e8e8' : '#c99a6a';
      ctx.strokeStyle = pass ? col : '#0008'; ctx.lineWidth = pass ? w * 0.9 + 2 : w * 0.9 + 6;
      ctx.beginPath(); ctx.moveTo(s.ax, s.az); ctx.lineTo(s.bx, s.bz); ctx.stroke();
    }
    if (route) { ctx.strokeStyle = '#2f8cff'; ctx.lineWidth = 8; ctx.beginPath(); for (let i = 0; i < route.pts.length; i += 2) i ? ctx.lineTo(route.pts[i], route.pts[i + 1]) : ctx.moveTo(route.pts[i], route.pts[i + 1]); ctx.stroke(); }
    const eco = this.c.eco;
    const pin = (x, z, col, txt) => { ctx.save(); ctx.translate(x, z); ctx.rotate(-(bike.heading + Math.PI)); ctx.scale(1 / scale, 1 / scale); ctx.fillStyle = col; ctx.beginPath(); ctx.arc(0, 0, 9, 0, 7); ctx.fill(); ctx.fillStyle = '#fff'; ctx.font = '11px sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(txt, 0, 1); ctx.restore(); };
    for (const f of eco.fuel) pin(f.x, f.z, '#e5a00d', '⛽');
    pin(eco.shop.x, eco.shop.z, '#d6431b', '🛠');
    for (const o of eco.active) o.stage === 'pickup' ? pin(o.rest.x, o.rest.z, '#ff8a2e', '📦') : pin(o.home.doorX, o.home.doorZ, '#2fbf55', '🏠');
    if (eco.blitz) pin(eco.blitz.x, eco.blitz.z, '#1d4fd6', '🚓');
    ctx.restore();
    // seta do jogador
    ctx.save(); ctx.translate(W / 2, W / 2 + 30); ctx.fillStyle = '#ff5a1f'; ctx.strokeStyle = '#fff'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(0, -11); ctx.lineTo(8, 8); ctx.lineTo(0, 4); ctx.lineTo(-8, 8); ctx.closePath(); ctx.fill(); ctx.stroke(); ctx.restore();
    // norte
    ctx.save(); ctx.translate(W / 2, W / 2); ctx.rotate(bike.heading + Math.PI); ctx.fillStyle = '#fff'; ctx.font = 'bold 13px sans-serif'; ctx.textAlign = 'center'; ctx.fillText('N', 0, -W / 2 + 16); ctx.restore();
    if (target) { ctx.fillStyle = '#000a'; ctx.fillRect(W / 2 - 44, W - 26, 88, 18); ctx.fillStyle = '#fff'; ctx.font = 'bold 12px sans-serif'; ctx.textAlign = 'center'; ctx.fillText(route ? fmtDist(route.len) : '—', W / 2, W - 13); }
  }

  // ----------------------------------------------------------------- painéis
  open(kind, tab) {
    this.kind = kind; this.isOpen = true; this.pauses = kind !== 'phone';
    $('#panel').hidden = false;
    if (kind === 'shop') window.__game && window.__game.setCam(3);
    this.render(tab);
  }
  close() { $('#panel').hidden = true; this.isOpen = false; if (this.kind === 'shop' && window.__game) window.__game.setCam(0); if (this.kind === 'tutorial') { this.st.tutorial = false; this.c.saveNow(); } this.kind = null; }
  tabs(list, cur, fn) {
    const nav = $('#panelTabs'); nav.innerHTML = '';
    for (const [id, label] of list) { const b = document.createElement('button'); b.textContent = label; if (id === cur) b.className = 'on'; b.onclick = () => fn(id); nav.appendChild(b); }
  }
  render(tab) {
    const k = this.kind; const body = $('#panelBody');
    $('#panelTabs').innerHTML = '';
    if (k === 'phone') return this.renderPhone(tab || 'ofertas');
    if (k === 'map') return this.renderMap();
    if (k === 'shop') return this.renderShop(tab || 'motos');
    if (k === 'fuel') return this.renderFuel();
    if (k === 'menu') return this.renderMenu();
    if (k === 'tutorial') return this.renderTutorial();
    body.innerHTML = '';
  }

  // ----------------------------------------------------------------- celular
  renderPhone(tab) {
    $('#panelTitle').textContent = '📱 Rango Já — app do entregador';
    this.tabs([['ofertas', `Pedidos (${this.c.eco.offers.length})`], ['ativos', `Em andamento (${this.c.eco.active.length}/${this.c.eco.capacity()})`], ['extrato', 'Extrato'], ['perfil', 'Perfil']], tab, (t) => this.renderPhone(t));
    const body = $('#panelBody'), eco = this.c.eco, st = this.st;
    if (tab === 'ofertas') {
      if (!eco.offers.length) { body.innerHTML = '<p style="opacity:.7">Aguardando pedidos… Eles chegam com um apito. Fique perto do centro para receber mais. Ofertas por vez dependem do seu celular.</p>'; return; }
      body.innerHTML = '';
      for (const o of eco.offers) {
        const d = document.createElement('div'); d.className = 'offer';
        d.innerHTML = `<div class="ic">${o.food.icon}</div><div class="inf"><b>${esc(o.food.name)}${o.premium ? ' ⭐ PREMIUM' : ''}</b><br>📦 ${esc(o.rest.name)}<br>🏠 ${esc(o.client)} — ${esc(o.street)}, ${o.number} · <b>${esc(o.place)}</b><br>📏 ~${fmtDist(o.dist)} · ⏱ ${Math.round(o.timeLimit * G.TIME_SCALE)} min · expira em ${Math.ceil(o.expires)}s</div><div style="text-align:right"><div class="price" style="font-size:20px">${fmtMoney(o.pay)}</div><button class="btn g">Aceitar</button></div>`;
        d.querySelector('button').onclick = () => { const err = eco.accept(o); if (err) this.toast(err, 'warn'); else { this.toast(`Pedido aceito! Vá até ${o.rest.name}.`, 'ok'); this.c.audio.notify(); } this.renderPhone('ofertas'); };
        body.appendChild(d);
      }
    } else if (tab === 'ativos') {
      body.innerHTML = eco.active.length ? '' : '<p style="opacity:.7">Nenhum pedido em andamento.</p>';
      for (const o of eco.active) {
        const d = document.createElement('div'); d.className = 'offer';
        const left = Math.max(0, o.timeLimit - o.elapsed) * G.TIME_SCALE;
        d.innerHTML = `<div class="ic">${o.food.icon}</div><div class="inf"><b>${o.stage === 'pickup' ? 'Retirar em ' + esc(o.rest.name) : 'Entregar para ' + esc(o.client)}</b><br>${esc(o.street)}, ${o.number} — ${esc(o.place)}<br>⏱ ${Math.ceil(left)} min restantes · 🍽 ${Math.round(o.cond)}% · 🌡 ${Math.round(o.temp)}%</div><div><div class="price">${fmtMoney(o.pay)}</div><button class="btn d">Cancelar</button></div>`;
        d.querySelector('button').onclick = () => { eco.cancel(o); this.toast('Pedido cancelado (avaliação 1★).', 'bad'); this.renderPhone('ativos'); };
        body.appendChild(d);
      }
    } else if (tab === 'extrato') {
      body.innerHTML = `<div class="list"><div><b>Total ganho</b><b class="price">${fmtMoney(st.earned)}</b></div><div><span>Multas pagas</span><span style="color:#ff6b6b">${fmtMoney(st.fines)}</span></div>${st.history.map((h) => `<div><span>${esc(h.txt)} ${h.stars ? '★' + h.stars : ''}</span><span style="color:${h.v >= 0 ? '#7dff8a' : '#ff6b6b'}">${fmtMoney(h.v)}</span></div>`).join('')}</div>`;
    } else {
      const r = st.ratingN ? st.ratingSum / st.ratingN : 5, lv = G.level(st.xp), next = Math.pow(lv, 2) * 60;
      body.innerHTML = `<div class="list"><div><span>Nível</span><b>${lv} (${st.xp}/${next} XP)</b></div><div><span>Avaliação média</span><b>★ ${r.toFixed(2)}</b></div><div><span>Entregas</span><b>${st.deliveries}</b></div><div><span>Moto</span><b>${esc(BIKES[st.current].name)}</b></div><div><span>Proteção do equipamento</span><b>${Math.round(G.protection(st) * 100)}%</b></div><div><span>Ferimentos</span><b>${st.injury}%</b></div></div><p style="opacity:.7;font-size:12px">Subindo de nível você recebe mais corridas para os povoados e sítios (que pagam mais).</p>`;
    }
  }

  // ----------------------------------------------------------------- mapa
  renderMap() {
    $('#panelTitle').textContent = '🗺️ Mapa de Canapi — satélite Sentinel-2 + OpenStreetMap';
    const body = $('#panelBody'); body.innerHTML = '<canvas id="mapCanvas"></canvas>';
    const cv = $('#mapCanvas'); const rect = body.getBoundingClientRect();
    cv.width = rect.width * devicePixelRatio; cv.height = (rect.height - 24) * devicePixelRatio; cv.style.height = rect.height - 24 + 'px';
    const b = this.c.bikeApi.bike; this.mapView.x = b.pos.x; this.mapView.z = b.pos.z;
    const draw = () => this.drawMap(cv);
    let pts = new Map(), lastD = 0;
    cv.onpointerdown = (e) => { cv.setPointerCapture(e.pointerId); pts.set(e.pointerId, [e.clientX, e.clientY]); };
    cv.onpointermove = (e) => {
      if (!pts.has(e.pointerId)) return; const p = pts.get(e.pointerId);
      if (pts.size === 1) { this.mapView.x -= (e.clientX - p[0]) * devicePixelRatio / this.mapView.s; this.mapView.z -= (e.clientY - p[1]) * devicePixelRatio / this.mapView.s; }
      pts.set(e.pointerId, [e.clientX, e.clientY]);
      if (pts.size === 2) { const [a, c] = [...pts.values()]; const d = Math.hypot(a[0] - c[0], a[1] - c[1]); if (lastD) this.mapView.s = clamp(this.mapView.s * d / lastD, 0.01, 3); lastD = d; }
      draw();
    };
    cv.onpointerup = cv.onpointercancel = (e) => { pts.delete(e.pointerId); lastD = 0; };
    cv.onwheel = (e) => { this.mapView.s = clamp(this.mapView.s * (e.deltaY < 0 ? 1.2 : 0.83), 0.01, 3); draw(); e.preventDefault(); };
    draw();
  }
  drawMap(cv) {
    const ctx = cv.getContext('2d'), W = cv.width, H = cv.height, v = this.mapView, w = this.c.world, R = w.roads, tm = w.terrain.m;
    ctx.fillStyle = '#1b1712'; ctx.fillRect(0, 0, W, H);
    ctx.save(); ctx.translate(W / 2, H / 2); ctx.scale(v.s, v.s); ctx.translate(-v.x, -v.z);
    if (w.satSmall) ctx.drawImage(w.satSmall, tm.x0, tm.z0, tm.x1 - tm.x0, tm.z1 - tm.z0);
    // limite do município
    ctx.strokeStyle = '#59c8ff'; ctx.lineWidth = 3 / v.s; ctx.setLineDash([12 / v.s, 8 / v.s]); ctx.beginPath();
    for (let i = 0; i < w.boundary.length; i += 2) i ? ctx.lineTo(w.boundary[i], w.boundary[i + 1]) : ctx.moveTo(w.boundary[i], w.boundary[i + 1]);
    ctx.closePath(); ctx.stroke(); ctx.setLineDash([]);
    ctx.lineCap = 'round';
    for (const r of R.roads) {
      ctx.strokeStyle = r.s === 'asphalt' ? '#ffd25a' : r.s === 'paving_stones' ? '#f0f0f0' : '#e8a26a';
      ctx.lineWidth = Math.max(r.w, (r.s === 'asphalt' ? 3 : 1.6) / v.s);
      ctx.beginPath(); r.i.forEach((n, k) => k ? ctx.lineTo(R.nx[n], R.nz[n]) : ctx.moveTo(R.nx[n], R.nz[n])); ctx.stroke();
    }
    if (v.s > 0.5) { ctx.fillStyle = '#ffb4a0aa'; for (const b of w.buildings.list) { if (Math.abs(b.cx - v.x) * v.s > W || Math.abs(b.cz - v.z) * v.s > H) continue; ctx.beginPath(); for (let i = 0; i < b.p.length; i += 2) i ? ctx.lineTo(b.p[i], b.p[i + 1]) : ctx.moveTo(b.p[i], b.p[i + 1]); ctx.fill(); } }
    ctx.restore();
    const S = (x, z) => [W / 2 + (x - v.x) * v.s, H / 2 + (z - v.z) * v.s];
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    const dpr = devicePixelRatio;
    for (const p of w.places) {
      const [x, y] = S(p.x, p.z); const big = p.t === 'town';
      ctx.font = `${big ? 'bold ' : ''}${(big ? 15 : 11) * dpr}px sans-serif`;
      ctx.lineWidth = 3 * dpr; ctx.strokeStyle = '#000'; ctx.strokeText(p.n, x, y - 10 * dpr); ctx.fillStyle = p.src === 'auto' ? '#ddd' : '#fff'; ctx.fillText(p.n, x, y - 10 * dpr);
      ctx.fillStyle = big ? '#ff5a1f' : '#ffcf40'; ctx.beginPath(); ctx.arc(x, y, (big ? 5 : 3) * dpr, 0, 7); ctx.fill();
    }
    const eco = this.c.eco;
    const pin = (x, z, t) => { const [a, b] = S(x, z); ctx.font = `${18 * dpr}px sans-serif`; ctx.fillText(t, a, b); };
    for (const f of eco.fuel) pin(f.x, f.z, '⛽');
    pin(eco.shop.x, eco.shop.z, '🛠️');
    for (const r of eco.restaurants) if (v.s > 0.3) pin(r.x, r.z, '🍴');
    for (const o of eco.active) o.stage === 'pickup' ? pin(o.rest.x, o.rest.z, '📦') : pin(o.home.doorX, o.home.doorZ, '🏠');
    const b = this.c.bikeApi.bike; const [bx, by] = S(b.pos.x, b.pos.z);
    ctx.save(); ctx.translate(bx, by); ctx.rotate(-b.heading + Math.PI); ctx.fillStyle = '#ff3d00'; ctx.strokeStyle = '#fff'; ctx.lineWidth = 2 * dpr; ctx.beginPath(); ctx.moveTo(0, -12 * dpr); ctx.lineTo(9 * dpr, 9 * dpr); ctx.lineTo(-9 * dpr, 9 * dpr); ctx.closePath(); ctx.fill(); ctx.stroke(); ctx.restore();
    ctx.fillStyle = '#000a'; ctx.fillRect(0, H - 22 * dpr, W, 22 * dpr); ctx.fillStyle = '#fff'; ctx.font = `${11 * dpr}px sans-serif`; ctx.textAlign = 'left';
    ctx.fillText('Arraste para mover · pinça/roda para zoom · ⛽ postos · 🛠️ loja/oficina · 🍴 restaurantes · tracejado azul = limite do município', 8 * dpr, H - 11 * dpr);
  }

  // ----------------------------------------------------------------- loja
  renderShop(tab) {
    const st = this.st;
    $('#panelTitle').textContent = `🛠️ Moto Peças & Oficina — saldo ${fmtMoney(st.money)}`;
    this.tabs([['motos', '🏍️ Motos'], ['pecas', '⚙️ Peças da moto'], ['pintura', '🎨 Pintura'], ['equip', '🪖 Equipamentos'], ['oficina', '🔧 Oficina']], tab, (t) => this.renderShop(t));
    const body = $('#panelBody'); body.innerHTML = '';
    const grid = document.createElement('div'); grid.className = 'grid'; body.appendChild(grid);
    const card = (h) => { const d = document.createElement('div'); d.className = 'card'; d.innerHTML = h; grid.appendChild(d); return d; };
    const pay = (v) => { if (st.money < v) { this.toast('Dinheiro insuficiente!', 'bad'); return false; } st.money -= v; this.c.audio.cash(); return true; };
    const refresh = () => { this.c.bikeApi.rebuild(); this.c.saveNow(); this.renderShop(tab); };
    if (tab === 'motos') {
      for (const [id, b] of Object.entries(BIKES)) {
        const own = !!st.bikes[id], cur = st.current === id;
        const bar = (n, v, mx) => `<div class="stat"><b>${n}</b><i><u style="width:${clamp(v / mx, 0, 1) * 100}%"></u></i></div>`;
        const d = card(`<h3>${esc(b.name)}</h3><p>${esc(b.cls)} · ${b.cc} cc · ${b.hp} cv · ${b.mass} kg · ${b.kmpl} km/l · tanque ${b.tank} L${b.abs ? ' · ABS' : ''}</p><p>${esc(b.desc)}</p>${bar('Potência', b.hp, 48)}${bar('Asfalto', b.tyreGrip.road, 1.2)}${bar('Terra', b.tyreGrip.dirt, 1.35)}${bar('Economia', b.kmpl, 45)}${bar('Freios', b.brakeFront, 4200)}<div class="row"><span class="price">${own ? (cur ? 'Em uso' : 'Na garagem') : fmtMoney(b.price)}</span><button class="btn ${own ? 'g' : ''}">${cur ? '✔' : own ? 'Usar' : 'Comprar'}</button></div>`);
        if (cur) d.classList.add('eq');
        d.querySelector('button').onclick = () => {
          if (cur) return;
          if (!own) { if (!pay(b.price)) return; st.bikes[id] = G.newBikeState(id); st.bikes[id].fuel = b.tank; this.toast(`🎉 Você comprou a ${b.name}!`, 'money'); }
          const cb = this.c.bikeApi.bike; st.bikes[st.current].fuel = cb.fuel;
          st.current = id; refresh();
        };
        if (own && !cur && b.price > 0) {
          const sell = document.createElement('button'); sell.className = 'btn d'; sell.textContent = `Vender por ${fmtMoney(Math.round(b.price * 0.6 * st.bikes[id].health / 100))}`;
          sell.onclick = () => { st.money += Math.round(b.price * 0.6 * st.bikes[id].health / 100); delete st.bikes[id]; this.toast('Moto vendida.', 'ok'); refresh(); };
          d.appendChild(sell);
        }
      }
    } else if (tab === 'pecas') {
      const bs = st.bikes[st.current];
      for (const [cat, def] of Object.entries(MODS)) {
        for (const it of def.items) {
          const own = bs.ownedMods[cat].includes(it.id), eq = bs.mods[cat] === it.id;
          const d = card(`<p>${esc(def.name)}</p><h3>${esc(it.name)}</h3><p>${esc(it.desc || '')}</p><div class="row"><span class="price">${own ? (eq ? 'Instalado' : 'Comprado') : fmtMoney(it.price)}</span><button class="btn ${own ? 'g' : ''}">${eq ? '✔' : own ? 'Instalar' : 'Comprar e instalar'}</button></div>`);
          if (eq) d.classList.add('eq');
          d.querySelector('button').onclick = () => { if (eq) return; if (!own) { if (!pay(it.price)) return; bs.ownedMods[cat].push(it.id); } bs.mods[cat] = it.id; this.toast(`${it.name} instalado na ${BIKES[st.current].name}.`, 'ok'); refresh(); };
        }
      }
    } else if (tab === 'pintura') {
      const bs = st.bikes[st.current];
      for (const p of PAINTS) {
        const eq = bs.paint === p.id;
        const d = card(`<div style="display:flex;gap:10px;align-items:center"><span class="swatch" style="background:${p.hex}"></span><h3>${esc(p.name)}</h3></div><div class="row"><span class="price">${eq ? 'Atual' : fmtMoney(350)}</span><button class="btn">${eq ? '✔' : 'Pintar'}</button></div>`);
        if (eq) d.classList.add('eq');
        d.querySelector('button').onclick = () => { if (eq || !pay(350)) return; bs.paint = p.id; refresh(); };
      }
    } else if (tab === 'equip') {
      for (const [cat, def] of Object.entries(GEAR)) {
        for (const it of def.items) {
          const own = st.owned[cat].includes(it.id), eq = st.equipped[cat] === it.id;
          const extra = it.prot !== undefined ? ` · proteção ${Math.round(Math.max(0, it.prot) * 100)}%` : it.rain !== undefined ? ` · impermeável ${Math.round(it.rain * 100)}%` : it.cap ? ` · ${it.cap} pedido(s)` : it.offers ? ` · ${it.offers} ofertas` : '';
          const d = card(`<p>${esc(def.name)}${extra}</p><h3>${it.hex ? `<span class="swatch" style="background:${it.hex};width:16px;height:16px;vertical-align:middle"></span> ` : ''}${esc(it.name)}</h3><p>${esc(it.desc || '')}</p><div class="row"><span class="price">${own ? (eq ? 'Usando' : 'Comprado') : fmtMoney(it.price)}</span><button class="btn ${own ? 'g' : ''}">${eq ? '✔' : own ? 'Usar' : 'Comprar'}</button></div>`);
          if (eq) d.classList.add('eq');
          d.querySelector('button').onclick = () => {
            if (eq) return;
            if (!own) { if (!pay(it.price)) return; st.owned[cat].push(it.id); }
            if (cat === 'bag' && this.c.eco.active.length > it.cap) { this.toast('Entregue os pedidos antes de trocar para uma bag menor.', 'warn'); return; }
            st.equipped[cat] = it.id; refresh();
          };
        }
      }
    } else {
      const bs = st.bikes[st.current], cost = this.c.eco.repairCost();
      card(`<h3>🔧 Revisão e conserto</h3><p>Estado da ${esc(BIKES[st.current].name)}: <b>${bs.health}%</b>. Moto danificada perde potência e pode ser multada na blitz abaixo de 25%.</p><div class="row"><span class="price">${fmtMoney(cost)}</span><button class="btn">Consertar tudo</button></div>`).querySelector('button').onclick = () => { if (bs.health >= 100 || !pay(cost)) return; bs.health = 100; refresh(); };
      card(`<h3>🛢️ Troca de óleo e relação</h3><p>Manutenção preventiva: +10% no estado da moto.</p><div class="row"><span class="price">${fmtMoney(85)}</span><button class="btn">Fazer</button></div>`).querySelector('button').onclick = () => { if (bs.health >= 100 || !pay(85)) return; bs.health = Math.min(100, bs.health + 10); refresh(); };
      card(`<h3>🩹 Farmácia (curativos)</h3><p>Seus ferimentos: <b>${st.injury}%</b>.</p><div class="row"><span class="price">${fmtMoney(40)}</span><button class="btn">Tratar</button></div>`).querySelector('button').onclick = () => { if (!st.injury || !pay(40)) return; st.injury = Math.max(0, st.injury - 30); refresh(); };
    }
  }
  renderFuel() {
    const st = this.st, b = this.c.bikeApi.bike, tank = b.spec.tank;
    $('#panelTitle').textContent = '⛽ Posto de combustível';
    const body = $('#panelBody'); const falta = tank - b.fuel;
    body.innerHTML = `<p>Gasolina comum: <b>${fmtMoney(FUEL_PRICE)}/L</b> · Tanque: ${b.fuel.toFixed(1)} / ${tank} L · Saldo ${fmtMoney(st.money)}</p><div class="grid"></div>`;
    const grid = body.querySelector('.grid');
    for (const [label, l] of [['Completar', falta], ['R$ 20,00', 20 / FUEL_PRICE], ['R$ 10,00', 10 / FUEL_PRICE], ['R$ 50,00', 50 / FUEL_PRICE]]) {
      const lit = Math.min(l, falta); if (lit < 0.05) continue;
      const d = document.createElement('div'); d.className = 'card'; d.innerHTML = `<h3>${label}</h3><p>${lit.toFixed(2)} L</p><div class="row"><span class="price">${fmtMoney(lit * FUEL_PRICE)}</span><button class="btn">Abastecer</button></div>`;
      d.querySelector('button').onclick = () => { b.fuel = st.bikes[st.current].fuel = b.fuel; const err = this.c.eco.refuel(lit); if (err) this.toast(err, 'bad'); else { b.fuel = st.bikes[st.current].fuel; this.c.audio.cash(); this.toast(`Abastecido: ${lit.toFixed(1)} L`, 'ok'); } this.renderFuel(); };
      grid.appendChild(d);
    }
    if (falta < 0.05) body.innerHTML += '<p>Tanque cheio! ✔</p>';
  }
  renderMenu() {
    const st = this.st; $('#panelTitle').textContent = '☰ Menu';
    const body = $('#panelBody');
    const seg = (name, opts, cur) => `<div class="seg" data-set="${name}">${opts.map(([v, l]) => `<button data-v="${v}" class="${String(cur) === String(v) ? 'on' : ''}">${l}</button>`).join('')}</div>`;
    body.innerHTML = `
      <div class="setting"><span>Qualidade gráfica (recarrega)</span>${seg('quality', [['baixa', 'Baixa'], ['media', 'Média'], ['alta', 'Alta']], st.settings.quality)}</div>
      <div class="setting"><span>Direção</span>${seg('ctrl', [['touch', 'Botão na tela'], ['tilt', 'Inclinar celular']], this.c.controls.mode)}</div>
      <div class="setting"><span>Assistência de curva (limita a inclinação ao grip)</span>${seg('assist', [[true, 'Ligada'], [false, 'Desligada (realista)']], st.settings.assist)}</div>
      <div class="setting"><span>Som</span>${seg('sound', [[true, 'Ligado'], [false, 'Mudo']], st.settings.sound)}</div>
      <div class="setting"><span>Moto travou / caiu num buraco?</span><button class="btn" id="mRespawn">Voltar para a rua</button></div>
      <div class="setting"><span>Ir para a oficina (guincho R$ 60)</span><button class="btn" id="mTow">Chamar guincho</button></div>
      <div class="setting"><span>Como jogar</span><button class="btn" id="mHelp">Tutorial</button></div>
      <div class="setting"><span>Apagar progresso</span><button class="btn d" id="mReset">Novo jogo</button></div>
      <p style="font-size:11px;opacity:.6">${this.c.world.terrain ? '' : ''}Mapa real de Canapi/AL: satélite Copernicus Sentinel-2 (ESA), relevo Copernicus DEM, ruas e povoados © colaboradores do OpenStreetMap (ODbL), construções Google Open Buildings (CC BY 4.0), limite municipal IBGE. Restaurantes, clientes e marcas de motos são fictícios.</p>`;
    body.querySelectorAll('.seg').forEach((s) => s.querySelectorAll('button').forEach((b) => b.onclick = async () => {
      const k = s.dataset.set, v = b.dataset.v;
      if (k === 'quality') return this.c.setQuality(v);
      if (k === 'ctrl') { if (v === 'tilt') await this.c.controls.enableTilt(); else this.c.controls.disableTilt(); }
      if (k === 'assist') st.settings.assist = v === 'true';
      if (k === 'sound') { st.settings.sound = v === 'true'; this.c.audio.enabled = st.settings.sound; if (this.c.audio.master) this.c.audio.master.gain.value = st.settings.sound ? 0.7 : 0; }
      this.c.saveNow(); this.renderMenu();
    }));
    $('#mRespawn').onclick = () => { window.__game.controls.fire('respawn'); this.close(); };
    $('#mTow').onclick = () => { if (st.money < 60) return this.toast('Sem dinheiro para o guincho.', 'bad'); st.money -= 60; const s = this.c.eco.shop; const rp = this.c.world.roads.nearestRoadPoint(s.x, s.z); this.c.bikeApi.bike.place(rp.x, rp.z, rp.heading, this.c.world.terrain); this.close(); };
    $('#mHelp').onclick = () => this.open('tutorial');
    $('#mReset').onclick = () => { if (confirm('Apagar todo o progresso?')) this.c.resetGame(); };
  }
  renderTutorial() {
    $('#panelTitle').textContent = '🛵 Bem-vindo a Canapi, motoboy!';
    $('#panelBody').innerHTML = `<div class="list" style="font-size:14px;line-height:1.5">
      <p>Você começa com uma <b>Fênix 125</b> usada, capacete aberto e R$ 300. O mapa é a <b>cidade real de Canapi (AL)</b>, com as ruas, casas, BR-316, povoados e sítios do município.</p>
      <p><b>Controles:</b> arraste o botão da esquerda para virar (ou ative "inclinar celular" no menu). À direita: <b>ACEL.</b> e <b>FREIO</b> — quanto mais alto você toca no botão, mais forte. No PC: WASD/setas, espaço = freio, L farol, C câmera, M mapa, P celular.</p>
      <p><b>Física real:</b> a moto inclina nas curvas, transfere peso na freada, trava roda sem ABS, derrapa no paralelepípedo molhado e na terra. Freie antes da curva, não durante!</p>
      <p><b>Trabalho:</b> abra o 📱, aceite um pedido, vá até o restaurante (📦 laranja), pare em cima do marcador, depois leve até a casa do cliente (🏠 verde). Chegue rápido, sem chacoalhar a comida e sem se molhar para ganhar 5★ e gorjeta. Corridas para povoados e sítios pagam mais.</p>
      <p><b>Gastos:</b> gasolina (⛽ postos), oficina, multas (blitz e radar na BR-316), hospital. Com o dinheiro compre capacete, roupas, capa de chuva (vista com 🧥 quando chover), bag/baú maior, peças e motos novas na <b>🛠️ Moto Peças</b> no centro.</p>
      <p style="text-align:center"><button class="big" id="tutOk">Bora trabalhar!</button></p></div>`;
    $('#tutOk').onclick = () => this.close();
  }
}
