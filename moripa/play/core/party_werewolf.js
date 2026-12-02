// 人狼（Werewolf.swift を写した）
"use strict";
import { RNG, notAllowed, nameOf, reveal, spotlight } from "./common.js";
import { party, member, hostOnly } from "./party_words.js";

const NOTE = {
  "人狼": "夜に1人を襲う。人狼だとばれないように", "村人": "話し合いで人狼を見つけよう", "占い師": "夜に1人を占うと、人狼かどうか分かる",
  "霊媒師": "処刑された人が人狼だったか、次の夜に分かる", "騎士": "夜に1人を人狼から守る（自分は守れない）", "狂人": "人狼の味方の人間。占われても人狼とは出ない",
};
const wolfSide = r => r === "人狼" || r === "狂人";

/// 4〜12人。夜（人狼は襲う・占い師は占う・騎士は守る・ほかは眠る）→ 朝の発表 → 昼の話し合い（3分）→ 投票で1人処刑
export class Werewolf {
  static key = "werewolf";
  static talkSeconds = 180;
  static defaultRules() { return { auto: true, seer: true, knight: true, medium: false, madman: false, wolves: 1 }; }
  static labels = [["占い師", "seer"], ["騎士", "knight"], ["霊媒師", "medium"], ["狂人", "madman"]];
  static rolesFor(n) {
    if (n <= 4) return ["人狼", "占い師", "村人", "村人"];
    if (n === 5) return ["人狼", "占い師", "騎士", "村人", "村人"];
    if (n === 6) return ["人狼", "人狼", "占い師", "騎士", "村人", "村人"];
    if (n === 7) return ["人狼", "人狼", "占い師", "霊媒師", "騎士", "村人", "村人"];
    if (n === 8) return ["人狼", "人狼", "狂人", "占い師", "霊媒師", "騎士", "村人", "村人"];
    // 9人から（Web 版だけ。12/2）：9〜10人は人狼2、11〜12人は人狼3。狂人・占い師・霊媒師・騎士は1人ずつ、残りは村人
    const w = n >= 11 ? 3 : 2;
    return Array(w).fill("人狼").concat(["狂人", "占い師", "霊媒師", "騎士"], Array(n - w - 4).fill("村人"));
  }
  /// 選んだ役職で組む。組めないときは { error: 理由 }
  static roles(n, rules) {
    if (!rules || rules.auto) return { roles: Werewolf.rolesFor(n) };
    const specials = Werewolf.labels.filter(([, k]) => rules[k]).map(([r]) => r);
    const w = Math.max(1, Math.min(2, rules.wolves || 1));
    if (w + specials.length > n) return { error: "役職が人数より多いよ。役職を減らしてね" };
    const ws = w + (specials.includes("狂人") ? 1 : 0);
    if (!(w * 2 < n && ws * 2 < n + 1)) return { error: "人狼が多すぎて、始めから人狼の勝ちになるよ。人狼を減らすか、人を増やしてね" };
    return { roles: Array(w).fill("人狼").concat(specials, Array(n - w - specials.length).fill("村人")) };
  }
  constructor({ players, host, seed, rules, clock = () => Date.now() }) {
    this.players = players; this.host = host; this.clock = clock; this.ranking = []; this.role = {}; this.alive = new Set();
    this.phase = "night"; this.day = 1; this.winner = null; this.picks = {}; this.notes = {}; this.executed = null; this.dayEnd = null; this.deaths = {}; this.lastVictim = null;
    const r = Werewolf.roles(players.length, rules);
    const rs = new RNG(seed).shuffle(r.roles ?? Werewolf.rolesFor(players.length));
    players.forEach((p, i) => { this.role[p.id] = rs[i]; this.alive.add(p.id); });
    this.log = "1日目の夜。役職を確かめて、全員なにかを押してね";
  }
  get isOver() { return this.phase === "over"; }
  get turn() { return this.isOver ? null : this.players[0]?.id ?? null; }
  botAction() { return null; }
  name(id) { return nameOf(this.players, id); }
  get aliveIDs() { return this.players.map(p => p.id).filter(id => this.alive.has(id)); }
  get wolves() { return this.aliveIDs.filter(id => this.role[id] === "人狼"); }
  nightTargets(p) {
    switch (this.role[p]) {
      case "人狼": return this.aliveIDs.filter(id => this.role[id] !== "人狼");
      case "占い師": case "騎士": return this.aliveIDs.filter(id => id !== p);
      default: return null;
    }
  }
  apply(a, p) {
    member(this, p);
    if (a.t === "submit") {
      if (!this.alive.has(p)) throw notAllowed("見ている人は押せないよ");
      const s = String(a.s);
      if (this.phase === "night") {
        const ts = this.nightTargets(p);
        if (ts && !ts.includes(s)) throw notAllowed("相手を選んでね");
        this.picks[p] = s;
        if (this.aliveIDs.every(id => this.picks[id] !== undefined)) this.dawn();
      } else if (this.phase === "vote") {
        if (!this.aliveIDs.includes(s) || s === p) throw notAllowed("ほかの人に投票してね");
        this.picks[p] = s;
        if (this.aliveIDs.every(id => this.picks[id] !== undefined)) this.tally();
      } else throw notAllowed("いまは押す時間じゃないよ");
    } else if (a.t === "next") {
      hostOnly(this, p);
      if (this.phase === "night") this.dawn();
      else if (this.phase === "day") { this.phase = "vote"; this.picks = {}; this.log = "投票の時間。処刑する人を選んでね"; }
      else if (this.phase === "vote") this.tally();
      else if (this.phase === "voted") this.night();
    } else throw notAllowed("この遊びでは使えない操作");
  }
  dawn() {
    const counts = {}; for (const w of this.wolves) { const t = this.picks[w]; if (t !== undefined) counts[t] = (counts[t] || 0) + 1; }
    let victim = null; for (const id of this.aliveIDs) if (counts[id] && (victim === null || counts[id] > counts[victim])) victim = id;
    const guarded = this.aliveIDs.filter(id => this.role[id] === "騎士").map(id => this.picks[id]).filter(x => x !== undefined);
    for (const s of this.aliveIDs) if (this.role[s] === "占い師" && this.picks[s] !== undefined) {
      const t = this.picks[s]; (this.notes[s] ||= []).push(`${this.day}日目の夜：${this.name(t)} は ${this.role[t] === "人狼" ? "人狼" : "人狼ではない"}`);
    }
    let text; this.lastVictim = null;
    if (this.day > 1 && victim !== null && !guarded.includes(victim)) {
      this.lastVictim = victim; this.alive.delete(victim); this.deaths[victim] = `${this.day}日目の夜に襲われた`; text = `${this.name(victim)} が襲われた…`;
    } else text = this.day === 1 ? "1日目の朝。まだだれも襲われていない" : "平和な朝。だれも襲われなかった";
    this.picks = {};
    if (this.checkWin()) return;
    this.phase = "day"; this.dayEnd = this.clock() + Werewolf.talkSeconds * 1000; this.log = text + "　話し合おう（3分）";
  }
  tally() {
    const counts = {}; for (const t of Object.values(this.picks)) counts[t] = (counts[t] || 0) + 1;
    const top = Math.max(0, ...Object.values(counts)), tied = this.aliveIDs.filter(id => counts[id] === top);
    if (top > 0 && tied.length === 1) {
      const x = tied[0]; this.alive.delete(x); this.deaths[x] = `${this.day}日目に処刑`; this.executed = x; this.log = `${this.name(x)} が処刑された（${top}票）`;
    } else { this.executed = null; this.log = "票が割れて、だれも処刑されなかった"; }
    if (this.checkWin()) return;
    this.phase = "voted";
  }
  night() {
    for (const m of this.aliveIDs) if (this.role[m] === "霊媒師" && this.executed !== null) {
      const x = this.executed; (this.notes[m] ||= []).push(`${this.day}日目の処刑：${this.name(x)} は ${this.role[x] === "人狼" ? "人狼" : "人狼ではない"}`);
    }
    this.day++; this.picks = {}; this.phase = "night"; this.log = `${this.day}日目の夜。全員なにかを押してね`;
  }
  checkWin() {
    const w = this.wolves.length, others = this.aliveIDs.length - w;
    if (w === 0) this.winner = "村"; else if (w >= others) this.winner = "人狼"; else return false;
    this.phase = "over";
    const won = this.players.map(p => p.id).filter(id => wolfSide(this.role[id]) === (this.winner === "人狼"));
    this.ranking = won.concat(this.players.map(p => p.id).filter(id => !won.includes(id)));
    this.log += `　${this.winner === "村" ? "村人" : "人狼"}チームの勝ち！`;
    return true;
  }
  view(p) {
    const info = { round: this.day, scores: {} }, r = this.role[p], me = this.alive.has(p);
    let secret = `${r}：${NOTE[r]}`;
    if (r === "人狼") { const mates = this.players.map(q => q.id).filter(id => this.role[id] === "人狼" && id !== p).map(id => this.name(id)); secret += mates.length ? "\n仲間：" + mates.join("・") : "\n人狼はあなた1人だけ"; }
    if (this.notes[p]?.length) secret += "\n" + this.notes[p].join("\n");
    if (!me && !this.isOver) secret += "\n（あなたは死んでしまった。静かに見守ろう）";
    info.secret = secret; info.card = r;
    switch (this.phase) {
      case "night": {
        info.phase = `${this.day}日目の夜`; info.emoji = "🌙";
        const ts = this.nightTargets(p);
        info.headline = me ? (ts === null ? "目を閉じて「眠る」を押してね" : r === "人狼" ? "襲う人を選んでね" : r === "占い師" ? "占う人を選んでね" : "守る人を選んでね") : "夜です";
        if (me && this.picks[p] === undefined) info.input = ts ? { t: "vote", players: ts } : { t: "choices", options: ["眠る"] };
        info.hostNext = p === this.host ? "待たずに朝へ" : null; break;
      }
      case "day":
        info.phase = `${this.day}日目の昼`; info.emoji = "☀️"; info.headline = "話し合おう。人狼はだれ？";
        info.spotlight = this.lastVictim === p ? spotlight("あなたは襲われた…", "静かに見守ろう", { good: false, big: "🐺" })
          : this.lastVictim !== null ? spotlight(`${this.name(this.lastVictim)} が襲われた…`, "人狼はこの中に…", { good: false, big: "😱" })
          : spotlight(this.day === 1 ? `${this.day}日目の朝` : "平和な朝！", this.day === 1 ? "話し合いを始めよう" : "だれも襲われなかった", { good: true, big: "☀️" });
        info.timerEnd = this.dayEnd; info.hostNext = p === this.host ? "話し合いを終える（投票へ）" : null; break;
      case "vote":
        info.phase = `${this.day}日目の投票`; info.emoji = "🗳️"; info.headline = me ? "処刑する人に投票" : "投票を見守ろう";
        if (me && this.picks[p] === undefined) info.input = { t: "vote", players: this.aliveIDs.filter(id => id !== p) };
        info.submitted = Object.keys(this.picks); info.hostNext = p === this.host ? "待たずに開票" : null; break;
      case "voted": {
        const ex = this.executed;
        info.phase = `${this.day}日目の開票`; info.emoji = "📢"; info.headline = ex !== null ? `${this.name(ex)} が処刑された` : "だれも処刑されなかった";
        info.spotlight = ex === p ? spotlight("あなたが処刑された…", "静かに見守ろう", { good: false, big: "⚰️" })
          : spotlight(ex !== null ? `${this.name(ex)} が処刑された` : "だれも処刑されなかった", "人狼は、まだいる…？", { good: true, big: "📢" });
        info.hostNext = p === this.host ? "夜へ" : null; break;
      }
      default:
        info.phase = "結果"; info.winLose = true;
        for (const q of this.players) info.scores[q.id] = wolfSide(this.role[q.id]) === (this.winner === "人狼") ? 1 : 0;
        info.emoji = this.winner === "村" ? "🏡" : "🐺"; info.headline = `${this.winner === "村" ? "村人" : "人狼"}チームの勝ち！`;
    }
    info.reveals = this.players.map(q => {
      const state = this.alive.has(q.id) ? "生きている" : (this.deaths[q.id] ?? "死亡");
      return reveal(q.id, this.isOver ? this.role[q.id] : state, this.isOver ? state : "");
    });
    return party(Werewolf.key, this, info);
  }
}
