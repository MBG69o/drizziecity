const { z } = require('zod');
const { MODE_KEYS, DEFAULT_RULES } = require('../domain/constants');

const ruleKeys = Object.keys(DEFAULT_RULES);
const rulesSchema = z
  .object(Object.fromEntries(ruleKeys.map((k) => [k, z.boolean()])))
  .partial()
  .strict();

const scoringSchema = z
  .object({
    placementPoints: z.array(z.number().int().min(0).max(1000)).min(1).max(52),
    killPoints: z.number().min(0).max(100)
  })
  .partial()
  .strict();

const gameRoomSchema = z
  .object({
    roomId: z.string().trim().max(32).nullable(),
    password: z.string().trim().max(32).nullable()
  })
  .partial()
  .strict();

const settingsFields = {
  map: z.string().trim().toLowerCase(),
  teamSize: z.number().int().min(1).max(4),
  maxPlayers: z.number().int().min(2).max(52),
  minPlayers: z.number().int().min(2).max(52),
  totalRounds: z.number().int().min(1).max(30),
  roundDurationMinutes: z.number().min(0.5).max(60),
  startingCoins: z.number().int().min(0).max(10000),
  scheduledAt: z.string().datetime({ offset: true }).nullable(),
  rules: rulesSchema,
  scoring: scoringSchema,
  gameRoom: gameRoomSchema
};

const createRoomSchema = z
  .object({
    name: z.string().trim().min(3).max(60),
    description: z.string().trim().max(500).optional(),
    mode: z.enum(MODE_KEYS),
    ...Object.fromEntries(Object.entries(settingsFields).map(([k, v]) => [k, v.optional()]))
  })
  .strict();

const updateRoomSchema = createRoomSchema
  .partial()
  .strict()
  .refine((v) => Object.keys(v).length > 0, { message: 'Informe ao menos um campo' });

const modeSchema = z
  .object({ mode: z.enum(MODE_KEYS), map: settingsFields.map.optional(), teamSize: settingsFields.teamSize.optional() })
  .strict();

const timeSchema = z
  .object({
    roundDurationMinutes: settingsFields.roundDurationMinutes.optional(),
    scheduledAt: settingsFields.scheduledAt.optional()
  })
  .strict()
  .refine((v) => Object.keys(v).length > 0, { message: 'Informe roundDurationMinutes e/ou scheduledAt' });

const roundsSchema = z.object({ totalRounds: settingsFields.totalRounds }).strict();

const joinPlayerSchema = z
  .object({
    nickname: z.string().trim().min(1).max(24),
    ffId: z.string().trim().regex(/^\d{5,15}$/, 'ffId deve ter de 5 a 15 dígitos').optional(),
    teamId: z.string().optional()
  })
  .strict();

const updatePlayerSchema = z
  .object({ teamId: z.string().optional(), ready: z.boolean().optional() })
  .strict()
  .refine((v) => Object.keys(v).length > 0, { message: 'Informe teamId e/ou ready' });

const updateTeamSchema = z.object({ name: z.string().trim().min(1).max(30) }).strict();

const playerStatsSchema = z.array(
  z.object({ playerId: z.string(), kills: z.number().int().min(0).max(100) }).strict()
);

const finishRoundSchema = z
  .object({
    winnerTeamId: z.string().optional(),
    results: z
      .array(
        z
          .object({
            teamId: z.string(),
            placement: z.number().int().min(1).max(52),
            kills: z.number().int().min(0).max(200).optional()
          })
          .strict()
      )
      .optional(),
    playerStats: playerStatsSchema.optional()
  })
  .strict();

const closeRoomSchema = z.object({ reason: z.string().trim().max(200).optional() }).strict();

const listQuerySchema = z
  .object({
    status: z.string().optional(),
    mode: z.enum(MODE_KEYS).optional()
  })
  .passthrough();

module.exports = {
  createRoomSchema,
  updateRoomSchema,
  modeSchema,
  timeSchema,
  roundsSchema,
  joinPlayerSchema,
  updatePlayerSchema,
  updateTeamSchema,
  finishRoundSchema,
  closeRoomSchema,
  listQuerySchema
};
