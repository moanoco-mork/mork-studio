// 大富豪（Daifugo.swift を写した）
"use strict";
import { RNG, standardDeck, isJoker, cardLabel, SUITS, nameOf, tableView, notAllowed, notYourTurn, notInHand, gameOver } from "./common.js";
import { foldIds, i64, absBig, sorter, minBy, groupBy, countsOf, idList, has, member } from "./cards_util.js";

/// 大富豪の地方ルール（11/28 モリオ：8切り・革命・しばり・階段は初めからオン、11バック・都落ち・スペ3返しはオフ）
export function defaultDaifugoRules() {
  return { eightCut: true, revolution: true, shibari: true, stairs: true, elevenBack: false, miyakoochi: false, spade3: false };
}
export const DAIFUGO_RULE_LABELS = [
  { key: "eightCut", name: "8切り", note: "8を出すと場が流れる" },
  { key: "revolution", name: "革命", note: "同じ数4枚で強さが逆に" },
  { key: "shibari", name: "しばり", note: "同じマークが続くと、そのマークだけ" },
  { key: "stairs", name: "階段", note: "同じマークの3枚以上の続き番号" },
  { key: "elevenBack", name: "11バック", note: "J で場が流れるまで強さが逆" },
  { key: "miyakoochi", name: "都落ち", note: "大富豪が1位を逃すと大貧民に" },
  { key: "spade3", name: "スペ3返し", note: "ジョーカー1枚に♠3で勝てる" },
];

// 出した札のまとまり（Combo）：{ kind: "set" | "stairs", count, strength, suits: Set, hasEight, hasJack }
const singleJoker = c => c.kind === "set" && c.count === 1 && c.strength === 13;
const isSpade3 = c => c.kind === "set" && c.count === 1 && c.strength === 0 && c.suits.size === 1 && c.suits.has(0);
const subset = (a, b) => [...a].every(x => b.has(x));
const suitText = s => [...s].sort((x, y) => x - y).map(x => SUITS[x]).join("");

/// 大富豪：ジョーカー1枚を入れて全部配る。場と同じ枚数・同じ形で、より強い札を出す。出せなければパス。
/// 全員がパスしたら場が流れ、最後に出した人から。手札がなくなった順に 大富豪・富豪・平民…・大貧民。
export class Daifugo {
  static key = "daifugo";

  constructor({ players, starter, rules, previousRanking = null, seed }) {
    this.players = players;
    this.rules = { ...defaultDaifugoRules(), ...(rules || {}) };
    this.hands = {};
    this.field = [];            // 今の場に出た札（流れると空）
    this.discard = [];
    this.turn = null;
    this.ranking = [];
    this.log = "";
    this.revolution = false;
    this.elevenBack = false;
    this.locked = null;         // しばり中のマーク（Set）
    this.top = null;
    this.lastPlayer = null;
    this.passed = new Set();
    this.fallen = null;         // 都落ちした人（最後に大貧民として並べる）
    this.previousDaifugo = players.length >= 3 ? (previousRanking?.[0] ?? null) : null;
    this.owe = [];              // カード交換で、まだ返していない分 { from, to, count }。先頭の人の番
    this.starter = null;
    this.info = {};             // 本人だけへのお知らせ（最初の札が出たら消す）
    const rng = new RNG(seed);
    for (const p of players) this.hands[p.id] = [];
    const deck = rng.shuffle(standardDeck(1));
    const si = players.findIndex(p => p.id === starter);
    const start = si < 0 ? 0 : si;
    let i = start;
    while (deck.length) { this.hands[players[i % players.length].id].push(deck.pop()); i++; }
    for (const p of players) this.hands[p.id].sort(sorter(Daifugo.order));
    this.turn = players.length ? players[start].id : null;
    this.log = `${this.name(this.turn ?? "")} から`;
    this.exchange(previousRanking);
  }

  name(id) { return nameOf(this.players, id); }
  get isOver() { return this.turn === null; }
  /// 強さが逆になっているか（革命と11バックが重なると元に戻る）
  get reversed() { return this.revolution !== this.elevenBack; }

  /// 2回目から：大貧民は一番強い2枚を大富豪へ、貧民は1枚を富豪へ（自動）。大富豪・富豪は好きな札を返す
  exchange(prev) {
    const ids = this.players.map(p => p.id), n = ids.length;
    if (n < 3 || !prev || prev.length !== n || new Set(prev).size !== n || !prev.every(id => ids.includes(id))) return;
    const pairs = [[prev[0], prev[n - 1], 2]];
    if (n >= 4) pairs.push([prev[1], prev[n - 2], 1]);
    for (const [hi, lo, k] of pairs) {
      const strong = this.hands[lo].slice(-k);
      this.hands[lo] = this.hands[lo].filter(c => !strong.includes(c));
      this.hands[hi].push(...strong);
      this.hands[hi].sort(sorter(Daifugo.order));
      const labels = strong.map(cardLabel).join(" ");
      this.info[lo] = `${Daifugo.title(prev.indexOf(hi), n)} ${this.name(hi)} に ${labels} を渡した`;
      this.info[hi] = `${Daifugo.title(prev.indexOf(lo), n)} ${this.name(lo)} から ${labels} をもらった。返す${k}枚を選んでね`;
      this.owe.push({ from: hi, to: lo, count: k });
    }
    this.starter = this.turn;
    this.turn = this.owe[0].from;
    this.log = `カード交換：${this.name(this.owe[0].from)} が返す札を選んでいます`;
  }

  // ---------- 強さ ----------

  /// 3=0, 4=1 … K=10, A=11, 2=12、ジョーカー=13
  static strength(c) { return isJoker(c) ? 13 : (c.rank + 10) % 13; }
  /// 手札の並べ方：弱い順（3 → 2 → ジョーカー）、同じ数はマーク順
  static order(a, b) {
    const sa = Daifugo.strength(a), sb = Daifugo.strength(b);
    return sa !== sb ? sa < sb : (a.suit ?? 9) < (b.suit ?? 9);
  }
  static title(i, n) {
    if (i === 0) return "大富豪";
    if (i === n - 1) return "大貧民";
    if (n >= 4 && i === 1) return "富豪";
    if (n >= 4 && i === n - 2) return "貧民";
    return "平民";
  }

  isActive(p) { return has(this.hands, p) && this.hands[p].length > 0 && this.fallen !== p; }
  next(p) {
    const i = this.players.findIndex(x => x.id === p);
    if (i < 0) return null;
    for (let k = 1; k <= this.players.length; k++) {
      const q = this.players[(i + k) % this.players.length].id;
      if (this.isActive(q)) return q;
    }
    return null;
  }

  // ---------- 札の形を読む ----------

  /// 出した札がどんな形として読めるか（ジョーカーがあると複数ありうる）
  readings(cards) {
    const n = cards.length;
    if (n === 0) return [];
    const jokers = cards.filter(isJoker).length;
    const normal = cards.filter(c => !isJoker(c));
    const suits = new Set(normal.map(c => c.suit));
    if (!normal.length) {
      return n === 1 ? [{ kind: "set", count: 1, strength: 13, suits: new Set(), hasEight: false, hasJack: false }] : [];
    }
    const out = [];
    const ranks = new Set(normal.map(c => c.rank));
    if (ranks.size === 1) {
      const r = normal[0].rank;
      out.push({ kind: "set", count: n, strength: Daifugo.strength(normal[0]), suits, hasEight: r === 8, hasJack: r === 11 });
    }
    if (this.rules.stairs && n >= 3 && suits.size === 1 && ranks.size === normal.length) {
      const ss = normal.map(Daifugo.strength).sort((a, b) => a - b);
      const first = ss[0], last = ss[ss.length - 1];
      const gaps = last - first + 1 - normal.length;
      if (gaps <= jokers) {
        const extra = jokers - gaps;            // 余ったジョーカーは上か下に伸ばす
        for (let low = Math.max(0, first - extra); low <= first; low++) {
          const high = low + n - 1;
          if (high > 12 || high < last) continue;
          out.push({ kind: "stairs", count: n, strength: low, suits,
            hasEight: low <= 5 && 5 <= high, hasJack: low <= 8 && 8 <= high });
        }
      }
    }
    return out;
  }

  /// 今の場に、その形で出せるか
  beats(c) {
    const t = this.top;
    if (!t) return true;
    if (c.kind !== t.kind || c.count !== t.count) return false;
    if (this.locked && !subset(c.suits, this.locked)) return false;
    if (singleJoker(t)) return this.rules.spade3 && isSpade3(c);
    if (singleJoker(c)) return true;
    return this.reversed ? c.strength < t.strength : c.strength > t.strength;
  }

  /// 出せる読み方のうち一番弱いもの（ジョーカーを無駄に強く使わない）
  bestReading(cards) {
    const rev = this.reversed;
    return minBy(this.readings(cards).filter(c => this.beats(c)), (a, b) => rev ? a.strength > b.strength : a.strength < b.strength) ?? null;
  }

  // ---------- 操作 ----------

  apply(action, p) {
    member(this.hands, p);
    if (this.isOver) throw gameOver();
    const o = this.owe[0];
    if (o) {
      if (action?.t !== "give") throw notAllowed("カード交換が終わるまで待ってね");
      if (o.from !== p) throw notYourTurn();
      const ids = Array.isArray(action.cards) ? action.cards : [];
      if (ids.length !== o.count || new Set(ids).size !== ids.length) throw notAllowed(`${o.count}枚選んでね`);
      const cards = ids.map(id => this.hands[p].find(c => c.id === id)).filter(Boolean);
      if (cards.length !== ids.length) throw notInHand();
      this.hands[p] = this.hands[p].filter(c => !cards.includes(c));
      this.hands[o.to].push(...cards);
      this.hands[o.to].sort(sorter(Daifugo.order));
      const labels = [...cards].sort(sorter(Daifugo.order)).map(cardLabel).join(" ");
      this.info[p] = `${this.name(o.to)} に ${labels} を返した`;
      this.info[o.to] = (this.info[o.to] ?? "") + `。${this.name(p)} から ${labels} が来た`;
      this.owe.shift();
      const nx = this.owe[0];
      if (nx) {
        this.turn = nx.from;
        this.log = `カード交換：${this.name(nx.from)} が返す札を選んでいます`;
      } else {
        this.turn = this.starter;
        this.log = `カード交換おわり。${this.name(this.turn ?? "")} から`;
      }
      return;
    }
    switch (action?.t) {
      case "play": {
        if (this.turn !== p) throw notYourTurn();
        const ids = idList(action) ?? [];
        if (!ids.length || new Set(ids).size !== ids.length) throw notAllowed("カードを選んでね");
        const hand = this.hands[p];
        const cards = ids.map(id => hand.find(c => c.id === id)).filter(Boolean);
        if (cards.length !== ids.length) throw notInHand();
        if (!this.readings(cards).length) throw notAllowed("同じ数の組か、階段で出してね");
        const c = this.bestReading(cards);
        if (!c) {
          if (this.top && this.top.count !== cards.length) throw notAllowed(`場と同じ${this.top.count}枚で出してね`);
          if (this.locked) throw notAllowed("しばり中：同じマークで出してね");
          throw notAllowed("場より強い札を出してね");
        }
        this.play(cards, c, p);
        return;
      }
      case "pass":
        if (this.turn !== p) throw notYourTurn();
        if (!this.top) throw notAllowed("場が空のときは、何か出してね");
        this.passed.add(p);
        this.log = `${this.name(p)} はパス`;
        this.advance(p);
        return;
      default:
        throw notAllowed("大富豪では、出すかパスだけ");
    }
  }

  play(cards, c, p) {
    const ids = new Set(cards.map(x => x.id));
    this.hands[p] = this.hands[p].filter(x => !ids.has(x.id));
    this.info = {};
    const notes = [];
    const t = this.top;
    // しばり：直前と同じマークなら、場が流れるまでそのマークだけ（同じ数の組だけ。階段とジョーカー入りでは始まらない）
    if (this.rules.shibari && !this.locked && t && t.suits.size && c.suits.size &&
        subset(c.suits, t.suits) && t.suits.size === t.count && c.suits.size === c.count) {
      this.locked = new Set(t.suits);
      notes.push(`しばり ${suitText(t.suits)}`);
    }
    if (this.rules.revolution && c.kind === "set" && c.count >= 4) {
      this.revolution = !this.revolution;
      notes.push(this.revolution ? "革命！" : "革命返し！");
    }
    if (this.rules.elevenBack && c.hasJack && !this.elevenBack) { this.elevenBack = true; notes.push("11バック"); }
    const sorted = [...cards].sort(sorter(Daifugo.order));
    this.field.push(sorted);
    this.top = c;
    this.lastPlayer = p;
    this.passed = new Set();
    this.log = `${this.name(p)} が ${sorted.map(cardLabel).join(" ")} を出した` + (notes.length ? "　" + notes.join("・") : "");
    this.finish(p);
    if (this.isOver) return;
    const f = this.field;
    if (this.rules.eightCut && c.hasEight) {
      this.clearField("8切り！");
      this.turn = this.isActive(p) ? p : this.next(p);
    } else if (this.rules.spade3 && isSpade3(c) && f.length >= 2 && f[f.length - 2].length === 1 && isJoker(f[f.length - 2][0])) {
      this.clearField("スペ3返し！");
      this.turn = this.isActive(p) ? p : this.next(p);
    } else {
      this.advance(p);
    }
  }

  /// 手札がなくなったら上がり。都落ちと、残り1人でおしまい
  finish(p) {
    if (this.hands[p].length || this.ranking.includes(p)) return;
    this.ranking.push(p);
    const d = this.previousDaifugo;
    if (this.rules.miyakoochi && this.ranking.length === 1 && d !== null && d !== p && this.isActive(d)) {
      this.fallen = d;
      this.discard.push(...this.hands[d]);
      this.hands[d] = [];
      this.log += `　${this.name(d)} は都落ち…`;
    }
    const left = this.players.map(x => x.id).filter(x => this.isActive(x));
    if (left.length <= 1) {
      if (left.length) this.ranking.push(left[0]);
      if (this.fallen !== null) this.ranking.push(this.fallen);
      this.turn = null;
      this.log += "　おしまい！";
    }
  }

  /// 次の人へ。出した人以外の全員がパスしたら場を流す
  advance(p) {
    const lp = this.lastPlayer;
    const others = this.players.map(x => x.id).filter(x => this.isActive(x) && x !== lp);
    if (lp !== null && others.every(x => this.passed.has(x))) {
      this.clearField("場が流れた");
      this.turn = this.isActive(lp) ? lp : this.next(lp);
      return;
    }
    this.turn = this.next(p);
  }

  clearField(note) {
    for (const g of this.field) this.discard.push(...g);
    this.field = [];
    this.top = null;
    this.locked = null;
    this.elevenBack = false;
    this.passed = new Set();
    this.log += `　${note}`;
  }

  view(p) {
    const notes = [];
    if (this.owe.length) notes.push("カード交換中");
    if (this.revolution) notes.push("革命中");
    if (this.elevenBack) notes.push("11バック中");
    if (this.locked) notes.push("しばり " + suitText(this.locked));
    return tableView({
      game: "daifugo", players: this.players, turn: this.turn, myHand: has(this.hands, p) ? [...this.hands[p]] : [],
      handCounts: countsOf(this.hands), field: this.field.map(g => [...g]), drawPile: 0, discard: this.discard.length,
      log: this.log, ranking: [...this.ranking], over: this.isOver, notes,
      info: this.info[p] ?? "", giveCount: this.owe[0]?.from === p ? this.owe[0].count : 0,
      daifugoRules: { ...this.rules },
    });
  }

  // ---------- コンピューター ----------

  /// 今出せる札のまとまり（手札から作れる組と階段のうち、場に出せるもの）
  legalPlays(p) {
    if (!has(this.hands, p)) return [];
    const hand = this.hands[p];
    const joker = hand.find(isJoker);
    const cands = [];
    const groups = groupBy(hand.filter(c => !isJoker(c)), c => c.rank);
    const need = this.top ? this.top.count : null;
    for (const g of groups.values()) {
      for (let k = 1; k <= g.length; k++) {
        if (!(need === null || k === need || k + 1 === need)) continue;
        for (const sub of Daifugo.subsets(g, k)) {
          if (need === null || k === need) cands.push(sub);
          if (joker && (need === null || k + 1 === need)) cands.push([...sub, joker]);
        }
      }
    }
    if (joker && (need === null || need === 1)) cands.push([joker]);
    if (this.rules.stairs && (need === null || this.top?.kind === "stairs")) {
      for (let s = 0; s < 4; s++) {
        const bySt = new Map(hand.filter(c => c.suit === s).map(c => [Daifugo.strength(c), c]));
        for (let low = 0; low <= 10; low++) {
          for (let len = 3; len <= 13; len++) {
            if (!(low + len - 1 <= 12 && (need === null || len === need))) continue;
            const cards = []; let missing = 0;
            for (let st = low; st < low + len; st++) { const c = bySt.get(st); if (c) cards.push(c); else missing++; }
            if (missing === 0) cands.push(cards);
            else if (missing === 1 && joker && cards.length >= 2) cands.push([...cards, joker]);
            if (missing > 1) break;
          }
        }
      }
    }
    const seen = new Set(), out = [];
    for (const cs of cands) {
      const key = cs.map(c => c.id).sort((a, b) => a - b).join(",");
      if (seen.has(key)) continue;
      seen.add(key);
      const c = this.bestReading(cs);
      if (c) out.push({ cards: cs, combo: c });
    }
    return out;
  }

  static subsets(a, k) {
    if (k <= 0) return [[]];
    if (a.length < k) return [];
    if (k === a.length) return [a];
    const rest = a.slice(1);
    return [...Daifugo.subsets(rest, k - 1).map(s => [a[0], ...s]), ...Daifugo.subsets(rest, k)];
  }

  /// 出ていない札（自分の手札・場・流れた札以外）に、この形を返せる札がないか（つよいコンピューターが数える）
  safe(c) {
    if (c.kind !== "set" || this.reversed) return singleJoker(c);
    if (singleJoker(c)) return true;
    const seen = new Set([...this.discard, ...this.field.flat(), ...(this.turn !== null ? this.hands[this.turn] ?? [] : [])].map(x => x.id));
    const unseen = standardDeck(1).filter(x => !seen.has(x.id));
    const jokerOut = unseen.some(isJoker);
    if (c.count === 1 && jokerOut) return false;
    const higher = groupBy(unseen.filter(x => !isJoker(x) && Daifugo.strength(x) > c.strength), x => x.rank);
    const jok = jokerOut ? 1 : 0;
    return ![...higher.values()].some(g => g.length + jok >= c.count);
  }

  /// 強さ1（よわい）：ときどきわざとパスし、出せる札から適当に。2（ふつう）：出せる中で一番弱い札。
  /// 3（つよい）：組を崩さない・自分から出すときは枚数の多い方から・上がれる札・8切り・革命を使う・
  /// 出ていない札を数えて「返されない札」で場を取る・序盤は2とジョーカーをとっておく。
  botAction(p) {
    if (this.turn !== p || !has(this.hands, p)) return null;
    const hand = this.hands[p];
    const level = this.players.find(x => x.id === p)?.botLevel ?? 2;
    const o = this.owe[0];
    if (o && o.from === p) {
      // 返す札：弱い札から。つよいは組を崩さない1枚ものを先に
      const groups = groupBy(hand.filter(c => !isJoker(c)), c => c.rank);
      const key = c => {   // 0 = 弱い1枚もの、1 = 弱い組の1枚、2 = 強い札（10より上）
        if (Daifugo.strength(c) >= 8) return 2;
        return level >= 3 && groups.get(c.rank).length > 1 ? 1 : 0;
      };
      const pick = [...hand].sort(sorter((a, b) => key(a) !== key(b) ? key(a) < key(b) : Daifugo.order(a, b))).slice(0, o.count);
      return { t: "give", cards: pick.map(c => c.id) };
    }
    const plays = this.legalPlays(p);
    if (!plays.length) return this.top === null ? { t: "play", cards: [hand[0].id] } : { t: "pass" };
    const seed = i64(foldIds(0, hand) + i64(BigInt(this.field.length) * 7n) + BigInt(this.discard.length));
    if (level <= 1) {
      if (this.top !== null && seed % 3n === 0n) return { t: "pass" };
      return { t: "play", cards: plays[Number(absBig(seed) % BigInt(plays.length))].cards.map(c => c.id) };
    }
    const groups = groupBy(hand.filter(c => !isJoker(c)), c => c.rank);
    const rev = this.reversed;
    const value = c => singleJoker(c) ? 13 : (rev ? 12 - c.strength : c.strength);
    const score = x => {
      let s = value(x.combo) * 10;
      const normal = x.cards.filter(c => !isJoker(c));
      const r = normal[0]?.rank;
      if (r !== undefined && x.combo.kind === "set" && (groups.get(r)?.length ?? 0) > normal.length) s += level >= 3 ? 40 : 0;   // 組を崩す
      if (x.cards.some(isJoker)) s += 60;
      if (this.top === null) s -= x.cards.length * (level >= 3 ? 12 : 0);      // 自分から出すときは枚数の多い方から
      if (level >= 3) {
        if (x.cards.length === hand.length) s -= 1000;        // これで上がれる
        // 誰にも返されない札（出ていない札にもっと強いものがない）で場を取り、残りが1回で出し切れるなら先に出す
        const rest = hand.filter(h => !x.cards.some(c => c.id === h.id));
        if (this.rules.eightCut && x.combo.hasEight && hand.length > x.cards.length) s -= 25;
        if (this.safe(x.combo) && new Set(rest.map(c => isJoker(c) ? -1 : c.rank)).size <= 1) s -= 500;
        if (this.rules.revolution && x.combo.kind === "set" && x.combo.count >= 4) {
          const weak = hand.filter(c => !isJoker(c) && Daifugo.strength(c) <= 4).length;
          const strongCards = hand.filter(c => Daifugo.strength(c) >= 10).length;
          s += (weak > strongCards) !== this.revolution ? -60 : 60;
        }
      }
      return s;
    };
    const best = minBy(plays.map(x => [x, score(x)]), (a, b) => a[1] < b[1])[0];      // 1つずつ1回だけ点をつける
    // つよい：場に出ているとき、手札が多いのに2やジョーカーでしか返せないならパス
    if (level >= 3 && this.top !== null && hand.length > 7 && value(best.combo) >= 12 && best.cards.length === 1) return { t: "pass" };
    return { t: "play", cards: best.cards.map(c => c.id) };
  }

  /// 試し用：手札を決めて、場を空にする（p0 の番から）
  setHandsForTest(hs) {
    hs.forEach((h, i) => { this.hands[this.players[i].id] = [...h].sort(sorter(Daifugo.order)); });
    const used = new Set(hs.flat().map(c => c.id));
    this.discard = standardDeck(1).filter(c => !used.has(c.id));
    this.field = []; this.top = null; this.locked = null; this.passed = new Set(); this.lastPlayer = null;
    this.ranking = []; this.owe = []; this.info = {};
    this.turn = this.players[0]?.id ?? null;
  }
}
