// ババ抜き（Babanuki.swift を写した）
"use strict";
import { RNG, standardDeck, isJoker, rankLabel, nameOf, tableView, notAllowed, notYourTurn, gameOver } from "./common.js";
import { u64, countsOf, has, member } from "./cards_util.js";

const utf8Sum = s => new TextEncoder().encode(s).reduce((a, b) => a + b, 0);

/// ババ抜き：ジョーカー1枚を入れて全部配り、同じ数の2枚組は自動で捨てる。
/// 番の人は、次の人（席の順で、まだ手札がある人）の裏向きの手札から1枚引く。そろったら自動で捨てる。
/// 手札がなくなった人から上がり。最後にジョーカーを持って残った1人が負け。
export class Babanuki {
  static key = "babanuki";

  constructor({ players, starter, seed }) {
    this.players = players;
    this.hands = {};            // 並びは本人の画面と同じ（引く人は左から何枚目かで選ぶ）
    this.pairs = [];            // 捨てた組（出た順）
    this.turn = null;
    this.ranking = [];
    this.log = "";
    this.moves = 0;
    this.hover = null;          // 番の人が指をかけている位置（引く・混ぜると消える）
    this.rng = new RNG(seed);
    for (const p of players) this.hands[p.id] = [];
    const deck = this.rng.shuffle(standardDeck(1));
    let i = 0;
    while (deck.length) { this.hands[players[i % players.length].id].push(deck.pop()); i++; }
    for (const p of players) {
      this.hands[p.id] = Babanuki.dropPairs(this.hands[p.id], this.pairs);
      this.hands[p.id] = this.rng.shuffle(this.hands[p.id]);
    }
    this.log = "そろった組を捨てました";
    this.finishEmpty(players.map(p => p.id));
    this.turn = this.isActive(starter) ? starter : this.next(starter);
    this.checkOver();
  }

  name(id) { return nameOf(this.players, id); }
  get isOver() { return this.turn === null; }
  isActive(p) { return has(this.hands, p) && this.hands[p].length > 0; }

  /// p の次の、まだ手札がある人（p 自身は除く）
  next(p) {
    const i = this.players.findIndex(x => x.id === p);
    if (i < 0) return null;
    for (let k = 1; k < Math.max(this.players.length, 1); k++) {
      const q = this.players[(i + k) % this.players.length].id;
      if (this.isActive(q)) return q;
    }
    return null;
  }

  /// 番の人が引く相手
  get pickFrom() { return this.turn === null ? null : this.next(this.turn); }

  /// 同じ数の2枚組を捨てる（ジョーカーは組にならない）。3枚なら1枚残る
  static dropPairs(hand, pairs) {
    const keep = [];
    const waiting = new Map();
    for (const c of [...hand].sort((a, b) => a.id - b.id)) {
      if (isJoker(c)) { keep.push(c); continue; }
      if (waiting.has(c.rank)) { pairs.push([waiting.get(c.rank), c]); waiting.delete(c.rank); } else waiting.set(c.rank, c);
    }
    return [...keep, ...[...waiting.values()].sort((a, b) => a.id - b.id)];
  }

  finishEmpty(order) {
    for (const p of order) if (has(this.hands, p) && !this.hands[p].length && !this.ranking.includes(p)) this.ranking.push(p);
  }

  checkOver() {
    const left = this.players.map(x => x.id).filter(x => this.isActive(x));
    if (left.length > 1) return;
    if (left.length && !this.ranking.includes(left[0])) this.ranking.push(left[0]);
    this.turn = null;
    this.log = left.length ? `${this.name(left[0])} がジョーカーを持って負け！` : "おしまい";
  }

  apply(action, p) {
    member(this.hands, p);
    switch (action?.t) {
      case "shuffle":
        if (!this.hands[p].length) throw notAllowed("手札がないよ");
        this.hands[p] = this.rng.shuffle(this.hands[p]);
        if (p === this.pickFrom) this.hover = null;
        this.log = `${this.name(p)} が手札を混ぜた`;
        return;
      case "hover": {
        if (this.isOver) throw gameOver();
        if (this.turn !== p) throw notYourTurn();
        const i = action.i ?? null;
        if (i !== null) {
          const from = this.pickFrom;
          if (from === null || !Number.isInteger(i) || i < 0 || i >= this.hands[from].length) throw notAllowed("そのカードは選べないよ");
        }
        this.hover = i;
        return;
      }
      case "pick": {
        if (this.isOver) throw gameOver();
        if (this.turn !== p) throw notYourTurn();
        const i = action.i;
        const from = this.next(p);
        if (from === null || !Number.isInteger(i) || i < 0 || i >= this.hands[from].length) throw notAllowed("そのカードは選べないよ");
        const theirs = [...this.hands[from]];
        const c = theirs.splice(i, 1)[0];
        this.hands[from] = theirs;
        const mine = [...this.hands[p]];
        const j = isJoker(c) ? -1 : mine.findIndex(x => !isJoker(x) && x.rank === c.rank);
        if (j >= 0) {
          this.pairs.push([mine.splice(j, 1)[0], c]);
          this.log = `${this.name(p)} が ${this.name(from)} から引いて、${rankLabel(c)} がそろった！`;
        } else {
          mine.splice(this.rng.int(mine.length + 1), 0, c);
          this.log = `${this.name(p)} が ${this.name(from)} から1枚引いた`;
        }
        this.hands[p] = mine;
        this.hover = null;
        this.moves++;
        this.finishEmpty([from, p]);
        this.turn = this.next(p);
        this.checkOver();
        return;
      }
      default:
        throw notAllowed("ババ抜きでは、隣の人のカードを1枚選んでね");
    }
  }

  view(p) {
    return tableView({
      game: "babanuki", players: this.players, turn: this.turn, myHand: has(this.hands, p) ? [...this.hands[p]] : [],
      handCounts: countsOf(this.hands), field: this.pairs.slice(-6).map(x => [...x]), drawPile: 0,
      discard: this.pairs.length * 2, log: this.log, ranking: [...this.ranking], over: this.isOver,
      pickFrom: this.pickFrom, hover: this.hover,
    });
  }

  /// ババ抜きは運の遊び（相手の手札は見えない）なので、コンピューターは適当に1枚選ぶ。
  /// 先に指をかけて（相手の画面に出る）、次の一手で引く
  botAction(p) {
    if (this.turn !== p) return null;
    const from = this.pickFrom;
    const n = from !== null ? this.hands[from]?.length ?? 0 : 0;
    if (!n) return null;
    if (this.hover !== null && this.hover < n) return { t: "pick", i: this.hover };
    const h = u64(BigInt(this.moves) * 2654435761n + BigInt(this.pairs.length) * 40503n + BigInt(utf8Sum(p)));
    return { t: "hover", i: Number(h % BigInt(n)) };
  }
}
