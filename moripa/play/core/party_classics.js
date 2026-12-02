// 王様ゲーム・古今東西（Classics.swift を写した）。Web 版は王様ゲームを戻す（12/2 モリオ）
"use strict";
import { RNG, notAllowed, notYourTurn, nameOf, reveal, spotlight, rankByScore } from "./common.js";
import { party, member, hostOnly, len } from "./party_words.js";

/// 王様ゲーム：3〜8人。毎回くじで王様を1人、ほかの人には番号をこっそり。王様は命令を3つの案から選ぶ（書く・口で言うも可）
export class King {
  static key = "king";
  static commands = ["◯番が△番の似顔絵を10秒で描く", "◯番と△番が10秒にらめっこ", "◯番が一発ギャグ",
    "◯番が△番のいいところを3つ言う", "◯番が好きな食べものを30秒熱く語る", "◯番がだれかのモノマネ",
    "◯番と△番が背中合わせで10秒", "◯番が△番を全力でほめる", "◯番が変顔で写真を撮られる",
    "◯番と△番が同時に好きな数字を言う（そろうまで）", "◯番が王様の肩を10秒もむ",
    "◯番が最近うれしかったことを話す", "◯番と△番がじゃんけん、負けたら勝った人をほめる",
    "◯番が動物になりきって自己紹介", "◯番が△番の口ぐせを当てる"];
  static writeOption = "✍️ 自分で書いて発表";
  static speakOption = "🗣️ 口で言う";
  static spoken = "🗣️ 王様が口で命令します";
  constructor({ players, host, seed }) {
    this.players = players; this.host = host; this.ranking = []; this.round = 1; this.rng = new RNG(seed);
    this.deal();
  }
  get isOver() { return false; }   // 決まった回数はなく、やめるときは親が待合室へ戻る
  get turn() { return this.players[0]?.id ?? null; }
  botAction() { return null; }
  get topNumber() { return Math.max(this.players.length - 1, 1); }
  name(id) { return nameOf(this.players, id); }
  deal() {
    const ids = this.rng.shuffle(this.players.map(p => p.id));
    this.king = ids[0]; this.numbers = {};
    ids.slice(1).forEach((p, i) => { this.numbers[p] = i + 1; });
    const n = this.topNumber;
    this.options = this.rng.shuffle(King.commands).slice(0, 3).map(c => {
      const a = 1 + this.rng.int(n); let b = 1 + this.rng.int(n);
      if (n > 1) while (b === a) b = 1 + this.rng.int(n);
      return c.replaceAll("◯", String(a)).replaceAll("△", String(b));
    });
    this.command = ""; this.writing = false; this.phase = "order";
    this.log = `王様だーれだ！ 👑 ${this.name(this.king)}`;
  }
  apply(a, p) {
    member(this, p);
    if (a.t === "submit") {
      if (this.phase !== "order" || p !== this.king) throw notAllowed("命令するのは王様だけ");
      const i = /^\d+$/.test(String(a.s)) ? parseInt(a.s, 10) : NaN;
      if (!this.writing && i === this.options.length) { this.writing = true; this.log = "王様が命令を書いています…"; return; }
      if (!this.writing && i === this.options.length + 1) this.command = King.spoken;
      else if (!this.writing && i >= 0 && i < this.options.length) this.command = this.options[i];
      else {
        const t = String(a.s).trim();
        if (!t || len(t) > 60) throw notAllowed("60文字までで書いてね");
        this.command = t;
      }
      this.phase = "reveal"; this.log = "王様の命令！";
    } else if (a.t === "next") {
      hostOnly(this, p);
      if (this.phase === "order") { this.phase = "reveal"; this.command = this.command || this.options[0]; }
      else { this.round++; this.deal(); }
    } else throw notAllowed("この遊びでは使えない操作");
  }
  view(p) {
    const info = { phase: `${this.round}回目`, emoji: "👑", round: this.round };
    info.secret = p === this.king ? "あなたが王様！" : `あなたは ${this.numbers[p] ?? 0} 番`;
    if (this.phase === "order") {
      info.headline = p === this.king ? (this.writing ? `命令を書いてね（番号は1〜${this.topNumber}番）` : "命令を選んでね") : `王様は ${this.name(this.king)}。命令を待とう`;
      if (p === this.king) info.input = this.writing ? { t: "text", hint: "例：1番が2番のいいところを3つ言う" } : { t: "choices", options: this.options.concat([King.writeOption, King.speakOption]) };
      info.hostNext = p === this.host ? "命令を飛ばす" : null;
    } else {
      info.headline = this.command;
      info.reveals = this.players.map(q => q.id).sort((a, b) => (this.numbers[a] ?? 0) - (this.numbers[b] ?? 0))
        .map(q => reveal(q, q === this.king ? "👑 王様" : `${this.numbers[q]} 番`));
      info.hostNext = p === this.host ? "次の王様へ" : null;
      const n = this.numbers[p] ?? 0;
      if (this.command === King.spoken) {
        info.spotlight = p === this.king ? spotlight("命令を言ってください！", `番号で呼んでね（1〜${this.topNumber}番）`, { good: true, big: "🗣️" })
          : spotlight("王様の命令を聞いて！", `あなたは ${n} 番`, { good: true, big: "👂" });
      } else {
        const called = p !== this.king && new RegExp(`(?<![0-9])${n}番`).test(this.command);
        info.spotlight = p === this.king ? spotlight("あなたが王様！", `命令：${this.command}`, { good: true, big: "👑" })
          : called ? spotlight(`${n}番＝あなた！`, `命令：${this.command}`, { good: true, big: "🫵" })
          : spotlight(`${n}番はセーフ`, `命令：${this.command}`, { good: false, big: "😮‍💨" });
      }
    }
    return party(King.key, this, info);
  }
}

/// 古今東西：2〜8人・5回。お題に合う言葉を順番に5秒以内に声で言う。本人が「言えた！」、つまったらだれかが「アウト！」
export class Kokon {
  static key = "kokon";
  static topics = ["山手線の駅", "くだもの", "都道府県", "野菜", "動物", "スポーツ", "お菓子の名前", "色の名前",
    "国の名前", "楽器", "鳥", "魚", "花", "乗りもの", "台所の道具", "ことわざ", "ゆるキャラが住んでいそうな県",
    "赤いもの", "丸いもの", "冬のもの"];
  static seconds = 5;
  constructor({ players, host, seed, clock = () => Date.now() }) {
    this.players = players; this.host = host; this.clock = clock; this.ranking = []; this.outs = {}; this.round = 1; this.rounds = 5;
    this.over = false; this.said = 0; this.deadline = null; this.lastOut = null;
    this.order = new RNG(seed).shuffle([...Kokon.topics.keys()]);
    for (const p of players) this.outs[p.id] = 0;
    this.start(players[0]?.id ?? null);
  }
  get isOver() { return this.over; }
  get turn() { return this._turn; }
  botAction() { return null; }
  get topic() { return Kokon.topics[this.order[(this.round - 1) % this.order.length]]; }
  name(id) { return nameOf(this.players, id); }
  start(p) { this._turn = p; this.said = 0; this.lastOut = null; this.deadline = this.clock() + (Kokon.seconds + 2) * 1000; this.log = `古今東西、${this.topic}！ ${this.name(p ?? "")} から`; }
  nextAfter(p) { const i = Math.max(0, this.players.findIndex(q => q.id === p)); return this.players[(i + 1) % this.players.length].id; }
  apply(a, p) {
    member(this, p);
    if (a.t === "submit") {
      const t = this._turn;
      if (t === null) throw notAllowed("いまは次のお題を待っています");
      let s = String(a.s);
      if (s === "0") s = p === t ? "ok" : "out";
      if (s === "ok") {
        if (p !== t) throw notYourTurn();
        if (this.deadline !== null && this.clock() > this.deadline) { this.out(t, "時間切れ"); return; }
        this.said++; this._turn = this.nextAfter(t); this.deadline = this.clock() + Kokon.seconds * 1000;
        this.log = `${this.name(t)} 言えた！ 次は ${this.name(this._turn)}`;
      } else if (s === "out") this.out(t, `${this.name(p)} が「アウト！」`);
      else throw notAllowed("わからない操作");
    } else if (a.t === "next") {
      hostOnly(this, p);
      if (this._turn !== null) this.out(this._turn, "時間切れ");
      else if (this.round >= this.rounds) {
        this.over = true; const neg = {}; for (const [k, v] of Object.entries(this.outs)) neg[k] = -v;
        this.ranking = rankByScore(this.players, neg); this.log = "おしまい！";
      } else { this.round++; this.start(this.lastOut !== null ? this.nextAfter(this.lastOut) : this.players[0]?.id ?? null); }
    } else throw notAllowed("この遊びでは使えない操作");
  }
  out(p, why) {
    this.outs[p] = (this.outs[p] || 0) + 1; this.lastOut = p; this._turn = null; this.deadline = null;
    this.log = `${why}　${this.name(p)} アウト！（${this.said}回つながった）`;
  }
  view(p) {
    const scores = {}; for (const [k, v] of Object.entries(this.outs)) scores[k] = -v;
    const info = { phase: "古今東西", headline: this.topic, emoji: "👏", round: this.round, rounds: this.rounds, timerEnd: this.deadline, scores };
    const t = this._turn;
    if (t !== null) {
      info.input = { t: "choices", options: [p === t ? "言えた！" : `${this.name(t)} アウト！`] };
      info.reveals = [reveal(t, p === t ? "あなたの番！ 声で言ってね" : `${this.name(t)} の番`, `${this.said}回つながった`)];
    } else {
      info.reveals = this.lastOut !== null ? [reveal(this.lastOut, "アウト！", `アウト ${this.outs[this.lastOut]}回`)] : [];
      if (this.lastOut !== null && !this.over) {
        info.spotlight = this.lastOut === p ? spotlight("アウト〜！", `${this.said}回つながった`, { good: false, big: "💥" })
          : spotlight(`${this.name(this.lastOut)} がアウト！`, `あなたはセーフ（${this.said}回つながった）`, { good: true, big: "🙌" });
      }
      info.hostNext = p === this.host ? (this.round >= this.rounds ? "結果を見る" : "次のお題へ") : null;
    }
    const v = party(Kokon.key, this, info); v.turn = t; return v;
  }
}
