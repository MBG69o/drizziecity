/**
 * Regras de cada modo de sala personalizada.
 * Ajuste mapas/limites aqui conforme as atualizações do jogo.
 */

const ROOM_STATUS = Object.freeze({
  WAITING: 'waiting', // criada, aceitando jogadores e configurações
  IN_PROGRESS: 'in_progress', // partida rolando
  PAUSED: 'paused', // partida pausada (cronômetro congelado)
  FINISHED: 'finished', // encerrada normalmente, com classificação final
  CLOSED: 'closed' // fechada/cancelada pelo organizador
});

const ROUND_STATUS = Object.freeze({
  PLAYING: 'playing',
  TIME_UP: 'time_up', // tempo acabou, aguardando resultado
  FINISHED: 'finished'
});

const MODES = Object.freeze({
  battle_royale: {
    label: 'Battle Royale',
    maps: ['bermuda', 'bermuda_remastered', 'purgatorio', 'kalahari', 'alpine', 'nexterra', 'solara'],
    teamSizes: [1, 2, 4],
    minTeams: 2,
    maxPlayers: 52,
    // Cada "round" é uma queda; vence quem somar mais pontos.
    resultType: 'placement',
    defaults: {
      teamSize: 4,
      maxPlayers: 48,
      totalRounds: 3,
      roundDurationMinutes: 20
    }
  },
  clash_squad: {
    label: 'Contra Squad (Clash Squad)',
    maps: ['bermuda', 'kalahari', 'purgatorio', 'alpine', 'nexterra'],
    teamSizes: [1, 2, 3, 4],
    minTeams: 2,
    fixedTeams: 2,
    // Cada round tem um vencedor; ganha quem fizer a maioria dos rounds.
    resultType: 'winner',
    defaults: {
      teamSize: 4,
      totalRounds: 7,
      roundDurationMinutes: 2,
      startingCoins: 500
    }
  },
  lone_wolf: {
    label: 'Lobo Solitário',
    maps: ['iron_cage'],
    teamSizes: [1, 2],
    minTeams: 2,
    fixedTeams: 2,
    resultType: 'winner',
    defaults: {
      teamSize: 1,
      totalRounds: 5,
      roundDurationMinutes: 2
    }
  }
});

// Pontuação padrão estilo campeonato (posição -> pontos). Pode ser sobrescrita por sala.
const DEFAULT_PLACEMENT_POINTS = [12, 9, 8, 7, 6, 5, 4, 3, 2, 1, 0, 0];
const DEFAULT_KILL_POINTS = 1;

const DEFAULT_RULES = Object.freeze({
  characterSkills: true,
  gunAttributes: false,
  loadout: false,
  limitedAmmo: false,
  headshotOnly: false,
  autoRevive: false,
  airdrops: true,
  vehicles: true,
  highTierLoot: false
});

module.exports = {
  ROOM_STATUS,
  ROUND_STATUS,
  MODES,
  MODE_KEYS: Object.keys(MODES),
  DEFAULT_PLACEMENT_POINTS,
  DEFAULT_KILL_POINTS,
  DEFAULT_RULES
};
