/*
 * ============================================================================
 *   KENKA NO MACHI  -  Servidor de Gangues de Rua (open.mp)
 *   Inspirado em Tokyo Revengers, Wind Breaker e Crows Zero
 *
 *   - Só armas brancas (facas, bastões, katanas...). Armas de fogo = proibidas
 *   - Hierarquia japonesa: Socho, Fuku-Socho, Taicho, Fuku-Taicho, Taiin
 *   - 6 divisões por gangue, 10 vagas base por divisão (compráveis na /loja)
 *   - Invasões de território a qualquer momento
 *   - Encontros casuais: membro sozinho cruzando com rivais
 *   - Taiman (duelo 1x1), Shukai (reunião), motos bosozoku
 *
 *   v2.0:
 *   - Dojo: treino de Força/Resistência e estilos de luta (/dojo, /estilo)
 *   - Cofre da gangue + renda passiva de territórios (/cofre, /depositar, /sacar)
 *   - Recompensas pela cabeça de rivais (/recompensa, /recompensas)
 *   - Tréguas entre gangues (/tregua, /aceitartregua, /quebrartregua)
 *   - Corrida Bosozoku (evento com checkpoints e prêmios)
 *   - Rankings (/top, /topgangues), recompensa diária (/diario), tempo online
 *   - Administração completa: kick/ban (banco), mute, freeze, ir/trazer,
 *     chat admin, reports, anúncios, spectate e logs no banco
 *   - HUD de território, ícones no mapa e placas 3D nos QGs e no Dojo
 *
 *   Banco de dados: SQLite nativo (kenka.db) - não precisa de plugins.
 *   Arquivo salvo em Windows-1252 (ANSI) para os acentos aparecerem no jogo.
 * ============================================================================
 */

#include <open.mp>

#pragma dynamic 32768

// ----------------------------------------------------------------------------
//  CONFIGURAÇÃO
// ----------------------------------------------------------------------------
#define MAX_GANGS               8
#define MAX_DIVS                6
#define BASE_DIV_SLOTS          10      // vagas base por divisão (fora líder/vice)
#define NO_GANG                 -1

#define RANK_MEMBRO             0       // Taiin
#define RANK_VICECAP            1       // Fuku-Taicho
#define RANK_CAPITAO            2       // Taicho
#define RANK_VICELIDER          3       // Fuku-Socho
#define RANK_LIDER              4       // Socho

#define MAX_TERR                12
#define WAR_DURATION            300     // segundos de guerra por invasão
#define WAR_COOLDOWN            1800    // segundos até o território poder ser invadido de novo
#define MIN_INVADERS            3       // membros dentro da zona para declarar invasão
#define MIN_DEFENDERS_ON        1       // membros da gangue dona online para permitir invasão
#define WAR_KILL_POINTS         2       // pontos por abate na guerra (presença = 1 a cada 10s)

#define ENCOUNTER_RADIUS        40.0
#define ENCOUNTER_COOLDOWN      90
#define WATCH_COOLDOWN          20

#define PRICE_SLOTS5            40
#define PRICE_SLOTS10           70
#define PRICE_KATANA            30
#define ONLINE_COIN_INTERVAL    1800    // a cada 30 min online
#define ONLINE_COIN_AMOUNT      5

#define HQ_RADIUS               25.0
#define TAIMAN_TIMEOUT          180000
#define TAIMAN_REQ_EXPIRE       60      // segundos para aceitar um desafio

// Dojo / treino
#define DOJO_X                  2229.9
#define DOJO_Y                  -1721.4
#define DOJO_Z                  13.56
#define DOJO_RADIUS             12.0
#define MAX_STAT                25      // Força/Resistência máximas (1 ponto = 1% de dano)
#define TRAIN_TIME              15      // segundos de treino
#define TRAIN_COOLDOWN          300     // segundos entre treinos
#define TRAIN_COST              2       // coins por sessão de treino

// Economia de gangue
#define TERR_INCOME_INTERVAL    1800    // renda de território a cada 30 min
#define TERR_INCOME_AMOUNT      4       // coins por território para o cofre
#define DAILY_REWARD            10      // coins da recompensa diária
#define MIN_BOUNTY              5
#define MAX_BOUNTY              500

// Trégua
#define TRUCE_DURATION          7200    // 2 horas
#define TRUCE_BREAK_PENALTY     20      // reputação perdida por trair uma trégua

// Corrida bosozoku
#define RACE_VW                 777
#define RACE_JOIN_TIME          45      // segundos de inscrição
#define RACE_MAX_TIME           600     // tempo máximo de corrida
#define RACE_MIN_PLAYERS        2

// Chat
#define CHAT_FLOOD_MS           1200
#define CMD_FLOOD_MS            500

// Cores
#define COR_INFO    0x7EC8E3FF
#define COR_ERRO    0xFF5555FF
#define COR_OK      0x7CFC00FF
#define COR_AVISO   0xFFB000FF
#define COR_TAIMAN  0xFF4FD8FF
#define COR_ADMIN   0xFF8C00FF
#define COR_CINZA   0xAAAAAAFF
#define COR_BRANCO  0xFFFFFFFF
#define COR_PM      0xFFFF66FF
#define COR_REPORT  0xFF6347FF
#define COR_CORRIDA 0x00E5FFFF

// Dialogs
enum
{
    DLG_LOGIN = 1000,
    DLG_REGISTER,
    DLG_PROMOVER,
    DLG_LOJA,
    DLG_LOJA_DIV,
    DLG_ARSENAL,
    DLG_INFO,
    DLG_DOJO,
    DLG_DOJO_ESTILO,
    DLG_ESTILO,
    DLG_SENHA_ATUAL,
    DLG_SENHA_NOVA
}

#if !defined isnull
    #define isnull(%1) ((!(%1[0])) || (((%1[0]) == '\1') && (!(%1[1]))))
#endif

// ----------------------------------------------------------------------------
//  GANGUES (nomes dos animes)
// ----------------------------------------------------------------------------
enum E_GANG_INFO
{
    gName[32],
    gTag[10],
    gAnime[24],
    gColor,
    gSkin,
    gBikeColor,
    Float:gHQX,
    Float:gHQY,
    Float:gHQZ,
    Float:gHQA,
    gMotto[72]
}

new const GangInfo[MAX_GANGS][E_GANG_INFO] =
{
    {"Tokyo Manji-kai", "TOMAN",    "Tokyo Revengers", 0xFFD700FF, 121, 0,   2495.0, -1687.0, 13.5, 0.0,   "Ninguém fica para trás. A Toman é uma família."},
    {"Valhalla",        "VALHALLA", "Tokyo Revengers", 0xE8E8E8FF, 248, 1,   2421.6, -1219.2, 25.5, 180.0, "No salão dos guerreiros só entra quem luta."},
    {"Black Dragon",    "KOKURYU",  "Tokyo Revengers", 0xB03060FF, 122, 3,   2105.0, -1806.0, 13.5, 90.0,  "O Dragão Negro nunca se curva."},
    {"Tenjiku",         "TENJIKU",  "Tokyo Revengers", 0xFF3B30FF, 117, 121, 2397.8, -1899.0, 13.5, 0.0,   "Os Quatro Reis Celestiais governam a rua."},
    {"Bonten",          "BONTEN",   "Tokyo Revengers", 0x9B59B6FF, 120, 0,   461.0,  -1500.0, 31.0, 90.0,  "Ordem acima de tudo. Agimos nas sombras."},
    {"Bofurin",         "BOFURIN",  "Wind Breaker",    0x2ECC71FF, 123, 86,  1479.0, -1640.0, 14.2, 180.0, "Protegemos a cidade. O vento quebra quem a ameaça."},
    {"Shishitoren",     "SHISHI",   "Wind Breaker",    0xFF8C1AFF, 118, 6,   2233.0, -1159.0, 25.9, 90.0,  "Só os fortes têm valor. Os fracos caem."},
    {"Suzuran",         "SUZURAN",  "Crows Zero",      0x6C8EBFFF, 254, 2,   2790.0, -1900.0, 14.0, 0.0,   "Escola dos Corvos: quem domina, reina."}
};

// ----------------------------------------------------------------------------
//  TERRITÓRIOS (Los Santos)
// ----------------------------------------------------------------------------
enum E_TERR_INFO
{
    tName[32],
    Float:tMinX,
    Float:tMinY,
    Float:tMaxX,
    Float:tMaxY,
    tDefOwner
}

new const TerrInfo[MAX_TERR][E_TERR_INFO] =
{
    {"Ganton",            2222.0, -1852.0, 2632.0, -1630.0, 0},
    {"East Los Santos",   2281.0, -1372.0, 2632.0, -1135.0, 1},
    {"Idlewood",          1812.0, -1852.0, 2124.0, -1602.0, 2},
    {"Willowfield",       2200.0, -2100.0, 2540.0, -1870.0, 3},
    {"Rodeo",              334.0, -1650.0,  700.0, -1400.0, 4},
    {"Commerce",          1370.0, -1800.0, 1700.0, -1580.0, 5},
    {"Jefferson",         1996.0, -1449.0, 2266.0, -1126.0, 6},
    {"Playa del Seville", 2703.0, -2126.0, 2959.0, -1852.0, 7},
    {"Glen Park",         1812.0, -1350.0, 1990.0, -1100.0, NO_GANG},
    {"Verona Beach",       700.0, -2100.0,  930.0, -1800.0, NO_GANG},
    {"Downtown",          1370.0, -1380.0, 1720.0, -1150.0, NO_GANG},
    {"El Corona",         1692.0, -2179.0, 1987.0, -1932.0, NO_GANG}
};

new tOwner[MAX_TERR], tZone[MAX_TERR];
new bool:wActive[MAX_TERR], wAtt[MAX_TERR], wDef[MAX_TERR], wScoreA[MAX_TERR], wScoreD[MAX_TERR], wTime[MAX_TERR], wLast[MAX_TERR];

new gRep[MAX_GANGS];
new gBank[MAX_GANGS];                  // cofre da gangue (coins)
new gTruce[MAX_GANGS][MAX_GANGS];      // timestamp de expiração da trégua (0 = sem trégua)
new gTruceReq[MAX_GANGS];              // proposta de trégua pendente (gangue que propôs)
new Text3D:gHQLabel[MAX_GANGS];
new gExtra[MAX_GANGS][MAX_DIVS + 1];   // vagas extras compradas por divisão (índice 1..6)

// ----------------------------------------------------------------------------
//  ARSENAL (somente armas brancas)
// ----------------------------------------------------------------------------
enum E_MELEE
{
    mWeapon,
    mName[24],
    mMinRank
}

new const MeleeList[][E_MELEE] =
{
    {1,  "Soco-inglês",       RANK_MEMBRO},
    {5,  "Taco de beisebol",  RANK_MEMBRO},
    {6,  "Pá",                RANK_MEMBRO},
    {7,  "Taco de sinuca",    RANK_MEMBRO},
    {2,  "Taco de golfe",     RANK_MEMBRO},
    {15, "Bengala",           RANK_MEMBRO},
    {3,  "Cassetete",         RANK_VICECAP},
    {4,  "Faca",              RANK_CAPITAO},
    {8,  "Katana",            RANK_VICELIDER}
};

// ----------------------------------------------------------------------------
//  ESTILOS DE LUTA (Dojo)
// ----------------------------------------------------------------------------
enum E_STYLE
{
    sStyle,
    sName[24],
    sPrice,
    sMinRep
}

new const StyleList[][E_STYLE] =
{
    {4,  "Rua (padrão)",      0,  0},
    {5,  "Boxe",              25, 0},
    {7,  "Joelhada",          30, 20},
    {15, "Agarrar e chutar",  35, 40},
    {16, "Cotovelada",        40, 60},
    {6,  "Kung Fu",           60, 100}
};

// ----------------------------------------------------------------------------
//  CORRIDA BOSOZOKU (checkpoints pelos QGs de Los Santos)
// ----------------------------------------------------------------------------
new const Float:RaceCP[][3] =
{
    {1742.0, -1861.0, 13.5},   // Unity Station (largada)
    {2105.0, -1806.0, 13.5},   // Idlewood
    {2397.8, -1899.0, 13.5},   // Willowfield
    {2495.0, -1687.0, 13.5},   // Ganton
    {2421.6, -1219.2, 25.5},   // East Los Santos
    {2233.0, -1159.0, 25.9},   // Jefferson
    {1479.0, -1640.0, 14.2},   // Commerce
    {1742.0, -1861.0, 13.5}    // Unity Station (chegada)
};

new bool:rOpen, bool:rRunning, rTimer, rFinishPos, rRacers;

// ----------------------------------------------------------------------------
//  JOGADORES
// ----------------------------------------------------------------------------
enum E_PLAYER
{
    bool:pLogged,
    bool:pSpawned,
    bool:pAuthShown,
    pID,
    pPass[65],
    pSalt[17],
    pTries,
    pGang,
    pRank,
    pDiv,
    pCoins,
    pKills,
    pDeaths,
    pRep,
    pAdmin,
    bool:pKatana,
    pWarns,
    pOnline,
    pInvGang,
    pInvDiv,
    pInvFrom,
    pTaiman,
    pTaimanReq,
    pTaimanSeq,
    pPromoTarget,
    pLojaItem,
    pLastAlert,
    pLastTerr,
    pLastWatch,
    pBike,
    // v2.0
    pPlaytime,          // segundos online (total)
    pForca,
    pResist,
    pStyle,             // estilo de luta atual
    pStyles,            // bitmask dos estilos aprendidos (índice de StyleList)
    pBounty,            // recompensa pela cabeça deste jogador
    pLastDaily,         // timestamp da última recompensa diária
    pMuted,             // timestamp até quando está mutado
    bool:pFrozen,
    pTrainEnd,          // timestamp de fim do treino (0 = não treinando)
    pTrainType,         // 0 = força, 1 = resistência
    pLastTrain,
    pTaimanReqTime,
    pLastChat,
    pLastCmd,
    pReportCD,
    pRaceCP,            // -1 = fora da corrida
    pRaceBike,
    bool:pRaceJoined,
    pSpecTarget,
    PlayerText:pHud,
    pHudTerr
}

new P[MAX_PLAYERS][E_PLAYER];
new DB:gDB;
new gTaimanSeq;

forward Timer_Second();
forward Timer_Save();
forward DelayedKick(playerid);
forward Taiman_Begin(a, b, seq);
forward Taiman_Timeout(a, b, seq);
forward Race_Start();
forward ApplyDamageMod(playerid, Float:delta);
forward Race_Go();

main()
{
    print("\n==============================================");
    print("  KENKA NO MACHI - Gangues de Rua (open.mp)");
    print("  Tokyo Revengers / Wind Breaker / Crows Zero");
    print("==============================================\n");
}

// ============================================================================
//  UTILITÁRIOS
// ============================================================================
stock GetName(playerid)
{
    new n[MAX_PLAYER_NAME + 1];
    GetPlayerName(playerid, n, sizeof n);
    return n;
}

stock strtok(const string[], &index)
{
    new length = strlen(string);
    while ((index < length) && (string[index] <= ' ')) index++;
    new offset = index, result[64];
    while ((index < length) && (string[index] > ' ') && ((index - offset) < (sizeof(result) - 1)))
    {
        result[index - offset] = string[index];
        index++;
    }
    result[index - offset] = EOS;
    return result;
}

stock strrest(const string[], &index)
{
    new length = strlen(string);
    while ((index < length) && (string[index] <= ' ')) index++;
    new offset = index, result[128];
    while ((index < length) && ((index - offset) < (sizeof(result) - 1)))
    {
        result[index - offset] = string[index];
        index++;
    }
    result[index - offset] = EOS;
    return result;
}

stock IsNumeric(const s[])
{
    if (!s[0]) return 0;
    for (new i = 0; s[i]; i++)
    {
        if (s[i] < '0' || s[i] > '9') return 0;
    }
    return 1;
}

stock FindPlayer(const s[])
{
    if (isnull(s)) return INVALID_PLAYER_ID;
    if (IsNumeric(s))
    {
        new id = strval(s);
        if (id >= 0 && id < MAX_PLAYERS && IsPlayerConnected(id)) return id;
        return INVALID_PLAYER_ID;
    }
    for (new i = 0; i < MAX_PLAYERS; i++)
    {
        if (IsPlayerConnected(i) && strfind(GetName(i), s, true) != -1) return i;
    }
    return INVALID_PLAYER_ID;
}

stock DBExec(const query[])
{
    new DBResult:r = DB_ExecuteQuery(gDB, query);
    if (r != DBResult:0) DB_FreeResultSet(r);
}

stock DBCount(const query[])
{
    new DBResult:r = DB_ExecuteQuery(gDB, query), n = 0;
    if (r != DBResult:0)
    {
        if (DB_GetRowCount(r)) n = DB_GetFieldInt(r, 0);
        DB_FreeResultSet(r);
    }
    return n;
}

stock HashPass(const pass[], const salt[], out[], len)
{
    #if defined SHA256_Hash
        SHA256_Hash(pass, salt, out, len);
    #else
        SHA256_PassHash(pass, salt, out, len);
    #endif
}

stock ZoneColor(owner)
{
    if (owner == NO_GANG) return 0xFFFFFF33;
    return (GangInfo[owner][gColor] & 0xFFFFFF00) | 0x77;
}

stock RankPower(rank, div)
{
    switch (rank)
    {
        case RANK_LIDER:     return 100;
        case RANK_VICELIDER: return 90;
        case RANK_CAPITAO:   return 25 + div * 10;   // 6ª = 85 ... 1ª = 35
        case RANK_VICECAP:   return 20 + div * 10;   // 6ª = 80 ... 1ª = 30
    }
    return div;                                       // membros: 1..6
}

stock RankName(rank, div)
{
    new s[48];
    switch (rank)
    {
        case RANK_LIDER:     format(s, sizeof s, "Líder");
        case RANK_VICELIDER: format(s, sizeof s, "Vice-Líder");
        case RANK_CAPITAO:   format(s, sizeof s, "Capitão %d° Divisão", div);
        case RANK_VICECAP:   format(s, sizeof s, "Vice-Capitão %d° Divisão", div);
        default:             format(s, sizeof s, "Membro %d° Divisão", div);
    }
    return s;
}

stock RankRomaji(rank)
{
    new s[16];
    switch (rank)
    {
        case RANK_LIDER:     s = "Socho";
        case RANK_VICELIDER: s = "Fuku-Socho";
        case RANK_CAPITAO:   s = "Taicho";
        case RANK_VICECAP:   s = "Fuku-Taicho";
        default:             s = "Taiin";
    }
    return s;
}

stock PlayerPower(playerid) return RankPower(P[playerid][pRank], P[playerid][pDiv]);

stock DivCapacity(g, div) return BASE_DIV_SLOTS + gExtra[g][div];

stock CountDivMembers(g, div, excludeId = 0)
{
    new q[160];
    format(q, sizeof q, "SELECT COUNT(*) FROM players WHERE gang=%d AND rank=%d AND div=%d AND id<>%d", g, RANK_MEMBRO, div, excludeId);
    return DBCount(q);
}

stock bool:PositionTaken(g, rank, div, excludeId)
{
    new q[160];
    format(q, sizeof q, "SELECT COUNT(*) FROM players WHERE gang=%d AND rank=%d AND div=%d AND id<>%d", g, rank, div, excludeId);
    return DBCount(q) > 0;
}

stock bool:GetHolderName(g, rank, div, out[], len)
{
    new q[160], bool:found = false;
    format(q, sizeof q, "SELECT name FROM players WHERE gang=%d AND rank=%d AND div=%d LIMIT 1", g, rank, div);
    new DBResult:r = DB_ExecuteQuery(gDB, q);
    if (r != DBResult:0)
    {
        if (DB_GetRowCount(r)) { DB_GetFieldString(r, 0, out, len); found = true; }
        DB_FreeResultSet(r);
    }
    return found;
}

stock GangMsg(g, color, const msg[])
{
    for (new i = 0; i < MAX_PLAYERS; i++)
    {
        if (IsPlayerConnected(i) && P[i][pLogged] && P[i][pGang] == g) SendClientMessage(i, color, "%s", msg);
    }
}

stock CountGangOnline(g)
{
    new c = 0;
    for (new i = 0; i < MAX_PLAYERS; i++)
        if (IsPlayerConnected(i) && P[i][pLogged] && P[i][pGang] == g) c++;
    return c;
}

stock bool:IsPlayerInTerr(playerid, t)
{
    if (GetPlayerVirtualWorld(playerid) != 0 || GetPlayerInterior(playerid) != 0) return false;
    new Float:x, Float:y, Float:z;
    GetPlayerPos(playerid, x, y, z);
    return (x >= TerrInfo[t][tMinX] && x <= TerrInfo[t][tMaxX] && y >= TerrInfo[t][tMinY] && y <= TerrInfo[t][tMaxY]);
}

stock GetPlayerTerr(playerid)
{
    for (new t = 0; t < MAX_TERR; t++) if (IsPlayerInTerr(playerid, t)) return t;
    return -1;
}

stock CountGangInTerr(g, t)
{
    new c = 0;
    for (new i = 0; i < MAX_PLAYERS; i++)
        if (IsPlayerConnected(i) && P[i][pLogged] && P[i][pSpawned] && P[i][pGang] == g && IsPlayerInTerr(i, t)) c++;
    return c;
}

// Lado defensor: dono do território, ou (se neutro) qualquer outra gangue presente
stock bool:IsDefenderSide(t, g)
{
    if (g == NO_GANG || g == wAtt[t]) return false;
    if (wDef[t] != NO_GANG) return (g == wDef[t]);
    return true;
}

stock CountDefInTerr(t)
{
    new c = 0;
    for (new i = 0; i < MAX_PLAYERS; i++)
        if (IsPlayerConnected(i) && P[i][pLogged] && P[i][pSpawned] && IsDefenderSide(t, P[i][pGang]) && IsPlayerInTerr(i, t)) c++;
    return c;
}

stock CountGangTerritories(g)
{
    new c = 0;
    for (new t = 0; t < MAX_TERR; t++) if (tOwner[t] == g) c++;
    return c;
}

stock bool:IsNearHQ(playerid)
{
    new g = P[playerid][pGang];
    if (g == NO_GANG) return false;
    return GetPlayerDistanceFromPoint(playerid, GangInfo[g][gHQX], GangInfo[g][gHQY], GangInfo[g][gHQZ]) <= HQ_RADIUS;
}

stock bool:IsAllowedWeapon(w)
{
    if (w == 0) return true;               // punhos
    if (w >= 1 && w <= 8) return true;     // soco-inglês, golfe, cassetete, faca, taco, pá, sinuca, katana
    if (w >= 10 && w <= 15) return true;   // flores, bengala etc.
    if (w == 46) return true;              // paraquedas
    return false;                          // motosserra (9) e todas as armas de fogo/explosivos
}

stock bool:HasTruce(a, b)
{
    if (a == NO_GANG || b == NO_GANG || a == b) return false;
    return gTruce[a][b] > gettime();
}

stock bool:IsNearDojo(playerid)
{
    if (GetPlayerVirtualWorld(playerid) != 0) return false;
    return GetPlayerDistanceFromPoint(playerid, DOJO_X, DOJO_Y, DOJO_Z) <= DOJO_RADIUS;
}

stock bool:IsBusy(playerid)
{
    return (P[playerid][pTaiman] != INVALID_PLAYER_ID || P[playerid][pRaceCP] != -1 || P[playerid][pTrainEnd] != 0);
}

stock AdminMsg(color, const msg[])
{
    for (new i = 0; i < MAX_PLAYERS; i++)
        if (IsPlayerConnected(i) && P[i][pLogged] && (P[i][pAdmin] > 0 || IsPlayerAdmin(i))) SendClientMessage(i, color, "%s", msg);
}

stock AdminLevel(playerid)
{
    if (IsPlayerAdmin(playerid)) return 99;
    return P[playerid][pAdmin];
}

stock AddLog(const type[], const text[])
{
    new q[320];
    format(q, sizeof q, "INSERT INTO logs (ts, type, text) VALUES (%d, '%q', '%q')", gettime(), type, text);
    DBExec(q);
}

stock FormatTime(seconds, out[], len)
{
    format(out, len, "%dh %02dmin", seconds / 3600, (seconds % 3600) / 60);
}

// ============================================================================
//  BANCO DE DADOS
// ============================================================================
stock DB_Init()
{
    gDB = DB_Open("kenka.db");
    if (gDB == DB:0)
    {
        print("[ERRO] Não foi possível abrir kenka.db");
        return;
    }
    DBExec("CREATE TABLE IF NOT EXISTS players (\
        id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT UNIQUE COLLATE NOCASE, pass TEXT, salt TEXT, \
        gang INTEGER DEFAULT -1, rank INTEGER DEFAULT 0, div INTEGER DEFAULT 0, coins INTEGER DEFAULT 0, \
        kills INTEGER DEFAULT 0, deaths INTEGER DEFAULT 0, rep INTEGER DEFAULT 0, admin INTEGER DEFAULT 0, \
        katana INTEGER DEFAULT 0)");
    DBExec("CREATE TABLE IF NOT EXISTS gangs (id INTEGER PRIMARY KEY, rep INTEGER DEFAULT 0, \
        s1 INTEGER DEFAULT 0, s2 INTEGER DEFAULT 0, s3 INTEGER DEFAULT 0, s4 INTEGER DEFAULT 0, s5 INTEGER DEFAULT 0, s6 INTEGER DEFAULT 0)");
    DBExec("CREATE TABLE IF NOT EXISTS territories (id INTEGER PRIMARY KEY, owner INTEGER)");
    DBExec("CREATE TABLE IF NOT EXISTS bans (name TEXT PRIMARY KEY COLLATE NOCASE, ip TEXT, admin TEXT, reason TEXT, ts INTEGER, expires INTEGER DEFAULT 0)");
    DBExec("CREATE TABLE IF NOT EXISTS logs (id INTEGER PRIMARY KEY AUTOINCREMENT, ts INTEGER, type TEXT, text TEXT)");
    DBExec("CREATE TABLE IF NOT EXISTS truces (a INTEGER, b INTEGER, expires INTEGER, PRIMARY KEY (a, b))");

    // Migrações v2.0 (ignoradas se a coluna já existir)
    DBExec("ALTER TABLE players ADD COLUMN playtime INTEGER DEFAULT 0");
    DBExec("ALTER TABLE players ADD COLUMN forca INTEGER DEFAULT 0");
    DBExec("ALTER TABLE players ADD COLUMN resist INTEGER DEFAULT 0");
    DBExec("ALTER TABLE players ADD COLUMN style INTEGER DEFAULT 4");
    DBExec("ALTER TABLE players ADD COLUMN styles INTEGER DEFAULT 1");
    DBExec("ALTER TABLE players ADD COLUMN bounty INTEGER DEFAULT 0");
    DBExec("ALTER TABLE players ADD COLUMN lastdaily INTEGER DEFAULT 0");
    DBExec("ALTER TABLE players ADD COLUMN muted INTEGER DEFAULT 0");
    DBExec("ALTER TABLE players ADD COLUMN lastlogin INTEGER DEFAULT 0");
    DBExec("ALTER TABLE gangs ADD COLUMN bank INTEGER DEFAULT 0");
    DBExec("CREATE INDEX IF NOT EXISTS idx_players_gang ON players (gang, rank, div)");

    new q[128];
    for (new g = 0; g < MAX_GANGS; g++)
    {
        format(q, sizeof q, "INSERT OR IGNORE INTO gangs (id) VALUES (%d)", g);
        DBExec(q);
    }
    for (new t = 0; t < MAX_TERR; t++)
    {
        format(q, sizeof q, "INSERT OR IGNORE INTO territories (id, owner) VALUES (%d, %d)", t, TerrInfo[t][tDefOwner]);
        DBExec(q);
    }
}

stock LoadGangs()
{
    new DBResult:r = DB_ExecuteQuery(gDB, "SELECT * FROM gangs"), col[4];
    if (r == DBResult:0) return;
    new rows = DB_GetRowCount(r);
    for (new i = 0; i < rows; i++)
    {
        new g = DB_GetFieldIntByName(r, "id");
        if (g >= 0 && g < MAX_GANGS)
        {
            gRep[g] = DB_GetFieldIntByName(r, "rep");
            gBank[g] = DB_GetFieldIntByName(r, "bank");
            for (new d = 1; d <= MAX_DIVS; d++)
            {
                format(col, sizeof col, "s%d", d);
                gExtra[g][d] = DB_GetFieldIntByName(r, col);
            }
        }
        DB_SelectNextRow(r);
    }
    DB_FreeResultSet(r);
}

stock SaveGang(g)
{
    new q[220];
    format(q, sizeof q, "UPDATE gangs SET rep=%d, bank=%d, s1=%d, s2=%d, s3=%d, s4=%d, s5=%d, s6=%d WHERE id=%d",
        gRep[g], gBank[g], gExtra[g][1], gExtra[g][2], gExtra[g][3], gExtra[g][4], gExtra[g][5], gExtra[g][6], g);
    DBExec(q);
}

stock LoadTruces()
{
    new now = gettime();
    new q[96];
    format(q, sizeof q, "DELETE FROM truces WHERE expires <= %d", now);
    DBExec(q);
    new DBResult:r = DB_ExecuteQuery(gDB, "SELECT a, b, expires FROM truces");
    if (r == DBResult:0) return;
    new rows = DB_GetRowCount(r);
    for (new i = 0; i < rows; i++)
    {
        new a = DB_GetFieldInt(r, 0), b = DB_GetFieldInt(r, 1), e = DB_GetFieldInt(r, 2);
        if (a >= 0 && a < MAX_GANGS && b >= 0 && b < MAX_GANGS && a != b) { gTruce[a][b] = e; gTruce[b][a] = e; }
        DB_SelectNextRow(r);
    }
    DB_FreeResultSet(r);
}

stock SetTruce(a, b, expires)
{
    gTruce[a][b] = expires;
    gTruce[b][a] = expires;
    new q[128], lo = (a < b) ? a : b, hi = (a < b) ? b : a;
    if (expires > 0) format(q, sizeof q, "INSERT OR REPLACE INTO truces (a, b, expires) VALUES (%d, %d, %d)", lo, hi, expires);
    else format(q, sizeof q, "DELETE FROM truces WHERE a=%d AND b=%d", lo, hi);
    DBExec(q);
}

stock LoadTerritories()
{
    for (new t = 0; t < MAX_TERR; t++) tOwner[t] = TerrInfo[t][tDefOwner];
    new DBResult:r = DB_ExecuteQuery(gDB, "SELECT * FROM territories");
    if (r == DBResult:0) return;
    new rows = DB_GetRowCount(r);
    for (new i = 0; i < rows; i++)
    {
        new t = DB_GetFieldIntByName(r, "id");
        if (t >= 0 && t < MAX_TERR) tOwner[t] = DB_GetFieldIntByName(r, "owner");
        DB_SelectNextRow(r);
    }
    DB_FreeResultSet(r);
}

stock SaveTerritory(t)
{
    new q[96];
    format(q, sizeof q, "UPDATE territories SET owner=%d WHERE id=%d", tOwner[t], t);
    DBExec(q);
}

stock SavePlayer(playerid)
{
    if (!P[playerid][pLogged]) return;
    new q[512];
    format(q, sizeof q, "UPDATE players SET gang=%d, rank=%d, div=%d, coins=%d, kills=%d, deaths=%d, rep=%d, admin=%d, katana=%d, \
        playtime=%d, forca=%d, resist=%d, style=%d, styles=%d, bounty=%d, lastdaily=%d, muted=%d WHERE id=%d",
        P[playerid][pGang], P[playerid][pRank], P[playerid][pDiv], P[playerid][pCoins], P[playerid][pKills],
        P[playerid][pDeaths], P[playerid][pRep], P[playerid][pAdmin], P[playerid][pKatana] ? 1 : 0,
        P[playerid][pPlaytime], P[playerid][pForca], P[playerid][pResist], P[playerid][pStyle], P[playerid][pStyles],
        P[playerid][pBounty], P[playerid][pLastDaily], P[playerid][pMuted], P[playerid][pID]);
    DBExec(q);
}

// ============================================================================
//  JOGADOR: RESET / CONTA / SPAWN
// ============================================================================
stock ResetPlayerData(playerid)
{
    new blank[E_PLAYER];
    P[playerid] = blank;
    P[playerid][pGang] = NO_GANG;
    P[playerid][pInvGang] = NO_GANG;
    P[playerid][pInvFrom] = INVALID_PLAYER_ID;
    P[playerid][pTaiman] = INVALID_PLAYER_ID;
    P[playerid][pTaimanReq] = INVALID_PLAYER_ID;
    P[playerid][pPromoTarget] = INVALID_PLAYER_ID;
    P[playerid][pLastTerr] = -1;
    P[playerid][pBike] = INVALID_VEHICLE_ID;
    P[playerid][pStyle] = 4;
    P[playerid][pStyles] = 1;
    P[playerid][pRaceCP] = -1;
    P[playerid][pRaceBike] = INVALID_VEHICLE_ID;
    P[playerid][pSpecTarget] = INVALID_PLAYER_ID;
    P[playerid][pHud] = INVALID_PLAYER_TEXT_DRAW;
    P[playerid][pHudTerr] = -2;
}

// Retorna true (e expulsa) se o nome estiver banido
stock bool:CheckBan(playerid)
{
    new q[220], now = gettime(), ip[16];
    GetPlayerIp(playerid, ip, sizeof ip);
    format(q, sizeof q, "SELECT admin, reason, expires, name FROM bans WHERE name='%q' OR (ip<>'' AND ip='%q') LIMIT 1", GetName(playerid), ip);
    new DBResult:r = DB_ExecuteQuery(gDB, q);
    if (r == DBResult:0) return false;
    if (!DB_GetRowCount(r)) { DB_FreeResultSet(r); return false; }

    new admin[MAX_PLAYER_NAME + 1], reason[96], bname[MAX_PLAYER_NAME + 1], expires = DB_GetFieldInt(r, 2);
    DB_GetFieldString(r, 0, admin, sizeof admin);
    DB_GetFieldString(r, 1, reason, sizeof reason);
    DB_GetFieldString(r, 3, bname, sizeof bname);
    DB_FreeResultSet(r);

    if (expires != 0 && expires <= now)
    {
        format(q, sizeof q, "DELETE FROM bans WHERE name='%q'", bname);
        DBExec(q);
        return false;
    }
    SendClientMessage(playerid, COR_ERRO, "Esta conta está banida. Admin: %s | Motivo: %s", admin, reason);
    if (expires != 0) SendClientMessage(playerid, COR_ERRO, "O banimento expira em %d hora(s).", ((expires - now) / 3600) + 1);
    SetTimerEx("DelayedKick", 500, false, "i", playerid);
    return true;
}

stock CheckAccount(playerid)
{
    new q[128];
    format(q, sizeof q, "SELECT * FROM players WHERE name='%q' LIMIT 1", GetName(playerid));
    new DBResult:r = DB_ExecuteQuery(gDB, q);
    if (r != DBResult:0 && DB_GetRowCount(r))
    {
        P[playerid][pID]     = DB_GetFieldIntByName(r, "id");
        DB_GetFieldStringByName(r, "pass", P[playerid][pPass], 65);
        DB_GetFieldStringByName(r, "salt", P[playerid][pSalt], 17);
        P[playerid][pGang]   = DB_GetFieldIntByName(r, "gang");
        P[playerid][pRank]   = DB_GetFieldIntByName(r, "rank");
        P[playerid][pDiv]    = DB_GetFieldIntByName(r, "div");
        P[playerid][pCoins]  = DB_GetFieldIntByName(r, "coins");
        P[playerid][pKills]  = DB_GetFieldIntByName(r, "kills");
        P[playerid][pDeaths] = DB_GetFieldIntByName(r, "deaths");
        P[playerid][pRep]    = DB_GetFieldIntByName(r, "rep");
        P[playerid][pAdmin]  = DB_GetFieldIntByName(r, "admin");
        P[playerid][pKatana] = DB_GetFieldIntByName(r, "katana") != 0;
        P[playerid][pPlaytime] = DB_GetFieldIntByName(r, "playtime");
        P[playerid][pForca]  = DB_GetFieldIntByName(r, "forca");
        P[playerid][pResist] = DB_GetFieldIntByName(r, "resist");
        P[playerid][pStyle]  = DB_GetFieldIntByName(r, "style");
        P[playerid][pStyles] = DB_GetFieldIntByName(r, "styles") | 1;
        P[playerid][pBounty] = DB_GetFieldIntByName(r, "bounty");
        P[playerid][pLastDaily] = DB_GetFieldIntByName(r, "lastdaily");
        P[playerid][pMuted]  = DB_GetFieldIntByName(r, "muted");
        if (P[playerid][pStyle] == 0) P[playerid][pStyle] = 4;
        if (P[playerid][pGang] < NO_GANG || P[playerid][pGang] >= MAX_GANGS) P[playerid][pGang] = NO_GANG;
        DB_FreeResultSet(r);
        ShowLoginDialog(playerid);
    }
    else
    {
        if (r != DBResult:0) DB_FreeResultSet(r);
        ShowPlayerDialog(playerid, DLG_REGISTER, DIALOG_STYLE_PASSWORD, "{FFD700}Kenka no Machi - Registro",
            "{FFFFFF}Bem-vindo às ruas.\n\nAqui não existem armas de fogo: só punhos, bastões e honra.\n\nCrie uma senha (mínimo 4 caracteres):",
            "Registrar", "Sair");
    }
}

stock ShowLoginDialog(playerid)
{
    ShowPlayerDialog(playerid, DLG_LOGIN, DIALOG_STYLE_PASSWORD, "{FFD700}Kenka no Machi - Login",
        "{FFFFFF}Okaeri! Essa conta já existe.\n\nDigite sua senha:", "Entrar", "Sair");
    return 1;
}

stock SetupSpawn(playerid)
{
    new g = P[playerid][pGang];
    if (g != NO_GANG)
    {
        SetSpawnInfo(playerid, g, GangInfo[g][gSkin], GangInfo[g][gHQX], GangInfo[g][gHQY], GangInfo[g][gHQZ], GangInfo[g][gHQA],
            WEAPON:1, 1, WEAPON:0, 0, WEAPON:0, 0);
    }
    else
    {
        SetSpawnInfo(playerid, NO_TEAM, 2, 1742.0, -1861.0, 13.58, 0.0, WEAPON:0, 0, WEAPON:0, 0, WEAPON:0, 0);
    }
}

stock ApplyGangLook(playerid)
{
    new g = P[playerid][pGang];
    if (g != NO_GANG)
    {
        SetPlayerColor(playerid, GangInfo[g][gColor]);
        SetPlayerSkin(playerid, GangInfo[g][gSkin]);
        SetPlayerTeam(playerid, g);              // sem fogo amigo entre irmãos de gangue
    }
    else
    {
        SetPlayerColor(playerid, COR_CINZA);
        SetPlayerTeam(playerid, NO_TEAM);
    }
    SetPlayerFightingStyle(playerid, FIGHT_STYLE:P[playerid][pStyle]);
    SetPlayerScore(playerid, P[playerid][pRep]);
}

stock ShowMapIcons(playerid)
{
    for (new g = 0; g < MAX_GANGS; g++)
        SetPlayerMapIcon(playerid, g, GangInfo[g][gHQX], GangInfo[g][gHQY], GangInfo[g][gHQZ], (g == P[playerid][pGang]) ? 31 : 62, 0, MAPICON_LOCAL);
    SetPlayerMapIcon(playerid, MAX_GANGS, DOJO_X, DOJO_Y, DOJO_Z, 54, 0, MAPICON_LOCAL);
}

stock CreateHud(playerid)
{
    if (P[playerid][pHud] != INVALID_PLAYER_TEXT_DRAW) return;
    P[playerid][pHud] = CreatePlayerTextDraw(playerid, 608.0, 415.0, "_");
    PlayerTextDrawAlignment(playerid, P[playerid][pHud], TEXT_DRAW_ALIGN_RIGHT);
    PlayerTextDrawFont(playerid, P[playerid][pHud], TEXT_DRAW_FONT_1);
    PlayerTextDrawLetterSize(playerid, P[playerid][pHud], 0.26, 1.1);
    PlayerTextDrawColour(playerid, P[playerid][pHud], 0xFFFFFFFF);
    PlayerTextDrawSetOutline(playerid, P[playerid][pHud], 1);
    PlayerTextDrawSetShadow(playerid, P[playerid][pHud], 0);
    PlayerTextDrawShow(playerid, P[playerid][pHud]);
    P[playerid][pHudTerr] = -2;
}

stock UpdateHud(playerid, bool:force = false)
{
    if (P[playerid][pHud] == INVALID_PLAYER_TEXT_DRAW) return;
    new t = P[playerid][pSpawned] ? GetPlayerTerr(playerid) : -1;
    if (!force && t == P[playerid][pHudTerr]) return;
    P[playerid][pHudTerr] = t;

    new str[96];
    if (t == -1) format(str, sizeof str, "~w~Ruas de Los Santos");
    else if (wActive[t]) format(str, sizeof str, "~r~%s ~w~(EM GUERRA)", TerrInfo[t][tName]);
    else if (tOwner[t] == NO_GANG) format(str, sizeof str, "~w~%s ~g~(neutro)", TerrInfo[t][tName]);
    else format(str, sizeof str, "~w~%s ~y~(%s)", TerrInfo[t][tName], GangInfo[tOwner[t]][gTag]);
    PlayerTextDrawSetString(playerid, P[playerid][pHud], str);
}

stock CompleteLogin(playerid)
{
    P[playerid][pLogged] = true;
    new g = P[playerid][pGang];
    if (g != NO_GANG)
    {
        SendClientMessage(playerid, GangInfo[g][gColor], "[%s] Okaeri, %s! Cargo: %s (%s).", GangInfo[g][gTag], GetName(playerid),
            RankName(P[playerid][pRank], P[playerid][pDiv]), RankRomaji(P[playerid][pRank]));
        new msg[144];
        format(msg, sizeof msg, "[%s] %s (%s) chegou às ruas.", GangInfo[g][gTag], GetName(playerid), RankName(P[playerid][pRank], P[playerid][pDiv]));
        GangMsg(g, COR_CINZA, msg);
    }
    else
    {
        SendClientMessage(playerid, COR_INFO, "Você é um yankee sem gangue. Procure um capitão para ser recrutado (/gangues).");
    }
    SendClientMessage(playerid, COR_AVISO, "Lembre-se: armas de fogo são PROIBIDAS. Use /ajuda para ver os comandos.");
    if (gettime() - P[playerid][pLastDaily] >= 86400)
        SendClientMessage(playerid, COR_OK, "Sua recompensa diária está disponível! Use /diario.");
    if (P[playerid][pBounty] > 0)
        SendClientMessage(playerid, COR_ERRO, "Cuidado: há uma recompensa de %d coins pela sua cabeça.", P[playerid][pBounty]);

    new q[96];
    format(q, sizeof q, "UPDATE players SET lastlogin=%d WHERE id=%d", gettime(), P[playerid][pID]);
    DBExec(q);
    CreateHud(playerid);
    SetupSpawn(playerid);
    TogglePlayerSpectating(playerid, false);
}

// ============================================================================
//  CALLBACKS PRINCIPAIS
// ============================================================================
public OnGameModeInit()
{
    SetGameModeText("Gangues de Rua JP 1.0");
    UsePlayerPedAnims();
    DisableInteriorEnterExits();
    EnableStuntBonusForAll(false);
    ShowPlayerMarkers(PLAYER_MARKERS_MODE_STREAMED);
    SetNameTagDrawDistance(35.0);

    AddPlayerClass(2, 1742.0, -1861.0, 13.58, 0.0, WEAPON:0, 0, WEAPON:0, 0, WEAPON:0, 0);

    DB_Init();
    LoadGangs();
    LoadTerritories();
    LoadTruces();
    for (new g = 0; g < MAX_GANGS; g++) gTruceReq[g] = NO_GANG;

    // Placas 3D e pickups nos QGs e no Dojo
    new lbl[160];
    for (new g = 0; g < MAX_GANGS; g++)
    {
        format(lbl, sizeof lbl, "{%06x}QG %s\n{FFFFFF}%s\n{AAAAAA}/arsenal  /moto", GangInfo[g][gColor] >>> 8, GangInfo[g][gName], GangInfo[g][gAnime]);
        gHQLabel[g] = Create3DTextLabel(lbl, COR_BRANCO, GangInfo[g][gHQX], GangInfo[g][gHQY], GangInfo[g][gHQZ] + 0.8, 30.0, 0, true);
        CreatePickup(1254, 1, GangInfo[g][gHQX], GangInfo[g][gHQY], GangInfo[g][gHQZ], 0);
    }
    Create3DTextLabel("{FFB000}DOJO DAS RUAS\n{FFFFFF}Treine Força e Resistência\n{AAAAAA}/dojo  /estilo", COR_BRANCO, DOJO_X, DOJO_Y, DOJO_Z + 0.8, 30.0, 0, true);
    CreatePickup(1239, 1, DOJO_X, DOJO_Y, DOJO_Z, 0);

    for (new t = 0; t < MAX_TERR; t++)
    {
        tZone[t] = GangZoneCreate(TerrInfo[t][tMinX], TerrInfo[t][tMinY], TerrInfo[t][tMaxX], TerrInfo[t][tMaxY]);
        wAtt[t] = NO_GANG;
        wDef[t] = NO_GANG;
    }

    SetTimer("Timer_Second", 1000, true);
    SetTimer("Timer_Save", 300000, true);
    print("[Kenka] Gamemode v2.0 carregada: 8 gangues, 12 territórios, dojo, cofres, tréguas e corridas.");
    return 1;
}

public OnGameModeExit()
{
    for (new i = 0; i < MAX_PLAYERS; i++) if (IsPlayerConnected(i)) SavePlayer(i);
    for (new g = 0; g < MAX_GANGS; g++) SaveGang(g);
    DB_Close(gDB);
    return 1;
}

public OnPlayerConnect(playerid)
{
    ResetPlayerData(playerid);
    SetPlayerColor(playerid, COR_CINZA);
    for (new t = 0; t < MAX_TERR; t++)
    {
        GangZoneShowForPlayer(playerid, tZone[t], ZoneColor(tOwner[t]));
        if (wActive[t]) GangZoneFlashForPlayer(playerid, tZone[t], (GangInfo[wAtt[t]][gColor] & 0xFFFFFF00) | 0x99);
    }
    SendClientMessage(playerid, 0xFFD700FF, "=== KENKA NO MACHI ===  Gangues de rua | Só armas brancas | Honra acima de tudo");
    if (CheckBan(playerid)) P[playerid][pAuthShown] = true;   // não mostra login para banidos
    return 1;
}

public OnPlayerRequestClass(playerid, classid)
{
    if (P[playerid][pLogged])
    {
        SetupSpawn(playerid);
        return 1;
    }
    TogglePlayerSpectating(playerid, true);
    SetPlayerCameraPos(playerid, 1450.0, -1700.0, 120.0);
    SetPlayerCameraLookAt(playerid, 2200.0, -1700.0, 20.0);
    if (!P[playerid][pAuthShown])
    {
        P[playerid][pAuthShown] = true;
        CheckAccount(playerid);
    }
    return 1;
}

public OnPlayerRequestSpawn(playerid)
{
    if (!P[playerid][pLogged]) return 0;
    return 1;
}

public OnPlayerSpawn(playerid)
{
    if (!P[playerid][pLogged])
    {
        Kick(playerid);
        return 1;
    }
    P[playerid][pSpawned] = true;
    SetPlayerVirtualWorld(playerid, 0);
    SetPlayerInterior(playerid, 0);
    ApplyGangLook(playerid);
    ShowMapIcons(playerid);
    UpdateHud(playerid, true);
    if (P[playerid][pFrozen]) TogglePlayerControllable(playerid, false);

    new g = P[playerid][pGang];
    if (g != NO_GANG)
    {
        new gt[96];
        format(gt, sizeof gt, "~w~%s~n~~y~%s", GangInfo[g][gName], RankRomaji(P[playerid][pRank]));
        GameTextForPlayer(playerid, gt, 3000, 1);
        SendClientMessage(playerid, COR_CINZA, "Você está no QG. Use /arsenal para pegar sua arma branca e /moto para sua moto bosozoku.");
    }
    return 1;
}

public OnPlayerDisconnect(playerid, reason)
{
    if (P[playerid][pLogged]) SavePlayer(playerid);

    new partner = P[playerid][pTaiman];
    if (partner != INVALID_PLAYER_ID && IsPlayerConnected(partner)) EndTaiman(partner, playerid, true);

    if (P[playerid][pBike] != INVALID_VEHICLE_ID) DestroyVehicle(P[playerid][pBike]);
    Race_Leave(playerid, 0);

    for (new i = 0; i < MAX_PLAYERS; i++)
    {
        if (!IsPlayerConnected(i)) continue;
        if (P[i][pSpecTarget] == playerid)
        {
            P[i][pSpecTarget] = INVALID_PLAYER_ID;
            TogglePlayerSpectating(i, false);
            SendClientMessage(i, COR_ADMIN, "O jogador observado saiu do servidor.");
        }
        if (P[i][pTaimanReq] == playerid) P[i][pTaimanReq] = INVALID_PLAYER_ID;
        if (P[i][pInvFrom] == playerid) P[i][pInvFrom] = INVALID_PLAYER_ID;
        if (P[i][pPromoTarget] == playerid) P[i][pPromoTarget] = INVALID_PLAYER_ID;
    }
    ResetPlayerData(playerid);
    return 1;
}

public OnPlayerDeath(playerid, killerid, WEAPON:reason)
{
    P[playerid][pSpawned] = false;
    P[playerid][pDeaths]++;
    if (P[playerid][pTrainEnd] != 0) { P[playerid][pTrainEnd] = 0; TogglePlayerControllable(playerid, true); }
    if (P[playerid][pRaceCP] != -1)
    {
        SendClientMessage(playerid, COR_CORRIDA, "[CORRIDA] Você caiu e foi eliminado da corrida.");
        Race_Leave(playerid, 1);
    }

    // Taiman (duelo)
    new partner = P[playerid][pTaiman];
    if (partner != INVALID_PLAYER_ID && IsPlayerConnected(partner))
    {
        EndTaiman(partner, playerid, false);
        SendDeathMessage(killerid, playerid, reason);
        return 1;
    }

    if (killerid != INVALID_PLAYER_ID && IsPlayerConnected(killerid))
    {
        P[killerid][pKills]++;
        new kg = P[killerid][pGang], vg = P[playerid][pGang];

        if (kg != NO_GANG && vg != NO_GANG)
        {
            if (kg == vg)
            {
                P[killerid][pRep] -= 5;
                SendClientMessage(killerid, COR_ERRO, "Você derrubou um irmão da própria gangue. Isso é desonra! (-5 reputação)");
            }
            else if (HasTruce(kg, vg))
            {
                P[killerid][pRep] -= 3;
                SendClientMessage(killerid, COR_ERRO, "Sua gangue está em trégua com a %s. Atacar aliados é desonra! (-3 reputação)", GangInfo[vg][gName]);
            }
            else
            {
                P[killerid][pRep] += 2;
                P[killerid][pCoins] += 1;
                gRep[kg]++;
                SendClientMessage(killerid, GangInfo[kg][gColor], "[KENKA] Você derrubou %s (%s). +2 reputação, +1 coin.", GetName(playerid), GangInfo[vg][gTag]);
                SendClientMessage(playerid, COR_ERRO, "[KENKA] Você foi derrubado por %s (%s).", GetName(killerid), GangInfo[kg][gTag]);

                new t = GetPlayerTerr(playerid);
                if (t != -1 && wActive[t])
                {
                    if (kg == wAtt[t] && IsDefenderSide(t, vg)) wScoreA[t] += WAR_KILL_POINTS;
                    else if (vg == wAtt[t] && IsDefenderSide(t, kg)) wScoreD[t] += WAR_KILL_POINTS;
                }
            }
        }
    }
    // Recompensa pela cabeça
    if (P[playerid][pBounty] > 0 && killerid != INVALID_PLAYER_ID && IsPlayerConnected(killerid) && P[killerid][pLogged] && killerid != playerid)
    {
        new kg = P[killerid][pGang];
        if (kg == NO_GANG || kg != P[playerid][pGang])
        {
            new b = P[playerid][pBounty];
            P[killerid][pCoins] += b;
            P[playerid][pBounty] = 0;
            SendClientMessageToAll(COR_AVISO, "[RECOMPENSA] %s derrubou %s e levou a recompensa de %d coins!", GetName(killerid), GetName(playerid), b);
            new lg[128];
            format(lg, sizeof lg, "%s coletou %d coins de recompensa por %s", GetName(killerid), b, GetName(playerid));
            AddLog("bounty", lg);
            SavePlayer(killerid);
        }
    }
    SetPlayerScore(playerid, P[playerid][pRep]);
    if (killerid != INVALID_PLAYER_ID && IsPlayerConnected(killerid)) SetPlayerScore(killerid, P[killerid][pRep]);
    SendDeathMessage(killerid, playerid, reason);
    return 1;
}

public OnPlayerTakeDamage(playerid, issuerid, Float:amount, WEAPON:weaponid, bodypart)
{
    // Se alguém conseguir causar dano com arma de fogo (hack), devolve a vida
    if (issuerid != INVALID_PLAYER_ID && !IsAllowedWeapon(_:weaponid) && _:weaponid >= 22 && _:weaponid <= 38)
    {
        new Float:hp;
        GetPlayerHealth(playerid, hp);
        SetPlayerHealth(playerid, hp + amount);
        ResetPlayerWeapons(issuerid);
        return 1;
    }

    // Força do atacante / Resistência da vítima (só em briga corpo a corpo)
    if (issuerid != INVALID_PLAYER_ID && IsPlayerConnected(issuerid) && IsAllowedWeapon(_:weaponid) && _:weaponid != 46)
    {
        new pct = P[issuerid][pForca] - P[playerid][pResist];
        if (pct != 0)
        {
            // o dano base é aplicado pelo cliente; a diferença é ajustada logo depois,
            // quando a vida já sincronizada reflete o golpe
            SetTimerEx("ApplyDamageMod", 150, false, "if", playerid, amount * float(pct) / 100.0);
        }
    }
    return 1;
}

public ApplyDamageMod(playerid, Float:delta)
{
    if (!IsPlayerConnected(playerid) || !P[playerid][pSpawned]) return 0;
    new Float:hp;
    GetPlayerHealth(playerid, hp);
    if (hp <= 0.0) return 0;
    hp -= delta;
    if (hp > 100.0) hp = 100.0;
    if (hp < 0.0) hp = 0.0;
    SetPlayerHealth(playerid, hp);
    return 1;
}

public OnPlayerWeaponShot(playerid, WEAPON:weaponid, BULLET_HIT_TYPE:hittype, hitid, Float:fX, Float:fY, Float:fZ)
{
    return 0;   // nenhum tiro é sincronizado
}

public OnPlayerText(playerid, text[])
{
    if (!P[playerid][pLogged]) return 0;
    if (P[playerid][pMuted] > gettime())
    {
        SendClientMessage(playerid, COR_ERRO, "Você está mutado por mais %d minuto(s).", ((P[playerid][pMuted] - gettime()) / 60) + 1);
        return 0;
    }
    new tick = GetTickCount();
    if (tick - P[playerid][pLastChat] < CHAT_FLOOD_MS)
    {
        SendClientMessage(playerid, COR_ERRO, "Calma! Não faça flood no chat.");
        return 0;
    }
    P[playerid][pLastChat] = tick;
    new Float:x, Float:y, Float:z, msg[160], g = P[playerid][pGang];
    GetPlayerPos(playerid, x, y, z);
    if (g != NO_GANG)
        format(msg, sizeof msg, "{%06x}[%s] %s{FFFFFF}: %s", GangInfo[g][gColor] >>> 8, GangInfo[g][gTag], GetName(playerid), text);
    else
        format(msg, sizeof msg, "{AAAAAA}%s{FFFFFF}: %s", GetName(playerid), text);

    new vw = GetPlayerVirtualWorld(playerid);
    for (new i = 0; i < MAX_PLAYERS; i++)
    {
        if (IsPlayerConnected(i) && GetPlayerVirtualWorld(i) == vw && GetPlayerDistanceFromPoint(i, x, y, z) <= 20.0)
            SendClientMessage(i, COR_BRANCO, "%s", msg);
    }
    SetPlayerChatBubble(playerid, text, COR_BRANCO, 20.0, 5000);
    return 0;
}

public OnPlayerEnterCheckpoint(playerid)
{
    DisablePlayerCheckpoint(playerid);
    SendClientMessage(playerid, COR_OK, "[SHUKAI] Você chegou ao ponto de reunião.");
    return 1;
}

// Console do servidor: "kenkaadmin [nome] [nível 0-3]" - cria o primeiro admin sem precisar de RCON in-game
public OnRconCommand(cmd[])
{
    new idx, c[64];
    c = strtok(cmd, idx);
    if (strcmp(c, "kenkaadmin", true)) return 0;
    new name[64], lv[64];
    name = strtok(cmd, idx);
    lv = strtok(cmd, idx);
    new lvl = strval(lv);
    if (isnull(name) || !IsNumeric(lv) || lvl < 0 || lvl > 3)
    {
        print("Uso: kenkaadmin [nome da conta] [nível 0-3]");
        return 1;
    }
    new q[160];
    format(q, sizeof q, "SELECT COUNT(*) FROM players WHERE name='%q'", name);
    if (DBCount(q) == 0)
    {
        printf("[Kenka] Conta '%s' não encontrada.", name);
        return 1;
    }
    format(q, sizeof q, "UPDATE players SET admin=%d WHERE name='%q'", lvl, name);
    DBExec(q);
    for (new i = 0; i < MAX_PLAYERS; i++)
    {
        if (IsPlayerConnected(i) && P[i][pLogged] && !strcmp(GetName(i), name, true))
        {
            P[i][pAdmin] = lvl;
            SendClientMessage(i, COR_ADMIN, "Você agora é admin nível %d (definido pelo console).", lvl);
        }
    }
    printf("[Kenka] %s agora é admin nível %d.", name, lvl);
    return 1;
}

public OnPlayerEnterRaceCheckpoint(playerid)
{
    if (!rRunning || P[playerid][pRaceCP] == -1) return 1;
    if (!IsPlayerInVehicle(playerid, P[playerid][pRaceBike]))
        return SendClientMessage(playerid, COR_CORRIDA, "[CORRIDA] Você precisa estar na sua moto!"), 1;

    P[playerid][pRaceCP]++;
    if (P[playerid][pRaceCP] >= sizeof RaceCP)
    {
        rFinishPos++;
        new prize = 0;
        switch (rFinishPos)
        {
            case 1: prize = 20;
            case 2: prize = 12;
            case 3: prize = 6;
            default: prize = 2;
        }
        P[playerid][pCoins] += prize;
        P[playerid][pRep] += (rFinishPos <= 3) ? (4 - rFinishPos) : 0;
        SendClientMessageToAll(COR_CORRIDA, "[CORRIDA] %s cruzou a linha de chegada em %dº lugar! (+%d coins)", GetName(playerid), rFinishPos, prize);
        SavePlayer(playerid);
        Race_Leave(playerid, 2);
        return 1;
    }
    PlayerPlaySound(playerid, 1138, 0.0, 0.0, 0.0);
    Race_SetCP(playerid);
    return 1;
}

public OnPlayerStateChange(playerid, PLAYER_STATE:newstate, PLAYER_STATE:oldstate)
{
    if (newstate == PLAYER_STATE_DRIVER && P[playerid][pRaceCP] == -1)
    {
        // ninguém de fora pode roubar a moto de corrida de outro jogador
        new v = GetPlayerVehicleID(playerid);
        for (new i = 0; i < MAX_PLAYERS; i++)
        {
            if (i != playerid && IsPlayerConnected(i) && P[i][pRaceBike] == v && v != INVALID_VEHICLE_ID)
            {
                RemovePlayerFromVehicle(playerid);
                break;
            }
        }
    }
    return 1;
}

// ============================================================================
//  TIMERS
// ============================================================================
public Timer_Second()
{
    static tick;
    tick++;
    new now = gettime();

    for (new i = 0; i < MAX_PLAYERS; i++)
    {
        if (!IsPlayerConnected(i) || !P[i][pLogged]) continue;

        P[i][pOnline]++;
        P[i][pPlaytime]++;
        if (P[i][pOnline] % ONLINE_COIN_INTERVAL == 0)
        {
            P[i][pCoins] += ONLINE_COIN_AMOUNT;
            SendClientMessage(i, COR_OK, "Você recebeu %d coins por tempo nas ruas. Saldo: %d.", ONLINE_COIN_AMOUNT, P[i][pCoins]);
        }
        if (P[i][pSpawned]) CheckWeapons(i);
        if (P[i][pTrainEnd] != 0 && now >= P[i][pTrainEnd]) FinishTraining(i);
        UpdateHud(i);
    }

    for (new t = 0; t < MAX_TERR; t++) if (wActive[t]) WarTick(t);

    // Renda passiva dos territórios para o cofre das gangues
    if (tick % TERR_INCOME_INTERVAL == 0) PayTerritoryIncome();

    // Tréguas expirando
    if (tick % 60 == 0) CheckTruces(now);

    // Corrida
    if (rRunning)
    {
        rTimer--;
        if (rTimer <= 0 || rRacers <= 0) Race_End();
    }

    if (tick % 3 == 0)
    {
        CheckEncounters(now);
        CheckTerritoryWatch(now);
    }
    return 1;
}

public Timer_Save()
{
    for (new i = 0; i < MAX_PLAYERS; i++) if (IsPlayerConnected(i)) SavePlayer(i);
    for (new g = 0; g < MAX_GANGS; g++) SaveGang(g);
    return 1;
}

public DelayedKick(playerid)
{
    Kick(playerid);
    return 1;
}

// ============================================================================
//  ANTI ARMA DE FOGO
// ============================================================================
stock CheckWeapons(playerid)
{
    new WEAPON:w, ammo, bool:bad = false;
    new bool:inTaiman = (P[playerid][pTaiman] != INVALID_PLAYER_ID);

    for (new s = 0; s <= 12; s++)
    {
        GetPlayerWeaponData(playerid, WEAPON_SLOT:s, w, ammo);
        if (ammo <= 0 || _:w == 0) continue;
        if (inTaiman)
        {
            ResetPlayerWeapons(playerid);   // taiman é só no punho
            return;
        }
        if (!IsAllowedWeapon(_:w)) { bad = true; break; }
    }
    if (!bad && !IsAllowedWeapon(_:GetPlayerWeapon(playerid))) bad = true;
    if (!bad) return;

    ResetPlayerWeapons(playerid);
    P[playerid][pWarns]++;
    SendClientMessage(playerid, COR_ERRO, "[CÓDIGO DAS RUAS] Armas de fogo são proibidas! Aviso %d/3.", P[playerid][pWarns]);
    if (P[playerid][pWarns] >= 3)
    {
        SendClientMessageToAll(COR_ERRO, "[CÓDIGO DAS RUAS] %s foi expulso por usar armas de fogo. Covardia não tem lugar aqui.", GetName(playerid));
        SetTimerEx("DelayedKick", 500, false, "i", playerid);
    }
}

// ============================================================================
//  ENCONTROS CASUAIS E VIGIA DE TERRITÓRIO
// ============================================================================
stock CheckEncounters(now)
{
    new Float:x, Float:y, Float:z, msg[144];
    for (new i = 0; i < MAX_PLAYERS; i++)
    {
        if (!IsPlayerConnected(i) || !P[i][pLogged] || !P[i][pSpawned] || P[i][pGang] == NO_GANG) continue;
        if (GetPlayerVirtualWorld(i) != 0 || P[i][pTaiman] != INVALID_PLAYER_ID) continue;
        if (now - P[i][pLastAlert] < ENCOUNTER_COOLDOWN) continue;

        GetPlayerPos(i, x, y, z);
        new allies = 0, rivals = 0, rivalGang = NO_GANG;
        for (new j = 0; j < MAX_PLAYERS; j++)
        {
            if (j == i || !IsPlayerConnected(j) || !P[j][pLogged] || !P[j][pSpawned] || P[j][pGang] == NO_GANG) continue;
            if (GetPlayerVirtualWorld(j) != 0) continue;
            if (GetPlayerDistanceFromPoint(j, x, y, z) > ENCOUNTER_RADIUS) continue;
            if (P[j][pGang] == P[i][pGang] || HasTruce(P[j][pGang], P[i][pGang])) allies++;
            else { rivals++; rivalGang = P[j][pGang]; }
        }
        if (allies > 0 || rivals == 0) continue;

        P[i][pLastAlert] = now;
        if (rivals == 1)
            SendClientMessage(i, COR_AVISO, "[ENCONTRO] Você cruzou sozinho com um membro da %s. Olhares se cruzam...", GangInfo[rivalGang][gName]);
        else
            SendClientMessage(i, COR_ERRO, "[ENCONTRO] Você está SOZINHO e cercado por %d rivais (%s)! Lute ou fuja!", rivals, GangInfo[rivalGang][gName]);
        GameTextForPlayer(i, "~r~KENKA!", 2500, 3);

        format(msg, sizeof msg, "[ENCONTRO] %s (%s) está sozinho perto de vocês.", GetName(i), GangInfo[P[i][pGang]][gTag]);
        for (new j = 0; j < MAX_PLAYERS; j++)
        {
            if (j == i || !IsPlayerConnected(j) || !P[j][pLogged] || P[j][pGang] == NO_GANG || P[j][pGang] == P[i][pGang]) continue;
            if (GetPlayerVirtualWorld(j) == 0 && GetPlayerDistanceFromPoint(j, x, y, z) <= ENCOUNTER_RADIUS)
                SendClientMessage(j, COR_AVISO, "%s", msg);
        }
    }
}

stock CheckTerritoryWatch(now)
{
    new msg[144];
    for (new i = 0; i < MAX_PLAYERS; i++)
    {
        if (!IsPlayerConnected(i) || !P[i][pLogged] || !P[i][pSpawned]) continue;
        new t = GetPlayerTerr(i);
        if (t == P[i][pLastTerr]) continue;
        P[i][pLastTerr] = t;
        if (t == -1) continue;

        new owner = tOwner[t], g = P[i][pGang];
        if (owner == NO_GANG)
        {
            SendClientMessage(i, COR_CINZA, "Você entrou em %s (território neutro). Use /invadir para tomá-lo.", TerrInfo[t][tName]);
            continue;
        }
        if (g == owner || g == NO_GANG) continue;
        if (HasTruce(g, owner))
        {
            SendClientMessage(i, COR_CINZA, "Você entrou em %s, território da %s (gangue em trégua).", TerrInfo[t][tName], GangInfo[owner][gName]);
            continue;
        }

        SendClientMessage(i, COR_AVISO, "Você entrou em %s, território da %s. Cuidado.", TerrInfo[t][tName], GangInfo[owner][gName]);
        if (now - P[i][pLastWatch] >= WATCH_COOLDOWN)
        {
            P[i][pLastWatch] = now;
            format(msg, sizeof msg, "[VIGIA] %s (%s) foi visto no nosso território %s!", GetName(i), GangInfo[g][gTag], TerrInfo[t][tName]);
            GangMsg(owner, COR_AVISO, msg);
        }
    }
}

// ============================================================================
//  GUERRA DE TERRITÓRIO
// ============================================================================
stock StartWar(t, att)
{
    wActive[t] = true;
    wAtt[t] = att;
    wDef[t] = tOwner[t];
    wScoreA[t] = 0;
    wScoreD[t] = 0;
    wTime[t] = WAR_DURATION;
    GangZoneFlashForAll(tZone[t], (GangInfo[att][gColor] & 0xFFFFFF00) | 0x99);
    RefreshHudAll();

    if (wDef[t] != NO_GANG)
    {
        SendClientMessageToAll(COR_AVISO, "[DEIRI] A %s está invadindo %s, território da %s!", GangInfo[att][gName], TerrInfo[t][tName], GangInfo[wDef[t]][gName]);
        new msg[144];
        format(msg, sizeof msg, "[DEIRI] Nosso território %s está sendo invadido pela %s! Todos para lá!", TerrInfo[t][tName], GangInfo[att][gName]);
        GangMsg(wDef[t], COR_ERRO, msg);
    }
    else
    {
        SendClientMessageToAll(COR_AVISO, "[DEIRI] A %s quer tomar o território neutro %s! Qualquer gangue pode contestar.", GangInfo[att][gName], TerrInfo[t][tName]);
    }
}

stock WarTick(t)
{
    wTime[t]--;

    if (wTime[t] % 10 == 0)
    {
        new a = CountGangInTerr(wAtt[t], t), d = CountDefInTerr(t);
        if (a > d) wScoreA[t]++;
        else if (d > a) wScoreD[t]++;

        new gt[128], defTag[12];
        if (wDef[t] != NO_GANG) format(defTag, sizeof defTag, "%s", GangInfo[wDef[t]][gTag]);
        else defTag = "RIVAIS";
        format(gt, sizeof gt, "~r~DEIRI: %s~n~~w~%s %d x %d %s~n~~y~%d:%02d",
            TerrInfo[t][tName], GangInfo[wAtt[t]][gTag], wScoreA[t], wScoreD[t], defTag, wTime[t] / 60, wTime[t] % 60);

        for (new i = 0; i < MAX_PLAYERS; i++)
        {
            if (!IsPlayerConnected(i) || !P[i][pLogged]) continue;
            if (P[i][pGang] == wAtt[t] || (wDef[t] != NO_GANG && P[i][pGang] == wDef[t]) || IsPlayerInTerr(i, t))
                GameTextForPlayer(i, gt, 4000, 3);
        }
    }
    if (wTime[t] <= 0) EndWar(t);
}

stock EndWar(t)
{
    new att = wAtt[t], def = wDef[t];
    wActive[t] = false;
    wLast[t] = gettime();
    GangZoneStopFlashForAll(tZone[t]);

    if (wScoreA[t] > wScoreD[t])
    {
        tOwner[t] = att;
        SaveTerritory(t);
        GangZoneHideForAll(tZone[t]);
        GangZoneShowForAll(tZone[t], ZoneColor(att));

        gRep[att] += 10;
        if (def != NO_GANG) { gRep[def] -= 5; if (gRep[def] < 0) gRep[def] = 0; SaveGang(def); }
        SaveGang(att);

        for (new i = 0; i < MAX_PLAYERS; i++)
        {
            if (IsPlayerConnected(i) && P[i][pLogged] && P[i][pGang] == att && IsPlayerInTerr(i, t))
            {
                P[i][pCoins] += 3;
                P[i][pRep] += 5;
                SendClientMessage(i, COR_OK, "Vitória! +3 coins, +5 reputação.");
            }
        }
        SendClientMessageToAll(GangInfo[att][gColor], "[DEIRI] A %s conquistou %s! (%d x %d)", GangInfo[att][gName], TerrInfo[t][tName], wScoreA[t], wScoreD[t]);
    }
    else
    {
        if (def != NO_GANG)
        {
            gRep[def] += 5;
            SaveGang(def);
            for (new i = 0; i < MAX_PLAYERS; i++)
            {
                if (IsPlayerConnected(i) && P[i][pLogged] && P[i][pGang] == def && IsPlayerInTerr(i, t))
                {
                    P[i][pCoins] += 2;
                    P[i][pRep] += 3;
                    SendClientMessage(i, COR_OK, "Território defendido! +2 coins, +3 reputação.");
                }
            }
            SendClientMessageToAll(GangInfo[def][gColor], "[DEIRI] A %s defendeu %s contra a %s! (%d x %d)", GangInfo[def][gName], TerrInfo[t][tName], GangInfo[att][gName], wScoreA[t], wScoreD[t]);
        }
        else
        {
            SendClientMessageToAll(COR_CINZA, "[DEIRI] A %s falhou em tomar %s. (%d x %d)", GangInfo[att][gName], TerrInfo[t][tName], wScoreA[t], wScoreD[t]);
        }
    }
    wAtt[t] = NO_GANG;
    wDef[t] = NO_GANG;
    RefreshHudAll();
}

// ============================================================================
//  TAIMAN (duelo 1x1 no punho)
// ============================================================================
stock StartTaiman(a, b)
{
    gTaimanSeq++;
    new seq = gTaimanSeq, vw = 1000 + a;
    P[a][pTaiman] = b; P[b][pTaiman] = a;
    P[a][pTaimanSeq] = seq; P[b][pTaimanSeq] = seq;
    P[a][pTaimanReq] = INVALID_PLAYER_ID; P[b][pTaimanReq] = INVALID_PLAYER_ID;

    new ids[2]; ids[0] = a; ids[1] = b;
    for (new k = 0; k < 2; k++)
    {
        new p = ids[k];
        if (IsPlayerInAnyVehicle(p)) RemovePlayerFromVehicle(p);
        SetPlayerVirtualWorld(p, vw);
        SetPlayerInterior(p, 0);
        SetPlayerTeam(p, NO_TEAM);
        ResetPlayerWeapons(p);
        SetPlayerHealth(p, 100.0);
        SetPlayerArmour(p, 0.0);
        TogglePlayerControllable(p, false);
    }
    SetPlayerPos(a, 1477.9, -2449.7, 13.6); SetPlayerFacingAngle(a, 270.0);
    SetPlayerPos(b, 1487.9, -2449.7, 13.6); SetPlayerFacingAngle(b, 90.0);
    GameTextForPlayer(a, "~p~TAIMAN~n~~w~3...", 3000, 3);
    GameTextForPlayer(b, "~p~TAIMAN~n~~w~3...", 3000, 3);

    SendClientMessageToAll(COR_TAIMAN, "[TAIMAN] %s e %s vão se enfrentar mano a mano!", GetName(a), GetName(b));
    SetTimerEx("Taiman_Begin", 3000, false, "iii", a, b, seq);
    SetTimerEx("Taiman_Timeout", TAIMAN_TIMEOUT, false, "iii", a, b, seq);
}

public Taiman_Begin(a, b, seq)
{
    if (!IsPlayerConnected(a) || !IsPlayerConnected(b)) return 0;
    if (P[a][pTaimanSeq] != seq || P[a][pTaiman] != b) return 0;
    TogglePlayerControllable(a, true);
    TogglePlayerControllable(b, true);
    GameTextForPlayer(a, "~r~HAJIME!", 2000, 3);
    GameTextForPlayer(b, "~r~HAJIME!", 2000, 3);
    return 1;
}

public Taiman_Timeout(a, b, seq)
{
    if (!IsPlayerConnected(a) || !IsPlayerConnected(b)) return 0;
    if (P[a][pTaimanSeq] != seq || P[a][pTaiman] != b) return 0;
    P[a][pTaiman] = INVALID_PLAYER_ID;
    P[b][pTaiman] = INVALID_PLAYER_ID;
    SendClientMessageToAll(COR_TAIMAN, "[TAIMAN] O duelo entre %s e %s terminou empatado.", GetName(a), GetName(b));
    SetupSpawn(a); SpawnPlayer(a);
    SetupSpawn(b); SpawnPlayer(b);
    return 1;
}

stock EndTaiman(winner, loser, bool:quit)
{
    P[winner][pTaiman] = INVALID_PLAYER_ID;
    P[loser][pTaiman] = INVALID_PLAYER_ID;
    P[winner][pTaimanSeq] = 0;
    P[loser][pTaimanSeq] = 0;

    if (quit)
        SendClientMessageToAll(COR_TAIMAN, "[TAIMAN] %s fugiu do duelo. %s vence por desistência!", GetName(loser), GetName(winner));
    else
    {
        SendClientMessageToAll(COR_TAIMAN, "[TAIMAN] %s venceu %s no mano a mano!", GetName(winner), GetName(loser));
        P[winner][pRep] += 5;
        P[winner][pCoins] += 2;
        SendClientMessage(winner, COR_OK, "Vitória no Taiman: +5 reputação, +2 coins.");
    }
    TogglePlayerControllable(winner, true);
    SetupSpawn(winner);
    SpawnPlayer(winner);
}

// ============================================================================
//  HUD
// ============================================================================
stock RefreshHudAll()
{
    for (new i = 0; i < MAX_PLAYERS; i++)
        if (IsPlayerConnected(i) && P[i][pLogged]) UpdateHud(i, true);
}

// ============================================================================
//  DOJO: TREINO E ESTILOS DE LUTA
// ============================================================================
stock StartTraining(playerid, type)
{
    new now = gettime();
    if (!IsNearDojo(playerid)) return SendClientMessage(playerid, COR_ERRO, "Você precisa estar no Dojo (ícone no mapa)."), 0;
    if (IsBusy(playerid)) return SendClientMessage(playerid, COR_ERRO, "Você está ocupado agora."), 0;
    if (IsPlayerInAnyVehicle(playerid)) return SendClientMessage(playerid, COR_ERRO, "Saia do veículo primeiro."), 0;
    new cur = (type == 0) ? P[playerid][pForca] : P[playerid][pResist];
    if (cur >= MAX_STAT) return SendClientMessage(playerid, COR_ERRO, "Você já atingiu o máximo (%d) nesse atributo.", MAX_STAT), 0;
    new left = TRAIN_COOLDOWN - (now - P[playerid][pLastTrain]);
    if (P[playerid][pLastTrain] != 0 && left > 0)
        return SendClientMessage(playerid, COR_ERRO, "Seu corpo precisa descansar. Volte em %d min %02d s.", left / 60, left % 60), 0;
    if (P[playerid][pCoins] < TRAIN_COST) return SendClientMessage(playerid, COR_ERRO, "Uma sessão custa %d coins.", TRAIN_COST), 0;

    P[playerid][pCoins] -= TRAIN_COST;
    P[playerid][pTrainType] = type;
    P[playerid][pTrainEnd] = now + TRAIN_TIME;
    TogglePlayerControllable(playerid, false);
    if (type == 0) ApplyAnimation(playerid, "GYMNASIUM", "GYMshadowbox", 4.1, true, false, false, false, 0, SYNC_ALL);
    else ApplyAnimation(playerid, "PED", "FIGHTIDLE", 4.1, true, false, false, false, 0, SYNC_ALL);
    GameTextForPlayer(playerid, "~y~TREINANDO...", TRAIN_TIME * 1000, 3);
    SendClientMessage(playerid, COR_INFO, "[DOJO] Treino de %s iniciado (%d s). Não saia do servidor!", (type == 0) ? ("Força") : ("Resistência"), TRAIN_TIME);
    return 1;
}

stock FinishTraining(playerid)
{
    P[playerid][pTrainEnd] = 0;
    P[playerid][pLastTrain] = gettime();
    ClearAnimations(playerid, SYNC_ALL);
    if (!P[playerid][pFrozen]) TogglePlayerControllable(playerid, true);
    if (P[playerid][pTrainType] == 0)
    {
        if (P[playerid][pForca] < MAX_STAT) P[playerid][pForca]++;
        SendClientMessage(playerid, COR_OK, "[DOJO] Treino concluído! Força: %d/%d (+%d%% de dano).", P[playerid][pForca], MAX_STAT, P[playerid][pForca]);
    }
    else
    {
        if (P[playerid][pResist] < MAX_STAT) P[playerid][pResist]++;
        SendClientMessage(playerid, COR_OK, "[DOJO] Treino concluído! Resistência: %d/%d (-%d%% de dano recebido).", P[playerid][pResist], MAX_STAT, P[playerid][pResist]);
    }
    SavePlayer(playerid);
}

stock Cmd_Dojo(playerid)
{
    if (!IsNearDojo(playerid)) return SendClientMessage(playerid, COR_ERRO, "Você precisa estar no Dojo (Ganton Gym, ícone no mapa)."), 1;
    new str[320];
    format(str, sizeof str, "Treinar Força (%d/%d)\t%d coins\nTreinar Resistência (%d/%d)\t%d coins\nAprender estilos de luta\t-",
        P[playerid][pForca], MAX_STAT, TRAIN_COST, P[playerid][pResist], MAX_STAT, TRAIN_COST);
    ShowPlayerDialog(playerid, DLG_DOJO, DIALOG_STYLE_TABLIST, "Dojo das Ruas", str, "Escolher", "Fechar");
    return 1;
}

stock ShowStyleShop(playerid)
{
    new str[700], line[96];
    strcat(str, "Estilo\tPreço\tRequisito\n");
    for (new i = 0; i < sizeof StyleList; i++)
    {
        if (P[playerid][pStyles] & (1 << i))
            format(line, sizeof line, "{7CFC00}%s\t{7CFC00}aprendido\t-\n", StyleList[i][sName]);
        else
            format(line, sizeof line, "{FFFFFF}%s\t%d coins\t%d reputação\n", StyleList[i][sName], StyleList[i][sPrice], StyleList[i][sMinRep]);
        strcat(str, line);
    }
    ShowPlayerDialog(playerid, DLG_DOJO_ESTILO, DIALOG_STYLE_TABLIST_HEADERS, "Dojo - Estilos de luta", str, "Aprender", "Voltar");
    return 1;
}

stock StyleName(style)
{
    new s[24] = "Rua (padrão)";
    for (new i = 0; i < sizeof StyleList; i++) if (StyleList[i][sStyle] == style) { format(s, sizeof s, "%s", StyleList[i][sName]); break; }
    return s;
}

stock Cmd_Estilo(playerid)
{
    if (P[playerid][pTaiman] != INVALID_PLAYER_ID) return SendClientMessage(playerid, COR_ERRO, "Não dá para trocar de estilo no meio de um Taiman."), 1;
    new str[400], line[64];
    for (new i = 0; i < sizeof StyleList; i++)
    {
        new bool:has = (P[playerid][pStyles] & (1 << i)) != 0;
        format(line, sizeof line, "%s%s%s\n", has ? ("{FFFFFF}") : ("{777777}[não aprendido] "), StyleList[i][sName],
            (StyleList[i][sStyle] == P[playerid][pStyle]) ? (" {7CFC00}(atual)") : (""));
        strcat(str, line);
    }
    ShowPlayerDialog(playerid, DLG_ESTILO, DIALOG_STYLE_LIST, "Escolha seu estilo de luta", str, "Usar", "Fechar");
    return 1;
}

// ============================================================================
//  COFRE DA GANGUE / RENDA DE TERRITÓRIO
// ============================================================================
stock PayTerritoryIncome()
{
    new count[MAX_GANGS];
    for (new t = 0; t < MAX_TERR; t++) if (tOwner[t] != NO_GANG) count[tOwner[t]]++;
    for (new g = 0; g < MAX_GANGS; g++)
    {
        if (count[g] == 0) continue;
        new amount = count[g] * TERR_INCOME_AMOUNT;
        gBank[g] += amount;
        SaveGang(g);
        new msg[144];
        format(msg, sizeof msg, "[COFRE] Os %d territórios da gangue renderam %d coins. Cofre: %d coins.", count[g], amount, gBank[g]);
        GangMsg(g, COR_OK, msg);
    }
}

stock Cmd_Cofre(playerid)
{
    new g = P[playerid][pGang];
    if (g == NO_GANG) return SendClientMessage(playerid, COR_ERRO, "Você não está em uma gangue."), 1;
    new terr = CountGangTerritories(g);
    SendClientMessage(playerid, GangInfo[g][gColor], "[COFRE %s] Saldo: %d coins | Renda: %d coins a cada %d min (%d territórios).",
        GangInfo[g][gTag], gBank[g], terr * TERR_INCOME_AMOUNT, TERR_INCOME_INTERVAL / 60, terr);
    SendClientMessage(playerid, COR_CINZA, "/depositar [coins] - qualquer membro | /sacar [coins] - Líder/Vice-Líder | Compras de vagas usam o cofre.");
    return 1;
}

stock Cmd_Depositar(playerid, const text[], idx)
{
    new g = P[playerid][pGang];
    if (g == NO_GANG) return SendClientMessage(playerid, COR_ERRO, "Você não está em uma gangue."), 1;
    new p1[64];
    p1 = strtok(text, idx);
    new amount = strval(p1);
    if (!IsNumeric(p1) || amount <= 0) return SendClientMessage(playerid, COR_CINZA, "Uso: /depositar [coins]"), 1;
    if (P[playerid][pCoins] < amount) return SendClientMessage(playerid, COR_ERRO, "Você só tem %d coins.", P[playerid][pCoins]), 1;
    P[playerid][pCoins] -= amount;
    gBank[g] += amount;
    SavePlayer(playerid);
    SaveGang(g);
    new msg[144];
    format(msg, sizeof msg, "[COFRE] %s depositou %d coins. Cofre: %d coins.", GetName(playerid), amount, gBank[g]);
    GangMsg(g, COR_OK, msg);
    AddLog("cofre", msg);
    return 1;
}

stock Cmd_Sacar(playerid, const text[], idx)
{
    new g = P[playerid][pGang];
    if (g == NO_GANG || P[playerid][pRank] < RANK_VICELIDER) return SendClientMessage(playerid, COR_ERRO, "Só o Líder ou Vice-Líder pode sacar do cofre."), 1;
    new p1[64];
    p1 = strtok(text, idx);
    new amount = strval(p1);
    if (!IsNumeric(p1) || amount <= 0) return SendClientMessage(playerid, COR_CINZA, "Uso: /sacar [coins]"), 1;
    if (gBank[g] < amount) return SendClientMessage(playerid, COR_ERRO, "O cofre só tem %d coins.", gBank[g]), 1;
    gBank[g] -= amount;
    P[playerid][pCoins] += amount;
    SavePlayer(playerid);
    SaveGang(g);
    new msg[144];
    format(msg, sizeof msg, "[COFRE] %s sacou %d coins. Cofre: %d coins.", GetName(playerid), amount, gBank[g]);
    GangMsg(g, COR_AVISO, msg);
    AddLog("cofre", msg);
    return 1;
}

// ============================================================================
//  RECOMPENSAS (BOUNTY)
// ============================================================================
stock Cmd_Recompensa(playerid, const text[], idx)
{
    new p1[64], p2[64];
    p1 = strtok(text, idx);
    p2 = strtok(text, idx);
    new target = FindPlayer(p1), amount = strval(p2);
    if (target == INVALID_PLAYER_ID || !P[target][pLogged] || !IsNumeric(p2))
        return SendClientMessage(playerid, COR_CINZA, "Uso: /recompensa [id] [coins] (%d a %d)", MIN_BOUNTY, MAX_BOUNTY), 1;
    if (target == playerid) return SendClientMessage(playerid, COR_ERRO, "Você não pode colocar recompensa em si mesmo."), 1;
    if (amount < MIN_BOUNTY || amount > MAX_BOUNTY) return SendClientMessage(playerid, COR_ERRO, "O valor deve ser entre %d e %d coins.", MIN_BOUNTY, MAX_BOUNTY), 1;
    if (P[playerid][pGang] != NO_GANG && P[playerid][pGang] == P[target][pGang]) return SendClientMessage(playerid, COR_ERRO, "Não se coloca preço na cabeça de um irmão."), 1;
    if (P[playerid][pCoins] < amount) return SendClientMessage(playerid, COR_ERRO, "Você só tem %d coins.", P[playerid][pCoins]), 1;

    P[playerid][pCoins] -= amount;
    P[target][pBounty] += amount;
    SavePlayer(playerid);
    SavePlayer(target);
    SendClientMessageToAll(COR_AVISO, "[RECOMPENSA] Alguém colocou %d coins pela cabeça de %s! Total: %d coins.", amount, GetName(target), P[target][pBounty]);
    new lg[128];
    format(lg, sizeof lg, "%s colocou %d coins em %s", GetName(playerid), amount, GetName(target));
    AddLog("bounty", lg);
    return 1;
}

stock Cmd_Recompensas(playerid)
{
    new str[1500], line[80], c = 0;
    strcat(str, "Jogador\tGangue\tRecompensa\n");
    for (new i = 0; i < MAX_PLAYERS; i++)
    {
        if (!IsPlayerConnected(i) || !P[i][pLogged] || P[i][pBounty] <= 0) continue;
        new g = P[i][pGang];
        new tag[10] = "-";
        if (g != NO_GANG) format(tag, sizeof tag, "%s", GangInfo[g][gTag]);
        format(line, sizeof line, "%s (%d)\t%s\t{FFB000}%d coins\n", GetName(i), i, tag, P[i][pBounty]);
        if (strlen(str) + strlen(line) < sizeof str) strcat(str, line);
        c++;
    }
    if (!c) return SendClientMessage(playerid, COR_CINZA, "Nenhum jogador online com recompensa pela cabeça."), 1;
    ShowPlayerDialog(playerid, DLG_INFO, DIALOG_STYLE_TABLIST_HEADERS, "Procurados", str, "Fechar", "");
    return 1;
}

// ============================================================================
//  TRÉGUAS ENTRE GANGUES
// ============================================================================
stock CheckTruces(now)
{
    for (new a = 0; a < MAX_GANGS; a++)
    {
        for (new b = a + 1; b < MAX_GANGS; b++)
        {
            if (gTruce[a][b] != 0 && gTruce[a][b] <= now)
            {
                SetTruce(a, b, 0);
                SendClientMessageToAll(COR_AVISO, "[TRÉGUA] A trégua entre %s e %s terminou. As ruas voltam a ferver.", GangInfo[a][gName], GangInfo[b][gName]);
            }
        }
    }
}

stock Cmd_Tregua(playerid, const text[], idx)
{
    new g = P[playerid][pGang];
    if (g == NO_GANG || P[playerid][pRank] < RANK_VICELIDER) return SendClientMessage(playerid, COR_ERRO, "Só o Líder ou Vice-Líder negocia tréguas."), 1;
    new p1[64];
    p1 = strtok(text, idx);
    if (!IsNumeric(p1)) return SendClientMessage(playerid, COR_CINZA, "Uso: /tregua [id da gangue 0-7] (veja /gangues)"), 1;
    new o = strval(p1);
    if (o < 0 || o >= MAX_GANGS || o == g) return SendClientMessage(playerid, COR_ERRO, "Gangue inválida."), 1;
    if (HasTruce(g, o)) return SendClientMessage(playerid, COR_ERRO, "Vocês já estão em trégua."), 1;
    for (new t = 0; t < MAX_TERR; t++)
        if (wActive[t] && ((wAtt[t] == g && wDef[t] == o) || (wAtt[t] == o && wDef[t] == g)))
            return SendClientMessage(playerid, COR_ERRO, "Não dá para negociar com uma guerra em andamento entre vocês."), 1;

    new bool:online = false;
    for (new i = 0; i < MAX_PLAYERS; i++)
        if (IsPlayerConnected(i) && P[i][pLogged] && P[i][pGang] == o && P[i][pRank] >= RANK_VICELIDER) { online = true; break; }
    if (!online) return SendClientMessage(playerid, COR_ERRO, "Nenhum Líder/Vice-Líder da %s está online.", GangInfo[o][gName]), 1;

    gTruceReq[o] = g;
    SendClientMessage(playerid, COR_OK, "Proposta de trégua enviada para a %s.", GangInfo[o][gName]);
    for (new i = 0; i < MAX_PLAYERS; i++)
    {
        if (IsPlayerConnected(i) && P[i][pLogged] && P[i][pGang] == o && P[i][pRank] >= RANK_VICELIDER)
            SendClientMessage(i, GangInfo[g][gColor], "[TRÉGUA] %s (%s) propõe uma trégua de %d horas. Use /aceitartregua.", GetName(playerid), GangInfo[g][gName], TRUCE_DURATION / 3600);
    }
    return 1;
}

stock Cmd_AceitarTregua(playerid)
{
    new g = P[playerid][pGang];
    if (g == NO_GANG || P[playerid][pRank] < RANK_VICELIDER) return SendClientMessage(playerid, COR_ERRO, "Só o Líder ou Vice-Líder aceita tréguas."), 1;
    new o = gTruceReq[g];
    if (o == NO_GANG) return SendClientMessage(playerid, COR_ERRO, "Não há propostas de trégua pendentes."), 1;
    gTruceReq[g] = NO_GANG;
    SetTruce(g, o, gettime() + TRUCE_DURATION);
    SendClientMessageToAll(COR_OK, "[TRÉGUA] %s e %s apertaram as mãos: trégua de %d horas!", GangInfo[g][gName], GangInfo[o][gName], TRUCE_DURATION / 3600);
    new lg[128];
    format(lg, sizeof lg, "Trégua %s x %s aceita por %s", GangInfo[g][gTag], GangInfo[o][gTag], GetName(playerid));
    AddLog("tregua", lg);
    return 1;
}

stock Cmd_QuebrarTregua(playerid, const text[], idx)
{
    new g = P[playerid][pGang];
    if (g == NO_GANG || P[playerid][pRank] != RANK_LIDER) return SendClientMessage(playerid, COR_ERRO, "Só o Líder pode quebrar uma trégua."), 1;
    new p1[64];
    p1 = strtok(text, idx);
    if (!IsNumeric(p1)) return SendClientMessage(playerid, COR_CINZA, "Uso: /quebrartregua [id da gangue]"), 1;
    new o = strval(p1);
    if (o < 0 || o >= MAX_GANGS || !HasTruce(g, o)) return SendClientMessage(playerid, COR_ERRO, "Vocês não estão em trégua com essa gangue."), 1;
    SetTruce(g, o, 0);
    gRep[g] -= TRUCE_BREAK_PENALTY;
    if (gRep[g] < 0) gRep[g] = 0;
    SaveGang(g);
    SendClientMessageToAll(COR_ERRO, "[TRAIÇÃO] A %s quebrou a trégua com a %s! (-%d reputação da gangue)", GangInfo[g][gName], GangInfo[o][gName], TRUCE_BREAK_PENALTY);
    return 1;
}

stock Cmd_Treguas(playerid)
{
    new now = gettime(), c = 0;
    SendClientMessage(playerid, COR_INFO, "=== Tréguas ativas ===");
    for (new a = 0; a < MAX_GANGS; a++)
    {
        for (new b = a + 1; b < MAX_GANGS; b++)
        {
            if (gTruce[a][b] > now)
            {
                SendClientMessage(playerid, COR_BRANCO, "%s x %s - restam %d min", GangInfo[a][gName], GangInfo[b][gName], ((gTruce[a][b] - now) / 60) + 1);
                c++;
            }
        }
    }
    if (!c) SendClientMessage(playerid, COR_CINZA, "Nenhuma. Todos contra todos.");
    return 1;
}

// ============================================================================
//  CORRIDA BOSOZOKU
// ============================================================================
stock Race_SetCP(playerid)
{
    new c = P[playerid][pRaceCP], last = sizeof RaceCP - 1;
    if (c < last)
        SetPlayerRaceCheckpoint(playerid, CP_TYPE_GROUND_NORMAL, RaceCP[c][0], RaceCP[c][1], RaceCP[c][2], RaceCP[c + 1][0], RaceCP[c + 1][1], RaceCP[c + 1][2], 8.0);
    else
        SetPlayerRaceCheckpoint(playerid, CP_TYPE_GROUND_FINISH, RaceCP[c][0], RaceCP[c][1], RaceCP[c][2], 0.0, 0.0, 0.0, 8.0);
}

// mode: 0 = desconectou, 1 = morreu, 2 = vivo (volta ao spawn)
stock Race_Leave(playerid, mode)
{
    if (P[playerid][pRaceJoined] && !rRunning)
    {
        P[playerid][pRaceJoined] = false;
        return;
    }
    P[playerid][pRaceJoined] = false;
    if (P[playerid][pRaceCP] == -1) return;

    P[playerid][pRaceCP] = -1;
    rRacers--;
    if (mode != 0) DisablePlayerRaceCheckpoint(playerid);
    if (P[playerid][pRaceBike] != INVALID_VEHICLE_ID)
    {
        DestroyVehicle(P[playerid][pRaceBike]);
        P[playerid][pRaceBike] = INVALID_VEHICLE_ID;
    }
    if (mode == 2)
    {
        TogglePlayerControllable(playerid, true);
        SetupSpawn(playerid);
        SpawnPlayer(playerid);
    }
}

stock Cmd_Corrida(playerid)
{
    if (AdminLevel(playerid) < 2) return SendClientMessage(playerid, COR_ERRO, "Sem permissão."), 1;
    if (rOpen || rRunning) return SendClientMessage(playerid, COR_ERRO, "Já existe uma corrida aberta ou em andamento."), 1;
    rOpen = true;
    SetTimer("Race_Start", RACE_JOIN_TIME * 1000, false);
    SendClientMessageToAll(COR_CORRIDA, "[CORRIDA] Uma corrida BOSOZOKU vai começar em %d segundos! Use /entrarcorrida para participar.", RACE_JOIN_TIME);
    SendClientMessageToAll(COR_CORRIDA, "[CORRIDA] Rota: Unity > Idlewood > Willowfield > Ganton > East LS > Jefferson > Commerce > Unity. Prêmios: 20/12/6 coins.");
    return 1;
}

stock Cmd_EntrarCorrida(playerid)
{
    if (!rOpen) return SendClientMessage(playerid, COR_ERRO, "Não há inscrições abertas para corrida."), 1;
    if (P[playerid][pRaceJoined]) return SendClientMessage(playerid, COR_ERRO, "Você já está inscrito."), 1;
    if (IsBusy(playerid) || !P[playerid][pSpawned]) return SendClientMessage(playerid, COR_ERRO, "Você não pode entrar agora."), 1;
    P[playerid][pRaceJoined] = true;
    SendClientMessage(playerid, COR_CORRIDA, "[CORRIDA] Inscrição confirmada! Aguarde a largada. (/saircorrida para desistir)");
    return 1;
}

stock Cmd_SairCorrida(playerid)
{
    if (!P[playerid][pRaceJoined] && P[playerid][pRaceCP] == -1) return SendClientMessage(playerid, COR_ERRO, "Você não está em uma corrida."), 1;
    Race_Leave(playerid, 2);
    SendClientMessage(playerid, COR_CORRIDA, "[CORRIDA] Você desistiu da corrida.");
    return 1;
}

public Race_Start()
{
    rOpen = false;
    new list[MAX_PLAYERS], n = 0;
    for (new i = 0; i < MAX_PLAYERS; i++)
    {
        if (!IsPlayerConnected(i) || !P[i][pRaceJoined]) continue;
        P[i][pRaceJoined] = false;
        if (!P[i][pSpawned] || P[i][pTaiman] != INVALID_PLAYER_ID || P[i][pTrainEnd] != 0) continue;
        list[n++] = i;
    }
    if (n < RACE_MIN_PLAYERS)
    {
        SendClientMessageToAll(COR_CORRIDA, "[CORRIDA] Cancelada: são necessários pelo menos %d pilotos.", RACE_MIN_PLAYERS);
        return 1;
    }

    new Float:a = 270.0; // largada virada para o leste
    for (new k = 0; k < n; k++)
    {
        new p = list[k];
        if (IsPlayerInAnyVehicle(p)) RemovePlayerFromVehicle(p);
        new Float:x = RaceCP[0][0] - float(k / 4) * 4.0, Float:y = RaceCP[0][1] + float(k % 4) * 3.0 - 4.5;
        SetPlayerVirtualWorld(p, RACE_VW);
        SetPlayerInterior(p, 0);
        new c = (P[p][pGang] != NO_GANG) ? GangInfo[P[p][pGang]][gBikeColor] : 1;
        P[p][pRaceBike] = CreateVehicle(463, x, y, RaceCP[0][2] + 0.5, a, c, c, -1);
        SetVehicleVirtualWorld(P[p][pRaceBike], RACE_VW);
        PutPlayerInVehicle(p, P[p][pRaceBike], 0);
        TogglePlayerControllable(p, false);
        P[p][pRaceCP] = 1;
        GameTextForPlayer(p, "~b~BOSOZOKU~n~~w~3...", 3000, 3);
    }
    rRacers = n;
    rFinishPos = 0;
    rRunning = true;
    rTimer = RACE_MAX_TIME;
    SendClientMessageToAll(COR_CORRIDA, "[CORRIDA] %d pilotos alinhados na largada!", n);
    SetTimer("Race_Go", 3000, false);
    return 1;
}

public Race_Go()
{
    if (!rRunning) return 0;
    for (new i = 0; i < MAX_PLAYERS; i++)
    {
        if (!IsPlayerConnected(i) || P[i][pRaceCP] == -1) continue;
        TogglePlayerControllable(i, true);
        GameTextForPlayer(i, "~g~VAI!", 1500, 3);
        Race_SetCP(i);
    }
    return 1;
}

stock Race_End()
{
    rRunning = false;
    for (new i = 0; i < MAX_PLAYERS; i++)
    {
        if (!IsPlayerConnected(i) || P[i][pRaceCP] == -1) continue;
        SendClientMessage(i, COR_CORRIDA, "[CORRIDA] Tempo esgotado.");
        Race_Leave(i, 2);
    }
    rRacers = 0;
    SendClientMessageToAll(COR_CORRIDA, "[CORRIDA] A corrida bosozoku terminou!");
}

stock Cmd_CancelarCorrida(playerid)
{
    if (AdminLevel(playerid) < 2) return SendClientMessage(playerid, COR_ERRO, "Sem permissão."), 1;
    if (rOpen)
    {
        rOpen = false;
        for (new i = 0; i < MAX_PLAYERS; i++) P[i][pRaceJoined] = false;
        SendClientMessageToAll(COR_CORRIDA, "[CORRIDA] As inscrições foram canceladas por um administrador.");
        return 1;
    }
    if (rRunning) { Race_End(); return 1; }
    return SendClientMessage(playerid, COR_ERRO, "Não há corrida ativa."), 1;
}

// ============================================================================
//  RANKINGS / DIÁRIO
// ============================================================================
stock Cmd_Top(playerid, const text[], idx)
{
    new p1[64], col[16], title[48];
    p1 = strtok(text, idx);
    if (!strcmp(p1, "abates", true))      { col = "kills";    title = "Top 10 - Abates"; }
    else if (!strcmp(p1, "tempo", true))  { col = "playtime"; title = "Top 10 - Tempo nas ruas"; }
    else if (!strcmp(p1, "forca", true))  { col = "forca";    title = "Top 10 - Força"; }
    else                                  { col = "rep";      title = "Top 10 - Reputação"; }

    // salva os online para o ranking ficar atualizado
    for (new i = 0; i < MAX_PLAYERS; i++) if (IsPlayerConnected(i)) SavePlayer(i);

    new q[160];
    format(q, sizeof q, "SELECT name, %s, gang FROM players ORDER BY %s DESC LIMIT 10", col, col);
    new DBResult:r = DB_ExecuteQuery(gDB, q);
    if (r == DBResult:0) return 1;
    new str[1200], line[96], name[MAX_PLAYER_NAME + 1], rows = DB_GetRowCount(r);
    strcat(str, "#\tJogador\tGangue\tValor\n");
    for (new i = 0; i < rows; i++)
    {
        DB_GetFieldString(r, 0, name, sizeof name);
        new v = DB_GetFieldInt(r, 1), g = DB_GetFieldInt(r, 2), vs[24];
        if (!strcmp(col, "playtime")) FormatTime(v, vs, sizeof vs);
        else format(vs, sizeof vs, "%d", v);
        new tag[10] = "-";
        if (g >= 0 && g < MAX_GANGS) format(tag, sizeof tag, "%s", GangInfo[g][gTag]);
        format(line, sizeof line, "%d\t%s\t%s\t%s\n", i + 1, name, tag, vs);
        strcat(str, line);
        DB_SelectNextRow(r);
    }
    DB_FreeResultSet(r);
    ShowPlayerDialog(playerid, DLG_INFO, DIALOG_STYLE_TABLIST_HEADERS, title, str, "Fechar", "");
    SendClientMessage(playerid, COR_CINZA, "Outros rankings: /top [rep | abates | tempo | forca]");
    return 1;
}

stock Cmd_TopGangues(playerid)
{
    new order[MAX_GANGS];
    for (new g = 0; g < MAX_GANGS; g++) order[g] = g;
    for (new a = 0; a < MAX_GANGS - 1; a++)
        for (new b = 0; b < MAX_GANGS - 1 - a; b++)
            if (gRep[order[b]] < gRep[order[b + 1]]) { new tmp = order[b]; order[b] = order[b + 1]; order[b + 1] = tmp; }

    new str[1400], line[160], q[96];
    strcat(str, "#\tGangue\tReputação\tTerritórios / Membros\n");
    for (new k = 0; k < MAX_GANGS; k++)
    {
        new g = order[k];
        format(q, sizeof q, "SELECT COUNT(*) FROM players WHERE gang=%d", g);
        format(line, sizeof line, "%d\t{%06x}%s\t{FFFFFF}%d\t%d / %d\n", k + 1, GangInfo[g][gColor] >>> 8, GangInfo[g][gName], gRep[g], CountGangTerritories(g), DBCount(q));
        strcat(str, line);
    }
    ShowPlayerDialog(playerid, DLG_INFO, DIALOG_STYLE_TABLIST_HEADERS, "Ranking das Gangues", str, "Fechar", "");
    return 1;
}

stock Cmd_Diario(playerid)
{
    new now = gettime(), left = 86400 - (now - P[playerid][pLastDaily]);
    if (left > 0) return SendClientMessage(playerid, COR_ERRO, "Você já pegou sua recompensa. Volte em %dh %02dmin.", left / 3600, (left % 3600) / 60), 1;
    new bonus = 0, g = P[playerid][pGang];
    if (g != NO_GANG) bonus = CountGangTerritories(g);
    P[playerid][pCoins] += DAILY_REWARD + bonus;
    P[playerid][pLastDaily] = now;
    SavePlayer(playerid);
    if (bonus > 0) SendClientMessage(playerid, COR_OK, "Recompensa diária: +%d coins (+%d de bônus pelos territórios da gangue). Saldo: %d.", DAILY_REWARD, bonus, P[playerid][pCoins]);
    else SendClientMessage(playerid, COR_OK, "Recompensa diária: +%d coins. Saldo: %d.", DAILY_REWARD, P[playerid][pCoins]);
    return 1;
}

// ============================================================================
//  GERENCIAMENTO DE GANGUE
// ============================================================================
stock JoinGang(playerid, g, rank, div)
{
    P[playerid][pGang] = g;
    P[playerid][pRank] = rank;
    P[playerid][pDiv] = div;
    SavePlayer(playerid);
    ApplyGangLook(playerid);
    SetupSpawn(playerid);
}

stock RemoveFromGang(playerid)
{
    P[playerid][pGang] = NO_GANG;
    P[playerid][pRank] = RANK_MEMBRO;
    P[playerid][pDiv] = 0;
    SavePlayer(playerid);
    ApplyGangLook(playerid);
    SetPlayerSkin(playerid, 2);
    SetupSpawn(playerid);
}

stock TrySetRank(actor, target, rank, div)
{
    new g = P[actor][pGang];
    if (!IsPlayerConnected(target) || !P[target][pLogged] || P[target][pGang] != g)
        return SendClientMessage(actor, COR_ERRO, "Esse jogador não está mais na sua gangue."), 0;
    if (target == actor)
        return SendClientMessage(actor, COR_ERRO, "Você não pode mudar o próprio cargo."), 0;

    new ap = PlayerPower(actor), tp = PlayerPower(target), np = RankPower(rank, div);
    if (ap <= tp)
        return SendClientMessage(actor, COR_ERRO, "Você não tem autoridade sobre esse membro."), 0;
    if (ap <= np)
        return SendClientMessage(actor, COR_ERRO, "Você não pode nomear alguém para um cargo igual ou acima do seu."), 0;
    if (P[actor][pRank] == RANK_CAPITAO && (div != P[actor][pDiv] || P[target][pDiv] != P[actor][pDiv]))
        return SendClientMessage(actor, COR_ERRO, "Capitães só comandam a própria divisão."), 0;
    if (P[target][pRank] == rank && P[target][pDiv] == div)
        return SendClientMessage(actor, COR_ERRO, "Ele já ocupa esse cargo."), 0;

    if (rank != RANK_MEMBRO)
    {
        if (PositionTaken(g, rank, div, P[target][pID]))
            return SendClientMessage(actor, COR_ERRO, "Esse cargo já está ocupado. Rebaixe o atual ocupante primeiro."), 0;
    }
    else if (CountDivMembers(g, div, P[target][pID]) >= DivCapacity(g, div))
    {
        return SendClientMessage(actor, COR_ERRO, "A %d° Divisão está lotada (%d vagas). Compre mais vagas na /loja.", div, DivCapacity(g, div)), 0;
    }

    new bool:promo = np > tp;
    P[target][pRank] = rank;
    P[target][pDiv] = div;
    SavePlayer(target);

    new msg[144];
    format(msg, sizeof msg, "[%s] %s foi %s para %s (%s) por %s.", GangInfo[g][gTag], GetName(target),
        promo ? ("promovido") : ("transferido/rebaixado"), RankName(rank, div), RankRomaji(rank), GetName(actor));
    GangMsg(g, GangInfo[g][gColor], msg);
    return 1;
}

stock ShowHierarchy(playerid, g)
{
    new str[2048], line[200], cap[MAX_PLAYER_NAME + 1], vice[MAX_PLAYER_NAME + 1];

    format(str, sizeof str, "{%06x}%s {FFFFFF}(%s)\n{AAAAAA}\"%s\"\n{FFFFFF}Reputação: %d | Territórios: %d\n\n",
        GangInfo[g][gColor] >>> 8, GangInfo[g][gName], GangInfo[g][gAnime], GangInfo[g][gMotto], gRep[g], CountGangTerritories(g));

    if (!GetHolderName(g, RANK_LIDER, 0, cap, sizeof cap)) cap = "{777777}Vago";
    if (!GetHolderName(g, RANK_VICELIDER, 0, vice, sizeof vice)) vice = "{777777}Vago";
    format(line, sizeof line, "{FFD700}Líder (Socho): {FFFFFF}%s\n{FFD700}Vice-Líder (Fuku-Socho): {FFFFFF}%s\n\n", cap, vice);
    strcat(str, line);

    for (new d = MAX_DIVS; d >= 1; d--)
    {
        if (!GetHolderName(g, RANK_CAPITAO, d, cap, sizeof cap)) cap = "{777777}Vago";
        if (!GetHolderName(g, RANK_VICECAP, d, vice, sizeof vice)) vice = "{777777}Vago";
        format(line, sizeof line, "{%06x}%d° Divisão\n{FFFFFF}  Capitão (Taicho): %s\n{FFFFFF}  Vice-Capitão (Fuku-Taicho): %s\n{FFFFFF}  Membros: %d/%d\n\n",
            GangInfo[g][gColor] >>> 8, d, cap, vice, CountDivMembers(g, d), DivCapacity(g, d));
        strcat(str, line);
    }
    ShowPlayerDialog(playerid, DLG_INFO, DIALOG_STYLE_MSGBOX, "Hierarquia", str, "Fechar", "");
}

// ============================================================================
//  DIALOGS
// ============================================================================
public OnDialogResponse(playerid, dialogid, response, listitem, inputtext[])
{
    switch (dialogid)
    {
        case DLG_LOGIN:
        {
            if (!response) return Kick(playerid), 1;
            if (isnull(inputtext)) return ShowLoginDialog(playerid), 1;
            new hash[65];
            HashPass(inputtext, P[playerid][pSalt], hash, sizeof hash);
            if (strcmp(hash, P[playerid][pPass], false) == 0)
            {
                CompleteLogin(playerid);
            }
            else
            {
                P[playerid][pTries]++;
                if (P[playerid][pTries] >= 3)
                {
                    SendClientMessage(playerid, COR_ERRO, "Senha incorreta 3 vezes. Você foi desconectado.");
                    SetTimerEx("DelayedKick", 500, false, "i", playerid);
                    return 1;
                }
                SendClientMessage(playerid, COR_ERRO, "Senha incorreta (%d/3).", P[playerid][pTries]);
                ShowLoginDialog(playerid);
            }
            return 1;
        }
        case DLG_REGISTER:
        {
            if (!response) return Kick(playerid), 1;
            if (strlen(inputtext) < 4 || strlen(inputtext) > 32)
            {
                ShowPlayerDialog(playerid, DLG_REGISTER, DIALOG_STYLE_PASSWORD, "{FFD700}Kenka no Machi - Registro",
                    "{FF5555}A senha deve ter entre 4 e 32 caracteres.\n\n{FFFFFF}Crie uma senha:", "Registrar", "Sair");
                return 1;
            }
            for (new i = 0; i < 16; i++) P[playerid][pSalt][i] = 'a' + random(26);
            P[playerid][pSalt][16] = EOS;
            HashPass(inputtext, P[playerid][pSalt], P[playerid][pPass], 65);

            new q[256];
            format(q, sizeof q, "INSERT INTO players (name, pass, salt) VALUES ('%q', '%q', '%q')", GetName(playerid), P[playerid][pPass], P[playerid][pSalt]);
            DBExec(q);
            P[playerid][pID] = DBCount("SELECT last_insert_rowid()");
            P[playerid][pGang] = NO_GANG;
            P[playerid][pCoins] = 20;
            SendClientMessage(playerid, COR_OK, "Conta criada! Você ganhou 20 coins de boas-vindas.");
            CompleteLogin(playerid);
            SavePlayer(playerid);
            return 1;
        }
        case DLG_PROMOVER:
        {
            new target = P[playerid][pPromoTarget];
            P[playerid][pPromoTarget] = INVALID_PLAYER_ID;
            if (!response || target == INVALID_PLAYER_ID) return 1;

            new rank, div;
            if (listitem == 0) { rank = RANK_VICELIDER; div = 0; }
            else if (listitem >= 1 && listitem <= 12)
            {
                new idx = listitem - 1;
                div = MAX_DIVS - (idx / 2);
                rank = (idx % 2 == 0) ? RANK_CAPITAO : RANK_VICECAP;
            }
            else if (listitem >= 13 && listitem <= 18)
            {
                rank = RANK_MEMBRO;
                div = MAX_DIVS - (listitem - 13);
            }
            else return 1;
            TrySetRank(playerid, target, rank, div);
            return 1;
        }
        case DLG_LOJA:
        {
            if (!response) return 1;
            if (listitem == 0 || listitem == 1)
            {
                if (P[playerid][pRank] < RANK_VICELIDER)
                    return SendClientMessage(playerid, COR_ERRO, "Só o Líder ou Vice-Líder pode comprar vagas para a gangue."), 1;
                P[playerid][pLojaItem] = listitem;
                new str[512], line[64], g = P[playerid][pGang];
                for (new d = MAX_DIVS; d >= 1; d--)
                {
                    format(line, sizeof line, "%d° Divisão (%d/%d vagas)\n", d, CountDivMembers(g, d), DivCapacity(g, d));
                    strcat(str, line);
                }
                ShowPlayerDialog(playerid, DLG_LOJA_DIV, DIALOG_STYLE_LIST, "Escolha a divisão", str, "Comprar", "Voltar");
            }
            else if (listitem == 2)
            {
                if (P[playerid][pKatana]) return SendClientMessage(playerid, COR_ERRO, "Você já tem a katana liberada."), 1;
                if (P[playerid][pCoins] < PRICE_KATANA) return SendClientMessage(playerid, COR_ERRO, "Coins insuficientes (%d/%d).", P[playerid][pCoins], PRICE_KATANA), 1;
                P[playerid][pCoins] -= PRICE_KATANA;
                P[playerid][pKatana] = true;
                SavePlayer(playerid);
                SendClientMessage(playerid, COR_OK, "Katana liberada no seu /arsenal permanentemente!");
            }
            return 1;
        }
        case DLG_LOJA_DIV:
        {
            if (!response) return Cmd_Loja(playerid), 1;
            new g = P[playerid][pGang];
            if (g == NO_GANG || P[playerid][pRank] < RANK_VICELIDER) return 1;
            new div = MAX_DIVS - listitem;
            if (div < 1 || div > MAX_DIVS) return 1;
            new amount = (P[playerid][pLojaItem] == 0) ? 5 : 10;
            new price = (P[playerid][pLojaItem] == 0) ? PRICE_SLOTS5 : PRICE_SLOTS10;
            new bool:fromBank = gBank[g] >= price;
            if (!fromBank && P[playerid][pCoins] < price)
                return SendClientMessage(playerid, COR_ERRO, "Nem o cofre (%d) nem você (%d) têm os %d coins necessários.", gBank[g], P[playerid][pCoins], price), 1;

            if (fromBank) gBank[g] -= price;
            else P[playerid][pCoins] -= price;
            gExtra[g][div] += amount;
            SaveGang(g);
            SavePlayer(playerid);
            new msg[144];
            format(msg, sizeof msg, "[%s] %s comprou +%d vagas para a %d° Divisão (%s). Capacidade: %d.", GangInfo[g][gTag], GetName(playerid), amount, div,
                fromBank ? ("pago pelo cofre") : ("pago do bolso"), DivCapacity(g, div));
            GangMsg(g, COR_OK, msg);
            return 1;
        }
        case DLG_ARSENAL:
        {
            if (!response) return 1;
            if (listitem < 0 || listitem >= sizeof MeleeList) return 1;
            if (!IsNearHQ(playerid)) return SendClientMessage(playerid, COR_ERRO, "Você precisa estar no QG."), 1;
            new bool:ok = P[playerid][pRank] >= MeleeList[listitem][mMinRank];
            if (MeleeList[listitem][mWeapon] == 8 && P[playerid][pKatana]) ok = true;
            if (!ok) return SendClientMessage(playerid, COR_ERRO, "Seu cargo não permite essa arma."), 1;
            GivePlayerWeapon(playerid, WEAPON:MeleeList[listitem][mWeapon], 1);
            SendClientMessage(playerid, COR_OK, "Você pegou: %s.", MeleeList[listitem][mName]);
            return 1;
        }
        case DLG_DOJO:
        {
            if (!response) return 1;
            if (listitem == 0 || listitem == 1) StartTraining(playerid, listitem);
            else if (listitem == 2) ShowStyleShop(playerid);
            return 1;
        }
        case DLG_DOJO_ESTILO:
        {
            if (!response) return Cmd_Dojo(playerid), 1;
            if (listitem < 0 || listitem >= sizeof StyleList) return 1;
            if (!IsNearDojo(playerid)) return SendClientMessage(playerid, COR_ERRO, "Você saiu do Dojo."), 1;
            if (P[playerid][pStyles] & (1 << listitem)) return SendClientMessage(playerid, COR_ERRO, "Você já domina esse estilo. Use /estilo para equipar."), 1;
            if (P[playerid][pRep] < StyleList[listitem][sMinRep])
                return SendClientMessage(playerid, COR_ERRO, "O mestre não te acha digno ainda: precisa de %d de reputação (você tem %d).", StyleList[listitem][sMinRep], P[playerid][pRep]), 1;
            if (P[playerid][pCoins] < StyleList[listitem][sPrice])
                return SendClientMessage(playerid, COR_ERRO, "Coins insuficientes (%d/%d).", P[playerid][pCoins], StyleList[listitem][sPrice]), 1;
            P[playerid][pCoins] -= StyleList[listitem][sPrice];
            P[playerid][pStyles] |= (1 << listitem);
            P[playerid][pStyle] = StyleList[listitem][sStyle];
            SetPlayerFightingStyle(playerid, FIGHT_STYLE:P[playerid][pStyle]);
            SavePlayer(playerid);
            SendClientMessage(playerid, COR_OK, "[DOJO] Você aprendeu o estilo %s e já está usando!", StyleList[listitem][sName]);
            return 1;
        }
        case DLG_ESTILO:
        {
            if (!response) return 1;
            if (listitem < 0 || listitem >= sizeof StyleList) return 1;
            if (!(P[playerid][pStyles] & (1 << listitem))) return SendClientMessage(playerid, COR_ERRO, "Você ainda não aprendeu esse estilo. Vá ao Dojo (/dojo)."), 1;
            P[playerid][pStyle] = StyleList[listitem][sStyle];
            SetPlayerFightingStyle(playerid, FIGHT_STYLE:P[playerid][pStyle]);
            SavePlayer(playerid);
            SendClientMessage(playerid, COR_OK, "Estilo de luta: %s.", StyleList[listitem][sName]);
            return 1;
        }
        case DLG_SENHA_ATUAL:
        {
            if (!response) return 1;
            new hash[65];
            HashPass(inputtext, P[playerid][pSalt], hash, sizeof hash);
            if (isnull(inputtext) || strcmp(hash, P[playerid][pPass], false) != 0)
                return SendClientMessage(playerid, COR_ERRO, "Senha atual incorreta."), 1;
            ShowPlayerDialog(playerid, DLG_SENHA_NOVA, DIALOG_STYLE_PASSWORD, "Mudar senha", "{FFFFFF}Digite a NOVA senha (4 a 32 caracteres):", "Salvar", "Cancelar");
            return 1;
        }
        case DLG_SENHA_NOVA:
        {
            if (!response) return 1;
            if (strlen(inputtext) < 4 || strlen(inputtext) > 32)
                return ShowPlayerDialog(playerid, DLG_SENHA_NOVA, DIALOG_STYLE_PASSWORD, "Mudar senha", "{FF5555}A senha deve ter entre 4 e 32 caracteres.\n{FFFFFF}Digite a NOVA senha:", "Salvar", "Cancelar"), 1;
            for (new i = 0; i < 16; i++) P[playerid][pSalt][i] = 'a' + random(26);
            P[playerid][pSalt][16] = EOS;
            HashPass(inputtext, P[playerid][pSalt], P[playerid][pPass], 65);
            new q[256];
            format(q, sizeof q, "UPDATE players SET pass='%q', salt='%q' WHERE id=%d", P[playerid][pPass], P[playerid][pSalt], P[playerid][pID]);
            DBExec(q);
            SendClientMessage(playerid, COR_OK, "Senha alterada com sucesso!");
            return 1;
        }
    }
    return 0;
}

// ============================================================================
//  COMANDOS
// ============================================================================
public OnPlayerCommandText(playerid, cmdtext[])
{
    if (!P[playerid][pLogged]) return SendClientMessage(playerid, COR_ERRO, "Faça login primeiro."), 1;

    new tick = GetTickCount();
    if (tick - P[playerid][pLastCmd] < CMD_FLOOD_MS && AdminLevel(playerid) == 0)
        return SendClientMessage(playerid, COR_ERRO, "Aguarde um pouco entre os comandos."), 1;
    P[playerid][pLastCmd] = tick;

    new idx, cmd[64];
    cmd = strtok(cmdtext, idx);

    if (!strcmp(cmd, "/ajuda", true))          return Cmd_Ajuda(playerid);
    if (!strcmp(cmd, "/stats", true))          return Cmd_Stats(playerid, cmdtext, idx);
    if (!strcmp(cmd, "/gangues", true))        return Cmd_Gangues(playerid);
    if (!strcmp(cmd, "/territorios", true))    return Cmd_Territorios(playerid);
    if (!strcmp(cmd, "/hierarquia", true))     return Cmd_Hierarquia(playerid, cmdtext, idx);
    if (!strcmp(cmd, "/membros", true))        return Cmd_Membros(playerid);
    if (!strcmp(cmd, "/g", true))              return Cmd_GangChat(playerid, cmdtext, idx);
    if (!strcmp(cmd, "/d", true))              return Cmd_DivChat(playerid, cmdtext, idx);
    if (!strcmp(cmd, "/convidar", true))       return Cmd_Convidar(playerid, cmdtext, idx);
    if (!strcmp(cmd, "/aceitar", true))        return Cmd_Aceitar(playerid);
    if (!strcmp(cmd, "/recusar", true))        return Cmd_Recusar(playerid);
    if (!strcmp(cmd, "/promover", true))       return Cmd_Promover(playerid, cmdtext, idx);
    if (!strcmp(cmd, "/expulsar", true))       return Cmd_Expulsar(playerid, cmdtext, idx);
    if (!strcmp(cmd, "/sairgangue", true))     return Cmd_SairGangue(playerid);
    if (!strcmp(cmd, "/passarlider", true))    return Cmd_PassarLider(playerid, cmdtext, idx);
    if (!strcmp(cmd, "/invadir", true))        return Cmd_Invadir(playerid);
    if (!strcmp(cmd, "/loja", true))           return Cmd_Loja(playerid);
    if (!strcmp(cmd, "/coins", true))          return SendClientMessage(playerid, COR_INFO, "Você tem %d coins.", P[playerid][pCoins]), 1;
    if (!strcmp(cmd, "/arsenal", true))        return Cmd_Arsenal(playerid);
    if (!strcmp(cmd, "/moto", true))           return Cmd_Moto(playerid);
    if (!strcmp(cmd, "/shukai", true))         return Cmd_Shukai(playerid);
    if (!strcmp(cmd, "/taiman", true))         return Cmd_Taiman(playerid, cmdtext, idx);
    if (!strcmp(cmd, "/aceitartaiman", true))  return Cmd_AceitarTaiman(playerid);
    if (!strcmp(cmd, "/recusartaiman", true))  return Cmd_RecusarTaiman(playerid);
    // v2.0 - jogador
    if (!strcmp(cmd, "/dojo", true))           return Cmd_Dojo(playerid);
    if (!strcmp(cmd, "/estilo", true))         return Cmd_Estilo(playerid);
    if (!strcmp(cmd, "/cofre", true))          return Cmd_Cofre(playerid);
    if (!strcmp(cmd, "/depositar", true))      return Cmd_Depositar(playerid, cmdtext, idx);
    if (!strcmp(cmd, "/sacar", true))          return Cmd_Sacar(playerid, cmdtext, idx);
    if (!strcmp(cmd, "/recompensa", true))     return Cmd_Recompensa(playerid, cmdtext, idx);
    if (!strcmp(cmd, "/recompensas", true))    return Cmd_Recompensas(playerid);
    if (!strcmp(cmd, "/tregua", true))         return Cmd_Tregua(playerid, cmdtext, idx);
    if (!strcmp(cmd, "/aceitartregua", true))  return Cmd_AceitarTregua(playerid);
    if (!strcmp(cmd, "/quebrartregua", true))  return Cmd_QuebrarTregua(playerid, cmdtext, idx);
    if (!strcmp(cmd, "/treguas", true))        return Cmd_Treguas(playerid);
    if (!strcmp(cmd, "/entrarcorrida", true))  return Cmd_EntrarCorrida(playerid);
    if (!strcmp(cmd, "/saircorrida", true))    return Cmd_SairCorrida(playerid);
    if (!strcmp(cmd, "/top", true))            return Cmd_Top(playerid, cmdtext, idx);
    if (!strcmp(cmd, "/topgangues", true))     return Cmd_TopGangues(playerid);
    if (!strcmp(cmd, "/diario", true))         return Cmd_Diario(playerid);
    if (!strcmp(cmd, "/pm", true))             return Cmd_PM(playerid, cmdtext, idx);
    if (!strcmp(cmd, "/reportar", true))       return Cmd_Reportar(playerid, cmdtext, idx);
    if (!strcmp(cmd, "/admins", true))         return Cmd_Admins(playerid);
    if (!strcmp(cmd, "/mudarsenha", true))     return ShowPlayerDialog(playerid, DLG_SENHA_ATUAL, DIALOG_STYLE_PASSWORD, "Mudar senha", "{FFFFFF}Digite sua senha ATUAL:", "Continuar", "Cancelar"), 1;
    // admin
    if (!strcmp(cmd, "/aajuda", true))         return Cmd_AAjuda(playerid);
    if (!strcmp(cmd, "/a", true))              return Cmd_AdminChat(playerid, cmdtext, idx);
    if (!strcmp(cmd, "/kick", true))           return Cmd_Kick(playerid, cmdtext, idx);
    if (!strcmp(cmd, "/ban", true))            return Cmd_Ban(playerid, cmdtext, idx);
    if (!strcmp(cmd, "/banoff", true))         return Cmd_BanOff(playerid, cmdtext, idx);
    if (!strcmp(cmd, "/desbanir", true))       return Cmd_Desbanir(playerid, cmdtext, idx);
    if (!strcmp(cmd, "/mutar", true))          return Cmd_Mutar(playerid, cmdtext, idx);
    if (!strcmp(cmd, "/desmutar", true))       return Cmd_Desmutar(playerid, cmdtext, idx);
    if (!strcmp(cmd, "/congelar", true))       return Cmd_Congelar(playerid, cmdtext, idx, true);
    if (!strcmp(cmd, "/descongelar", true))    return Cmd_Congelar(playerid, cmdtext, idx, false);
    if (!strcmp(cmd, "/ir", true))             return Cmd_Ir(playerid, cmdtext, idx);
    if (!strcmp(cmd, "/trazer", true))         return Cmd_Trazer(playerid, cmdtext, idx);
    if (!strcmp(cmd, "/spec", true))           return Cmd_Spec(playerid, cmdtext, idx);
    if (!strcmp(cmd, "/specoff", true))        return Cmd_SpecOff(playerid);
    if (!strcmp(cmd, "/vida", true))           return Cmd_Vida(playerid, cmdtext, idx);
    if (!strcmp(cmd, "/anunciar", true))       return Cmd_Anunciar(playerid, cmdtext, idx);
    if (!strcmp(cmd, "/corrida", true))        return Cmd_Corrida(playerid);
    if (!strcmp(cmd, "/cancelarcorrida", true)) return Cmd_CancelarCorrida(playerid);
    if (!strcmp(cmd, "/encerrarguerra", true)) return Cmd_EncerrarGuerra(playerid);
    if (!strcmp(cmd, "/setlider", true))       return Cmd_SetLider(playerid, cmdtext, idx);
    if (!strcmp(cmd, "/darcoins", true))       return Cmd_DarCoins(playerid, cmdtext, idx);
    if (!strcmp(cmd, "/setcofre", true))       return Cmd_SetCofre(playerid, cmdtext, idx);
    if (!strcmp(cmd, "/setterritorio", true))  return Cmd_SetTerritorio(playerid, cmdtext, idx);
    if (!strcmp(cmd, "/logs", true))           return Cmd_Logs(playerid);
    if (!strcmp(cmd, "/setadmin", true))       return Cmd_SetAdmin(playerid, cmdtext, idx);

    SendClientMessage(playerid, COR_ERRO, "Comando desconhecido. Use /ajuda.");
    return 1;
}

stock Cmd_Ajuda(playerid)
{
    new str[2400];
    strcat(str, "{FFD700}GERAL\n{FFFFFF}/stats [id] /coins /gangues /territorios /hierarquia /membros\n");
    strcat(str, "/top [rep|abates|tempo|forca] /topgangues /diario /pm [id] [msg] /reportar [id] [motivo] /admins /mudarsenha\n\n");
    strcat(str, "{FFD700}DOJO\n{FFFFFF}/dojo - treinar Força/Resistência e aprender estilos | /estilo - trocar estilo de luta\n\n");
    strcat(str, "{FFD700}COFRE & RECOMPENSAS\n{FFFFFF}/cofre /depositar [coins] /sacar [coins] (Líder/Vice)\n");
    strcat(str, "/recompensa [id] [coins] - preço pela cabeça | /recompensas - procurados online\n\n");
    strcat(str, "{FFD700}TRÉGUAS (Líder/Vice)\n{FFFFFF}/tregua [gangue] /aceitartregua /quebrartregua [gangue] (Líder) /treguas\n\n");
    strcat(str, "{FFD700}CORRIDA BOSOZOKU\n{FFFFFF}/entrarcorrida /saircorrida (quando um admin abrir inscrições)\n\n");
    strcat(str, "{FFD700}GANGUE\n{FFFFFF}/g [msg] - chat da gangue | /d [msg] - chat da divisão\n");
    strcat(str, "/arsenal - armas brancas no QG | /moto - moto bosozoku no QG\n");
    strcat(str, "/aceitar /recusar - convites | /sairgangue\n\n");
    strcat(str, "{FFD700}COMANDO (Capitão+)\n{FFFFFF}/convidar [id] [divisão] | /promover [id] | /expulsar [id]\n");
    strcat(str, "/invadir - declarar guerra no território onde você está (Vice-Capitão+)\n");
    strcat(str, "/shukai - convocar reunião da gangue (Vice-Líder+)\n");
    strcat(str, "/passarlider [id] - passar a liderança (Líder)\n");
    strcat(str, "/loja - vagas extras de divisão e katana\n\n");
    strcat(str, "{FFD700}HONRA\n{FFFFFF}/taiman [id] - desafiar para duelo 1x1 no punho | /aceitartaiman /recusartaiman\n\n");
    strcat(str, "{FF5555}Armas de fogo são PROIBIDAS. 3 avisos = kick.");
    ShowPlayerDialog(playerid, DLG_INFO, DIALOG_STYLE_MSGBOX, "Kenka no Machi - Ajuda", str, "Fechar", "");
    return 1;
}

stock Cmd_Stats(playerid, const text[], idx)
{
    new p1[64], id = playerid;
    p1 = strtok(text, idx);
    if (!isnull(p1))
    {
        id = FindPlayer(p1);
        if (id == INVALID_PLAYER_ID || !P[id][pLogged]) return SendClientMessage(playerid, COR_ERRO, "Jogador não encontrado."), 1;
    }
    new g = P[id][pGang], gname[32], rank[48], tempo[24];
    if (g != NO_GANG) { format(gname, sizeof gname, "%s", GangInfo[g][gName]); format(rank, sizeof rank, "%s", RankName(P[id][pRank], P[id][pDiv])); }
    else { gname = "Sem gangue"; rank = "-"; }
    FormatTime(P[id][pPlaytime], tempo, sizeof tempo);
    new Float:kd = (P[id][pDeaths] > 0) ? (float(P[id][pKills]) / float(P[id][pDeaths])) : float(P[id][pKills]);
    SendClientMessage(playerid, COR_INFO, "== %s == Gangue: %s | Cargo: %s", GetName(id), gname, rank);
    SendClientMessage(playerid, COR_INFO, "Abates: %d | Quedas: %d | K/D: %.2f | Reputação: %d | Tempo nas ruas: %s", P[id][pKills], P[id][pDeaths], kd, P[id][pRep], tempo);
    SendClientMessage(playerid, COR_INFO, "Força: %d/%d | Resistência: %d/%d | Estilo: %s | Recompensa: %d coins", P[id][pForca], MAX_STAT, P[id][pResist], MAX_STAT, StyleName(P[id][pStyle]), P[id][pBounty]);
    if (id == playerid) SendClientMessage(playerid, COR_INFO, "Coins: %d", P[id][pCoins]);
    return 1;
}

stock Cmd_Gangues(playerid)
{
    new str[1600], line[180];
    strcat(str, "Gangue\tOrigem\tOnline\tTerritórios / Rep.\n");
    for (new g = 0; g < MAX_GANGS; g++)
    {
        format(line, sizeof line, "{%06x}%s\t{FFFFFF}%s\t%d\t%d / %d\n", GangInfo[g][gColor] >>> 8, GangInfo[g][gName], GangInfo[g][gAnime],
            CountGangOnline(g), CountGangTerritories(g), gRep[g]);
        strcat(str, line);
    }
    ShowPlayerDialog(playerid, DLG_INFO, DIALOG_STYLE_TABLIST_HEADERS, "Gangues das ruas", str, "Fechar", "");
    return 1;
}

stock Cmd_Territorios(playerid)
{
    new str[1600], line[160];
    strcat(str, "Território\tDono\tStatus\n");
    for (new t = 0; t < MAX_TERR; t++)
    {
        new owner = tOwner[t];
        if (owner != NO_GANG)
            format(line, sizeof line, "%s\t{%06x}%s\t%s\n", TerrInfo[t][tName], GangInfo[owner][gColor] >>> 8, GangInfo[owner][gName], wActive[t] ? ("{FF5555}EM GUERRA") : ("{7CFC00}Calmo"));
        else
            format(line, sizeof line, "%s\t{AAAAAA}Neutro\t%s\n", TerrInfo[t][tName], wActive[t] ? ("{FF5555}EM GUERRA") : ("{7CFC00}Calmo"));
        strcat(str, line);
    }
    ShowPlayerDialog(playerid, DLG_INFO, DIALOG_STYLE_TABLIST_HEADERS, "Territórios", str, "Fechar", "");
    return 1;
}

stock Cmd_Hierarquia(playerid, const text[], idx)
{
    new param[64];
    param = strtok(text, idx);
    new g = P[playerid][pGang];
    if (!isnull(param) && IsNumeric(param)) g = strval(param);
    if (g < 0 || g >= MAX_GANGS) return SendClientMessage(playerid, COR_ERRO, "Uso: /hierarquia [id da gangue 0-7] (sem id = sua gangue)"), 1;
    ShowHierarchy(playerid, g);
    return 1;
}

stock Cmd_Membros(playerid)
{
    new g = P[playerid][pGang];
    if (g == NO_GANG) return SendClientMessage(playerid, COR_ERRO, "Você não está em uma gangue."), 1;
    new str[2048], line[96], c = 0;
    for (new i = 0; i < MAX_PLAYERS; i++)
    {
        if (IsPlayerConnected(i) && P[i][pLogged] && P[i][pGang] == g)
        {
            format(line, sizeof line, "%s (%d) - %s\n", GetName(i), i, RankName(P[i][pRank], P[i][pDiv]));
            if (strlen(str) + strlen(line) < sizeof str) strcat(str, line);
            c++;
        }
    }
    new title[64];
    format(title, sizeof title, "%s - %d online", GangInfo[g][gName], c);
    ShowPlayerDialog(playerid, DLG_INFO, DIALOG_STYLE_MSGBOX, title, str, "Fechar", "");
    return 1;
}

stock Cmd_GangChat(playerid, const text[], idx)
{
    new g = P[playerid][pGang];
    if (g == NO_GANG) return SendClientMessage(playerid, COR_ERRO, "Você não está em uma gangue."), 1;
    new m[128];
    m = strrest(text, idx);
    if (isnull(m)) return SendClientMessage(playerid, COR_CINZA, "Uso: /g [mensagem]"), 1;
    new msg[200];
    format(msg, sizeof msg, "[%s] %s %s: %s", GangInfo[g][gTag], RankName(P[playerid][pRank], P[playerid][pDiv]), GetName(playerid), m);
    GangMsg(g, GangInfo[g][gColor], msg);
    return 1;
}

stock Cmd_DivChat(playerid, const text[], idx)
{
    new g = P[playerid][pGang], d = P[playerid][pDiv];
    if (g == NO_GANG) return SendClientMessage(playerid, COR_ERRO, "Você não está em uma gangue."), 1;
    if (d < 1) return SendClientMessage(playerid, COR_ERRO, "Líder e Vice não pertencem a uma divisão. Use /g."), 1;
    new m[128];
    m = strrest(text, idx);
    if (isnull(m)) return SendClientMessage(playerid, COR_CINZA, "Uso: /d [mensagem]"), 1;
    for (new i = 0; i < MAX_PLAYERS; i++)
    {
        if (IsPlayerConnected(i) && P[i][pLogged] && P[i][pGang] == g && (P[i][pDiv] == d || P[i][pRank] >= RANK_VICELIDER))
            SendClientMessage(i, 0xD2B48CFF, "[%d° DIV] %s: %s", d, GetName(playerid), m);
    }
    return 1;
}

stock Cmd_Convidar(playerid, const text[], idx)
{
    new g = P[playerid][pGang];
    if (g == NO_GANG || P[playerid][pRank] < RANK_CAPITAO)
        return SendClientMessage(playerid, COR_ERRO, "Só Capitães, Vice-Líder e Líder podem recrutar."), 1;

    new p1[64], p2[64];
    p1 = strtok(text, idx);
    p2 = strtok(text, idx);
    new target = FindPlayer(p1);
    if (target == INVALID_PLAYER_ID || !P[target][pLogged])
        return SendClientMessage(playerid, COR_CINZA, "Uso: /convidar [id] [divisão 1-6] (capitães recrutam para a própria divisão)"), 1;
    if (P[target][pGang] != NO_GANG) return SendClientMessage(playerid, COR_ERRO, "Esse jogador já pertence a uma gangue."), 1;

    new div;
    if (P[playerid][pRank] == RANK_CAPITAO) div = P[playerid][pDiv];
    else
    {
        div = strval(p2);
        if (div < 1 || div > MAX_DIVS) return SendClientMessage(playerid, COR_CINZA, "Uso: /convidar [id] [divisão 1-6]"), 1;
    }
    if (CountDivMembers(g, div) >= DivCapacity(g, div))
        return SendClientMessage(playerid, COR_ERRO, "A %d° Divisão está lotada (%d/%d). Compre vagas na /loja.", div, CountDivMembers(g, div), DivCapacity(g, div)), 1;

    P[target][pInvGang] = g;
    P[target][pInvDiv] = div;
    P[target][pInvFrom] = playerid;
    SendClientMessage(playerid, COR_OK, "Você convidou %s para a %d° Divisão da %s.", GetName(target), div, GangInfo[g][gName]);
    SendClientMessage(target, GangInfo[g][gColor], "%s convidou você para a %d° Divisão da %s (%s). Use /aceitar ou /recusar.", GetName(playerid), div, GangInfo[g][gName], GangInfo[g][gAnime]);
    return 1;
}

stock Cmd_Aceitar(playerid)
{
    new g = P[playerid][pInvGang], div = P[playerid][pInvDiv];
    if (g == NO_GANG) return SendClientMessage(playerid, COR_ERRO, "Você não tem convites pendentes."), 1;
    P[playerid][pInvGang] = NO_GANG;
    if (P[playerid][pGang] != NO_GANG) return SendClientMessage(playerid, COR_ERRO, "Você já está em uma gangue."), 1;
    if (CountDivMembers(g, div) >= DivCapacity(g, div)) return SendClientMessage(playerid, COR_ERRO, "A divisão lotou antes de você aceitar."), 1;

    JoinGang(playerid, g, RANK_MEMBRO, div);
    new msg[144];
    format(msg, sizeof msg, "[%s] %s entrou para a %d° Divisão. Yoroshiku!", GangInfo[g][gTag], GetName(playerid), div);
    GangMsg(g, GangInfo[g][gColor], msg);
    SendClientMessage(playerid, COR_INFO, "Lema: \"%s\". Vá ao QG e use /arsenal.", GangInfo[g][gMotto]);
    return 1;
}

stock Cmd_Recusar(playerid)
{
    if (P[playerid][pInvGang] == NO_GANG) return SendClientMessage(playerid, COR_ERRO, "Você não tem convites pendentes."), 1;
    new from = P[playerid][pInvFrom];
    if (from != INVALID_PLAYER_ID && IsPlayerConnected(from)) SendClientMessage(from, COR_AVISO, "%s recusou seu convite.", GetName(playerid));
    P[playerid][pInvGang] = NO_GANG;
    SendClientMessage(playerid, COR_CINZA, "Convite recusado.");
    return 1;
}

stock Cmd_Promover(playerid, const text[], idx)
{
    new g = P[playerid][pGang];
    if (g == NO_GANG || P[playerid][pRank] < RANK_CAPITAO)
        return SendClientMessage(playerid, COR_ERRO, "Só Capitães, Vice-Líder e Líder podem mudar cargos."), 1;
    new p1[64];
    p1 = strtok(text, idx);
    new target = FindPlayer(p1);
    if (target == INVALID_PLAYER_ID || !P[target][pLogged]) return SendClientMessage(playerid, COR_CINZA, "Uso: /promover [id]"), 1;
    if (P[target][pGang] != g) return SendClientMessage(playerid, COR_ERRO, "Esse jogador não é da sua gangue."), 1;

    P[playerid][pPromoTarget] = target;
    new str[1024], line[48];
    strcat(str, "Vice-Líder\n");
    for (new d = MAX_DIVS; d >= 1; d--)
    {
        format(line, sizeof line, "Capitão %d° Divisão\nVice-Capitão %d° Divisão\n", d, d);
        strcat(str, line);
    }
    for (new d = MAX_DIVS; d >= 1; d--)
    {
        format(line, sizeof line, "Membro %d° Divisão\n", d);
        strcat(str, line);
    }
    new title[64];
    format(title, sizeof title, "Novo cargo para %s", GetName(target));
    ShowPlayerDialog(playerid, DLG_PROMOVER, DIALOG_STYLE_LIST, title, str, "Definir", "Cancelar");
    return 1;
}

stock Cmd_Expulsar(playerid, const text[], idx)
{
    new g = P[playerid][pGang];
    if (g == NO_GANG || P[playerid][pRank] < RANK_CAPITAO)
        return SendClientMessage(playerid, COR_ERRO, "Só Capitães, Vice-Líder e Líder podem expulsar."), 1;
    new p1[64];
    p1 = strtok(text, idx);
    new target = FindPlayer(p1);
    if (target == INVALID_PLAYER_ID || !P[target][pLogged]) return SendClientMessage(playerid, COR_CINZA, "Uso: /expulsar [id]"), 1;
    if (target == playerid || P[target][pGang] != g) return SendClientMessage(playerid, COR_ERRO, "Jogador inválido."), 1;
    if (PlayerPower(playerid) <= PlayerPower(target)) return SendClientMessage(playerid, COR_ERRO, "Você não tem autoridade sobre esse membro."), 1;
    if (P[playerid][pRank] == RANK_CAPITAO && P[target][pDiv] != P[playerid][pDiv])
        return SendClientMessage(playerid, COR_ERRO, "Capitães só expulsam membros da própria divisão."), 1;

    new msg[144];
    format(msg, sizeof msg, "[%s] %s foi expulso da gangue por %s.", GangInfo[g][gTag], GetName(target), GetName(playerid));
    GangMsg(g, COR_ERRO, msg);
    RemoveFromGang(target);
    return 1;
}

stock Cmd_SairGangue(playerid)
{
    new g = P[playerid][pGang];
    if (g == NO_GANG) return SendClientMessage(playerid, COR_ERRO, "Você não está em uma gangue."), 1;
    if (P[playerid][pRank] == RANK_LIDER) return SendClientMessage(playerid, COR_ERRO, "O Líder precisa passar a liderança antes (/passarlider)."), 1;
    new msg[144];
    format(msg, sizeof msg, "[%s] %s abandonou a gangue.", GangInfo[g][gTag], GetName(playerid));
    GangMsg(g, COR_CINZA, msg);
    RemoveFromGang(playerid);
    return 1;
}

stock Cmd_PassarLider(playerid, const text[], idx)
{
    new g = P[playerid][pGang];
    if (g == NO_GANG || P[playerid][pRank] != RANK_LIDER) return SendClientMessage(playerid, COR_ERRO, "Só o Líder pode usar isso."), 1;
    new p1[64];
    p1 = strtok(text, idx);
    new target = FindPlayer(p1);
    if (target == INVALID_PLAYER_ID || target == playerid || !P[target][pLogged] || P[target][pGang] != g)
        return SendClientMessage(playerid, COR_CINZA, "Uso: /passarlider [id de um membro da gangue]"), 1;

    // troca de posições: quem recebe vira Líder, o antigo Líder assume o cargo dele
    new oldRank = P[target][pRank], oldDiv = P[target][pDiv];
    P[target][pRank] = RANK_LIDER; P[target][pDiv] = 0;
    P[playerid][pRank] = oldRank;  P[playerid][pDiv] = oldDiv;
    SavePlayer(target);
    SavePlayer(playerid);
    SendClientMessageToAll(GangInfo[g][gColor], "[%s] %s é o novo Líder (Socho) da %s!", GangInfo[g][gTag], GetName(target), GangInfo[g][gName]);
    return 1;
}

stock Cmd_Invadir(playerid)
{
    new g = P[playerid][pGang];
    if (g == NO_GANG) return SendClientMessage(playerid, COR_ERRO, "Você não está em uma gangue."), 1;
    if (P[playerid][pRank] < RANK_VICECAP) return SendClientMessage(playerid, COR_ERRO, "Só Vice-Capitães ou superiores podem declarar invasão."), 1;
    new t = GetPlayerTerr(playerid);
    if (t == -1) return SendClientMessage(playerid, COR_ERRO, "Você não está em nenhum território."), 1;
    if (tOwner[t] == g) return SendClientMessage(playerid, COR_ERRO, "Esse território já é da sua gangue."), 1;
    if (wActive[t]) return SendClientMessage(playerid, COR_ERRO, "Já existe uma guerra nesse território."), 1;
    if (HasTruce(g, tOwner[t])) return SendClientMessage(playerid, COR_ERRO, "Sua gangue está em trégua com a %s. Quebre a trégua antes (/quebrartregua).", GangInfo[tOwner[t]][gName]), 1;
    for (new k = 0; k < MAX_TERR; k++)
        if (wActive[k] && wAtt[k] == g) return SendClientMessage(playerid, COR_ERRO, "Sua gangue já está invadindo %s.", TerrInfo[k][tName]), 1;

    new left = WAR_COOLDOWN - (gettime() - wLast[t]);
    if (wLast[t] != 0 && left > 0) return SendClientMessage(playerid, COR_ERRO, "Esse território ainda está se recuperando. Aguarde %d min.", (left / 60) + 1), 1;

    new inside = CountGangInTerr(g, t);
    if (inside < MIN_INVADERS) return SendClientMessage(playerid, COR_ERRO, "Vocês precisam de pelo menos %d membros dentro do território (%d agora).", MIN_INVADERS, inside), 1;
    if (tOwner[t] != NO_GANG && CountGangOnline(tOwner[t]) < MIN_DEFENDERS_ON)
        return SendClientMessage(playerid, COR_ERRO, "Não há membros da %s nas ruas. Atacar quem não está é covardia.", GangInfo[tOwner[t]][gName]), 1;

    StartWar(t, g);
    return 1;
}

stock Cmd_Loja(playerid)
{
    if (P[playerid][pGang] == NO_GANG) return SendClientMessage(playerid, COR_ERRO, "Você precisa estar em uma gangue."), 1;
    new str[256];
    format(str, sizeof str, "+5 vagas em uma divisão\t%d coins\n+10 vagas em uma divisão\t%d coins\nLiberar Katana no arsenal\t%d coins", PRICE_SLOTS5, PRICE_SLOTS10, PRICE_KATANA);
    new title[48];
    format(title, sizeof title, "Loja - Saldo: %d coins", P[playerid][pCoins]);
    ShowPlayerDialog(playerid, DLG_LOJA, DIALOG_STYLE_TABLIST, title, str, "Comprar", "Fechar");
    return 1;
}

stock Cmd_Arsenal(playerid)
{
    if (P[playerid][pGang] == NO_GANG) return SendClientMessage(playerid, COR_ERRO, "Você precisa estar em uma gangue."), 1;
    if (!IsNearHQ(playerid)) return SendClientMessage(playerid, COR_ERRO, "Você precisa estar no QG da sua gangue."), 1;
    new str[600], line[64];
    for (new i = 0; i < sizeof MeleeList; i++)
    {
        new bool:ok = P[playerid][pRank] >= MeleeList[i][mMinRank];
        if (MeleeList[i][mWeapon] == 8 && P[playerid][pKatana]) ok = true;
        format(line, sizeof line, "%s%s\n", ok ? ("{FFFFFF}") : ("{777777}[bloqueado] "), MeleeList[i][mName]);
        strcat(str, line);
    }
    ShowPlayerDialog(playerid, DLG_ARSENAL, DIALOG_STYLE_LIST, "Arsenal (só armas brancas)", str, "Pegar", "Fechar");
    return 1;
}

stock Cmd_Moto(playerid)
{
    new g = P[playerid][pGang];
    if (g == NO_GANG) return SendClientMessage(playerid, COR_ERRO, "Você precisa estar em uma gangue."), 1;
    if (!IsNearHQ(playerid)) return SendClientMessage(playerid, COR_ERRO, "Você precisa estar no QG da sua gangue."), 1;
    if (IsPlayerInAnyVehicle(playerid)) return SendClientMessage(playerid, COR_ERRO, "Saia do veículo primeiro."), 1;
    if (IsBusy(playerid)) return SendClientMessage(playerid, COR_ERRO, "Você está ocupado agora."), 1;
    if (P[playerid][pBike] != INVALID_VEHICLE_ID) DestroyVehicle(P[playerid][pBike]);

    new Float:x, Float:y, Float:z, Float:a;
    GetPlayerPos(playerid, x, y, z);
    GetPlayerFacingAngle(playerid, a);
    P[playerid][pBike] = CreateVehicle(463, x, y, z + 0.5, a, GangInfo[g][gBikeColor], GangInfo[g][gBikeColor], -1);
    PutPlayerInVehicle(playerid, P[playerid][pBike], 0);
    SendClientMessage(playerid, GangInfo[g][gColor], "Sua moto bosozoku está pronta. Pé na estrada!");
    return 1;
}

stock Cmd_Shukai(playerid)
{
    new g = P[playerid][pGang];
    if (g == NO_GANG || P[playerid][pRank] < RANK_VICELIDER) return SendClientMessage(playerid, COR_ERRO, "Só o Líder ou Vice-Líder pode convocar um Shukai."), 1;
    new Float:x, Float:y, Float:z;
    GetPlayerPos(playerid, x, y, z);
    for (new i = 0; i < MAX_PLAYERS; i++)
    {
        if (IsPlayerConnected(i) && P[i][pLogged] && P[i][pGang] == g && i != playerid)
        {
            SetPlayerCheckpoint(i, x, y, z, 6.0);
            SendClientMessage(i, GangInfo[g][gColor], "[SHUKAI] %s convocou uma reunião da %s! Vá até o checkpoint.", GetName(playerid), GangInfo[g][gName]);
            GameTextForPlayer(i, "~y~SHUKAI!", 3000, 3);
        }
    }
    SendClientMessage(playerid, COR_OK, "Shukai convocado.");
    return 1;
}

stock Cmd_Taiman(playerid, const text[], idx)
{
    new p1[64];
    p1 = strtok(text, idx);
    new target = FindPlayer(p1);
    if (target == INVALID_PLAYER_ID || target == playerid || !P[target][pLogged]) return SendClientMessage(playerid, COR_CINZA, "Uso: /taiman [id]"), 1;
    if (P[playerid][pTaiman] != INVALID_PLAYER_ID || P[target][pTaiman] != INVALID_PLAYER_ID) return SendClientMessage(playerid, COR_ERRO, "Um dos dois já está em um Taiman."), 1;
    if (!P[playerid][pSpawned] || !P[target][pSpawned]) return SendClientMessage(playerid, COR_ERRO, "Ambos precisam estar vivos."), 1;
    if (IsBusy(playerid) || IsBusy(target)) return SendClientMessage(playerid, COR_ERRO, "Um dos dois está ocupado (corrida/treino)."), 1;
    new Float:x, Float:y, Float:z;
    GetPlayerPos(playerid, x, y, z);
    if (GetPlayerVirtualWorld(target) != GetPlayerVirtualWorld(playerid) || GetPlayerDistanceFromPoint(target, x, y, z) > 15.0)
        return SendClientMessage(playerid, COR_ERRO, "Você precisa estar perto dele para desafiar."), 1;

    P[target][pTaimanReq] = playerid;
    P[target][pTaimanReqTime] = gettime();
    SendClientMessage(playerid, COR_TAIMAN, "Você desafiou %s para um Taiman (1x1, só no punho).", GetName(target));
    SendClientMessage(target, COR_TAIMAN, "%s te desafiou para um TAIMAN! Use /aceitartaiman. Recusar também é uma resposta...", GetName(playerid));
    return 1;
}

stock Cmd_AceitarTaiman(playerid)
{
    new from = P[playerid][pTaimanReq];
    if (from == INVALID_PLAYER_ID || !IsPlayerConnected(from)) return SendClientMessage(playerid, COR_ERRO, "Ninguém te desafiou."), 1;
    P[playerid][pTaimanReq] = INVALID_PLAYER_ID;
    if (gettime() - P[playerid][pTaimanReqTime] > TAIMAN_REQ_EXPIRE) return SendClientMessage(playerid, COR_ERRO, "O desafio expirou."), 1;
    if (P[from][pTaiman] != INVALID_PLAYER_ID || P[playerid][pTaiman] != INVALID_PLAYER_ID) return SendClientMessage(playerid, COR_ERRO, "Um dos dois já está em duelo."), 1;
    if (!P[from][pSpawned] || !P[playerid][pSpawned]) return SendClientMessage(playerid, COR_ERRO, "Ambos precisam estar vivos."), 1;
    if (IsBusy(from) || IsBusy(playerid)) return SendClientMessage(playerid, COR_ERRO, "Um dos dois está ocupado (corrida/treino)."), 1;
    StartTaiman(from, playerid);
    return 1;
}

stock Cmd_RecusarTaiman(playerid)
{
    new from = P[playerid][pTaimanReq];
    if (from == INVALID_PLAYER_ID) return SendClientMessage(playerid, COR_ERRO, "Ninguém te desafiou."), 1;
    P[playerid][pTaimanReq] = INVALID_PLAYER_ID;
    if (IsPlayerConnected(from)) SendClientMessage(from, COR_TAIMAN, "%s recusou seu desafio de Taiman.", GetName(playerid));
    SendClientMessage(playerid, COR_CINZA, "Desafio recusado.");
    return 1;
}

// ---------------------------- ADMIN ----------------------------------------
stock Cmd_SetLider(playerid, const text[], idx)
{
    if (P[playerid][pAdmin] < 2 && !IsPlayerAdmin(playerid)) return SendClientMessage(playerid, COR_ERRO, "Sem permissão."), 1;
    new p1[64], p2[64];
    p1 = strtok(text, idx);
    p2 = strtok(text, idx);
    new target = FindPlayer(p1), g = strval(p2);
    if (target == INVALID_PLAYER_ID || !P[target][pLogged] || isnull(p2) || g < 0 || g >= MAX_GANGS)
    {
        SendClientMessage(playerid, COR_CINZA, "Uso: /setlider [id] [gangue]");
        for (new k = 0; k < MAX_GANGS; k++) SendClientMessage(playerid, GangInfo[k][gColor], "  %d - %s (%s)", k, GangInfo[k][gName], GangInfo[k][gAnime]);
        return 1;
    }
    // remove o líder anterior (online ou offline)
    for (new i = 0; i < MAX_PLAYERS; i++)
    {
        if (i != target && IsPlayerConnected(i) && P[i][pLogged] && P[i][pGang] == g && P[i][pRank] == RANK_LIDER)
        {
            SendClientMessage(i, COR_ERRO, "Um administrador definiu um novo líder para a sua gangue.");
            RemoveFromGang(i);
        }
    }
    new q[128];
    format(q, sizeof q, "UPDATE players SET gang=-1, rank=0, div=0 WHERE gang=%d AND rank=%d AND id<>%d", g, RANK_LIDER, P[target][pID]);
    DBExec(q);

    JoinGang(target, g, RANK_LIDER, 0);
    SendClientMessageToAll(GangInfo[g][gColor], "[ADMIN] %s agora é o Líder (Socho) da %s!", GetName(target), GangInfo[g][gName]);
    return 1;
}

stock Cmd_DarCoins(playerid, const text[], idx)
{
    if (P[playerid][pAdmin] < 3 && !IsPlayerAdmin(playerid)) return SendClientMessage(playerid, COR_ERRO, "Sem permissão."), 1;
    new p1[64], p2[64];
    p1 = strtok(text, idx);
    p2 = strtok(text, idx);
    new target = FindPlayer(p1), amount = strval(p2);
    if (target == INVALID_PLAYER_ID || !P[target][pLogged] || isnull(p2) || amount == 0) return SendClientMessage(playerid, COR_CINZA, "Uso: /darcoins [id] [quantidade]"), 1;
    P[target][pCoins] += amount;
    if (P[target][pCoins] < 0) P[target][pCoins] = 0;
    SavePlayer(target);
    SendClientMessage(playerid, COR_ADMIN, "Você deu %d coins para %s.", amount, GetName(target));
    SendClientMessage(target, COR_ADMIN, "Você recebeu %d coins de um administrador. Saldo: %d.", amount, P[target][pCoins]);
    new lg[128];
    format(lg, sizeof lg, "%s deu %d coins para %s", GetName(playerid), amount, GetName(target));
    AddLog("admin", lg);
    return 1;
}

stock Cmd_SetAdmin(playerid, const text[], idx)
{
    if (!IsPlayerAdmin(playerid)) return SendClientMessage(playerid, COR_ERRO, "Apenas RCON."), 1;
    new p1[64], p2[64];
    p1 = strtok(text, idx);
    p2 = strtok(text, idx);
    new target = FindPlayer(p1), lvl = strval(p2);
    if (target == INVALID_PLAYER_ID || !P[target][pLogged] || !IsNumeric(p2) || lvl < 0 || lvl > 3) return SendClientMessage(playerid, COR_CINZA, "Uso: /setadmin [id] [nível 0-3]"), 1;
    P[target][pAdmin] = lvl;
    SavePlayer(target);
    SendClientMessage(playerid, COR_ADMIN, "%s agora é admin nível %d.", GetName(target), lvl);
    SendClientMessage(target, COR_ADMIN, "Você agora é admin nível %d.", lvl);
    return 1;
}

// ---------------------------- COMUNICAÇÃO ----------------------------------
stock Cmd_PM(playerid, const text[], idx)
{
    new p1[64], m[128];
    p1 = strtok(text, idx);
    m = strrest(text, idx);
    new target = FindPlayer(p1);
    if (target == INVALID_PLAYER_ID || !P[target][pLogged] || isnull(m)) return SendClientMessage(playerid, COR_CINZA, "Uso: /pm [id] [mensagem]"), 1;
    if (target == playerid) return SendClientMessage(playerid, COR_ERRO, "Falando sozinho?"), 1;
    if (P[playerid][pMuted] > gettime()) return SendClientMessage(playerid, COR_ERRO, "Você está mutado."), 1;
    SendClientMessage(target, COR_PM, "[PM de %s (%d)] %s", GetName(playerid), playerid, m);
    SendClientMessage(playerid, COR_PM, "[PM para %s (%d)] %s", GetName(target), target, m);
    return 1;
}

stock Cmd_Reportar(playerid, const text[], idx)
{
    new p1[64], m[128], now = gettime();
    p1 = strtok(text, idx);
    m = strrest(text, idx);
    new target = FindPlayer(p1);
    if (target == INVALID_PLAYER_ID || isnull(m)) return SendClientMessage(playerid, COR_CINZA, "Uso: /reportar [id] [motivo]"), 1;
    if (now - P[playerid][pReportCD] < 60) return SendClientMessage(playerid, COR_ERRO, "Aguarde 1 minuto entre reports."), 1;
    P[playerid][pReportCD] = now;
    new msg[200];
    format(msg, sizeof msg, "[REPORT] %s (%d) reportou %s (%d): %s", GetName(playerid), playerid, GetName(target), target, m);
    AdminMsg(COR_REPORT, msg);
    AddLog("report", msg);
    SendClientMessage(playerid, COR_OK, "Report enviado aos administradores online. Obrigado!");
    return 1;
}

stock Cmd_Admins(playerid)
{
    new c = 0;
    SendClientMessage(playerid, COR_ADMIN, "=== Administradores online ===");
    for (new i = 0; i < MAX_PLAYERS; i++)
    {
        if (IsPlayerConnected(i) && P[i][pLogged] && P[i][pAdmin] > 0)
        {
            SendClientMessage(playerid, COR_BRANCO, "%s (%d) - nível %d", GetName(i), i, P[i][pAdmin]);
            c++;
        }
    }
    if (!c) SendClientMessage(playerid, COR_CINZA, "Nenhum admin online. Use /reportar mesmo assim: fica registrado.");
    return 1;
}

// ---------------------------- ADMIN v2.0 ------------------------------------
stock bool:NeedAdmin(playerid, lvl)
{
    if (AdminLevel(playerid) >= lvl) return true;
    SendClientMessage(playerid, COR_ERRO, "Sem permissão (requer admin nível %d).", lvl);
    return false;
}

// O alvo precisa existir, estar logado e não ser de nível igual/maior
stock GetAdminTarget(playerid, const s[])
{
    new target = FindPlayer(s);
    if (target == INVALID_PLAYER_ID || !P[target][pLogged]) return INVALID_PLAYER_ID;
    if (target != playerid && AdminLevel(target) >= AdminLevel(playerid) && !IsPlayerAdmin(playerid))
    {
        SendClientMessage(playerid, COR_ERRO, "Você não pode punir/mover um admin de nível igual ou maior.");
        return -2;
    }
    return target;
}

stock Cmd_AAjuda(playerid)
{
    if (!NeedAdmin(playerid, 1)) return 1;
    new str[1200];
    strcat(str, "{FF8C00}NÍVEL 1 - Moderador\n{FFFFFF}/a [msg] /kick [id] [motivo] /mutar [id] [min] [motivo] /desmutar [id]\n");
    strcat(str, "/congelar [id] /descongelar [id] /ir [id] /trazer [id] /spec [id] /specoff\n\n");
    strcat(str, "{FF8C00}NÍVEL 2 - Admin\n{FFFFFF}/ban [id] [horas, 0=perm] [motivo] /banoff [nome] [horas] [motivo] /desbanir [nome]\n");
    strcat(str, "/vida [id] /anunciar [msg] /corrida /cancelarcorrida /encerrarguerra /setlider [id] [gangue]\n\n");
    strcat(str, "{FF8C00}NÍVEL 3 - Dono\n{FFFFFF}/darcoins [id] [qtd] /setcofre [gangue] [valor] /setterritorio [território] [gangue|-1] /logs\n\n");
    strcat(str, "{FF8C00}RCON\n{FFFFFF}/setadmin [id] [0-3]");
    ShowPlayerDialog(playerid, DLG_INFO, DIALOG_STYLE_MSGBOX, "Comandos de administração", str, "Fechar", "");
    return 1;
}

stock Cmd_AdminChat(playerid, const text[], idx)
{
    if (!NeedAdmin(playerid, 1)) return 1;
    new m[128];
    m = strrest(text, idx);
    if (isnull(m)) return SendClientMessage(playerid, COR_CINZA, "Uso: /a [mensagem]"), 1;
    new msg[180];
    format(msg, sizeof msg, "[ADMIN] %s: %s", GetName(playerid), m);
    AdminMsg(COR_ADMIN, msg);
    return 1;
}

stock Cmd_Kick(playerid, const text[], idx)
{
    if (!NeedAdmin(playerid, 1)) return 1;
    new p1[64], m[128];
    p1 = strtok(text, idx);
    m = strrest(text, idx);
    new target = GetAdminTarget(playerid, p1);
    if (target == -2) return 1;
    if (target == INVALID_PLAYER_ID || isnull(m)) return SendClientMessage(playerid, COR_CINZA, "Uso: /kick [id] [motivo]"), 1;
    SendClientMessageToAll(COR_ADMIN, "[ADMIN] %s foi expulso por %s. Motivo: %s", GetName(target), GetName(playerid), m);
    new lg[200];
    format(lg, sizeof lg, "%s kickou %s: %s", GetName(playerid), GetName(target), m);
    AddLog("kick", lg);
    SetTimerEx("DelayedKick", 500, false, "i", target);
    return 1;
}

stock DoBan(const name[], const ip[], const admin[], hours, const reason[])
{
    new q[400], expires = (hours > 0) ? (gettime() + hours * 3600) : 0;
    format(q, sizeof q, "INSERT OR REPLACE INTO bans (name, ip, admin, reason, ts, expires) VALUES ('%q', '%q', '%q', '%q', %d, %d)",
        name, ip, admin, reason, gettime(), expires);
    DBExec(q);
    new lg[200];
    if (hours > 0) format(lg, sizeof lg, "%s baniu %s por %dh: %s", admin, name, hours, reason);
    else format(lg, sizeof lg, "%s baniu %s permanentemente: %s", admin, name, reason);
    AddLog("ban", lg);
}

stock Cmd_Ban(playerid, const text[], idx)
{
    if (!NeedAdmin(playerid, 2)) return 1;
    new p1[64], p2[64], m[128];
    p1 = strtok(text, idx);
    p2 = strtok(text, idx);
    m = strrest(text, idx);
    new target = GetAdminTarget(playerid, p1);
    if (target == -2) return 1;
    if (target == INVALID_PLAYER_ID || !IsNumeric(p2) || isnull(m)) return SendClientMessage(playerid, COR_CINZA, "Uso: /ban [id] [horas, 0 = permanente] [motivo]"), 1;
    new hours = strval(p2), ip[16];
    GetPlayerIp(target, ip, sizeof ip);
    DoBan(GetName(target), ip, GetName(playerid), hours, m);
    if (hours > 0) SendClientMessageToAll(COR_ERRO, "[ADMIN] %s foi banido por %d hora(s) por %s. Motivo: %s", GetName(target), hours, GetName(playerid), m);
    else SendClientMessageToAll(COR_ERRO, "[ADMIN] %s foi banido permanentemente por %s. Motivo: %s", GetName(target), GetName(playerid), m);
    SetTimerEx("DelayedKick", 500, false, "i", target);
    return 1;
}

stock Cmd_BanOff(playerid, const text[], idx)
{
    if (!NeedAdmin(playerid, 2)) return 1;
    new p1[64], p2[64], m[128];
    p1 = strtok(text, idx);
    p2 = strtok(text, idx);
    m = strrest(text, idx);
    if (isnull(p1) || !IsNumeric(p2) || isnull(m)) return SendClientMessage(playerid, COR_CINZA, "Uso: /banoff [nome exato] [horas, 0 = permanente] [motivo]"), 1;
    new q[160];
    format(q, sizeof q, "SELECT admin FROM players WHERE name='%q'", p1);
    new DBResult:r = DB_ExecuteQuery(gDB, q), bool:exists = false, lvl = 0;
    if (r != DBResult:0)
    {
        if (DB_GetRowCount(r)) { exists = true; lvl = DB_GetFieldInt(r, 0); }
        DB_FreeResultSet(r);
    }
    if (!exists) return SendClientMessage(playerid, COR_ERRO, "Conta '%s' não encontrada.", p1), 1;
    if (lvl >= AdminLevel(playerid) && !IsPlayerAdmin(playerid)) return SendClientMessage(playerid, COR_ERRO, "Você não pode banir um admin de nível igual ou maior."), 1;
    DoBan(p1, "", GetName(playerid), strval(p2), m);
    SendClientMessage(playerid, COR_ADMIN, "Conta %s banida (offline).", p1);
    new online = FindPlayer(p1);
    if (online != INVALID_PLAYER_ID && !strcmp(GetName(online), p1, true)) SetTimerEx("DelayedKick", 500, false, "i", online);
    return 1;
}

stock Cmd_Desbanir(playerid, const text[], idx)
{
    if (!NeedAdmin(playerid, 2)) return 1;
    new p1[64];
    p1 = strtok(text, idx);
    if (isnull(p1)) return SendClientMessage(playerid, COR_CINZA, "Uso: /desbanir [nome exato]"), 1;
    new q[128];
    format(q, sizeof q, "SELECT COUNT(*) FROM bans WHERE name='%q'", p1);
    if (DBCount(q) == 0) return SendClientMessage(playerid, COR_ERRO, "Essa conta não está banida."), 1;
    format(q, sizeof q, "DELETE FROM bans WHERE name='%q'", p1);
    DBExec(q);
    SendClientMessage(playerid, COR_ADMIN, "%s foi desbanido.", p1);
    new lg[128];
    format(lg, sizeof lg, "%s desbaniu %s", GetName(playerid), p1);
    AddLog("ban", lg);
    return 1;
}

stock Cmd_Mutar(playerid, const text[], idx)
{
    if (!NeedAdmin(playerid, 1)) return 1;
    new p1[64], p2[64], m[128];
    p1 = strtok(text, idx);
    p2 = strtok(text, idx);
    m = strrest(text, idx);
    new target = GetAdminTarget(playerid, p1);
    if (target == -2) return 1;
    new mins = strval(p2);
    if (target == INVALID_PLAYER_ID || !IsNumeric(p2) || mins < 1 || mins > 1440 || isnull(m)) return SendClientMessage(playerid, COR_CINZA, "Uso: /mutar [id] [minutos 1-1440] [motivo]"), 1;
    P[target][pMuted] = gettime() + mins * 60;
    SavePlayer(target);
    SendClientMessageToAll(COR_ADMIN, "[ADMIN] %s foi mutado por %d min por %s. Motivo: %s", GetName(target), mins, GetName(playerid), m);
    new lg[200];
    format(lg, sizeof lg, "%s mutou %s por %d min: %s", GetName(playerid), GetName(target), mins, m);
    AddLog("mute", lg);
    return 1;
}

stock Cmd_Desmutar(playerid, const text[], idx)
{
    if (!NeedAdmin(playerid, 1)) return 1;
    new p1[64];
    p1 = strtok(text, idx);
    new target = FindPlayer(p1);
    if (target == INVALID_PLAYER_ID || !P[target][pLogged]) return SendClientMessage(playerid, COR_CINZA, "Uso: /desmutar [id]"), 1;
    P[target][pMuted] = 0;
    SavePlayer(target);
    SendClientMessage(playerid, COR_ADMIN, "%s foi desmutado.", GetName(target));
    SendClientMessage(target, COR_ADMIN, "Você foi desmutado por %s.", GetName(playerid));
    return 1;
}

stock Cmd_Congelar(playerid, const text[], idx, bool:freeze)
{
    if (!NeedAdmin(playerid, 1)) return 1;
    new p1[64];
    p1 = strtok(text, idx);
    new target = GetAdminTarget(playerid, p1);
    if (target == -2) return 1;
    if (target == INVALID_PLAYER_ID) return SendClientMessage(playerid, COR_CINZA, freeze ? ("Uso: /congelar [id]") : ("Uso: /descongelar [id]")), 1;
    P[target][pFrozen] = freeze;
    TogglePlayerControllable(target, !freeze);
    SendClientMessage(playerid, COR_ADMIN, "%s foi %s.", GetName(target), freeze ? ("congelado") : ("descongelado"));
    SendClientMessage(target, COR_ADMIN, "Você foi %s por %s.", freeze ? ("congelado") : ("descongelado"), GetName(playerid));
    return 1;
}

stock TeleportTo(playerid, target)
{
    new Float:x, Float:y, Float:z;
    GetPlayerPos(target, x, y, z);
    SetPlayerInterior(playerid, GetPlayerInterior(target));
    SetPlayerVirtualWorld(playerid, GetPlayerVirtualWorld(target));
    if (IsPlayerInAnyVehicle(playerid) && GetPlayerState(playerid) == PLAYER_STATE_DRIVER)
    {
        new v = GetPlayerVehicleID(playerid);
        SetVehiclePos(v, x + 2.0, y, z + 0.5);
        LinkVehicleToInterior(v, GetPlayerInterior(target));
        SetVehicleVirtualWorld(v, GetPlayerVirtualWorld(target));
    }
    else SetPlayerPos(playerid, x + 1.0, y, z + 0.3);
}

stock Cmd_Ir(playerid, const text[], idx)
{
    if (!NeedAdmin(playerid, 1)) return 1;
    new p1[64];
    p1 = strtok(text, idx);
    new target = FindPlayer(p1);
    if (target == INVALID_PLAYER_ID || target == playerid) return SendClientMessage(playerid, COR_CINZA, "Uso: /ir [id]"), 1;
    TeleportTo(playerid, target);
    SendClientMessage(playerid, COR_ADMIN, "Você foi até %s.", GetName(target));
    return 1;
}

stock Cmd_Trazer(playerid, const text[], idx)
{
    if (!NeedAdmin(playerid, 1)) return 1;
    new p1[64];
    p1 = strtok(text, idx);
    new target = GetAdminTarget(playerid, p1);
    if (target == -2) return 1;
    if (target == INVALID_PLAYER_ID || target == playerid) return SendClientMessage(playerid, COR_CINZA, "Uso: /trazer [id]"), 1;
    if (IsBusy(target)) return SendClientMessage(playerid, COR_ERRO, "O jogador está em Taiman/corrida/treino."), 1;
    TeleportTo(target, playerid);
    SendClientMessage(target, COR_ADMIN, "Você foi puxado por %s.", GetName(playerid));
    SendClientMessage(playerid, COR_ADMIN, "Você trouxe %s.", GetName(target));
    return 1;
}

stock Cmd_Spec(playerid, const text[], idx)
{
    if (!NeedAdmin(playerid, 1)) return 1;
    new p1[64];
    p1 = strtok(text, idx);
    new target = FindPlayer(p1);
    if (target == INVALID_PLAYER_ID || target == playerid || !P[target][pSpawned]) return SendClientMessage(playerid, COR_CINZA, "Uso: /spec [id] (jogador vivo)"), 1;
    if (IsBusy(playerid)) return SendClientMessage(playerid, COR_ERRO, "Você está ocupado agora."), 1;
    P[playerid][pSpecTarget] = target;
    TogglePlayerSpectating(playerid, true);
    SetPlayerInterior(playerid, GetPlayerInterior(target));
    SetPlayerVirtualWorld(playerid, GetPlayerVirtualWorld(target));
    if (IsPlayerInAnyVehicle(target)) PlayerSpectateVehicle(playerid, GetPlayerVehicleID(target));
    else PlayerSpectatePlayer(playerid, target);
    SendClientMessage(playerid, COR_ADMIN, "Observando %s. Use /specoff para sair.", GetName(target));
    return 1;
}

stock Cmd_SpecOff(playerid)
{
    if (!NeedAdmin(playerid, 1)) return 1;
    if (P[playerid][pSpecTarget] == INVALID_PLAYER_ID) return SendClientMessage(playerid, COR_ERRO, "Você não está observando ninguém."), 1;
    P[playerid][pSpecTarget] = INVALID_PLAYER_ID;
    TogglePlayerSpectating(playerid, false);
    return 1;
}

stock Cmd_Vida(playerid, const text[], idx)
{
    if (!NeedAdmin(playerid, 2)) return 1;
    new p1[64];
    p1 = strtok(text, idx);
    new target = isnull(p1) ? playerid : FindPlayer(p1);
    if (target == INVALID_PLAYER_ID) return SendClientMessage(playerid, COR_CINZA, "Uso: /vida [id]"), 1;
    if (P[target][pTaiman] != INVALID_PLAYER_ID) return SendClientMessage(playerid, COR_ERRO, "Não interfira em um Taiman."), 1;
    SetPlayerHealth(target, 100.0);
    SendClientMessage(target, COR_ADMIN, "Sua vida foi restaurada por %s.", GetName(playerid));
    if (target != playerid) SendClientMessage(playerid, COR_ADMIN, "Vida de %s restaurada.", GetName(target));
    return 1;
}

stock Cmd_Anunciar(playerid, const text[], idx)
{
    if (!NeedAdmin(playerid, 2)) return 1;
    new m[128];
    m = strrest(text, idx);
    if (isnull(m)) return SendClientMessage(playerid, COR_CINZA, "Uso: /anunciar [mensagem]"), 1;
    SendClientMessageToAll(COR_ADMIN, "[ANÚNCIO] %s", m);
    new gt[160];
    format(gt, sizeof gt, "~y~%s", m);
    GameTextForAll(gt, 5000, 3);
    return 1;
}

stock Cmd_EncerrarGuerra(playerid)
{
    if (!NeedAdmin(playerid, 2)) return 1;
    new t = GetPlayerTerr(playerid);
    if (t == -1 || !wActive[t]) return SendClientMessage(playerid, COR_ERRO, "Fique dentro de um território em guerra para encerrá-la."), 1;
    SendClientMessageToAll(COR_ADMIN, "[ADMIN] %s encerrou a guerra em %s.", GetName(playerid), TerrInfo[t][tName]);
    wTime[t] = 0;
    EndWar(t);
    return 1;
}

stock Cmd_SetCofre(playerid, const text[], idx)
{
    if (!NeedAdmin(playerid, 3)) return 1;
    new p1[64], p2[64];
    p1 = strtok(text, idx);
    p2 = strtok(text, idx);
    new g = strval(p1), v = strval(p2);
    if (!IsNumeric(p1) || !IsNumeric(p2) || g < 0 || g >= MAX_GANGS) return SendClientMessage(playerid, COR_CINZA, "Uso: /setcofre [gangue 0-7] [valor]"), 1;
    gBank[g] = v;
    SaveGang(g);
    SendClientMessage(playerid, COR_ADMIN, "Cofre da %s definido para %d coins.", GangInfo[g][gName], v);
    new lg[128];
    format(lg, sizeof lg, "%s definiu o cofre da %s para %d", GetName(playerid), GangInfo[g][gTag], v);
    AddLog("admin", lg);
    return 1;
}

stock Cmd_SetTerritorio(playerid, const text[], idx)
{
    if (!NeedAdmin(playerid, 3)) return 1;
    new p1[64], p2[64];
    p1 = strtok(text, idx);
    p2 = strtok(text, idx);
    new t = strval(p1), g = strval(p2);
    if (!IsNumeric(p1) || isnull(p2) || t < 0 || t >= MAX_TERR || g < NO_GANG || g >= MAX_GANGS)
    {
        SendClientMessage(playerid, COR_CINZA, "Uso: /setterritorio [território 0-11] [gangue 0-7 | -1 = neutro]");
        for (new k = 0; k < MAX_TERR; k++) SendClientMessage(playerid, COR_CINZA, "  %d - %s", k, TerrInfo[k][tName]);
        return 1;
    }
    if (wActive[t]) return SendClientMessage(playerid, COR_ERRO, "Há uma guerra ativa nesse território. Use /encerrarguerra antes."), 1;
    tOwner[t] = g;
    SaveTerritory(t);
    GangZoneHideForAll(tZone[t]);
    GangZoneShowForAll(tZone[t], ZoneColor(g));
    RefreshHudAll();
    new dono[32] = "ninguém (neutro)";
    if (g != NO_GANG) format(dono, sizeof dono, "%s", GangInfo[g][gName]);
    SendClientMessageToAll(COR_ADMIN, "[ADMIN] O território %s agora pertence a: %s.", TerrInfo[t][tName], dono);
    return 1;
}

stock Cmd_Logs(playerid)
{
    if (!NeedAdmin(playerid, 3)) return 1;
    new DBResult:r = DB_ExecuteQuery(gDB, "SELECT type, text FROM logs ORDER BY id DESC LIMIT 15");
    if (r == DBResult:0) return 1;
    new str[3000], line[200], type[16], txt[160], rows = DB_GetRowCount(r);
    for (new i = 0; i < rows; i++)
    {
        DB_GetFieldString(r, 0, type, sizeof type);
        DB_GetFieldString(r, 1, txt, sizeof txt);
        format(line, sizeof line, "{FF8C00}[%s] {FFFFFF}%s\n", type, txt);
        if (strlen(str) + strlen(line) < sizeof str) strcat(str, line);
        DB_SelectNextRow(r);
    }
    DB_FreeResultSet(r);
    if (!rows) str = "Nenhum log ainda.";
    ShowPlayerDialog(playerid, DLG_INFO, DIALOG_STYLE_MSGBOX, "Últimos 15 logs", str, "Fechar", "");
    return 1;
}
