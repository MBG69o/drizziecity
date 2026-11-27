const { EventEmitter } = require('events');
const { randomUUID } = require('crypto');
const {
  ROOM_STATUS,
  ROUND_STATUS,
  MODES,
  DEFAULT_PLACEMENT_POINTS,
  DEFAULT_KILL_POINTS,
  DEFAULT_RULES
} = require('../domain/constants');
const { badRequest, notFound, conflict } = require('../errors');

const MAX_EVENTS = 300;
const RUNNING = [ROOM_STATUS.IN_PROGRESS, ROOM_STATUS.PAUSED];
const TERMINAL = [ROOM_STATUS.FINISHED, ROOM_STATUS.CLOSED];
// Campos que podem mudar com a partida em andamento.
const LIVE_EDITABLE = ['name', 'description', 'gameRoom', 'totalRounds', 'roundDurationMinutes'];
// Campos que dependem do modo e voltam ao padrão quando o modo muda.
const MODE_SPECIFIC = ['map', 'teamSize', 'maxPlayers', 'totalRounds', 'roundDurationMinutes', 'startingCoins'];

class RoomService extends EventEmitter {
  constructor({ repository, now = () => Date.now() }) {
    super();
    this.repo = repository;
    this.now = now;
    this.timers = new Map();
    this.restoreTimers();
  }

  // ---------------------------------------------------------------- consultas

  list({ status, mode } = {}) {
    const statuses = status ? status.split(',') : null;
    return this.repo
      .findAll()
      .filter((r) => (!statuses || statuses.includes(r.status)) && (!mode || r.mode === mode))
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  }

  get(id) {
    const room = this.repo.findById(id);
    if (!room) throw notFound('Sala não encontrada');
    return room;
  }

  // ------------------------------------------------------------ criar/editar

  create(input) {
    const ts = this.iso();
    const room = {
      id: randomUUID(),
      name: input.name,
      description: input.description || '',
      mode: input.mode,
      status: ROOM_STATUS.WAITING,
      settings: this.buildSettings(input.mode, input, null),
      teams: [],
      players: [],
      rounds: [],
      winnerTeamId: null,
      finalStandings: null,
      closeReason: null,
      createdAt: ts,
      updatedAt: ts,
      startedAt: null,
      finishedAt: null,
      closedAt: null,
      events: []
    };
    this.rebuildTeams(room);
    this.log(room, 'room.created', { mode: room.mode });
    return this.repo.save(room);
  }

  update(id, input) {
    // Trabalha numa cópia: se alguma validação falhar no meio, a sala salva fica intacta.
    const room = structuredClone(this.get(id));
    this.assertNotTerminal(room);

    if (RUNNING.includes(room.status)) {
      const blocked = Object.keys(input).filter((k) => !LIVE_EDITABLE.includes(k));
      if (blocked.length) {
        throw conflict(`Com a partida em andamento só é possível alterar: ${LIVE_EDITABLE.join(', ')}`, { blocked });
      }
      if (input.totalRounds !== undefined && input.totalRounds < room.rounds.length) {
        throw conflict(`Já foram jogados ${room.rounds.length} rounds; totalRounds não pode ser menor`);
      }
    }

    if (input.name !== undefined) room.name = input.name;
    if (input.description !== undefined) room.description = input.description;

    const mode = input.mode || room.mode;
    const modeChanged = mode !== room.mode;
    const settingsInput = { ...input };
    delete settingsInput.name;
    delete settingsInput.description;
    delete settingsInput.mode;

    if (modeChanged || Object.keys(settingsInput).length) {
      room.settings = this.buildSettings(mode, settingsInput, room.settings, modeChanged);
      room.mode = mode;
      if (room.status === ROOM_STATUS.WAITING) this.rebuildTeams(room);
    }

    this.log(room, modeChanged ? 'room.mode_changed' : 'room.updated', { fields: Object.keys(input) });
    return this.touch(room);
  }

  setMode(id, { mode, map, teamSize }) {
    return this.update(id, { mode, ...(map && { map }), ...(teamSize && { teamSize }) });
  }

  setTime(id, input) {
    return this.update(id, input);
  }

  setRounds(id, { totalRounds }) {
    return this.update(id, { totalRounds });
  }

  remove(id) {
    const room = this.get(id);
    if (RUNNING.includes(room.status)) throw conflict('Feche ou finalize a sala antes de excluí-la');
    this.clearTimer(room.id);
    this.repo.remove(room.id);
  }

  // ------------------------------------------------------------------ jogadores

  addPlayer(id, { nickname, ffId, teamId }) {
    const room = this.get(id);
    this.assertWaiting(room, 'Só é possível entrar enquanto a sala está aguardando');

    if (room.players.length >= room.settings.maxPlayers) throw conflict('Sala cheia');
    const nick = nickname.toLowerCase();
    if (room.players.some((p) => p.nickname.toLowerCase() === nick)) throw conflict('Nickname já está na sala');
    if (ffId && room.players.some((p) => p.ffId === ffId)) throw conflict('Este ID do Free Fire já está na sala');

    const team = teamId ? this.findTeam(room, teamId) : this.firstTeamWithSpace(room);
    if (!team) throw conflict('Não há vaga em nenhum time');
    if (this.teamCount(room, team.id) >= room.settings.teamSize) throw conflict(`O time ${team.name} está cheio`);

    const player = { id: randomUUID(), nickname, ffId: ffId || null, teamId: team.id, ready: false, joinedAt: this.iso() };
    room.players.push(player);
    this.log(room, 'player.joined', { playerId: player.id, nickname, teamId: team.id });
    this.touch(room);
    return { room, player };
  }

  updatePlayer(id, playerId, { teamId, ready }) {
    const room = this.get(id);
    this.assertWaiting(room, 'Jogadores só podem ser alterados antes do início');
    const player = this.findPlayer(room, playerId);

    if (teamId !== undefined && teamId !== player.teamId) {
      const team = this.findTeam(room, teamId);
      if (this.teamCount(room, team.id) >= room.settings.teamSize) throw conflict(`O time ${team.name} está cheio`);
      player.teamId = team.id;
      this.log(room, 'player.moved', { playerId, teamId: team.id });
    }
    if (ready !== undefined) {
      player.ready = ready;
      this.log(room, ready ? 'player.ready' : 'player.unready', { playerId });
    }
    this.touch(room);
    return { room, player };
  }

  removePlayer(id, playerId) {
    const room = this.get(id);
    this.assertWaiting(room, 'Jogadores só podem sair/ser removidos antes do início');
    const player = this.findPlayer(room, playerId);
    room.players = room.players.filter((p) => p.id !== player.id);
    this.log(room, 'player.removed', { playerId, nickname: player.nickname });
    return this.touch(room);
  }

  renameTeam(id, teamId, { name }) {
    const room = this.get(id);
    this.assertNotTerminal(room);
    const team = this.findTeam(room, teamId);
    team.name = name;
    this.log(room, 'team.renamed', { teamId, name });
    return this.touch(room);
  }

  shuffleTeams(id) {
    const room = this.get(id);
    this.assertWaiting(room, 'Times só podem ser sorteados antes do início');
    const shuffled = [...room.players];
    for (let i = shuffled.length - 1; i > 0; i -= 1) {
      const j = Math.floor(Math.random() * (i + 1));
      [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]];
    }
    // Distribui em rodízio para equilibrar o número de jogadores por time.
    const active = room.settings.fixedTeams ? room.teams : room.teams.slice(0, Math.ceil(shuffled.length / room.settings.teamSize));
    shuffled.forEach((p, i) => {
      p.teamId = active[i % active.length].id;
    });
    this.log(room, 'teams.shuffled');
    return this.touch(room);
  }

  // --------------------------------------------------------------- ciclo de vida

  start(id) {
    const room = this.get(id);
    this.assertWaiting(room, 'A sala não está aguardando início');

    const { minPlayers } = room.settings;
    if (room.players.length < minPlayers) {
      throw conflict(`São necessários pelo menos ${minPlayers} jogadores (atual: ${room.players.length})`);
    }
    if (this.activeTeams(room).length < MODES[room.mode].minTeams) {
      throw conflict(`São necessários pelo menos ${MODES[room.mode].minTeams} times com jogadores`);
    }

    room.status = ROOM_STATUS.IN_PROGRESS;
    room.startedAt = this.iso();
    this.log(room, 'room.started');
    this.beginRound(room);
    return this.touch(room);
  }

  startRound(id) {
    const room = this.get(id);
    if (room.status !== ROOM_STATUS.IN_PROGRESS) throw conflict('A partida precisa estar em andamento');
    const current = this.currentRound(room);
    if (current) throw conflict(`O round ${current.number} ainda não foi finalizado`);
    if (room.rounds.length >= room.settings.totalRounds) throw conflict('Todos os rounds já foram jogados');
    this.beginRound(room);
    return this.touch(room);
  }

  finishRound(id, input) {
    const room = this.get(id);
    if (room.status !== ROOM_STATUS.IN_PROGRESS) throw conflict('A partida precisa estar em andamento (retome se estiver pausada)');
    const round = this.currentRound(room);
    if (!round) throw conflict('Não há round em andamento');

    const playerStats = this.validatePlayerStats(room, input.playerStats || []);
    const killsByTeam = {};
    for (const s of playerStats) {
      const p = room.players.find((pl) => pl.id === s.playerId);
      killsByTeam[p.teamId] = (killsByTeam[p.teamId] || 0) + s.kills;
    }

    if (MODES[room.mode].resultType === 'winner') {
      if (!input.winnerTeamId) throw badRequest('Informe winnerTeamId');
      const active = this.activeTeams(room).map((t) => t.id);
      if (!active.includes(input.winnerTeamId)) throw badRequest('winnerTeamId não é um time ativo desta sala');
      round.winnerTeamId = input.winnerTeamId;
      round.results = active.map((teamId) => ({
        teamId,
        placement: teamId === input.winnerTeamId ? 1 : 2,
        kills: killsByTeam[teamId] || 0
      }));
    } else {
      round.results = this.validatePlacements(room, input.results, killsByTeam);
      round.winnerTeamId = round.results.find((r) => r.placement === 1).teamId;
    }

    round.playerStats = playerStats;
    round.status = ROUND_STATUS.FINISHED;
    round.endedAt = this.iso();
    round.remainingMs = null;
    this.clearTimer(room.id);
    this.log(room, 'round.finished', { round: round.number, winnerTeamId: round.winnerTeamId });

    if (this.isDecided(room) || room.rounds.length >= room.settings.totalRounds) {
      this.complete(room, 'auto');
    }
    return this.touch(room);
  }

  pause(id) {
    const room = this.get(id);
    if (room.status !== ROOM_STATUS.IN_PROGRESS) throw conflict('Só é possível pausar uma partida em andamento');
    const round = this.currentRound(room);
    if (round && round.status === ROUND_STATUS.PLAYING) {
      round.remainingMs = Math.max(0, Date.parse(round.endsAt) - this.now());
      this.clearTimer(room.id);
    }
    room.status = ROOM_STATUS.PAUSED;
    this.log(room, 'room.paused');
    return this.touch(room);
  }

  resume(id) {
    const room = this.get(id);
    if (room.status !== ROOM_STATUS.PAUSED) throw conflict('A sala não está pausada');
    const round = this.currentRound(room);
    if (round && round.status === ROUND_STATUS.PLAYING) {
      round.endsAt = new Date(this.now() + round.remainingMs).toISOString();
      round.remainingMs = null;
      this.scheduleTimer(room, round);
    }
    room.status = ROOM_STATUS.IN_PROGRESS;
    this.log(room, 'room.resumed');
    return this.touch(room);
  }

  finish(id) {
    const room = this.get(id);
    if (!RUNNING.includes(room.status)) throw conflict('Só é possível finalizar uma partida em andamento ou pausada');
    this.complete(room, 'manual');
    return this.touch(room);
  }

  close(id, { reason } = {}) {
    const room = this.get(id);
    this.assertNotTerminal(room);
    this.cancelCurrentRound(room);
    room.status = ROOM_STATUS.CLOSED;
    room.closedAt = this.iso();
    room.closeReason = reason || null;
    this.log(room, 'room.closed', { reason: room.closeReason });
    return this.touch(room);
  }

  // ------------------------------------------------------------------- placar

  scoreboard(room) {
    const { scoring } = room.settings;
    const winnerMode = MODES[room.mode].resultType === 'winner';
    const finished = room.rounds.filter((r) => r.status === ROUND_STATUS.FINISHED);

    const teams = room.teams
      .filter((t) => room.players.some((p) => p.teamId === t.id) || finished.some((r) => r.results.some((x) => x.teamId === t.id)))
      .map((t) => ({ teamId: t.id, name: t.name, points: 0, roundsWon: 0, kills: 0, roundsPlayed: 0 }));
    const byId = Object.fromEntries(teams.map((t) => [t.teamId, t]));

    for (const round of finished) {
      for (const r of round.results) {
        const t = byId[r.teamId];
        if (!t) continue;
        t.roundsPlayed += 1;
        t.kills += r.kills;
        if (r.placement === 1) t.roundsWon += 1;
        t.points += winnerMode
          ? (r.placement === 1 ? 1 : 0)
          : (scoring.placementPoints[r.placement - 1] || 0) + r.kills * scoring.killPoints;
      }
    }

    teams.sort((a, b) => b.points - a.points || b.roundsWon - a.roundsWon || b.kills - a.kills);
    teams.forEach((t, i) => { t.position = i + 1; });

    const kills = {};
    for (const round of finished) for (const s of round.playerStats || []) kills[s.playerId] = (kills[s.playerId] || 0) + s.kills;
    const players = room.players
      .map((p) => ({ playerId: p.id, nickname: p.nickname, teamId: p.teamId, kills: kills[p.id] || 0 }))
      .sort((a, b) => b.kills - a.kills);

    return {
      mode: room.mode,
      criteria: winnerMode ? 'rounds_won' : 'placement_points_plus_kills',
      roundsPlayed: finished.length,
      totalRounds: room.settings.totalRounds,
      winsNeeded: winnerMode ? this.winsNeeded(room) : null,
      teams,
      players
    };
  }

  // ----------------------------------------------------------------- internos

  buildSettings(mode, input, current, modeChanged = false) {
    const def = MODES[mode];
    let base;
    if (!current) {
      base = { minPlayers: 2, scheduledAt: null, rules: { ...DEFAULT_RULES }, gameRoom: { roomId: null, password: null },
        scoring: { placementPoints: [...DEFAULT_PLACEMENT_POINTS], killPoints: DEFAULT_KILL_POINTS }, ...def.defaults };
    } else if (modeChanged) {
      base = { ...current };
      for (const k of MODE_SPECIFIC) delete base[k];
      Object.assign(base, def.defaults);
    } else {
      base = { ...current };
    }

    const s = {
      ...base,
      ...input,
      rules: { ...base.rules, ...(input.rules || {}) },
      scoring: { ...base.scoring, ...(input.scoring || {}) },
      gameRoom: { ...base.gameRoom, ...(input.gameRoom || {}) }
    };

    s.map = s.map || def.maps[0];
    if (!def.maps.includes(s.map)) throw badRequest(`Mapa inválido para ${def.label}. Opções: ${def.maps.join(', ')}`);
    if (!def.teamSizes.includes(s.teamSize)) throw badRequest(`teamSize inválido para ${def.label}. Opções: ${def.teamSizes.join(', ')}`);

    if (def.fixedTeams) {
      const expected = def.fixedTeams * s.teamSize;
      if (input.maxPlayers !== undefined && input.maxPlayers !== expected) {
        throw badRequest(`Em ${def.label} maxPlayers é sempre ${def.fixedTeams} x teamSize (${expected})`);
      }
      s.maxPlayers = expected;
      s.fixedTeams = def.fixedTeams;
    } else {
      delete s.fixedTeams;
      if (s.maxPlayers > def.maxPlayers) throw badRequest(`maxPlayers máximo para ${def.label}: ${def.maxPlayers}`);
      if (s.maxPlayers < s.teamSize * def.minTeams) throw badRequest(`maxPlayers precisa comportar ao menos ${def.minTeams} times`);
    }
    s.maxTeams = def.fixedTeams || Math.floor(s.maxPlayers / s.teamSize);

    if (mode === 'clash_squad') s.startingCoins = s.startingCoins ?? def.defaults.startingCoins;
    else if (input.startingCoins !== undefined) throw badRequest('startingCoins só se aplica ao Contra Squad');
    else delete s.startingCoins;

    if (s.minPlayers > s.maxPlayers) throw badRequest('minPlayers não pode ser maior que maxPlayers');
    return s;
  }

  rebuildTeams(room) {
    const { maxTeams, teamSize } = room.settings;
    const teams = [];
    for (let i = 0; i < maxTeams; i += 1) {
      teams.push(room.teams[i] || { id: `t${i + 1}`, name: `Time ${i + 1}`, slot: i + 1 });
    }
    room.teams = teams;

    const count = {};
    const homeless = [];
    for (const p of room.players) {
      if (teams.some((t) => t.id === p.teamId) && (count[p.teamId] || 0) < teamSize) {
        count[p.teamId] = (count[p.teamId] || 0) + 1;
      } else {
        homeless.push(p);
      }
    }
    for (const p of homeless) {
      const team = teams.find((t) => (count[t.id] || 0) < teamSize);
      if (!team) throw conflict('A nova configuração não comporta os jogadores que já estão na sala; remova alguns antes');
      p.teamId = team.id;
      count[team.id] = (count[team.id] || 0) + 1;
    }
  }

  beginRound(room) {
    const durationMs = room.settings.roundDurationMinutes * 60 * 1000;
    const round = {
      number: room.rounds.length + 1,
      status: ROUND_STATUS.PLAYING,
      map: room.settings.map,
      durationMinutes: room.settings.roundDurationMinutes,
      startedAt: this.iso(),
      endsAt: new Date(this.now() + durationMs).toISOString(),
      endedAt: null,
      remainingMs: null,
      winnerTeamId: null,
      results: [],
      playerStats: []
    };
    room.rounds.push(round);
    this.scheduleTimer(room, round);
    this.log(room, 'round.started', { round: round.number, endsAt: round.endsAt });
  }

  complete(room, trigger) {
    this.cancelCurrentRound(room);
    const board = this.scoreboard(room);
    room.status = ROOM_STATUS.FINISHED;
    room.finishedAt = this.iso();
    room.finalStandings = board.teams;
    const [first, second] = board.teams;
    const tied = first && second && first.points === second.points && first.roundsWon === second.roundsWon && first.kills === second.kills;
    // null = nenhum round jogado ou empate total no critério de desempate
    room.winnerTeamId = board.roundsPlayed > 0 && first && !tied ? first.teamId : null;
    this.log(room, 'room.finished', { trigger, winnerTeamId: room.winnerTeamId });
  }

  cancelCurrentRound(room) {
    const round = this.currentRound(room);
    if (round) {
      round.status = 'cancelled';
      round.endedAt = this.iso();
      this.log(room, 'round.cancelled', { round: round.number });
    }
    this.clearTimer(room.id);
  }

  currentRound(room) {
    const last = room.rounds[room.rounds.length - 1];
    return last && [ROUND_STATUS.PLAYING, ROUND_STATUS.TIME_UP].includes(last.status) ? last : null;
  }

  winsNeeded(room) {
    return Math.floor(room.settings.totalRounds / 2) + 1;
  }

  isDecided(room) {
    if (MODES[room.mode].resultType !== 'winner') return false;
    const need = this.winsNeeded(room);
    const wins = {};
    for (const r of room.rounds) {
      if (r.status === ROUND_STATUS.FINISHED) wins[r.winnerTeamId] = (wins[r.winnerTeamId] || 0) + 1;
    }
    return Object.values(wins).some((w) => w >= need);
  }

  validatePlacements(room, results, killsByTeam) {
    if (!results || !results.length) throw badRequest('Informe results com a colocação de cada time');
    const active = this.activeTeams(room).map((t) => t.id);
    const seenTeams = new Set();
    const seenPlacements = new Set();
    for (const r of results) {
      if (!active.includes(r.teamId)) throw badRequest(`Time ${r.teamId} não está ativo nesta sala`);
      if (seenTeams.has(r.teamId)) throw badRequest(`Time ${r.teamId} repetido em results`);
      if (seenPlacements.has(r.placement)) throw badRequest(`Colocação ${r.placement} repetida`);
      if (r.placement > active.length) throw badRequest(`Colocação ${r.placement} maior que o número de times (${active.length})`);
      seenTeams.add(r.teamId);
      seenPlacements.add(r.placement);
    }
    if (!seenPlacements.has(1)) throw badRequest('Algum time precisa ter placement 1 (Booyah!)');
    const missing = active.filter((t) => !seenTeams.has(t));
    if (missing.length) throw badRequest('Todos os times ativos precisam de colocação', { missing });

    return results
      .map((r) => ({ teamId: r.teamId, placement: r.placement, kills: r.kills ?? killsByTeam[r.teamId] ?? 0 }))
      .sort((a, b) => a.placement - b.placement);
  }

  validatePlayerStats(room, stats) {
    const seen = new Set();
    for (const s of stats) {
      if (!room.players.some((p) => p.id === s.playerId)) throw badRequest(`Jogador ${s.playerId} não está na sala`);
      if (seen.has(s.playerId)) throw badRequest(`Jogador ${s.playerId} repetido em playerStats`);
      seen.add(s.playerId);
    }
    return stats;
  }

  activeTeams(room) {
    return room.teams.filter((t) => room.players.some((p) => p.teamId === t.id));
  }

  teamCount(room, teamId) {
    return room.players.filter((p) => p.teamId === teamId).length;
  }

  firstTeamWithSpace(room) {
    return room.teams.find((t) => this.teamCount(room, t.id) < room.settings.teamSize) || null;
  }

  findTeam(room, teamId) {
    const team = room.teams.find((t) => t.id === teamId);
    if (!team) throw notFound('Time não encontrado');
    return team;
  }

  findPlayer(room, playerId) {
    const player = room.players.find((p) => p.id === playerId);
    if (!player) throw notFound('Jogador não encontrado');
    return player;
  }

  assertWaiting(room, message) {
    if (room.status !== ROOM_STATUS.WAITING) throw conflict(message, { status: room.status });
  }

  assertNotTerminal(room) {
    if (TERMINAL.includes(room.status)) throw conflict(`A sala já está ${room.status === 'closed' ? 'fechada' : 'finalizada'}`, { status: room.status });
  }

  // ------------------------------------------------------------- cronômetro

  scheduleTimer(room, round) {
    this.clearTimer(room.id);
    const delay = Math.max(0, Date.parse(round.endsAt) - this.now());
    const timer = setTimeout(() => this.onTimeUp(room.id, round.number), delay);
    if (timer.unref) timer.unref();
    this.timers.set(room.id, timer);
  }

  clearTimer(roomId) {
    const t = this.timers.get(roomId);
    if (t) clearTimeout(t);
    this.timers.delete(roomId);
  }

  onTimeUp(roomId, roundNumber) {
    this.timers.delete(roomId);
    const room = this.repo.findById(roomId);
    if (!room || room.status !== ROOM_STATUS.IN_PROGRESS) return;
    const round = this.currentRound(room);
    if (!round || round.number !== roundNumber || round.status !== ROUND_STATUS.PLAYING) return;
    round.status = ROUND_STATUS.TIME_UP;
    this.log(room, 'round.time_up', { round: round.number });
    this.touch(room);
  }

  restoreTimers() {
    for (const room of this.repo.findAll()) {
      if (room.status !== ROOM_STATUS.IN_PROGRESS) continue;
      const round = this.currentRound(room);
      if (round && round.status === ROUND_STATUS.PLAYING) this.scheduleTimer(room, round);
    }
  }

  shutdown() {
    for (const id of [...this.timers.keys()]) this.clearTimer(id);
  }

  // ------------------------------------------------------------------ util

  iso() {
    return new Date(this.now()).toISOString();
  }

  touch(room) {
    room.updatedAt = this.iso();
    return this.repo.save(room);
  }

  log(room, type, data = {}) {
    const event = { type, at: this.iso(), data };
    room.events.push(event);
    if (room.events.length > MAX_EVENTS) room.events.splice(0, room.events.length - MAX_EVENTS);
    // Gancho para WebSocket/webhooks: service.on('event', ...)
    this.emit('event', { roomId: room.id, ...event });
  }
}

module.exports = { RoomService };
