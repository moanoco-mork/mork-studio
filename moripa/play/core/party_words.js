// 以心伝心・いつどこで（Words.swift を写した）
"use strict";
import { RNG, notAllowed, gameOver, tableView, partyInfo, reveal, spotlight, gains, rankByScore } from "./common.js";

/// 答えをそろえて比べる形：空白をとり、カタカナはひらがなに、英字は小文字に
export function normalize(s) {
  const t = String(s).trim().toLowerCase().replace(/[ 　]/g, "");
  return t.replace(/[ァ-ヶ]/g, c => String.fromCharCode(c.charCodeAt(0) - 0x60));
}
const len = s => [...s].length;
const party = (key, g, info) => tableView({ game: key, players: g.players, log: g.log, ranking: g.ranking, over: g.isOver, party: partyInfo(info) });
const member = (g, p) => { if (!g.players.some(q => q.id === p)) throw notAllowed("部屋にいない人"); if (g.isOver) throw gameOver(); };
const hostOnly = (g, p) => { if (p !== g.host) throw notAllowed("進めるのは部屋を作った人"); };
export { party, member, hostOnly, len };

/// 以心伝心：3〜8人・5回。同じ答えの人の数が点。いちばん多くそろった答えでシンクロ率
export class Sync {
  static key = "sync";
  static topics = ["赤いものといえば？", "夏といえば？", "コンビニで買うものといえば？", "朝ごはんといえば？",
    "動物園の人気者といえば？", "遠足のおやつといえば？", "冬のスポーツといえば？", "おでんの具といえば？",
    "丸いものといえば？", "雨の日に使うものといえば？", "学校にあるものといえば？", "お寿司のネタといえば？",
    "ラーメンの味といえば？", "空を飛ぶものといえば？", "台所にあるものといえば？", "お祭りの屋台といえば？",
    "黄色い食べものといえば？", "海の生きものといえば？", "旅行に持っていくものといえば？", "春といえば？"];
  constructor({ players, host, seed, topics }) {
    this.players = players; this.host = host; this.ranking = []; this.scores = {}; this.round = 1; this.rounds = 5;
    this.revealed = false; this.over = false; this.answers = {}; this.keys = {}; this.before = {};
    this.list = new RNG(seed).shuffle(topics || Sync.topics);
    for (const p of players) this.scores[p.id] = 0;
    this.log = "せーので答えよう。みんなと同じ答えなら点！";
  }
  get isOver() { return this.over; }
  get turn() { return this.isOver ? null : this.players[0]?.id ?? null; }
  get topic() { return this.list[(this.round - 1) % this.list.length]; }
  botAction() { return null; }
  get groups() { const g = {}; for (const [p, k] of Object.entries(this.keys)) (g[k] ||= []).push(p); return g; }
  apply(a, p) {
    member(this, p);
    if (a.t === "submit") {
      if (this.revealed) throw notAllowed("もう開いたよ");
      const s = String(a.s).trim();
      if (!s || len(s) > 30) throw notAllowed("30文字までで答えてね");
      this.answers[p] = s; this.keys[p] = normalize(s);
      if (Object.keys(this.answers).length === this.players.length) this.reveal();
    } else if (a.t === "next") {
      hostOnly(this, p);
      if (!this.revealed) this.reveal();
      else if (this.round >= this.rounds) { this.over = true; this.ranking = rankByScore(this.players, this.scores); this.log = "おしまい！"; }
      else { this.round++; this.answers = {}; this.keys = {}; this.revealed = false; this.log = "次のお題！"; }
    } else throw notAllowed("この遊びでは使えない操作");
  }
  reveal() {
    this.revealed = true; this.before = { ...this.scores };
    const gs = Object.values(this.groups);
    for (const g of gs) if (g.length >= 2) for (const p of g) this.scores[p] = (this.scores[p] || 0) + g.length - 1;
    const best = Math.max(0, ...gs.map(g => g.length));
    this.log = `せーの！ シンクロ率 ${this.players.length ? Math.floor(best * 100 / this.players.length) : 0}%`;
  }
  view(p) {
    const info = { phase: this.revealed ? "せーの！" : "こっそり答える", headline: this.topic, emoji: "🫶", scores: this.scores, round: this.round, rounds: this.rounds };
    if (!this.revealed) {
      info.input = this.answers[p] === undefined ? { t: "text", hint: "答え（例：りんご）" } : { t: "none" };
      info.submitted = Object.keys(this.answers);
      info.hostNext = p === this.host ? "待たずに開く" : null;
    } else {
      const g = this.groups, size = q => (this.keys[q] !== undefined ? g[this.keys[q]]?.length : 0) || 0;
      info.reveals = this.players.map(x => x.id)
        .sort((a, b) => size(b) - size(a) || ((this.keys[a] ?? "") < (this.keys[b] ?? "") ? -1 : (this.keys[a] ?? "") > (this.keys[b] ?? "") ? 1 : 0))
        .map(q => { const n = size(q); return reveal(q, this.answers[q] ?? "（答えなし）", n >= 2 ? `${n}人そろった！ +${n - 1}点` : ""); });
      info.hostNext = p === this.host && !this.over ? (this.round >= this.rounds ? "結果を見る" : "次のお題へ") : null;
      info.gained = gains(this.scores, this.before);
      if (!this.over) {
        const n = size(p), gg = info.gained[p] ?? 0;
        info.spotlight = spotlight(n >= 2 ? (n === this.players.length ? "全員シンクロ！！" : `${n - 1}人とそろった！`) : "だれともそろわず…",
          `あなたの答え「${this.answers[p] ?? "なし"}」`, { gained: gg, good: gg > 0 });
      }
    }
    return party(Sync.key, this, info);
  }
}

/// いつ・どこで・だれが・なにをした：3〜8人・2回。4つの欄を人をずらして組み立て、いちばん好きな文に投票
export class Story {
  static key = "story";
  static slots = [["いつ", "例：ゆうべ"], ["どこで", "例：公園で"], ["だれが", "例：校長先生が"], ["なにをした", "例：おどった"]];
  constructor({ players, host }) {
    this.players = players; this.host = host; this.ranking = []; this.scores = {}; this.round = 1; this.rounds = 2;
    this.phase = "write"; this.parts = {}; this.votes = {}; this.before = {};
    for (const p of players) this.scores[p.id] = 0;
    this.log = "ほかの人の欄は見えないよ。思いつくまま書こう";
  }
  get isOver() { return this.phase === "over"; }
  get turn() { return this.isOver ? null : this.players[0]?.id ?? null; }
  botAction() { return null; }
  sentence(i) {
    const n = this.players.length, ws = [0, 1, 2, 3].map(k => this.players[(i + k) % n].id);
    return { text: ws.map((w, k) => this.parts[w]?.[k] ?? "？").join(" "), writers: ws };
  }
  toVote() { this.phase = "vote"; this.log = "できた文を読み上げよう！ いちばん好きな文に投票"; }
  apply(a, p) {
    member(this, p);
    if (a.t === "submit") {
      if (this.phase === "write") {
        const s = String(a.s).trim();
        if (!s || len(s) > 30) throw notAllowed("30文字までで書いてね");
        if ((this.parts[p]?.length ?? 0) >= 4) throw notAllowed("もう4つ書いたよ");
        (this.parts[p] ||= []).push(s);
        if (this.players.every(q => this.parts[q.id]?.length === 4)) this.toVote();
      } else if (this.phase === "vote") {
        const i = parseInt(a.s, 10);
        if (!(i >= 0 && i < this.players.length)) throw notAllowed("文を選んでね");
        this.votes[p] = i;
        if (Object.keys(this.votes).length === this.players.length) this.tally();
      } else throw notAllowed("いまは書く時間じゃないよ");
    } else if (a.t === "next") {
      hostOnly(this, p);
      if (this.phase === "write") { for (const q of this.players) { const x = (this.parts[q.id] ||= []); while (x.length < 4) x.push("？"); } this.toVote(); }
      else if (this.phase === "vote") this.tally();
      else if (this.phase === "result") {
        if (this.round >= this.rounds) { this.phase = "over"; this.ranking = rankByScore(this.players, this.scores); this.log = "おしまい！"; }
        else { this.round++; this.parts = {}; this.votes = {}; this.phase = "write"; this.log = "もう1回！"; }
      }
    } else throw notAllowed("この遊びでは使えない操作");
  }
  tally() {
    this.before = { ...this.scores };
    for (const i of Object.values(this.votes)) for (const w of new Set(this.sentence(i).writers)) this.scores[w] = (this.scores[w] || 0) + 1;
    this.phase = "result"; this.log = "投票の結果！";
  }
  view(p) {
    const info = { scores: this.scores, round: this.round, rounds: this.rounds }, n = this.players.length;
    if (this.phase === "write") {
      const k = this.parts[p]?.length ?? 0;
      info.phase = "こっそり書く";
      info.headline = k < 4 ? `「${Story.slots[k][0]}」を書いてね（${k + 1}/4）` : "書けた！";
      info.emoji = ["⏰", "📍", "🙋", "🎬"][Math.min(k, 3)];
      info.input = k < 4 ? { t: "text", hint: Story.slots[k][1] } : { t: "none" };
      info.submitted = this.players.map(q => q.id).filter(q => this.parts[q]?.length === 4);
      info.hostNext = p === this.host ? "待たずに文を作る" : null;
    } else if (this.phase === "vote") {
      info.phase = "読み上げて投票"; info.headline = "いちばん好きな文は？"; info.emoji = "📜";
      info.input = this.votes[p] === undefined ? { t: "choices", options: [...Array(n).keys()].map(i => this.sentence(i).text) } : { t: "none" };
      info.submitted = Object.keys(this.votes);
      info.hostNext = p === this.host ? "待たずに集計" : null;
    } else {
      info.phase = this.phase === "over" ? "結果" : "投票の結果"; info.headline = "できた文"; info.emoji = "📜";
      const counts = {}; for (const i of Object.values(this.votes)) counts[i] = (counts[i] || 0) + 1;
      const idx = [...Array(n).keys()];
      info.reveals = idx.slice().sort((a, b) => (counts[b] || 0) - (counts[a] || 0)).map(i => { const st = this.sentence(i); return reveal(st.writers[0], st.text, `${counts[i] || 0}票`); });
      info.hostNext = p === this.host && this.phase === "result" ? (this.round >= this.rounds ? "結果を見る" : "もう1回") : null;
      info.gained = gains(this.scores, this.before);
      if (this.phase === "result" && n) {
        const top = idx.reduce((b, i) => (counts[i] || 0) > (counts[b] || 0) ? i : b, 0), g = info.gained[p] ?? 0;
        info.spotlight = spotlight(g > 0 ? `あなたの言葉に${g}票！` : "票は入らなかった…", `いちばん人気：${this.sentence(top).text}`, { gained: g, good: g > 0 });
      }
    }
    return party(Story.key, this, info);
  }
}
