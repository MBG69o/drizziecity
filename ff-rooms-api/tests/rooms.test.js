const request = require('supertest');
const { createApp } = require('../src/app');
const { RoomRepository } = require('../src/repositories/room.repository');
const { RoomService } = require('../src/services/room.service');

const KEY = 'test-key';
let app;
let service;

beforeEach(() => {
  ({ app, service } = createApp({ apiKey: KEY, dataFile: '' }));
});
afterEach(() => service.shutdown());

const api = {
  post: (url, body) => request(app).post(url).set('X-API-Key', KEY).send(body),
  patch: (url, body) => request(app).patch(url).set('X-API-Key', KEY).send(body),
  put: (url, body) => request(app).put(url).set('X-API-Key', KEY).send(body),
  del: (url) => request(app).delete(url).set('X-API-Key', KEY),
  get: (url) => request(app).get(url).set('X-API-Key', KEY)
};

async function createRoom(body = {}) {
  const res = await api.post('/api/v1/rooms', { name: 'Treino X1', mode: 'clash_squad', ...body });
  expect(res.status).toBe(201);
  return res.body;
}

async function addPlayers(roomId, nicks) {
  const players = [];
  for (const nickname of nicks) {
    const res = await api.post(`/api/v1/rooms/${roomId}/players`, { nickname });
    expect(res.status).toBe(201);
    players.push(res.body.player);
  }
  return players;
}

describe('autenticação', () => {
  it('bloqueia escrita sem API key', async () => {
    const res = await request(app).post('/api/v1/rooms').send({ name: 'abc', mode: 'clash_squad' });
    expect(res.status).toBe(401);
  });

  it('esconde a senha da sala no jogo para quem não é organizador', async () => {
    const room = await createRoom({ gameRoom: { roomId: '123456', password: 'segredo' } });
    expect(room.settings.gameRoom.password).toBe('segredo');
    const pub = await request(app).get(`/api/v1/rooms/${room.id}`);
    expect(pub.status).toBe(200);
    expect(pub.body.settings.gameRoom).toEqual({ roomId: '123456', hasPassword: true });
  });
});

describe('criação e configuração', () => {
  it('cria sala com padrões do modo', async () => {
    const room = await createRoom();
    expect(room.status).toBe('waiting');
    expect(room.settings).toMatchObject({ map: 'bermuda', teamSize: 4, maxPlayers: 8, totalRounds: 7, startingCoins: 500 });
    expect(room.teams).toHaveLength(2);
  });

  it('valida mapa e tamanho de time por modo', async () => {
    let res = await api.post('/api/v1/rooms', { name: 'Sala', mode: 'lone_wolf', map: 'bermuda' });
    expect(res.status).toBe(400);
    res = await api.post('/api/v1/rooms', { name: 'Sala', mode: 'battle_royale', teamSize: 3 });
    expect(res.status).toBe(400);
    res = await api.post('/api/v1/rooms', { name: 'Sala', mode: 'battle_royale', maxPlayers: 60 });
    expect(res.status).toBe(400);
  });

  it('rejeita campos desconhecidos', async () => {
    const res = await api.post('/api/v1/rooms', { name: 'Sala', mode: 'clash_squad', foo: 1 });
    expect(res.status).toBe(400);
  });

  it('define modo, tempo e rounds', async () => {
    const room = await createRoom();
    let res = await api.put(`/api/v1/rooms/${room.id}/mode`, { mode: 'battle_royale', map: 'kalahari', teamSize: 2 });
    expect(res.status).toBe(200);
    expect(res.body.mode).toBe('battle_royale');
    expect(res.body.settings).toMatchObject({ map: 'kalahari', teamSize: 2, maxPlayers: 48, totalRounds: 3 });
    expect(res.body.settings.startingCoins).toBeUndefined();
    expect(res.body.teams).toHaveLength(24);

    res = await api.put(`/api/v1/rooms/${room.id}/time`, { roundDurationMinutes: 15, scheduledAt: '2026-12-01T20:00:00-03:00' });
    expect(res.body.settings.roundDurationMinutes).toBe(15);
    expect(res.body.settings.scheduledAt).toBe('2026-12-01T20:00:00-03:00');

    res = await api.put(`/api/v1/rooms/${room.id}/rounds`, { totalRounds: 6 });
    expect(res.body.settings.totalRounds).toBe(6);

    res = await api.patch(`/api/v1/rooms/${room.id}`, { rules: { headshotOnly: true } });
    expect(res.body.settings.rules.headshotOnly).toBe(true);
    expect(res.body.settings.rules.characterSkills).toBe(true);
  });

  it('não aplica mudança parcial quando a nova configuração não comporta os jogadores', async () => {
    const room = await createRoom({ teamSize: 2 }); // 2x2
    await addPlayers(room.id, ['a', 'b', 'c', 'd']);
    const res = await api.patch(`/api/v1/rooms/${room.id}`, { teamSize: 1 });
    expect(res.status).toBe(409);
    const after = await api.get(`/api/v1/rooms/${room.id}`);
    expect(after.body.settings.teamSize).toBe(2);
  });

  it('lista com filtros', async () => {
    await createRoom();
    await createRoom({ mode: 'battle_royale' });
    const res = await request(app).get('/api/v1/rooms?mode=battle_royale');
    expect(res.body.total).toBe(1);
    expect(res.body.data[0].mode).toBe('battle_royale');
  });
});

describe('jogadores', () => {
  it('distribui jogadores, impede duplicados e sala cheia', async () => {
    const room = await createRoom({ mode: 'lone_wolf' }); // 1x1
    const [p1, p2] = await addPlayers(room.id, ['Nobru', 'Cerol']);
    expect(p1.teamId).toBe('t1');
    expect(p2.teamId).toBe('t2');
    let res = await api.post(`/api/v1/rooms/${room.id}/players`, { nickname: 'nobru' });
    expect(res.status).toBe(409);
    res = await api.post(`/api/v1/rooms/${room.id}/players`, { nickname: 'Outro' });
    expect(res.status).toBe(409);
    expect(res.body.error.message).toBe('Sala cheia');

    res = await api.del(`/api/v1/rooms/${room.id}/players/${p2.id}`);
    expect(res.body.playerCount).toBe(1);
  });

  it('troca de time e marca pronto', async () => {
    const room = await createRoom({ teamSize: 2 });
    const [p1] = await addPlayers(room.id, ['a']);
    const res = await api.patch(`/api/v1/rooms/${room.id}/players/${p1.id}`, { teamId: 't2', ready: true });
    expect(res.body.player).toMatchObject({ teamId: 't2', ready: true });
  });
});

describe('Contra Squad: ciclo completo', () => {
  it('inicia, joga rounds e finaliza sozinho quando um time atinge a maioria', async () => {
    const room = await createRoom({ teamSize: 1, totalRounds: 3 });
    let res = await api.post(`/api/v1/rooms/${room.id}/start`);
    expect(res.status).toBe(409); // sem jogadores

    const [a] = await addPlayers(room.id, ['A', 'B']);
    res = await api.post(`/api/v1/rooms/${room.id}/start`);
    expect(res.status).toBe(200);
    expect(res.body.status).toBe('in_progress');
    expect(res.body.currentRound).toMatchObject({ number: 1, status: 'playing' });

    // depois de iniciada, não entra mais ninguém nem muda o modo
    expect((await api.post(`/api/v1/rooms/${room.id}/players`, { nickname: 'C' })).status).toBe(409);
    expect((await api.put(`/api/v1/rooms/${room.id}/mode`, { mode: 'battle_royale' })).status).toBe(409);

    res = await api.post(`/api/v1/rooms/${room.id}/rounds/current/finish`, {
      winnerTeamId: 't1',
      playerStats: [{ playerId: a.id, kills: 1 }]
    });
    expect(res.body.status).toBe('in_progress');
    expect(res.body.currentRound).toBeNull();

    // não pode iniciar round 2 duas vezes
    expect((await api.post(`/api/v1/rooms/${room.id}/rounds/start`)).status).toBe(200);
    expect((await api.post(`/api/v1/rooms/${room.id}/rounds/start`)).status).toBe(409);

    res = await api.post(`/api/v1/rooms/${room.id}/rounds/current/finish`, { winnerTeamId: 't1' });
    expect(res.body.status).toBe('finished');
    expect(res.body.winnerTeamId).toBe('t1');
    expect(res.body.finalStandings[0]).toMatchObject({ teamId: 't1', roundsWon: 2 });

    const board = await request(app).get(`/api/v1/rooms/${room.id}/scoreboard`);
    expect(board.body.winsNeeded).toBe(2);
    expect(board.body.players[0]).toMatchObject({ nickname: 'A', kills: 1 });

    const events = await request(app).get(`/api/v1/rooms/${room.id}/events`);
    expect(events.body.data.map((e) => e.type)).toContain('room.finished');
  });

  it('pausa e retoma preservando o tempo restante', async () => {
    let clock = Date.parse('2026-01-01T00:00:00Z');
    ({ app, service } = createApp({ apiKey: KEY, dataFile: '', now: () => clock }));
    const room = await createRoom({ teamSize: 1, roundDurationMinutes: 2 });
    await addPlayers(room.id, ['A', 'B']);
    await api.post(`/api/v1/rooms/${room.id}/start`);

    clock += 30_000;
    let res = await api.post(`/api/v1/rooms/${room.id}/pause`);
    expect(res.body.status).toBe('paused');
    expect(res.body.currentRound.remainingSeconds).toBe(90);
    expect((await api.post(`/api/v1/rooms/${room.id}/rounds/current/finish`, { winnerTeamId: 't1' })).status).toBe(409);

    clock += 600_000; // 10 min pausado não consome tempo
    res = await api.post(`/api/v1/rooms/${room.id}/resume`);
    expect(res.body.currentRound.remainingSeconds).toBe(90);
  });
});

describe('Battle Royale: pontuação por colocação + kills', () => {
  it('soma pontos entre quedas e define campeão', async () => {
    const room = await createRoom({ mode: 'battle_royale', teamSize: 1, maxPlayers: 12, totalRounds: 2 });
    await addPlayers(room.id, ['A', 'B', 'C']);
    await api.post(`/api/v1/rooms/${room.id}/start`);

    // resultado incompleto é rejeitado
    let res = await api.post(`/api/v1/rooms/${room.id}/rounds/current/finish`, {
      results: [{ teamId: 't1', placement: 1 }]
    });
    expect(res.status).toBe(400);

    res = await api.post(`/api/v1/rooms/${room.id}/rounds/current/finish`, {
      results: [
        { teamId: 't1', placement: 1, kills: 5 }, // 12 + 5
        { teamId: 't2', placement: 2, kills: 1 }, // 9 + 1
        { teamId: 't3', placement: 3, kills: 0 } // 8
      ]
    });
    expect(res.status).toBe(200);
    await api.post(`/api/v1/rooms/${room.id}/rounds/start`);
    res = await api.post(`/api/v1/rooms/${room.id}/rounds/current/finish`, {
      results: [
        { teamId: 't2', placement: 1, kills: 8 }, // 12 + 8
        { teamId: 't1', placement: 3, kills: 0 }, // 8
        { teamId: 't3', placement: 2, kills: 0 } // 9
      ]
    });
    expect(res.body.status).toBe('finished');
    const points = Object.fromEntries(res.body.finalStandings.map((t) => [t.teamId, t.points]));
    expect(points).toEqual({ t1: 25, t2: 30, t3: 17 });
    expect(res.body.winnerTeamId).toBe('t2');
  });
});

describe('fechar e excluir', () => {
  it('fecha sala em andamento, cancela o round e bloqueia novas ações', async () => {
    const room = await createRoom({ teamSize: 1 });
    await addPlayers(room.id, ['A', 'B']);
    await api.post(`/api/v1/rooms/${room.id}/start`);

    expect((await api.del(`/api/v1/rooms/${room.id}`)).status).toBe(409);

    let res = await api.post(`/api/v1/rooms/${room.id}/close`, { reason: 'queda do servidor' });
    expect(res.body).toMatchObject({ status: 'closed', closeReason: 'queda do servidor' });
    expect(res.body.rounds[0].status).toBe('cancelled');
    expect((await api.post(`/api/v1/rooms/${room.id}/start`)).status).toBe(409);
    expect((await api.post(`/api/v1/rooms/${room.id}/close`)).status).toBe(409);

    res = await api.del(`/api/v1/rooms/${room.id}`);
    expect(res.status).toBe(204);
    expect((await api.get(`/api/v1/rooms/${room.id}`)).status).toBe(404);
  });

  it('finaliza manualmente', async () => {
    const room = await createRoom({ teamSize: 1 });
    await addPlayers(room.id, ['A', 'B']);
    await api.post(`/api/v1/rooms/${room.id}/start`);
    await api.post(`/api/v1/rooms/${room.id}/rounds/current/finish`, { winnerTeamId: 't2' });
    await api.post(`/api/v1/rooms/${room.id}/rounds/start`);
    const res = await api.post(`/api/v1/rooms/${room.id}/finish`);
    expect(res.body).toMatchObject({ status: 'finished', winnerTeamId: 't2' });
  });

  it('finalização manual empatada não aponta vencedor', async () => {
    const room = await createRoom({ teamSize: 1 });
    await addPlayers(room.id, ['A', 'B']);
    await api.post(`/api/v1/rooms/${room.id}/start`);
    await api.post(`/api/v1/rooms/${room.id}/rounds/current/finish`, { winnerTeamId: 't1' });
    await api.post(`/api/v1/rooms/${room.id}/rounds/start`);
    await api.post(`/api/v1/rooms/${room.id}/rounds/current/finish`, { winnerTeamId: 't2' });
    const res = await api.post(`/api/v1/rooms/${room.id}/finish`);
    expect(res.body).toMatchObject({ status: 'finished', winnerTeamId: null });
  });
});

describe('cronômetro', () => {
  afterEach(() => jest.useRealTimers());

  it('marca o round como time_up quando o tempo acaba', () => {
    jest.useFakeTimers();
    const svc = new RoomService({ repository: new RoomRepository() });
    const room = svc.create({ name: 'Timer', mode: 'lone_wolf', roundDurationMinutes: 1 });
    svc.addPlayer(room.id, { nickname: 'A' });
    svc.addPlayer(room.id, { nickname: 'B' });
    svc.start(room.id);

    jest.advanceTimersByTime(59_000);
    expect(svc.get(room.id).rounds[0].status).toBe('playing');
    jest.advanceTimersByTime(1_000);
    expect(svc.get(room.id).rounds[0].status).toBe('time_up');

    // com o tempo esgotado ainda dá para lançar o resultado
    svc.finishRound(room.id, { winnerTeamId: 't1' });
    expect(svc.get(room.id).rounds[0].status).toBe('finished');
    svc.shutdown();
  });
});
