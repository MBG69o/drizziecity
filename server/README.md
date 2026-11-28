# Kenka no Machi — Servidor open.mp (v2.0)

Gamemode de gangues de rua (Tokyo Revengers / Wind Breaker / Crows Zero), só com armas brancas.
Banco SQLite nativo (`kenka.db`), sem plugins.

> O arquivo `gamemodes/kenka.pwn` está em **Windows-1252 (ANSI)** para os acentos aparecerem
> no jogo. Ao editar, mantenha essa codificação (no VS Code: "Reopen with Encoding → Western (Windows 1252)").

## Instalação

1. Coloque esta pasta junto do `omp-server` **e da pasta `components/`** do open.mp
   (o zip original não trazia `components/` — sem ela o servidor não carrega o Pawn).
2. `gamemodes/kenka.amx` já está compilado. Para recompilar:
   ```bash
   ./qawno/pawncc gamemodes/kenka.pwn -iqawno/include -ogamemodes/kenka.amx -d3 "-;+" "-(+"
   ```
3. O banco é migrado sozinho na inicialização (contas antigas continuam funcionando).
4. Para criar o primeiro admin, digite no **console do servidor**:
   ```
   kenkaadmin NomeDaConta 3
   ```
   (o `config.json` vem com RCON desativado, então o `/setadmin` in-game não funcionaria sem isso.)
   Troque também a senha `rcon.password` se for ativar o RCON.

## Correções e melhorias

- Banimentos por conta **e IP**, com tempo de expiração, verificados ao conectar.
- `/setadmin` agora valida o nível (0–3); `/darcoins` registra log.
- Desafio de Taiman expira em 60 s; `/recusartaiman`; não dá para duelar no meio de corrida/treino.
- Anti-flood de chat e de comandos; mute bloqueia chat e PM.
- Tempo online total salvo no banco; `/stats [id]` mostra K/D, tempo, atributos e recompensa.
- Score do jogador (TAB) = reputação.
- Placas 3D + pickups nos QGs e no Dojo; ícones dos QGs no mapa (o da sua gangue em destaque).
- HUD no canto da tela com o território atual, o dono e se está em guerra.
- Índice no banco para as contagens de divisão (consultas de hierarquia mais rápidas).
- Corrigido aviso de compilação em `ShowLoginDialog`; `#pragma dynamic` aumentado por segurança.

## Novos sistemas

| Sistema | Comandos | Resumo |
|---|---|---|
| **Dojo** (Ganton Gym) | `/dojo`, `/estilo` | Treino de Força (+1% de dano por ponto) e Resistência (−1% de dano recebido), máx. 25 cada. 15 s de treino, 2 coins, 5 min de descanso. Compra de estilos de luta (Boxe, Joelhada, Agarrar e chutar, Cotovelada, Kung Fu) com requisito de reputação. |
| **Cofre da gangue** | `/cofre`, `/depositar`, `/sacar` | Cada território rende 4 coins a cada 30 min para o cofre. Vagas da `/loja` são pagas pelo cofre (ou do bolso se faltar). Saque só Líder/Vice-Líder. |
| **Recompensas** | `/recompensa [id] [coins]`, `/recompensas` | Preço pela cabeça (5–500 coins), salvo no banco. Quem derrubar o alvo (de outra gangue) leva tudo. |
| **Tréguas** | `/tregua`, `/aceitartregua`, `/quebrartregua`, `/treguas` | Pacto de 2 h entre gangues: sem invasões entre elas, sem alertas de encontro, e atacar aliado tira reputação. Quebrar a trégua custa 20 de reputação da gangue. |
| **Corrida Bosozoku** | `/corrida` (admin), `/entrarcorrida`, `/saircorrida` | 45 s de inscrição, largada em mundo virtual próprio, 8 checkpoints pelos QGs de LS, prêmios 20/12/6 coins + reputação. |
| **Rankings** | `/top [rep\|abates\|tempo\|forca]`, `/topgangues` | Top 10 de jogadores e ranking de gangues. |
| **Diário** | `/diario` | 10 coins a cada 24 h, +1 por território da sua gangue. |
| **Social** | `/pm`, `/reportar`, `/admins`, `/mudarsenha` | Mensagem privada, report para os admins (fica no log), troca de senha. |

## Administração (`/aajuda`)

- **Nível 1 (moderador):** `/a`, `/kick`, `/mutar`, `/desmutar`, `/congelar`, `/descongelar`, `/ir`, `/trazer`, `/spec`, `/specoff`
- **Nível 2 (admin):** `/ban [id] [horas, 0=perm] [motivo]`, `/banoff [nome] [horas] [motivo]`, `/desbanir`, `/vida`, `/anunciar`, `/corrida`, `/cancelarcorrida`, `/encerrarguerra`, `/setlider`
- **Nível 3 (dono):** `/darcoins`, `/setcofre`, `/setterritorio`, `/logs`
- **RCON / console:** `/setadmin`, `kenkaadmin`

Admins não podem punir nem mover admins de nível igual ou maior. Kick, ban, mute, cofre,
recompensas, tréguas e reports ficam na tabela `logs`.

## Banco de dados (novas estruturas)

- `players`: `playtime`, `forca`, `resist`, `style`, `styles`, `bounty`, `lastdaily`, `muted`, `lastlogin`
- `gangs`: `bank`
- Novas tabelas: `bans`, `logs`, `truces`

Todas as constantes de equilíbrio (preços, tempos, prêmios) ficam no topo do `kenka.pwn`, na seção **CONFIGURAÇÃO**.
