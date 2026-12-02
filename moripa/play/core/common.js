// もりパ Web 版の土台（12/2 モリオ「全部移して」）。core/Sources/PartyCore の Swift を JavaScript に写したもの。
// どの遊びも同じ約束（TableGame）：players / turn / isOver / ranking / apply(action, by) / view(pid) / botAction(pid)。
// 親（部屋を作った人）のブラウザだけがこれを動かし、view(pid) を各自へ送る。
"use strict";

// ---------- 乱数（種があれば同じ並び。試し用） ----------
export class RNG {
  constructor(seed) { this.s = (seed === undefined ? Math.floor(Math.random() * 2 ** 32) : seed) >>> 0; }
  next() {   // 0 以上 1 未満（mulberry32）
    let t = (this.s = (this.s + 0x6d2b79f5) >>> 0);
    t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }
  int(n) { return Math.floor(this.next() * n); }                 // 0..n-1
  pick(a) { return a.length ? a[this.int(a.length)] : undefined; }
  shuffle(a) { a = a.slice(); for (let i = a.length - 1; i > 0; i--) { const j = this.int(i + 1); [a[i], a[j]] = [a[j], a[i]]; } return a; }
}

// ---------- 遊びのまちがい（Swift の TableError） ----------
export class GameError extends Error {
  constructor(kind, msg) { super(msg || kind); this.kind = kind; }
  get message_ja() {
    switch (this.kind) {
      case "notYourTurn": return "あなたの番じゃないよ";
      case "notInHand": return "そのカードは手札にないよ";
      case "gameOver": return "もう終わったよ";
      default: return this.message;
    }
  }
}
export const notYourTurn = () => new GameError("notYourTurn");
export const notInHand = () => new GameError("notInHand");
export const gameOver = () => new GameError("gameOver");
export const notAllowed = msg => new GameError("notAllowed", msg);

// ---------- トランプ ----------
// カード：{ id, suit: 0♠ 1♥ 2♦ 3♣ / null（ジョーカー）, rank: 1(A)〜13(K) / 0（ジョーカー） }
export const SUITS = ["♠", "♥", "♦", "♣"];
export const Suit = { spade: 0, heart: 1, diamond: 2, club: 3 };
export const isRed = s => s === 1 || s === 2;
export const isJoker = c => c.suit === null;
export const rankLabel = c => ({ 0: "JOKER", 1: "A", 11: "J", 12: "Q", 13: "K" })[c.rank] ?? String(c.rank);
export const cardLabel = c => isJoker(c) ? "JOKER" : SUITS[c.suit] + rankLabel(c);
export function standardDeck(jokers = 0) {
  const cards = []; let id = 0;
  for (let s = 0; s < 4; s++) for (let r = 1; r <= 13; r++) cards.push({ id: id++, suit: s, rank: r });
  for (let j = 0; j < jokers; j++) cards.push({ id: id++, suit: null, rank: 0 });
  return cards;
}

// ---------- 人 ----------
// Player：{ id, name, color(0〜7), isBot, botLevel(1〜3) }
export const nameOf = (players, id) => (players.find(p => p.id === id) || {}).name ?? "?";

// 2回目からの順番の決め方（Players.swift の TurnOrder）
export function starterFor(rule, players, previousRanking, previousStarter, hands, rng) {
  const ids = players.map(p => p.id);
  if (!ids.length) return "";
  const pick = rng.pick(ids);
  const holderOfDiamond3 = () => { for (const [p, h] of Object.entries(hands || {})) if (h.some(c => c.suit === 2 && c.rank === 3)) return p; return null; };
  if (!previousRanking || !previousRanking.length) {
    if (rule === "diamond3") return holderOfDiamond3() ?? pick;
    return pick;
  }
  switch (rule) {
    case "loserFirst": case "daihinminFirst": return [...previousRanking].reverse().find(id => ids.includes(id)) ?? pick;
    case "winnerFirst": return previousRanking.find(id => ids.includes(id)) ?? pick;
    case "nextOfPrevious": { const i = ids.indexOf(previousStarter); return i < 0 ? pick : ids[(i + 1) % ids.length]; }
    case "diamond3": return holderOfDiamond3() ?? pick;
    default: return pick;
  }
}

// ---------- 見え方（Swift の TableView。親から各自へ送る形） ----------
export function tableView(o) {
  return {
    game: o.game, players: o.players, turn: o.turn ?? null, myHand: o.myHand ?? [], handCounts: o.handCounts ?? {},
    field: o.field ?? [], drawPile: o.drawPile ?? 0, discard: o.discard ?? 0, log: o.log ?? "", ranking: o.ranking ?? [],
    over: !!o.over, pickFrom: o.pickFrom ?? null, hover: o.hover ?? null, notes: o.notes ?? [], info: o.info ?? "",
    giveCount: o.giveCount ?? 0, canPass: !!o.canPass, discardTop: o.discardTop ?? null, party: o.party ?? null,
    daifugoRules: o.daifugoRules ?? null,
  };
}

// ---------- トランプ以外の遊びの見え方（Swift の PartyInfo） ----------
// input：{ t: "none" } / { t: "text", hint } / { t: "number", unit } / { t: "choices", options } /
//        { t: "guess", players, options } / { t: "vote", players } / { t: "drawing", bg } / { t: "trade", hand, picked, others }
// reveal：{ player, text, sub, drawing }   spotlight：{ title, sub, gained, good, big }
export function partyInfo(o) {
  return {
    phase: o.phase ?? "", headline: o.headline ?? "", emoji: o.emoji ?? "", secret: o.secret ?? "", card: o.card ?? null,
    input: o.input ?? { t: "none" }, submitted: o.submitted ?? [], reveals: o.reveals ?? [], scores: o.scores ?? {},
    round: o.round ?? 1, rounds: o.rounds ?? 1, hostNext: o.hostNext ?? null, timerEnd: o.timerEnd ?? null,
    winLose: !!o.winLose, spotlight: o.spotlight ?? null, gained: o.gained ?? {}, roster: o.roster ?? null,
  };
}
export const reveal = (player, text, sub = "", drawing = null) => ({ player, text, sub, drawing });
export const spotlight = (title, sub, { gained = 0, good, big = "" }) => ({ title, sub, gained, good, big });
/// いまの段階のしるし（画面が操作に付けて送り、親は段階が変わっていたら捨てる）
export const tokenOf = info => `${info.phase}|${info.round}|${info.headline}|${info.timerEnd ?? 0}`;

/// この回で増えた点（答え合わせの前に取っておいた点との差）
export function gains(now, before) {
  const r = {};
  for (const [k, v] of Object.entries(now)) { const d = v - (before[k] ?? 0); if (d) r[k] = d; }
  return r;
}
/// 2人組を点の多い順に（同じ点なら並びの先）。keepZero が false なら 0 点の組は出さない
export function rankedPairs(ids, keepZero, score) {
  const out = [];
  for (let i = 0; i < ids.length; i++) for (let j = i + 1; j < ids.length; j++) { const n = score(ids[i], ids[j]); if (keepZero || n > 0) out.push([ids[i], ids[j], n]); }
  return out.map((e, i) => [e, i]).sort((a, b) => b[0][2] - a[0][2] || a[1] - b[1]).map(x => x[0]);
}
/// 点数から順位（同点は席順）
export function rankByScore(players, scores) {
  return players.map((p, i) => [p.id, i]).sort((a, b) => (scores[b[0]] ?? 0) - (scores[a[0]] ?? 0) || a[1] - b[1]).map(x => x[0]);
}
/// "id=番号;id=番号"（当てる答え）
export const formatGuess = g => Object.keys(g).sort().map(k => `${k}=${g[k]}`).join(";");
export function parseGuess(s) {
  const out = {};
  for (const part of String(s).split(";")) { const i = part.indexOf("="); if (i > 0) { const n = parseInt(part.slice(i + 1), 10); if (!isNaN(n)) out[part.slice(0, i)] = n; } }
  return out;
}

// ---------- 絵（Swift の Sketch。線の文字列） ----------
// "h<高さ>|<色>,<太さ>;x,y x,y ...|..."（x・y は 0〜1。高さは横に対する縦の比）
export const Sketch = {
  maxPoints: 4000,
  parse(s) {
    let h = 1; const strokes = [];
    for (const part of String(s || "").split("|")) {
      if (!part) continue;
      if (part[0] === "h") { h = parseFloat(part.slice(1)) || 1; continue; }
      const i = part.indexOf(";"); if (i < 0) continue;
      const [c, w] = part.slice(0, i).split(",");
      const points = part.slice(i + 1).split(" ").map(p => p.split(",").map(Number)).filter(xy => xy.length === 2 && xy.every(v => !isNaN(v)));
      strokes.push({ color: parseInt(c, 10) || 0, width: parseFloat(w) || 3, points });
    }
    return { height: h, strokes };
  },
  encode(height, strokes, limit = Infinity) {
    let budget = limit; const parts = height === 1 ? [] : ["h" + fmt(height)];
    for (const s of strokes) {
      if (!s.points.length || budget <= 0) continue;
      const pts = s.points.slice(0, budget); budget -= pts.length;
      parts.push(`${s.color},${fmt(s.width)};` + pts.map(([x, y]) => fmt(x) + "," + fmt(y)).join(" "));
    }
    return parts.join("|");
  },
  clamp(s) { const d = Sketch.parse(s); return Sketch.encode(d.height, d.strokes, Sketch.maxPoints); },
};
function fmt(v) { return String(Math.round(v * 1000) / 1000); }
