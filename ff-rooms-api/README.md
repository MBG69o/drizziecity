# FF Rooms API — Salas personalizadas de Free Fire

API REST para organizar salas personalizadas (treinos, X1, campeonatos): criar a sala, definir modo/mapa/tempo/rounds/regras, inscrever jogadores em times, iniciar, pausar, lançar resultados de cada round, ver o placar e fechar.

> A API **não** cria a sala dentro do jogo (a Garena não oferece API pública para isso). O organizador cria a sala no Free Fire e cadastra aqui o **ID e a senha** em `gameRoom`. A API cuida de inscrições, regras, cronômetro, resultados e classificação.

## Como rodar

```bash
cd ff-rooms-api
cp .env.example .env    # defina API_KEY
npm install
npm start               # http://localhost:4000
npm test
```

Docker: `docker build -t ff-rooms-api . && docker run -p 4000:4000 -e API_KEY=minha-chave ff-rooms-api`

| Variável | Descrição |
|---|---|
| `PORT` | Porta HTTP (padrão 4000) |
| `API_KEY` | Chave do organizador, enviada no header `X-API-Key`. Sem ela, a API fica aberta (só para dev). |
| `DATA_FILE` | Arquivo JSON onde as salas são salvas. Vazio = só memória. |

**Autenticação:** todas as rotas de escrita exigem `X-API-Key`. As rotas `GET` são públicas, mas a senha da sala no jogo (`gameRoom.password`) só aparece para quem envia a chave; os demais veem apenas `hasPassword: true`.

## Modos

| Modo (`mode`) | Mapas | `teamSize` | Times | Como vence |
|---|---|---|---|---|
| `battle_royale` | bermuda, bermuda_remastered, purgatorio, kalahari, alpine, nexterra, solara | 1, 2, 4 | `maxPlayers / teamSize` (até 52 jogadores) | Soma de pontos: colocação + kills em todas as quedas |
| `clash_squad` | bermuda, kalahari, purgatorio, alpine, nexterra | 1–4 | 2 | Maioria dos rounds (ex.: 7 rounds → 4 vitórias) |
| `lone_wolf` | iron_cage | 1, 2 | 2 | Maioria dos rounds |

Mapas, limites e padrões ficam em `src/domain/constants.js`; edite ali quando o jogo mudar. `GET /api/v1/meta` devolve esse catálogo para montar formulários.

## Ciclo de vida

```
waiting ──start──▶ in_progress ◀──resume── paused
   │                 │   ▲   └────pause────▶  │
   │                 │   └ rounds/start        │
   │                 ├─ rounds/current/finish ─┤ (último round / maioria atingida → finished)
   │                 └──────finish────────────▶ finished
   └────────────────────close (qualquer estado não final)──▶ closed
```

- **waiting**: tudo pode ser configurado; jogadores entram, saem e trocam de time.
- **in_progress / paused**: entradas fechadas. Só dá para alterar `name`, `description`, `gameRoom`, `totalRounds` (desde que não fique menor que os rounds já jogados) e `roundDurationMinutes` (vale a partir do próximo round).
- Cada round tem cronômetro. Quando o tempo acaba, o round vira `time_up`, mas o resultado ainda pode ser lançado. A pausa congela o tempo restante.
- `close` cancela o round em andamento. `finish` encerra e gera `finalStandings`/`winnerTeamId` (que fica `null` em caso de empate).

## Endpoints (`/api/v1`)

| Método | Rota | O que faz |
|---|---|---|
| GET | `/meta` | Modos, mapas, regras e pontuação padrão |
| GET | `/rooms?status=waiting,in_progress&mode=clash_squad` | Lista salas |
| POST | `/rooms` | Cria sala |
| GET | `/rooms/:id` | Detalhes (times, jogadores, round atual com `remainingSeconds`) |
| PATCH | `/rooms/:id` | Altera qualquer configuração |
| DELETE | `/rooms/:id` | Exclui (não pode estar em andamento) |
| PUT | `/rooms/:id/mode` | `{ mode, map?, teamSize? }` |
| PUT | `/rooms/:id/time` | `{ roundDurationMinutes?, scheduledAt? }` |
| PUT | `/rooms/:id/rounds` | `{ totalRounds }` |
| POST | `/rooms/:id/start` | Inicia a partida e o round 1 |
| POST | `/rooms/:id/pause` · `/resume` | Pausa / retoma |
| POST | `/rooms/:id/rounds/start` | Inicia o próximo round |
| POST | `/rooms/:id/rounds/current/finish` | Lança o resultado do round atual |
| POST | `/rooms/:id/finish` | Finaliza com classificação |
| POST | `/rooms/:id/close` | `{ reason? }` fecha/cancela |
| POST | `/rooms/:id/players` | `{ nickname, ffId?, teamId? }` inscreve (sem `teamId` = primeiro time com vaga) |
| PATCH | `/rooms/:id/players/:playerId` | `{ teamId?, ready? }` |
| DELETE | `/rooms/:id/players/:playerId` | Remove o jogador |
| PATCH | `/rooms/:id/teams/:teamId` | `{ name }` renomeia o time |
| POST | `/rooms/:id/teams/shuffle` | Sorteia os times |
| GET | `/rooms/:id/scoreboard` | Placar por time e kills por jogador |
| GET | `/rooms/:id/events` | Histórico (entradas, rounds, pausas…) |

Erros seguem o formato `{ "error": { "code", "message", "details?" } }`: `400` para dados inválidos, `401` sem chave, `404` quando não encontra e `409` quando a ação não é permitida no estado atual.

## Exemplos

Criar uma sala de Battle Royale em duplas:

```bash
curl -X POST localhost:4000/api/v1/rooms -H 'X-API-Key: minha-chave' -H 'Content-Type: application/json' -d '{
  "name": "Copa Drizzie #1",
  "mode": "battle_royale",
  "map": "purgatorio",
  "teamSize": 2,
  "maxPlayers": 48,
  "totalRounds": 4,
  "roundDurationMinutes": 18,
  "scheduledAt": "2026-12-05T20:00:00-03:00",
  "rules": { "characterSkills": false, "limitedAmmo": true },
  "scoring": { "placementPoints": [12, 9, 8, 7, 6, 5, 4, 3, 2, 1], "killPoints": 1 },
  "gameRoom": { "roomId": "1234567", "password": "drz2026" }
}'
```

Configurações (`PATCH /rooms/:id` ou na criação):

| Campo | Padrão | Observação |
|---|---|---|
| `map`, `teamSize`, `maxPlayers` | dependem do modo | Em CS/Lobo, `maxPlayers` = 2 × `teamSize` |
| `minPlayers` | 2 | Mínimo de jogadores para iniciar |
| `totalRounds` | BR 3 · CS 7 · Lobo 5 | 1–30 |
| `roundDurationMinutes` | BR 20 · CS/Lobo 2 | 0,5–60 |
| `startingCoins` | 500 | Só no Contra Squad |
| `rules` | ver `/meta` | `characterSkills`, `gunAttributes`, `loadout`, `limitedAmmo`, `headshotOnly`, `autoRevive`, `airdrops`, `vehicles`, `highTierLoot` |
| `scoring` | `[12,9,8,7,6,5,4,3,2,1,0,0]`, 1 por kill | Usado no Battle Royale |

Lançar o resultado de uma queda de **Battle Royale** (todos os times com jogadores precisam de colocação):

```json
{ "results": [ { "teamId": "t3", "placement": 1, "kills": 7 },
               { "teamId": "t1", "placement": 2, "kills": 3 } ],
  "playerStats": [ { "playerId": "…", "kills": 4 } ] }
```

Lançar o resultado de um round de **Contra Squad / Lobo Solitário**:

```json
{ "winnerTeamId": "t1", "playerStats": [ { "playerId": "…", "kills": 2 } ] }
```

Se `kills` do time for omitido, ele é calculado somando o `playerStats` dos jogadores daquele time.

## Estrutura

```
src/
├── app.js                       # monta o Express (createApp)
├── server.js                    # sobe o servidor
├── domain/constants.js          # modos, mapas, regras e pontuação padrão
├── services/room.service.js     # regras de negócio, cronômetro e placar
├── services/room.presenter.js   # formato de resposta (oculta a senha)
├── repositories/room.repository.js  # memória + arquivo JSON
├── validators/room.schemas.js   # validação (zod)
├── routes/rooms.routes.js
└── middlewares/                 # auth, validação, erros
```

O `RoomService` emite `event` para cada ação (`service.on('event', e => …)`), o que facilita ligar WebSocket ou webhooks depois. Para usar MySQL, basta implementar outro repositório com os mesmos métodos (`findAll`, `findById`, `save`, `remove`).
