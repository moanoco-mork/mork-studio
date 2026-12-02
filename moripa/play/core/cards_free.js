// ただのトランプ（FreeTrump.swift を写した）
"use strict";
import { RNG, standardDeck, isJoker, cardLabel, nameOf, tableView, notAllowed, notInHand } from "./common.js";
import { sorter, countsOf, idList, has, member } from "./cards_util.js";

/// ただのトランプ：切って配るだけ。家のルールで何でも遊べる（設計案）。
/// 番は一応回す（「パス」で次の人へ）が、誰でもいつでも出せる・引ける。
export class FreeTrump {
  static key = "free";

  constructor({ players, host, starter = null, jokers = 1, seed }) {
    this.players = players;
    this.host = host;
    this.hands = {};
    this.field = [];
    this.discard = [];
    this.log = "";
    this.turn = starter ?? players[0]?.id ?? null;
    this.rng = new RNG(seed);
    for (const p of players) this.hands[p.id] = [];
    this.drawPile = this.rng.shuffle(standardDeck(jokers));
  }

  name(id) { return nameOf(this.players, id); }
  get isOver() { return false; }
  get ranking() { return []; }

  apply(action, p) {
    member(this.hands, p);
    switch (action?.t) {
      case "deal": {
        if (p !== this.host) throw notAllowed("配るのは親だけ");
        const n = Number.isInteger(action.n) ? action.n : null;
        const all = this.rng.shuffle([...this.drawPile, ...this.discard, ...this.field.flat(), ...this.players.flatMap(x => this.hands[x.id])]);
        for (const k of Object.keys(this.hands)) this.hands[k] = [];
        this.field = []; this.discard = [];
        const total = Math.max(0, Math.min(all.length, n !== null ? n * this.players.length : all.length));
        for (let i = 0; i < total; i++) this.hands[this.players[i % this.players.length].id].push(all.pop());
        this.drawPile = all;
        for (const k of Object.keys(this.hands)) this.hands[k].sort(sorter(FreeTrump.order));
        this.log = n === null ? "全部配りました" : `${n}枚ずつ配りました`;
        return;
      }
      case "play": {
        const ids = idList(action) ?? [];
        if (!ids.length) throw notAllowed("カードを選んでね");
        const hand = this.hands[p];
        // 同じ id を2回送られても札が増えないように（Swift にはない確かめ）
        const cards = [...new Set(ids)].map(id => hand.find(c => c.id === id)).filter(Boolean);
        if (cards.length !== ids.length) throw notInHand();
        this.hands[p] = hand.filter(c => !ids.includes(c.id));
        this.field.push(cards);
        this.log = `${this.name(p)} が ${cards.map(cardLabel).join(" ")} を出した`;
        return;
      }
      case "draw":
        if (!this.drawPile.length) throw notAllowed("山がもうない");
        this.hands[p].push(this.drawPile.pop());
        this.hands[p].sort(sorter(FreeTrump.order));
        this.log = `${this.name(p)} が山から1枚引いた`;
        return;
      case "takeField": {
        const n = this.field.reduce((a, g) => a + g.length, 0);
        if (n <= 0) throw notAllowed("場にカードがない");
        this.hands[p].push(...this.field.flat());
        this.hands[p].sort(sorter(FreeTrump.order));
        this.field = [];
        this.log = `${this.name(p)} が場の${n}枚を取った`;
        return;
      }
      case "clearField":
        this.discard.push(...this.field.flat());
        this.field = [];
        this.log = "場を流しました";
        return;
      case "pass": {
        const i = this.players.findIndex(x => x.id === this.turn);
        if (this.turn !== null && i >= 0) this.turn = this.players[(i + 1) % this.players.length].id;
        this.log = `${this.name(p)} → 次は ${this.name(this.turn ?? "")}`;
        return;
      }
      default:
        throw notAllowed("この遊びでは使えません");
    }
  }

  /// 手札の並べ方：数の順（3→2 ではなく A→K、ジョーカーは最後）、同じ数はマーク順
  static order(a, b) {
    const ra = isJoker(a) ? 99 : a.rank, rb = isJoker(b) ? 99 : b.rank;
    return ra !== rb ? ra < rb : (a.suit ?? 9) < (b.suit ?? 9);
  }

  view(p) {
    return tableView({
      game: "free", players: this.players, turn: this.turn, myHand: has(this.hands, p) ? [...this.hands[p]] : [],
      handCounts: countsOf(this.hands), field: this.field.map(g => [...g]), drawPile: this.drawPile.length,
      discard: this.discard.length, log: this.log, ranking: [], over: false,
    });
  }

  /// ただのトランプのコンピューターは、自分の番なら1枚出して次へ回すだけ
  botAction(p) {
    if (this.turn !== p) return null;
    const c = this.hands[p]?.[0];
    return c ? { t: "play", cards: [c.id] } : { t: "pass" };
  }
}
