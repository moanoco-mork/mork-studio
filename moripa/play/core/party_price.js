// ひみつのお値段（Price.swift を写した）
"use strict";
import { RNG, notAllowed, reveal, spotlight, rankByScore, parseGuess } from "./common.js";
import { party, member, hostOnly } from "./party_words.js";

/// 3〜8人・3回。同じ物に、こっそり配られた立場になりきって値段 → 発表 → ほかの人の立場を当てる
export class Price {
  static key = "price";
  static items = [["🪑", "古いいす"], ["🍌", "バナナ1本"], ["🎸", "使いこんだギター"], ["🧦", "片方だけのくつした"], ["💍", "指輪"],
    ["📱", "3年前のスマホ"], ["🥚", "たまご1個"], ["🖼️", "だれが描いたか分からない絵"], ["🧸", "くまのぬいぐるみ"],
    ["🚲", "自転車"], ["🍙", "おにぎり"], ["⌚", "腕時計"], ["🪨", "きれいな石"], ["📚", "古い辞書"], ["🎩", "シルクハット"],
    ["☂️", "ビニール傘"], ["🎮", "古いゲーム機"], ["🌵", "サボテン"]];
  static roles = ["大金持ち", "小学生", "骨董品屋さん", "節約が大好きな人", "宇宙人", "おばあちゃん", "社長",
    "お金のない大学生", "魔法使い", "外国から来た旅行者", "ねこ", "未来から来た人", "王さま",
    "ケチな商人", "美術館の館長", "コレクター"];
  constructor({ players, host, seed }) {
    this.players = players; this.host = host; this.ranking = []; this.round = 1; this.rounds = 3; this.scores = {};
    this.rng = new RNG(seed); this.order = this.rng.shuffle([...Price.items.keys()]);
    for (const p of players) this.scores[p.id] = 0;
    this.deal();
  }
  get isOver() { return this.phase === "over"; }
  get turn() { return this.isOver ? null : this.players[0]?.id ?? null; }
  botAction() { return null; }
  get item() { return Price.items[this.order[(this.round - 1) % this.order.length]]; }
  deal() {
    const picked = this.rng.shuffle([...Price.roles.keys()]).slice(0, this.players.length);
    this.role = {}; this.price = {}; this.guesses = {}; this.gained = {};
    this.players.forEach((p, i) => { this.role[p.id] = picked[i]; });
    this.rolesInPlay = this.rng.shuffle(picked);
    this.phase = "answer"; this.log = `${this.item[1]}：立場になりきって、値段をつけてね`;
  }
  apply(a, p) {
    member(this, p);
    if (a.t === "submit") {
      if (this.phase === "answer") {
        const half = String(a.s).replace(/[０-９]/g, c => String.fromCharCode(c.charCodeAt(0) - 0xfee0));
        const digits = half.replace(/[^0-9]/g, "").slice(0, 12);
        if (!digits) throw notAllowed("数字で入れてね");
        this.price[p] = parseInt(digits, 10);
        if (Object.keys(this.price).length === this.players.length) this.advance();
      } else if (this.phase === "guess") {
        const g = {};
        for (const [k, v] of Object.entries(parseGuess(a.s))) if (k !== p && this.role[k] !== undefined && v >= 0 && v < this.rolesInPlay.length) g[k] = v;
        if (!Object.keys(g).length) throw notAllowed("だれか1人は当ててね");
        this.guesses[p] = g;
        if (Object.keys(this.guesses).length === this.players.length) this.advance();
      } else throw notAllowed("いまは答える時間じゃないよ");
    } else if (a.t === "next") { hostOnly(this, p); this.advance(); }
    else throw notAllowed("この遊びでは使えない操作");
  }
  advance() {
    switch (this.phase) {
      case "answer": this.phase = "reveal"; this.log = "値段が出そろった！ だれがどの立場か話し合おう"; break;
      case "reveal": this.phase = "guess"; this.log = "ほかの人の立場を当ててね"; break;
      case "guess":
        for (const [p, g] of Object.entries(this.guesses)) for (const [q, v] of Object.entries(g)) if (this.rolesInPlay[v] === this.role[q]) {
          for (const x of [p, q]) { this.scores[x] = (this.scores[x] || 0) + 1; this.gained[x] = (this.gained[x] || 0) + 1; }
        }
        this.phase = "result"; this.log = "答え合わせ！"; break;
      case "result":
        if (this.round >= this.rounds) { this.phase = "over"; this.ranking = rankByScore(this.players, this.scores); this.log = "おしまい！"; }
        else { this.round++; this.deal(); }
        break;
    }
  }
  priceText(p) { return this.price[p] !== undefined ? this.price[p].toLocaleString("ja-JP") + "円" : "（まだ）"; }
  hit(k, q) { const v = this.guesses[k]?.[q]; return v !== undefined && this.rolesInPlay[v] === this.role[q]; }
  view(p) {
    const roleName = q => this.role[q] !== undefined ? Price.roles[this.role[q]] : "";
    const info = { headline: this.item[1], emoji: this.item[0], secret: roleName(p), scores: this.scores, round: this.round, rounds: this.rounds };
    const ids = this.players.map(x => x.id), others = ids.filter(q => q !== p), isHost = p === this.host;
    switch (this.phase) {
      case "answer":
        info.phase = "値段をつける"; info.input = this.price[p] === undefined ? { t: "number", unit: "円" } : { t: "none" };
        info.submitted = Object.keys(this.price); info.hostNext = isHost ? "待たずに発表" : null; break;
      case "reveal":
        info.phase = "値段の発表";
        info.reveals = ids.slice().sort((a, b) => (this.price[b] ?? -1) - (this.price[a] ?? -1)).map(q => reveal(q, this.priceText(q)));
        info.hostNext = isHost ? "当てる時間へ" : null; break;
      case "guess":
        info.phase = "立場を当てる";
        info.input = this.guesses[p] === undefined ? { t: "guess", players: others, options: this.rolesInPlay.map(r => Price.roles[r]) } : { t: "none" };
        info.submitted = Object.keys(this.guesses); info.reveals = ids.map(q => reveal(q, this.priceText(q)));
        info.hostNext = isHost ? "待たずに答え合わせ" : null; break;
      default: {
        info.phase = this.phase === "over" ? "結果" : "答え合わせ"; info.gained = this.gained;
        info.reveals = ids.map(q => {
          const finders = this.players.filter(k => k.id !== q && this.hit(k.id, q)).map(k => k.name);
          let sub = `${this.priceText(q)}・` + (finders.length ? `当てた人：${finders.join("、")}` : "だれも当てなかった");
          const mine = this.guesses[p]?.[q];
          if (q !== p && mine !== undefined) sub += this.rolesInPlay[mine] === this.role[q] ? "\nあなた：◯ 正解" : `\nあなた：✕「${Price.roles[this.rolesInPlay[mine]]}」と答えた`;
          return reveal(q, `「${roleName(q)}」`, sub);
        });
        if (this.phase === "result") {
          const g = this.guesses[p] || {}, tried = Object.keys(g).length, hits = Object.keys(g).filter(q => this.hit(p, q)).length;
          const found = this.players.filter(k => k.id !== p && this.hit(k.id, p)).length;
          const title = tried === 0 ? "当てなかった" : hits === 0 ? `${tried}人ぜんぶハズレ…` : hits === tried ? `${tried}人ぜんぶ当たり！` : `${tried}人中${hits}人 当たり！`;
          info.spotlight = spotlight(title, found === 0 ? `あなたの「${roleName(p)}」はだれにも当てられなかった` : `あなたの「${roleName(p)}」は${found}人に当てられた`,
            { gained: this.gained[p] ?? 0, good: (this.gained[p] ?? 0) > 0 });
        }
        info.hostNext = isHost && this.phase === "result" ? (this.round >= this.rounds ? "結果を見る" : "次の物へ") : null;
      }
    }
    return party(Price.key, this, info);
  }
}
