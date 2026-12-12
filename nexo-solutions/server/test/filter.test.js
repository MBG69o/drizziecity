import { test } from "node:test";
import assert from "node:assert/strict";
import { analisar } from "../src/filter.js";

const bloqueia = [
  "N0v1nh4s", "novinhas", "NOVINHA", "n o v i n h a s", "n.o.v.i.n.h.a", "n-0-v-1-n-h-4", "nov1nh@s", "nоvinha" /* o cirílico */,
  "porra", "P0RR4", "poooorrraaa", "p.o.r.r.a", "pórrâ", "ｐｏｒｒａ", "p​orra", "porra!!!", "super-porra",
  "caralho", "c4r4lh0", "karalho", "ca ra lho", "krl", "CaRaLhUdO",
  "puta", "p u t a", "PUT4", "put@ria", "fdp", "f.d.p", "vsf",
  "sexo", "$3x0", "s3xy", "5exo", "porno", "p0rn0", "pornografia", "xvideos.com", "https://www.xvideos.com/x",
  "buceta", "bvceta" /* não é leet comum — deve passar? */, "xoxota", "x0x0t4", "punheta", "punh3t4", "boquete", "b0qu3t3",
  "nudes", "nud3s", "packdopezinho", "loli", "l0l1", "ninfeta", "n1nf3t4", "pedofilia", "p3d0",
  "viado", "v1ad0", "retardado", "r3t4rd4d0",
  "merda", "m3rd4", "mmmerda", "bosta", "b0st4", "cu", "c.u", "cuzao", "foda", "f0d4", "fuder", "phoda",
  "p4u", "r.o.l.a", "p i n t o", "0ral", "paaau", "р4u",
  "p0rr@", "c@r@lh0", "P.0.R.R.A", "s e x o", "s3 x0", "nov1 nh4s", "N 0 V 1 N H 4 S", "x x x", "p_u_t_a", "pu.ta", "put4ri4",
  "n0v!nh@s", "v.i.a.d.o", "n🔥o🔥v🔥i🔥n🔥h🔥a", "NoViNhAs", "n0vinh4zinha", "p*rra", "f*d*", "cara lho", "ca-ra-lho", "n00d3s", "0nlyf4ns", "h3nt41"
];
const libera = [
  "Camiseta preta tamanho M", "Bolo gostoso de chocolate", "Pau de selfie com bluetooth", "Pinto amarelinho de pelúcia",
  "Prova oral de inglês", "Cuscuz nordestino", "Computador gamer", "Disputa de preços", "Análise de dados", "Bitcoin e Ethereum",
  "Sexta-feira com desconto", "Sextou! Promoção", "Viaduto", "Estupendo", "Celular novinho na caixa", "Futebol de pelada",
  "Cockpit de simulador", "R$ 49,90 em 3x", "Entrega em 24h", "Kit com 100 unidades", "Chave Steam original", "Rolamento 6205",
  "Conta Netflix 1 mês", "Gift card R$ 50", "Transação segura via Pix", "Fortnite V-Bucks 1000", "Curso de Excel avançado",
  "Pacote de figurinhas", "Assinatura anual", "Desconto de 10% no Pix!", "Produto 100% original", "Molho de pimenta",
  "Capa para iPhone 15", "Pulseira de prata", "Analista de sistemas", "Estupidez não", "Cafeteira", "Óculos de sol",
  "Pé do móvel de madeira", "5 * 3 = 15", "c*m certeza", "PROMO***", "Cara legal", "Por favor", "Pedido número 7"
];

test("bloqueia termos e disfarces", () => {
  const falhou = bloqueia.filter(w => w !== "bvceta" && analisar(w).ok);
  assert.deepEqual(falhou, []);
});
test("não bloqueia textos normais", () => {
  const falsos = libera.map(w => [w, analisar(w)]).filter(([, r]) => !r.ok).map(([w, r]) => w + " → " + r.matches.map(m => m.termo).join(","));
  assert.deepEqual(falsos, []);
});
test("frase completa aponta o trecho e a categoria", () => {
  const r = analisar("Promoção das N0v1nh4s 🔥 só hoje");
  assert.equal(r.ok, false);
  assert.equal(r.matches[0].categoria, "menores");
  assert.equal(r.matches[0].trecho, "N0v1nh4s");
});
