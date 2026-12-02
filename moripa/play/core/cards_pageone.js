// ページワン（PageOne.swift を写した）
"use strict";
import { RNG, standardDeck, cardLabel, rankLabel, SUITS, nameOf, tableView, notAllowed, notYourTurn, notInHand, gameOver } from "./common.js";
import { foldIds, mixFirst, sorter, tupleLess, minBy, maxBy, groupBy, countsOf, idList, has, member } from "./cards_util.js";

/// ページワン：ジョーカーなしの52枚。1人7枚（5〜6人は6枚、7〜8人は5枚）配り、山から1枚めくって始める。
/// 番の人は、場の一番上と同じマークか同じ数の札を1枚出す。出せない（出さない）ときは山から1枚引き、引いた札が出せれば出してもよい。
/// 残り1枚になったら「ページワン！」と言う。言い忘れを誰かに指摘されたら2枚引く。手札がなくなった順に上がり。
/// 特別な札：8＝好きなマークに変える、2＝次の人は2枚引く（2を重ねて次へ回せる）、J＝次の人を飛ばす。
export class PageOne {
  static key = "pageone";

  constructor({ players, starter, seed }) {
    this.players = players;
    this.hands = {};
    this.pile = [];             // 場（最後が一番上）
    this.stock = [];            // 山
    this.turn = null;
    this.ranking = [];
    this.log = "";
    this.penalty = 0;           // 2 が重なって、次の人が引く枚数
    this.declared = new Set();  // ページワンと言った人
    this.drew = false;          // 番の人が、もう山から引いたか
    this.drawn = null;          // 引いた札（引いたあとは、この札だけ出せる）
    this.moves = 0;
    this.rng = new RNG(seed);
    const deck = this.rng.shuffle(standardDeck(0));
    const n = players.length;
    const per = n <= 4 ? 7 : n <= 6 ? 6 : 5;
    for (const p of players) this.hands[p.id] = deck.splice(deck.length - per, per).sort(sorter(PageOne.order));
    // 最初の場は、特別でない札にする
    let first = deck.length - 1;
    for (let i = deck.length - 1; i >= 0; i--) if (![2, 8, 11].includes(deck[i].rank)) { first = i; break; }
    this.pile = deck.splice(first, 1);
    this.stock = deck;
    this.suit = this.pile[0].suit;  // いま出せるマーク（8で変わる）
    this.turn = n ? (players.some(p => p.id === starter) ? starter : players[0].id) : null;
    this.log = `場は ${cardLabel(this.pile[0])}。${this.name(this.turn ?? "")} から`;
  }

  name(id) { return nameOf(this.players, id); }
  get isOver() { return this.turn === null; }
  static order(a, b) { return tupleLess([a.suit ?? 9, a.rank], [b.suit ?? 9, b.rank]); }
  isActive(p) { return has(this.hands, p) && this.hands[p].length > 0; }
  next(p, skip = 0) {
    const i = this.players.findIndex(x => x.id === p);
    if (i < 0) return null;
    let left = skip;
    for (let k = 1; k <= this.players.length * 2; k++) {
      const q = this.players[(i + k) % this.players.length].id;
      if (!this.isActive(q)) continue;
      if (left === 0) return q;
      left--;
    }
    return null;
  }
  get top() { return this.pile[this.pile.length - 1]; }

  /// この札を、いま出せるか
  canPlay(c) {
    if (this.penalty > 0) return c.rank === 2;
    return c.rank === 8 || c.suit === this.suit || c.rank === this.top.rank;
  }

  // ---------- 操作 ----------

  apply(action, p) {
    member(this.hands, p);
    if (this.isOver) throw gameOver();
    switch (action?.t) {
      case "play": {
        const ids = idList(action) ?? [];
        if (ids.length !== 1) throw notAllowed("1枚ずつ出してね");
        this.play(ids[0], null, p);
        return;
      }
      case "wild": {
        if (!Number.isInteger(action.suit) || action.suit < 0 || action.suit > 3) throw notAllowed("8は、変えるマークを選んでね");
        this.play(action.card, action.suit, p);
        return;
      }
      case "draw":
        if (this.turn !== p) throw notYourTurn();
        if (this.drew) throw notAllowed("引いた札を出すか、パスしてね");
        if (this.penalty > 0) {
          const n = this.penalty;
          this.take(n, p);
          this.penalty = 0;
          this.log = `${this.name(p)} は ${n}枚 引いた`;
          this.endTurn(p);
        } else {
          const before = new Set(this.hands[p].map(c => c.id));
          this.take(1, p);
          this.drew = true;
          this.drawn = this.hands[p].find(c => !before.has(c.id))?.id ?? null;
          this.log = `${this.name(p)} は 1枚 引いた`;
          if (!this.hands[p].some(c => c.id === this.drawn && this.canPlay(c))) { this.log += "（出せない）"; this.endTurn(p); }
        }
        return;
      case "pass":
        if (this.turn !== p) throw notYourTurn();
        if (!this.drew) throw notAllowed("先に山から1枚引いてね");
        this.log = `${this.name(p)} はパス`;
        this.endTurn(p);
        return;
      case "declare": {
        const n = this.hands[p].length;
        if (!(n === 1 || (n === 2 && this.turn === p))) throw notAllowed("残り1枚のときに言ってね");
        this.declared.add(p);
        this.log = `${this.name(p)}「ページワン！」`;
        return;
      }
      case "callOut": {
        const q = this.forgot;
        if (q === null || q === p) throw notAllowed("言い忘れている人はいないよ");
        this.take(2, q);
        this.log = `${this.name(p)} が指摘！ ${this.name(q)} はページワンを言い忘れ → 2枚 引く`;
        return;
      }
      default:
        throw notAllowed("ページワンでは、出す・引く・パスだけ");
    }
  }

  /// 残り1枚なのに、ページワンを言っていない人
  get forgot() { return this.players.map(x => x.id).find(id => this.hands[id]?.length === 1 && !this.declared.has(id)) ?? null; }

  play(id, chosen, p) {
    if (this.turn !== p) throw notYourTurn();
    const c = this.hands[p].find(x => x.id === id);
    if (!c) throw notInHand();
    if (this.drew && c.id !== this.drawn) throw notAllowed("引いたあとは、引いた札だけ出せるよ");
    if (!this.canPlay(c)) {
      throw notAllowed(this.penalty > 0 ? `2を重ねるか、${this.penalty}枚引いてね` : `${SUITS[this.suit]} か ${rankLabel(this.top)} の札を出してね`);
    }
    if (c.rank === 8 && chosen === null) throw notAllowed("8は、変えるマークを選んでね");
    this.hands[p] = this.hands[p].filter(x => x.id !== id);
    this.pile.push(c);
    this.moves++;
    this.suit = c.rank === 8 ? chosen : c.suit;
    this.log = `${this.name(p)} が ${cardLabel(c)} を出した`;
    let skip = 0;
    switch (c.rank) {
      case 8: this.log += `　${SUITS[this.suit]} に変更`; break;
      case 2: this.penalty += 2; this.log += `　次の人は ${this.penalty}枚 引く`; break;
      case 11: skip = 1; this.log += "　1人飛ばし"; break;
    }
    if (this.hands[p].length !== 1) this.declared.delete(p);
    if (!this.hands[p].length) {
      this.ranking.push(p);
      this.declared.delete(p);
      this.log += `　${this.name(p)} 上がり！`;
      const left = this.players.map(x => x.id).filter(x => this.isActive(x));
      if (left.length <= 1) {
        this.ranking.push(...left);
        this.turn = null;
        this.log += "　おしまい！";
        return;
      }
    }
    this.endTurn(p, skip);
  }

  endTurn(p, skip = 0) {
    this.drew = false;
    this.drawn = null;
    this.moves++;
    const active = this.players.map(x => x.id).filter(x => this.isActive(x)).length;
    if (skip > 0 && active === 2 && this.isActive(p)) this.turn = p;  // 2人で J なら、もう一度自分
    else this.turn = this.next(p, skip);
  }

  /// 山から n 枚。山がなくなったら、場の一番上を残して切り直す
  take(n, p) {
    for (let i = 0; i < n; i++) {
      if (!this.stock.length) {
        if (this.pile.length <= 1) break;
        this.stock = this.rng.shuffle(this.pile.slice(0, -1));
        this.pile = [this.pile[this.pile.length - 1]];
      }
      this.hands[p].push(this.stock.pop());
    }
    this.hands[p].sort(sorter(PageOne.order));
    if (this.hands[p].length > 1) this.declared.delete(p);
  }

  view(p) {
    const notes = [`マーク ${SUITS[this.suit]}`];
    if (this.penalty > 0) notes.push(`2が重なって +${this.penalty}`);
    for (const q of this.declared) if (this.hands[q]?.length === 1) notes.push(`${this.name(q)} ページワン`);
    return tableView({
      game: "pageone", players: this.players, turn: this.turn, myHand: has(this.hands, p) ? [...this.hands[p]] : [],
      handCounts: countsOf(this.hands), field: [this.pile.slice(-3)], drawPile: this.stock.length,
      discard: this.pile.length, log: this.log, ranking: [...this.ranking], over: this.isOver,
      pickFrom: this.forgot, notes, canPass: this.turn === p && this.drew,
    });
  }

  // ---------- コンピューター ----------

  /// よわい：出せる札を当てずっぽうに・ときどきページワンを言い忘れる。
  /// ふつう：特別な札は後に回す。8はいちばん多いマークに。つよい：さらに、上がりそうな人の前では2とJで止め、指摘も忘れない。
  botAction(p) {
    if (!has(this.hands, p)) return null;
    const hand = this.hands[p];
    const level = this.players.find(x => x.id === p)?.botLevel ?? 2;
    const roll = Number(mixFirst(foldIds(BigInt(this.moves) * 7919n + 1n, hand)) % 1000n);
    if (level >= 3 && this.forgot !== null && this.forgot !== p && this.turn === p) return { t: "callOut" };
    if (this.turn !== p) return null;
    // 2枚から1枚出すときは先に言う（よわいは3回に1回忘れる・ふつうは8回に1回）
    if (hand.length === 2 && !this.declared.has(p) && hand.some(c => this.canPlay(c))) {
      const forget = level <= 1 ? roll % 3 === 0 : level === 2 ? roll % 8 === 0 : false;
      if (!forget) return { t: "declare" };
    }
    const playable = hand.filter(c => this.canPlay(c) && (!this.drew || c.id === this.drawn));
    if (!playable.length) return this.drew ? { t: "pass" } : { t: "draw" };
    const best = c => {
      const counts = groupBy(hand.filter(x => x.id !== c.id && x.suit !== null), x => x.suit);
      const m = maxBy([...counts.entries()], (a, b) => tupleLess([a[1].length, a[0]], [b[1].length, b[0]]));
      return m ? m[0] : this.suit;
    };
    let pick;
    if (level <= 1) {
      pick = playable[roll % playable.length];
    } else {
      const nx = this.next(p);
      const nextHand = nx !== null ? (this.hands[nx]?.length ?? 9) : 9;
      const score = c => {
        let s = 0;
        if (c.rank === 8) s += 50;                          // 8は最後まで取っておく
        if (c.rank === 2 || c.rank === 11) s += level >= 3 && nextHand <= 2 ? -40 : 20;
        if (c.suit !== null) s -= hand.filter(x => x.suit === c.suit).length * (level >= 3 ? 3 : 1);   // 多いマークを続ける
        return s;
      };
      pick = minBy(playable, (a, b) => tupleLess([score(a), a.id], [score(b), b.id]));
    }
    return pick.rank === 8 ? { t: "wild", card: pick.id, suit: best(pick) } : { t: "play", cards: [pick.id] };
  }

  /// 試し用：手札を決める（足した札は山・場から抜く）
  forceHand(p, cards) {
    const ids = new Set(cards.map(c => c.id));
    const old = this.hands[p].filter(c => !ids.has(c.id));
    for (const q of Object.keys(this.hands)) if (q !== p) this.hands[q] = this.hands[q].filter(c => !ids.has(c.id));
    this.stock = [...old, ...this.stock.filter(c => !ids.has(c.id))];
    this.hands[p] = [...cards].sort(sorter(PageOne.order));
    if (cards.length !== 1) this.declared.delete(p);
  }
  /// 試し用：場の一番上を決める
  forceTop(c) {
    if (Object.values(this.hands).some(h => h.some(x => x.id === c.id))) { this.suit = c.suit ?? this.suit; return; }
    this.stock = this.stock.filter(x => x.id !== c.id); this.pile = this.pile.filter(x => x.id !== c.id);
    this.pile.push(c); this.suit = c.suit ?? this.suit;
  }
}
