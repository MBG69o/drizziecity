const express = require('express');
const { validate } = require('../middlewares/validate');
const { requireOrganizer } = require('../middlewares/auth');
const { presentRoom, presentSummary } = require('../services/room.presenter');
const s = require('../validators/room.schemas');

function roomsRouter(service) {
  const router = express.Router();
  const view = (req, room) => presentRoom(room, { privileged: req.isOrganizer, now: service.now() });
  const org = requireOrganizer;

  // ---- salas
  router.get('/', validate(s.listQuerySchema, 'query'), (req, res) => {
    const rooms = service.list(req.validQuery);
    res.json({ total: rooms.length, data: rooms.map(presentSummary) });
  });

  router.post('/', org, validate(s.createRoomSchema), (req, res) => {
    res.status(201).json(view(req, service.create(req.body)));
  });

  router.get('/:id', (req, res) => res.json(view(req, service.get(req.params.id))));

  router.patch('/:id', org, validate(s.updateRoomSchema), (req, res) => {
    res.json(view(req, service.update(req.params.id, req.body)));
  });

  router.delete('/:id', org, (req, res) => {
    service.remove(req.params.id);
    res.status(204).end();
  });

  // ---- atalhos de configuração
  router.put('/:id/mode', org, validate(s.modeSchema), (req, res) => {
    res.json(view(req, service.setMode(req.params.id, req.body)));
  });
  router.put('/:id/time', org, validate(s.timeSchema), (req, res) => {
    res.json(view(req, service.setTime(req.params.id, req.body)));
  });
  router.put('/:id/rounds', org, validate(s.roundsSchema), (req, res) => {
    res.json(view(req, service.setRounds(req.params.id, req.body)));
  });

  // ---- ciclo de vida
  const action = (name, fn) => router.post(`/:id/${name}`, org, (req, res) => res.json(view(req, fn(req))));
  action('start', (req) => service.start(req.params.id));
  action('pause', (req) => service.pause(req.params.id));
  action('resume', (req) => service.resume(req.params.id));
  action('finish', (req) => service.finish(req.params.id));
  router.post('/:id/close', org, validate(s.closeRoomSchema), (req, res) => {
    res.json(view(req, service.close(req.params.id, req.body)));
  });

  // ---- rounds
  router.post('/:id/rounds/start', org, (req, res) => res.json(view(req, service.startRound(req.params.id))));
  router.post('/:id/rounds/current/finish', org, validate(s.finishRoundSchema), (req, res) => {
    res.json(view(req, service.finishRound(req.params.id, req.body)));
  });

  // ---- jogadores e times
  router.post('/:id/players', org, validate(s.joinPlayerSchema), (req, res) => {
    const { room, player } = service.addPlayer(req.params.id, req.body);
    res.status(201).json({ player, room: view(req, room) });
  });
  router.patch('/:id/players/:playerId', org, validate(s.updatePlayerSchema), (req, res) => {
    const { room, player } = service.updatePlayer(req.params.id, req.params.playerId, req.body);
    res.json({ player, room: view(req, room) });
  });
  router.delete('/:id/players/:playerId', org, (req, res) => {
    res.json(view(req, service.removePlayer(req.params.id, req.params.playerId)));
  });
  router.patch('/:id/teams/:teamId', org, validate(s.updateTeamSchema), (req, res) => {
    res.json(view(req, service.renameTeam(req.params.id, req.params.teamId, req.body)));
  });
  router.post('/:id/teams/shuffle', org, (req, res) => res.json(view(req, service.shuffleTeams(req.params.id))));

  // ---- leitura
  router.get('/:id/scoreboard', (req, res) => res.json(service.scoreboard(service.get(req.params.id))));
  router.get('/:id/events', (req, res) => {
    const room = service.get(req.params.id);
    res.json({ total: room.events.length, data: room.events });
  });

  return router;
}

module.exports = { roomsRouter };
