/**
 * Nexo Solutions — filtro de conteúdo impróprio
 * --------------------------------------------------
 * Usado no servidor (API + bot) e no navegador (pré-visualização no painel).
 * O servidor SEMPRE valida de novo: o navegador é só para dar retorno rápido.
 *
 * Detecta tentativas de burlar o filtro:
 *  - números e símbolos no lugar de letras ......... N0v1nh4s, p@r4, $3x0, c4r4lh0
 *  - letras repetidas ............................... poooorrraaa
 *  - separadores entre letras ....................... p.u.t.a, p-u-t-a, p_u_t_a
 *  - letras soltas / sílabas separadas ............. p u t a, ca ra lho
 *  - acentos, maiúsculas e letras "parecidas" ...... PÓRRÂ, рorra (р cirílico), ｐｏｒｒａ
 *  - caracteres invisíveis .......................... p​orra
 *  - trocas fonéticas comuns ........................ k↔c, ph↔f, y↔i, x↔ch
 *
 * Para ajustar a lista, edite TERMOS (abaixo) e ALLOW (exceções).
 */

/* Categorias */
export const CATEGORIAS = {
  palavrao: "Palavrão / baixo calão",
  sexual: "Conteúdo sexual",
  menores: "Sexualização de menores",
  odio: "Ofensa / discriminação"
};

/*
 * Lista de termos.  Formato: [termo, categoria, modo]
 *   modo "=" → a palavra inteira precisa ser igual (evita falso positivo)
 *   modo "^" → qualquer palavra que COMECE com o termo (pega variações: caralho, caralhada…)
 * Escreva sem acento e em minúsculas.
 */
const TERMOS = [
  // ---- palavrões / baixo calão
  ["caralh", "palavrao", "^"], ["porra", "palavrao", "="], ["porrad", "palavrao", "^"], ["porras", "palavrao", "="], ["porraloca", "palavrao", "="],
  ["merd", "palavrao", "^"], ["bosta", "palavrao", "="], ["bostas", "palavrao", "="], ["bostinha", "palavrao", "="],
  ["fod", "palavrao", "^"], ["fud", "palavrao", "^"], ["foda", "palavrao", "="], ["fodase", "palavrao", "="],
  ["cu", "palavrao", "="], ["cus", "palavrao", "="], ["cuz", "palavrao", "^"], ["cusao", "palavrao", "="],
  ["puta", "palavrao", "="], ["putas", "palavrao", "="], ["puto", "palavrao", "="], ["putos", "palavrao", "="],
  ["putinha", "sexual", "="], ["putona", "palavrao", "="], ["putari", "sexual", "^"], ["putaquepariu", "palavrao", "="],
  ["arromb", "palavrao", "^"], ["babac", "palavrao", "^"], ["otari", "palavrao", "^"], ["imbecil", "palavrao", "^"],
  ["desgracad", "palavrao", "^"], ["vagabunda", "palavrao", "="], ["vagabundas", "palavrao", "="],
  ["piranha", "sexual", "="], ["piranhas", "sexual", "="], ["vadia", "sexual", "="], ["vadias", "sexual", "="],
  ["corno", "palavrao", "="], ["cornos", "palavrao", "="], ["cornao", "palavrao", "="], ["chifrud", "palavrao", "^"],
  ["fdp", "palavrao", "="], ["pqp", "palavrao", "="], ["vsf", "palavrao", "="], ["vtnc", "palavrao", "="], ["tnc", "palavrao", "="],
  ["krl", "palavrao", "="], ["crl", "palavrao", "="], ["pnc", "palavrao", "="], ["tmnc", "palavrao", "="], ["vtmnc", "palavrao", "="],
  ["filhodaputa", "palavrao", "="], ["fuck", "palavrao", "^"], ["shit", "palavrao", "="], ["bitch", "palavrao", "^"],
  ["motherfucker", "palavrao", "="], ["asshole", "palavrao", "="],

  // ---- conteúdo sexual
  ["sexo", "sexual", "="], ["sex", "sexual", "="], ["sexy", "sexual", "="], ["sexual", "sexual", "="], ["sexuais", "sexual", "="],
  ["porn", "sexual", "^"], ["xxx", "sexual", "="], ["xvideo", "sexual", "^"], ["xhamster", "sexual", "^"], ["redtube", "sexual", "^"],
  ["hentai", "sexual", "^"], ["onlyfans", "sexual", "^"], ["nude", "sexual", "^"], ["nud", "sexual", "="], ["nudez", "sexual", "="], ["pelada", "sexual", "=x"], ["peladas", "sexual", "=x"], ["peladinha", "sexual", "^"],
  ["buceta", "sexual", "^"], ["bucet", "sexual", "^"], ["xoxot", "sexual", "^"], ["xota", "sexual", "="], ["xotinha", "sexual", "="], ["xereca", "sexual", "^"],
  ["ppk", "sexual", "="], ["pepeca", "sexual", "^"], ["perereca", "sexual", "="], ["piroc", "sexual", "^"], ["pika", "sexual", "="], ["pirok", "sexual", "^"],
  ["rola", "sexual", "=x"], // "rola" só bloqueia se vier disfarçada (r0la) — ver nota em "modo =x"
  ["pau", "sexual", "=x"], ["pinto", "sexual", "=x"], ["peitinho", "sexual", "="], ["peitao", "sexual", "="],
  ["boquet", "sexual", "^"], ["punhet", "sexual", "^"], ["siriric", "sexual", "^"], ["masturb", "sexual", "^"], ["ejacul", "sexual", "^"],
  ["gozar", "sexual", "="], ["gozada", "sexual", "^"], ["gozei", "sexual", "="], ["gozando", "sexual", "="], ["orgasm", "sexual", "^"], ["orgia", "sexual", "^"],
  ["transar", "sexual", "="], ["transa", "sexual", "="], ["transando", "sexual", "="], ["transei", "sexual", "="],
  ["tesao", "sexual", "="], ["tesuda", "sexual", "^"], ["tesudo", "sexual", "^"], ["safad", "sexual", "^"], ["safadeza", "sexual", "="],
  ["anal", "sexual", "="], ["oral", "sexual", "=x"], ["fetiche", "sexual", "^"], ["fetish", "sexual", "^"], ["camgirl", "sexual", "^"],
  ["prostitu", "sexual", "^"], ["putaria", "sexual", "="], ["sacanag", "sexual", "^"], ["erotic", "sexual", "^"], ["erotismo", "sexual", "="],
  ["pussy", "sexual", "="], ["dick", "sexual", "="], ["cock", "sexual", "="], ["cum", "sexual", "="], ["slut", "sexual", "^"], ["whore", "sexual", "^"],
  ["blowjob", "sexual", "^"], ["handjob", "sexual", "^"], ["milf", "sexual", "="], ["nsfw", "sexual", "="],
  ["packdopezinho", "sexual", "="], ["vazados", "sexual", "=x"], ["vazadas", "sexual", "=x"],

  // ---- sexualização de menores (tolerância zero)
  ["novinha", "menores", "^"], ["novinhinha", "menores", "^"], ["ninfet", "menores", "^"],
  ["lolicon", "menores", "^"], ["loli", "menores", "="], ["lolis", "menores", "="], ["shotacon", "menores", "^"], ["shota", "menores", "="],
  ["pedofil", "menores", "^"], ["pedo", "menores", "="], ["pedobear", "menores", "="], ["cp", "menores", "=x"],
  ["menorzinha", "menores", "^"], ["colegial", "menores", "=x"], ["jailbait", "menores", "^"], ["preteen", "menores", "^"],
  ["estupr", "sexual", "^"],

  // ---- ofensas / discriminação
  ["viado", "odio", "="], ["viados", "odio", "="], ["viadinho", "odio", "="], ["viadao", "odio", "="], ["viadagem", "odio", "="],
  ["bicha", "odio", "="], ["bichinha", "odio", "=x"], ["sapatao", "odio", "="], ["traveco", "odio", "^"], ["boiola", "odio", "^"], ["baitola", "odio", "^"],
  ["retardad", "odio", "^"], ["mongoloide", "odio", "^"], ["crioulo", "odio", "^"], ["macaca", "odio", "=x"], ["tiziu", "odio", "="],
  ["nigg", "odio", "^"], ["nigga", "odio", "^"], ["faggot", "odio", "^"], ["fag", "odio", "="], ["retard", "odio", "="],
  ["nazista", "odio", "=x"], ["heilhitler", "odio", "="], ["siegheil", "odio", "="]
];
/*
 * modo "=x": palavra que também tem sentido normal (pau de selfie, pinto = pintinho, oral = prova oral).
 * Só bloqueia quando a pessoa DISFARÇA a escrita (números/símbolos/letras separadas/repetidas), ex.: "p4u", "r.o.l.a", "p i n t o".
 * Escrita normal passa.
 */

/* Exceções: palavras normais que começam com um termo bloqueado */
const ALLOW = new Set([
  "cuscuz", "cuzcuz", "cuscuzeira", "fodder", "fudge", "porno" /* removido abaixo */, "merdeka",
  "pornografia" /* removido abaixo */, "analise", "analises", "analista", "analitico", "analogico", "orgiastico",
  "nudibranquio", "otorrino", "babaca" /* removido abaixo */, "safadinho" /* removido abaixo */,
  "peladao" /* removido abaixo */, "estupefato", "estupendo", "estupidez", "estupido", "bitcoin", "fuddruckers",
  "fodmap", "cocktail", "cockpit", "dickens", "sexta", "sextou", "sexteto", "sextante"
]);
// As linhas acima com "removido abaixo" servem só de lembrete: essas NÃO são exceções.
["porno", "pornografia", "babaca", "safadinho", "peladao"].forEach(w => ALLOW.delete(w));

/* ---------------------------------------------------------------------------------- */

const INVISIVEIS = /[­͏؜ᅟᅠ឴឵᠎​-‏‪-‮⁠-⁤⁦-⁯ㅤ︀-️﻿ﾠ]/g;

// letras de outros alfabetos que parecem latinas
const HOMOGLIFOS = {
  "а": "a", "в": "b", "е": "e", "ё": "e", "к": "k", "м": "m", "н": "h", "о": "o", "р": "p", "с": "c", "т": "t", "у": "y", "х": "x", "і": "i", "ї": "i", "ј": "j", "ѕ": "s", "ԁ": "d", "ԛ": "q", "ԝ": "w",
  "α": "a", "β": "b", "ε": "e", "ι": "i", "κ": "k", "ν": "v", "ο": "o", "ρ": "p", "τ": "t", "υ": "u", "χ": "x", "ω": "w", "η": "n",
  "ı": "i", "ł": "l", "ø": "o", "đ": "d", "ß": "ss", "æ": "ae", "œ": "oe", "ð": "d", "þ": "p"
};
// trocas por números/símbolos (cada posição pode ter mais de uma leitura)
const LEET = {
  "0": ["o"], "1": ["i", "l"], "2": ["z"], "3": ["e"], "4": ["a"], "5": ["s"], "6": ["g", "b"], "7": ["t"], "8": ["b"], "9": ["g"],
  "@": ["a"], "$": ["s"], "!": ["i"], "|": ["i", "l"], "€": ["e"], "£": ["l"], "¢": ["c"], "+": ["t"], "(": ["c"], "<": ["c"], "¡": ["i"], "%": ["x"], "&": ["e"]
};

const strip = s => s.normalize("NFKD").replace(/[̀-ͯ]/g, "");
const collapse = s => s.replace(/(.)\1+/g, "$1");

/** Converte um pedaço de texto em todas as leituras possíveis (sem acentos, números → letras). */
function readings(raw, max = 48) {
  let base = "";
  for (const ch of strip(raw.replace(INVISIVEIS, "")).toLowerCase()) base += HOMOGLIFOS[ch] ?? ch;
  let out = [""];
  for (const ch of base) {
    const opts = LEET[ch] || (/[a-z0-9]/.test(ch) ? [ch] : [""]);
    const next = [];
    for (const o of out) for (const c of opts) { next.push(o + c); if (next.length >= max) break; }
    out = next.slice(0, max);
  }
  // trocas fonéticas
  const extra = [];
  for (const w of out) {
    if (w.includes("k")) extra.push(w.replace(/k/g, "c"));
    if (w.includes("ph")) extra.push(w.replace(/ph/g, "f"));
    if (w.includes("y")) extra.push(w.replace(/y/g, "i"));
    if (w.includes("ch")) extra.push(w.replace(/ch/g, "x"));
    if (w.includes("ss")) extra.push(w.replace(/ss/g, "s"));
    if (w.includes("w")) extra.push(w.replace(/w/g, "u"));
    if (w.includes("qu")) extra.push(w.replace(/qu/g, "c"));
    if (w.includes("oo")) extra.push(w.replace(/oo/g, "u"));
  }
  return [...new Set(out.concat(extra))].filter(Boolean);
}

const INDEX = TERMOS.map(([t, cat, mode]) => ({ t, c: collapse(t), cat, mode }));

function matchWord(word) {
  if (ALLOW.has(word) || ALLOW.has(collapse(word))) return null;
  const cw = collapse(word);
  for (const it of INDEX) {
    if (it.mode === "^") {
      if (word.startsWith(it.t) || (it.c.length >= 3 && cw.startsWith(it.c))) return it;
    } else {
      if (word === it.t || (it.c.length >= 3 && cw === it.c)) return it;
    }
  }
  return null;
}

/**
 * Analisa um texto.
 * @returns {{ ok: boolean, matches: Array<{trecho:string, termo:string, categoria:string, motivo:string}> }}
 */
export function analisar(texto) {
  const matches = [];
  if (!texto) return { ok: true, matches };
  const src = String(texto).slice(0, 8000);

  // tokens = pedaços separados por espaço/quebra de linha (mantém símbolos para a leitura "leet")
  const tokens = src.replace(INVISIVEIS, "").split(/[\s　]+/).filter(Boolean);
  const seen = new Set();
  const push = (trecho, it, disfarce) => {
    if (it.mode === "=x" && !disfarce) return; // palavra ambígua escrita normalmente → libera
    const k = it.t + "|" + trecho;
    if (seen.has(k)) return; seen.add(k);
    matches.push({ trecho, termo: it.t, categoria: it.cat, motivo: CATEGORIAS[it.cat] });
  };
  // "disfarçado" = a escrita não é a palavra normal (tem número, símbolo, separador, letra de outro alfabeto ou letra repetida)
  const isDisguised = (orig, reading) => {
    const clean = strip(orig).toLowerCase().replace(/^[("'\[{]+|[.,;:!?"')\]}]+$/g, "");
    return clean !== reading || /(.)\1\1/.test(clean);
  };

  const test = (orig, joined) => {
    for (const r of readings(joined)) {
      const it = matchWord(r);
      if (it) { push(orig, it, joined !== orig || isDisguised(orig, r)); return true; }
    }
    return false;
  };

  // 1) cada palavra sozinha (também partida por hífen/ponto/barra: "super-porra")
  tokens.forEach(tok => {
    if (test(tok, tok)) return;
    const parts = tok.split(/[-_./\\]+/).filter(p => p.length > 1);
    if (parts.length > 1) parts.forEach(p => test(p, p));
    // pontuação no fim/início ("porra!!!") não pode virar letra
    const trimmed = tok.replace(/^[^\p{L}\p{N}@$]+|[.,;:!?"')\]}]+$/gu, "");
    if (trimmed && trimmed !== tok) test(trimmed, trimmed);
  });

  // 2) letras/sílabas separadas por espaço: "p u t a", "ca ra lho", "nov1 nh4s"
  //    - só letras soltas ("p u t a"): qualquer tamanho
  //    - sílabas ("cara lho"): o resultado precisa ter 5+ letras, para não juntar palavras normais
  //      (ex.: "pé do móvel" não vira "pedo"); com números/símbolos ("s3 x0") basta 4+
  for (let i = 0; i < tokens.length; i++) {
    let joined = "", allSingle = true;
    for (let j = i; j < Math.min(tokens.length, i + 12); j++) {
      const t = tokens[j].replace(/[^\p{L}\p{N}@$!|+]/gu, "");
      if (!t || t.length > 5) break;
      if (t.length > 1) allSingle = false;
      if (!allSingle && j - i >= 4) break;
      joined += t;
      if (j > i && (allSingle ? joined.length >= 2 : joined.length >= (/[0-9@$!|+]/.test(joined) ? 4 : 5))) test(tokens.slice(i, j + 1).join(" "), joined);
    }
  }

  // 3) letras censuradas com * ou #: "p*rra", "f*d*"
  tokens.forEach(tok => {
    const t = strip(tok).toLowerCase().replace(/[.,;:!?"')\]}]+$/g, "");
    if (!/[*#]/.test(t)) return;
    const letters = t.replace(/[^a-z]/g, "");
    if (letters.length < 2 || t.length < 3 || t.length > 20) return;
    const shape = t.replace(/[^a-z*#]/g, "");
    const re = new RegExp("^" + shape.replace(/[*#]/g, "[a-z]") + "$");
    for (const it of INDEX) {
      if (it.mode === "=x" || it.t.length < 4) continue;
      const cand = it.mode === "^" ? null : it.t;
      if (cand && re.test(cand)) { push(tok, it, true); return; }
      if (it.mode === "^") {
        const reP = new RegExp("^" + shape.replace(/[*#]/g, "[a-z]"));
        if (shape.length >= it.t.length && reP.test(it.t + "a".repeat(Math.max(0, shape.length - it.t.length))) && re.source.length > 3) {
          // prefixo: confere letra a letra nas posições do termo
          let ok = true;
          for (let k = 0; k < it.t.length; k++) if (shape[k] !== "*" && shape[k] !== "#" && shape[k] !== it.t[k]) { ok = false; break; }
          if (ok) { push(tok, it, true); return; }
        }
      }
    }
  });

  return { ok: matches.length === 0, matches };
}

/** Atalho: valida vários campos e devolve a primeira violação de cada um. */
export function validarCampos(campos) {
  const erros = {};
  for (const [nome, valor] of Object.entries(campos)) {
    const r = analisar(valor);
    if (!r.ok) erros[nome] = r.matches;
  }
  return { ok: Object.keys(erros).length === 0, erros };
}
