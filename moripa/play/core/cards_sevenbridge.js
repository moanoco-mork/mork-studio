// セブンブリッジ（SevenBridge.swift を写した）
"use strict";
import { RNG, standardDeck, cardLabel, nameOf, tableView, notAllowed, notYourTurn, notInHand, gameOver } from "./common.js";
import { foldIds, mixFirst, sorter, tupleLess, minBy, maxBy, groupBy, countsOf, idList, has, member } from "./cards_util.js";

const sum = a => a.reduce((x, y) => x + y, 0);

/// セブンブリッジ：ジョーカーなしの52枚。1人7枚配り、山から1枚めくって捨て札にする。
/// 番の人は、山か捨て札の一番上から1枚取る → 役を出す・人の役につける（何回でも）→ 1枚捨てる。
/// 役：同じ数3〜4枚／同じマークの続き番号3枚以上（A-2-3 と Q-K-A はよい、K-A-2 はだめ）／7 は1枚でも役。
/// 手札がなくなった人が勝ち。残りの人は、手札の点（A=1・2〜10はその数・J Q K=10）が少ない順。
/// 山がなくなったら、そこでおしまい（全員を手札の点が少ない順に並べる）。
/// （ポン・チー・ジョーカーは入れていない。家族で遊びやすいように）
export class SevenBridge {
  static key = "sevenbridge";

  constructor({ players, starter, seed }) {
    this.players = players;
    this.hands = {};
    this.melds = [];            // 場に出た役（だれの物でもつけられる）
    this.discards = [];         // 捨て札（最後が一番上）
    this.stock = [];
    this.turn = null;
    this.ranking = [];
    this.log = "";
    this.drew = false;
    this.moves = 0;
    this.rng = new RNG(seed);
    const deck = this.rng.shuffle(standardDeck(0));
    for (const p of players) this.hands[p.id] = deck.splice(deck.length - 7, 7).sort(sorter(SevenBridge.order));
    this.discards = [deck.pop()];
    this.stock = deck;
    this.turn = players.length ? (players.some(p => p.id === starter) ? starter : players[0].id) : null;
    this.log = `${this.name(this.turn ?? "")} から。山か捨て札から1枚取ってね`;
  }

  name(id) { return nameOf(this.players, id); }
  get isOver() { return this.turn === null; }
  static order(a, b) { return tupleLess([a.suit ?? 9, a.rank], [b.suit ?? 9, b.rank]); }
  static points(c) { return Math.min(c.rank, 10); }
  handPoints(p) { return sum(this.hands[p].map(SevenBridge.points)); }

  // ---------- 役 ----------

  /// 役として出せるか（7だけの組は1枚から）
  static isMeld(cards) {
    if (!cards.length || new Set(cards.map(c => c.id)).size !== cards.length) return false;
    if (cards.every(c => c.rank === 7)) return true;
    if (cards.length >= 3 && new Set(cards.map(c => c.rank)).size === 1) return cards.length <= 4;
    const s = cards[0].suit;
    if (!(cards.length >= 3 && s !== null && cards.every(c => c.suit === s))) return false;
    const ranks = cards.map(c => c.rank).sort((a, b) => a - b);
    const consecutive = r => r.every((x, i) => i === 0 || x === r[i - 1] + 1);
    if (consecutive(ranks)) return true;
    // A を K の次として（Q-K-A など）
    if (ranks[0] === 1) return consecutive([...ranks.slice(1), 14]);
    return false;
  }

  // ---------- 操作 ----------

  apply(action, p) {
    member(this.hands, p);
    if (this.isOver) throw gameOver();
    if (this.turn !== p) throw notYourTurn();
    switch (action?.t) {
      case "draw": {
        if (this.drew) throw notAllowed("取るのは1回。役を出すか、1枚捨ててね");
        if (!this.stock.length) throw notAllowed("山がないよ");
        const c = this.stock.pop();
        this.hands[p].push(c); this.hands[p].sort(sorter(SevenBridge.order));
        this.drew = true;
        this.log = `${this.name(p)} は山から1枚取った`;
        return;
      }
      case "takeField": {
        if (this.drew) throw notAllowed("取るのは1回。役を出すか、1枚捨ててね");
        if (!this.discards.length) throw notAllowed("捨て札がないよ");
        const c = this.discards.pop();
        this.hands[p].push(c); this.hands[p].sort(sorter(SevenBridge.order));
        this.drew = true;
        this.log = `${this.name(p)} は捨て札の ${cardLabel(c)} を取った`;
        return;
      }
      case "play": {
        if (!this.drew) throw notAllowed("先に山か捨て札から1枚取ってね");
        const ids = idList(action) ?? [];
        const cards = ids.map(id => this.hands[p].find(c => c.id === id)).filter(Boolean);
        if (!cards.length || cards.length !== ids.length) throw notInHand();
        const text = [...cards].sort(sorter(SevenBridge.order)).map(cardLabel).join(" ");
        if (SevenBridge.isMeld(cards)) {
          this.melds.push([...cards].sort((a, b) => a.rank - b.rank));
          this.log = `${this.name(p)} が役 ${text} を出した`;
        } else {
          const i = this.melds.findIndex(m => SevenBridge.isMeld([...m, ...cards]));
          if (i < 0) throw notAllowed("役にならないよ（同じ数3枚・続き番号3枚・7）");
          this.melds[i] = SevenBridge.arrange([...this.melds[i], ...cards]);
          this.log = `${this.name(p)} が ${text} をつけた`;
        }
        this.hands[p] = this.hands[p].filter(c => !cards.includes(c));
        this.moves++;
        if (!this.hands[p].length) this.win(p);
        return;
      }
      case "discard": {
        if (!this.drew) throw notAllowed("先に山か捨て札から1枚取ってね");
        const c = this.hands[p].find(x => x.id === action.card);
        if (!c) throw notInHand();
        this.hands[p] = this.hands[p].filter(x => x.id !== c.id);
        this.discards.push(c);
        this.moves++;
        this.log = `${this.name(p)} が ${cardLabel(c)} を捨てた`;
        if (!this.hands[p].length) { this.win(p); return; }
        if (!this.stock.length) { this.closeOut(); return; }
        this.drew = false;
        const i = this.players.findIndex(x => x.id === p);
        if (i >= 0) this.turn = this.players[(i + 1) % this.players.length].id;
        return;
      }
      default:
        throw notAllowed("セブンブリッジでは、取る・出す・捨てるだけ");
    }
  }

  /// 並べ直す（続き番号なら A を前か後ろに）
  static arrange(cards) {
    const s = [...cards].sort((a, b) => a.rank - b.rank);
    if (s[0]?.rank === 1 && s.some(c => c.rank === 13) && new Set(s.map(c => c.rank)).size === s.length) return [...s.slice(1), s[0]];
    return s;
  }

  /// 山がなくなった：全員を手札の点が少ない順に
  closeOut() {
    const ids = this.players.map(x => x.id);
    const score = Object.fromEntries(ids.map(id => [id, this.handPoints(id)]));
    this.ranking = ids.map((id, i) => [id, i]).sort((a, b) => score[a[0]] - score[b[0]] || a[1] - b[1]).map(x => x[0]);
    this.turn = null;
    this.log += "　山がなくなった！ 手札の点が少ない順";
  }

  win(p) {
    const others = this.players.map(x => x.id).filter(x => x !== p);
    const score = Object.fromEntries(others.map(id => [id, this.handPoints(id)]));
    this.ranking = [p, ...others.sort((a, b) => score[a] - score[b])];
    this.turn = null;
    this.log += `　${this.name(p)} 上がり！ ほかの人は手札の点が少ない順`;
  }

  view(p) {
    let notes = [];
    if (this.turn === p) notes.push(this.drew ? "役を出す・つける → 1枚捨てる" : "山か捨て札から1枚取る");
    if (this.isOver) notes = this.players.map(x => `${this.name(x.id)} ${this.handPoints(x.id)}点`);
    return tableView({
      game: "sevenbridge", players: this.players, turn: this.turn, myHand: has(this.hands, p) ? [...this.hands[p]] : [],
      handCounts: countsOf(this.hands), field: this.melds.map(m => [...m]), drawPile: this.stock.length,
      discard: this.discards.length, log: this.log, ranking: [...this.ranking], over: this.isOver,
      notes, canPass: this.turn === p && this.drew, discardTop: this.discards[this.discards.length - 1] ?? null,
    });
  }

  // ---------- コンピューター ----------

  /// 手札から作れる役（続き番号 → 同じ数 → 7 の順に、重ならないように取る）
  static findMelds(hand, setsOnly = false) {
    let left = [...hand]; const out = [];
    if (!setsOnly) {
      for (let s = 0; s < 4; s++) {
        let run = [];
        for (let r = 1; r <= 14; r++) {
          const c = left.find(x => x.suit === s && x.rank === (r === 14 ? 1 : r));
          if (c && !run.includes(c)) run.push(c);
          else { if (run.length >= 3) out.push(run); run = []; }
        }
        if (run.length >= 3) out.push(run);
        for (const m of out) left = left.filter(x => !m.includes(x));
      }
    }
    for (const g of groupBy(left, c => c.rank).values()) {
      if (g.length < 3) continue;
      out.push(g.slice(0, 4)); left = left.filter(x => !g.includes(x));
    }
    const sevens = left.filter(c => c.rank === 7);
    if (sevens.length) out.push(sevens);
    // 同じ札が2つの役に入らないように
    const used = new Set(), clean = [];
    for (const m of out) {
      if (!m.every(c => !used.has(c.id)) || !SevenBridge.isMeld(m)) continue;
      clean.push(m); m.forEach(c => used.add(c.id));
    }
    return clean;
  }

  /// 札のつながり（同じ数・同じマークで近い数の札がどれだけあるか）。少ない札ほど捨てやすい
  static links(c, hand) {
    return hand.filter(x => x.id !== c.id && (x.rank === c.rank || (x.suit === c.suit && Math.abs(x.rank - c.rank) <= 2))).length;
  }

  /// よわい：同じ数の役だけ・捨てる札は当てずっぽう。ふつう：役は全部・点の高い札から捨てる。
  /// つよい：さらに捨て札が役になるなら取る・つながりのない札から捨てる・人の役にもつける。
  botAction(p) {
    if (this.turn !== p || !has(this.hands, p)) return null;
    const hand = this.hands[p];
    const level = this.players.find(x => x.id === p)?.botLevel ?? 2;
    if (!this.drew) {
      const top = this.discards[this.discards.length - 1];
      if (level >= 2 && top) {
        const useful = SevenBridge.findMelds([...hand, top]).some(m => m.includes(top)) ||
          (level >= 3 && this.melds.some(m => SevenBridge.isMeld([...m, top])));
        if (useful) return { t: "takeField" };
      }
      return this.stock.length ? { t: "draw" } : { t: "takeField" };
    }
    const m = SevenBridge.findMelds(hand, level <= 1)[0];
    if (m) return { t: "play", cards: m.map(c => c.id) };
    if (level >= 2) {
      for (const c of hand) {
        if (!this.melds.some(x => SevenBridge.isMeld([...x, c]))) continue;
        if (level >= 3 || hand.length > 1) return { t: "play", cards: [c.id] };
      }
    }
    if (!hand.length) return null;
    const P = SevenBridge.points, L = c => SevenBridge.links(c, hand);
    let pick;
    if (level <= 1) {
      pick = hand[Number(mixFirst(foldIds(BigInt(this.moves) * 7919n + 3n, hand)) % BigInt(hand.length))];
    } else if (level === 2) {
      pick = maxBy(hand, (a, b) => tupleLess([P(a), a.id], [P(b), b.id]));
    } else if (this.stock.length <= 4 * this.players.length) {
      // 山が少なくなったら、点の高い札から減らす（山がなくなると点の少ない順になるため）
      pick = maxBy(hand, (a, b) => tupleLess([P(a) * 2 - L(a), -a.id], [P(b) * 2 - L(b), -b.id]));
    } else {
      pick = minBy(hand, (a, b) => tupleLess([L(a), -P(a), a.id], [L(b), -P(b), b.id]));
    }
    return { t: "discard", card: pick.id };
  }
}
