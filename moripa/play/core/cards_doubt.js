// ダウト（Doubt.swift を写した）
"use strict";
import { RNG, standardDeck, rankLabel, nameOf, tableView, notAllowed, notYourTurn, notInHand, gameOver } from "./common.js";
import { foldIds, mixFirst, sorter, tupleLess, minBy, groupBy, countsOf, idList, has, member } from "./cards_util.js";

const byRank = sorter((a, b) => tupleLess([a.rank, a.suit ?? 0], [b.rank, b.suit ?? 0]));

/// ダウト：ジョーカーなしの52枚を全部配る。A→2→…→K→A と、番の人は「いまの数」として1〜4枚を裏向きで出す（うそでもよい）。
/// 次の人が出す前なら、誰でも「ダウト！」と言える。めくって、うそなら出した人が、本当なら言った人が、場の山を全部引き取る。
/// 手札がなくなった人から上がり（最後の札がダウトされずに通ったとき）。最後まで残った人が負け。
export class Doubt {
  static key = "doubt";

  constructor({ players, starter, seed }) {
    this.players = players;
    this.hands = {};
    this.pile = [];             // 場の山（裏向き）
    this.turn = null;
    this.ranking = [];
    this.log = "";
    this.number = 1;            // いま出す数（1=A … 13=K）
    this.last = null;           // 直前に出した人と札 { player, cards, number }（次の人が出すまで、ダウトできる）
    this.revealed = [];         // ダウトでめくった札（次に誰かが出すまで見せる）
    this.moves = 0;             // 何手目か（コンピューターの迷いに使う）
    const rng = new RNG(seed);
    for (const p of players) this.hands[p.id] = [];
    const deck = rng.shuffle(standardDeck(0));
    const si = players.findIndex(p => p.id === starter);
    const start = si < 0 ? 0 : si;
    let i = start;
    while (deck.length) { this.hands[players[i % players.length].id].push(deck.pop()); i++; }
    for (const p of players) this.hands[p.id].sort(byRank);
    this.turn = players.length ? players[start].id : null;
    this.log = `${this.name(this.turn ?? "")} から。A を出してね`;
  }

  name(id) { return nameOf(this.players, id); }
  get isOver() { return this.turn === null; }
  static label(n) { return rankLabel({ suit: 0, rank: n }); }
  /// まだ遊んでいる人（上がりが決まっていない人）。最後の札が通るのを待っている人も含む（その人に番は回らない）
  isActive(p) { return !this.ranking.includes(p) && has(this.hands, p); }
  next(p) {
    const i = this.players.findIndex(x => x.id === p);
    if (i < 0) return null;
    for (let k = 1; k <= this.players.length; k++) {
      const q = this.players[(i + k) % this.players.length].id;
      if (q !== p && this.isActive(q) && this.hands[q].length) return q;
    }
    return null;
  }

  // ---------- 操作 ----------

  apply(action, p) {
    member(this.hands, p);
    if (this.isOver) throw gameOver();
    switch (action?.t) {
      case "play": {
        if (this.turn !== p) throw notYourTurn();
        const ids = idList(action) ?? [];
        if (ids.length < 1 || ids.length > 4 || new Set(ids).size !== ids.length) throw notAllowed("1〜4枚選んでね");
        const cards = ids.map(id => this.hands[p].find(c => c.id === id)).filter(Boolean);
        if (cards.length !== ids.length) throw notInHand();
        this.settle();                                           // 前の人の札は、これで通った
        if (this.isOver) return;
        this.hands[p] = this.hands[p].filter(c => !cards.includes(c));
        this.pile.push(...cards);
        this.moves++;
        this.revealed = [];
        this.last = { player: p, cards, number: this.number };
        this.log = `${this.name(p)} が「${Doubt.label(this.number)}」を${cards.length}枚出した` + (this.hands[p].length ? "" : "　最後の札！");
        this.number = this.number % 13 + 1;
        this.turn = this.next(p);
        if (this.turn === null) this.settle();                  // ほかに出せる人がいない
        return;
      }
      case "doubt": {
        const l = this.last;
        if (!l) throw notAllowed("ダウトできる札がないよ");
        if (l.player === p) throw notAllowed("自分の札にはダウトできないよ");
        if (!this.isActive(p) || !this.hands[p].length) throw notAllowed("上がった人はダウトできないよ");
        this.moves++;
        const lie = l.cards.some(c => c.rank !== l.number);
        const taker = lie ? l.player : p;
        this.hands[taker].push(...this.pile);
        this.hands[taker].sort(byRank);
        this.revealed = l.cards;
        const n = this.pile.length;
        this.pile = [];
        this.last = null;
        this.log = `${this.name(p)} が ダウト！ → ` + (lie ? `うそ！ ${this.name(l.player)} が ${n}枚 引き取り` : `本当だった… ${this.name(p)} が ${n}枚 引き取り`);
        if (!lie) this.finishIfEmpty(l.player);
        // ダウトのあとは、出した人の次の人から（いまの数はそのまま進む）
        const t = this.turn;
        if (t !== null && (!this.isActive(t) || !this.hands[t].length)) this.turn = this.next(t);
        if (this.turn === null || this.players.map(x => x.id).filter(x => this.isActive(x)).length <= 1) this.endIfLastOne();
        return;
      }
      default:
        throw notAllowed("ダウトでは、出すかダウトだけ");
    }
  }

  /// 前の人の札がダウトされずに通った。最後の札だったら上がり
  settle() {
    const l = this.last;
    if (!l) return;
    this.last = null;
    this.finishIfEmpty(l.player);
    this.endIfLastOne();
  }

  finishIfEmpty(p) {
    if (this.hands[p].length || this.ranking.includes(p)) return;
    this.ranking.push(p);
    this.log += `　${this.name(p)} 上がり！`;
  }

  endIfLastOne() {
    const left = this.players.map(x => x.id).filter(x => this.isActive(x));
    if (left.length <= 1) {
      if (left.length) this.ranking.push(left[0]);
      this.turn = null;
      this.log += "　おしまい！";
    }
  }

  view(p) {
    const notes = [`次は「${Doubt.label(this.number)}」`];
    if (this.last) notes.push(`${this.name(this.last.player)} の${this.last.cards.length}枚にダウトできる`);
    return tableView({
      game: "doubt", players: this.players, turn: this.turn, myHand: has(this.hands, p) ? [...this.hands[p]] : [],
      handCounts: countsOf(this.hands), field: this.revealed.length ? [[...this.revealed]] : [],
      drawPile: 0, discard: this.pile.length, log: this.log, ranking: [...this.ranking], over: this.isOver,
      pickFrom: this.last?.player ?? null, notes,
    });
  }

  // ---------- コンピューター ----------

  /// 番のコンピューターは、出す前に前の人の札を疑うか決める。
  /// よわい：たまに当てずっぽうでダウト・本当の札も1枚ずつ。ふつう：手札と合わせて5枚以上ならダウト・持っている札は全部出す。
  /// つよい：さらに上がりそうな人と怪しい枚数を疑い、うそは先の番で要らない札でつく。
  botAction(p) {
    if (this.turn !== p || !has(this.hands, p) || !this.hands[p].length) return null;
    const hand = this.hands[p];
    const level = this.players.find(x => x.id === p)?.botLevel ?? 2;
    const seed = Number(mixFirst(foldIds(BigInt(this.moves) * 7919n, hand)) % 1000000n);
    const l = this.last;
    if (l) {
      const mine = hand.filter(c => c.rank === l.number).length;
      const sure = mine + l.cards.length > 4;
      // 長引いたら、もう疑わない（残り2人だと、互いの手札が全部わかって終わらなくなるため）
      if (this.moves <= 400) {
        const left = this.hands[l.player].length;
        if (level <= 1) { if (sure || seed % 7 === 0) return { t: "doubt" }; }
        else if (level === 2) { if (sure) return { t: "doubt" }; }
        else {
          if (sure) return { t: "doubt" };
          if (left === 0 && mine + l.cards.length >= 2) return { t: "doubt" };      // 上がりは止めにいく
          if (mine >= 1 && mine + l.cards.length === 4 && this.pile.length <= 10) return { t: "doubt" };
          if (left === 0 && this.pile.length <= 12 && seed % 2 === 0) return { t: "doubt" };
        }
      }
    }
    const real = hand.filter(c => c.rank === this.number);
    if (real.length) return { t: "play", cards: (level <= 1 ? [real[0]] : real).map(c => c.id) };
    // うそ：つよいは、次の番から当分は要らない数の札
    if (level >= 3) {
      const n = this.players.map(x => x.id).filter(x => this.isActive(x)).length;
      const need = new Set([1, 2, 3].map(k => (this.number - 1 + n * k) % 13 + 1));
      const spare = hand.filter(c => !need.has(c.rank));
      const counts = groupBy(spare, c => c.rank);
      const c = minBy(spare, (a, b) => tupleLess([counts.get(a.rank).length, a.id], [counts.get(b.rank).length, b.id]));
      if (c) return { t: "play", cards: [c.id] };
    }
    return { t: "play", cards: [hand[seed % hand.length].id] };
  }
}
