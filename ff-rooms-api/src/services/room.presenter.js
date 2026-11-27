const { ROUND_STATUS } = require('../domain/constants');

/** Converte a sala armazenada para a resposta da API. */
function presentRoom(room, { privileged, now = Date.now() } = {}) {
  const settings = structuredClone(room.settings);
  if (!privileged) {
    settings.gameRoom = { roomId: settings.gameRoom.roomId, hasPassword: Boolean(settings.gameRoom.password) };
  }

  const last = room.rounds[room.rounds.length - 1];
  const current = last && [ROUND_STATUS.PLAYING, ROUND_STATUS.TIME_UP].includes(last.status) ? last : null;
  let currentRound = null;
  if (current) {
    const remainingMs = current.remainingMs ?? Math.max(0, Date.parse(current.endsAt) - now);
    currentRound = {
      number: current.number,
      status: current.status,
      startedAt: current.startedAt,
      endsAt: current.remainingMs != null ? null : current.endsAt,
      remainingSeconds: current.status === ROUND_STATUS.TIME_UP ? 0 : Math.ceil(remainingMs / 1000)
    };
  }

  return {
    id: room.id,
    name: room.name,
    description: room.description,
    mode: room.mode,
    status: room.status,
    settings,
    playerCount: room.players.length,
    teams: room.teams.map((t) => ({
      ...t,
      players: room.players.filter((p) => p.teamId === t.id).map(({ teamId, ...p }) => p)
    })),
    roundsPlayed: room.rounds.filter((r) => r.status === ROUND_STATUS.FINISHED).length,
    currentRound,
    rounds: room.rounds,
    winnerTeamId: room.winnerTeamId,
    finalStandings: room.finalStandings,
    closeReason: room.closeReason,
    createdAt: room.createdAt,
    updatedAt: room.updatedAt,
    startedAt: room.startedAt,
    finishedAt: room.finishedAt,
    closedAt: room.closedAt
  };
}

function presentSummary(room) {
  return {
    id: room.id,
    name: room.name,
    mode: room.mode,
    map: room.settings.map,
    status: room.status,
    playerCount: room.players.length,
    maxPlayers: room.settings.maxPlayers,
    teamSize: room.settings.teamSize,
    totalRounds: room.settings.totalRounds,
    roundsPlayed: room.rounds.filter((r) => r.status === ROUND_STATUS.FINISHED).length,
    scheduledAt: room.settings.scheduledAt,
    createdAt: room.createdAt
  };
}

module.exports = { presentRoom, presentSummary };
