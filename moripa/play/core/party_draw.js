// 描く遊び：ずれていくお題・つぎはぎの生き物・お絵描き選手権（Drawing.swift を写した）
"use strict";
import { RNG, notAllowed, notYourTurn, nameOf, reveal, spotlight, gains, rankByScore, Sketch } from "./common.js";
import { party, member, hostOnly, normalize, len } from "./party_words.js";

/// 絵を上下にずらして縦に重ねる（つぎはぎの生き物を1枚に）
export function stackSketches(drawings, overlap) {
  const step = 1 - overlap, total = 1 + step * Math.max(drawings.length - 1, 0), all = [];
  drawings.forEach((d, k) => { for (const s of Sketch.parse(d).strokes) all.push({ ...s, points: s.points.map(([x, y]) => [x, (k * step + y) / total]) }); });
  return Sketch.encode(total, all);
}
/// 下の端だけを、次の紙の上の端に写す（つなぎ目だけ見せる）
export function seamSketch(d, overlap) {
  const strokes = Sketch.parse(d).strokes.map(s => ({ ...s, points: s.points.map(([x, y]) => [x, y - (1 - overlap)]) })).filter(s => s.points.some(([, y]) => y >= 0));
  return Sketch.encode(1, strokes);
}

/// ずれていくお題（お絵描き伝言）：3〜8人・2回。1人目だけお題を見て描き、次の人は前の絵だけ見て描き直す。最後の人が何の絵か当てる
export class Relay {
  static key = "relay";
  static seconds = 60;
  static topics = ["スケボーに乗るゾウ", "ラーメンを食べる宇宙人", "空を飛ぶペンギン", "ギターをひくねこ", "傘をさして歩くタコ", "雪だるまとサーフィンする犬", "ケーキを運ぶロボット", "自転車をこぐくじら", "観覧車でお弁当を食べるカエル", "王かんをかぶって泣くライオン", "信号を待つ恐竜", "ロケットで逃げるおにぎり", "灯台の上で踊るおばあちゃん", "ひまわりに水をあげるゴリラ", "時計を追いかけるウサギ", "お風呂でアイスを食べるクマ", "サッカーをするカメ", "魔法でケーキを出すねずみ", "電車で寝ているサンタ", "ピザを配達する忍者", "月でお餅をつくパンダ", "掃除機に吸われるおばけ", "バナナで電話するサル", "かき氷に乗って滑るシロクマ", "釣りをするお姫さま", "縄跳びをするキリン", "ドラゴンにのって登校する小学生", "カレーの海で泳ぐアヒル", "風船で空を飛ぶ家", "カラオケで歌うサメ"];
  constructor({ players, host, seed, clock = () => Date.now() }) {
    this.players = players; this.host = host; this.clock = clock; this.ranking = []; this.scores = {}; this.round = 1; this.rounds = 2;
    this.phase = "draw"; this.drawer = 0; this.pictures = []; this.answer = null; this.before = {};
    this.order = new RNG(seed).shuffle([...Relay.topics.keys()]);
    this.deadline = clock() + Relay.seconds * 1000;
    for (const p of players) this.scores[p.id] = 0;
    this.log = `${players[0]?.name ?? ""} がお題を見て描くよ`;
  }
  get isOver() { return this.phase === "over"; }
  get turn() { return this.isOver ? null : this.players[0]?.id ?? null; }
  botAction() { return null; }
  get topic() { return Relay.topics[this.order[(this.round - 1) % this.order.length]]; }
  get seats() { const ids = this.players.map(p => p.id), k = (this.round - 1) % Math.max(ids.length, 1); return ids.slice(k).concat(ids.slice(0, k)); }
  get first() { return this.seats[0]; }
  get last() { return this.seats[this.seats.length - 1]; }
  get drawers() { return Math.max(this.players.length - 1, 1); }
  get hit() { return this.answer !== null && normalize(this.answer).includes(normalize(this.topic)); }
  name(id) { return nameOf(this.players, id); }
  apply(a, p) {
    member(this, p);
    if (a.t === "submit") {
      if (this.phase === "draw") {
        if (this.seats[this.drawer] !== p) throw notYourTurn();
        this.pictures.push(Sketch.clamp(a.s)); this.passPen();
      } else if (this.phase === "guess") {
        if (p !== this.last) throw notAllowed("当てるのは最後の人");
        const s = String(a.s).trim();
        if (!s || len(s) > 30) throw notAllowed("30文字までで書いてね");
        this.answer = s; this.score();
      } else throw notAllowed("いまは描く時間じゃないよ");
    } else if (a.t === "next") {
      hostOnly(this, p);
      if (this.phase === "draw") { this.pictures.push(""); this.passPen(); }
      else if (this.phase === "guess") this.score();
      else if (this.phase === "result") {
        if (this.round >= this.rounds) { this.phase = "over"; this.ranking = rankByScore(this.players, this.scores); this.log = "おしまい！"; }
        else {
          this.round++; this.drawer = 0; this.pictures = []; this.answer = null; this.phase = "draw";
          this.deadline = this.clock() + Relay.seconds * 1000; this.log = `次は ${this.name(this.first)} がお題を見て描くよ`;
        }
      }
    } else throw notAllowed("この遊びでは使えない操作");
  }
  passPen() {
    this.drawer++; this.deadline = this.clock() + Relay.seconds * 1000;
    if (this.drawer >= this.drawers) { this.phase = "guess"; this.log = `${this.name(this.last)} が、何の絵か当てるよ`; }
    else this.log = `${this.name(this.seats[this.drawer])} が、前の絵だけを見て描くよ`;
  }
  score() {
    this.before = { ...this.scores };
    if (this.hit) for (const q of this.players) this.scores[q.id] = (this.scores[q.id] || 0) + 1;
    this.phase = "result"; this.log = `お題は「${this.topic}」でした！`;
  }
  view(p) {
    const info = { scores: this.scores, round: this.round, rounds: this.rounds };
    if (this.phase === "draw") {
      const me = this.seats[this.drawer] === p;
      info.phase = `描く（${this.drawer + 1}/${this.drawers}人目）`; info.emoji = "🖍️";
      if (me) {
        info.headline = this.drawer === 0 ? `お題「${this.topic}」を描いてね` : "前の人の絵を見て、何の絵か想像して描き直してね";
        info.input = { t: "drawing", bg: "" };
        if (this.drawer > 0) info.reveals = [reveal("", "前の人の絵", "", this.pictures[this.drawer - 1])];
      } else info.headline = `${this.name(this.seats[this.drawer])} が描いています`;
      info.timerEnd = this.deadline; info.hostNext = p === this.host ? "待たずに次の人へ" : null;
    } else if (this.phase === "guess") {
      info.phase = "何の絵？";
      if (p === this.last) {
        info.headline = "前の人の絵は何の絵？"; info.input = { t: "text", hint: "例：スケボーに乗るゾウ" };
        info.reveals = [reveal("", "前の人の絵", "", this.pictures[this.pictures.length - 1] ?? "")];
      } else info.headline = `${this.name(this.last)} が何の絵か考えています`;
      info.hostNext = p === this.host ? "待たずに答え合わせ" : null;
    } else {
      info.phase = "答え合わせ"; info.headline = `お題は「${this.topic}」`;
      info.reveals = [reveal(this.first, `お題：${this.topic}`)]
        .concat(this.pictures.map((d, k) => reveal(this.seats[k], `${k + 1}枚目`, "", d)))
        .concat([reveal(this.last, `答え：${this.answer ?? "（答えなし）"}`, this.hit ? "伝わった！ 全員 +1点" : "ずれた〜！")]);
      info.hostNext = p === this.host && this.phase === "result" ? (this.round >= this.rounds ? "結果を見る" : "次のお題へ") : null;
      info.gained = gains(this.scores, this.before);
      if (this.phase === "result") info.spotlight = spotlight(this.hit ? "最後まで伝わった！" : "ずれた〜！", `お題「${this.topic}」→ 答え「${this.answer ?? "なし"}」`,
        { gained: info.gained[p] ?? 0, good: this.hit, big: this.hit ? "🎯" : "🌀" });
    }
    return party(Relay.key, this, info);
  }
}

/// つぎはぎの生き物：3〜8人。頭・からだ・脚をちがう人が同時に描く（前の人の絵はつなぎ目だけ）。一番好きな生き物に投票
export class Chimera {
  static key = "chimera";
  static parts = ["頭", "からだ", "脚"];
  static overlap = 0.15;
  static animalNames = ["ライオン", "タコ", "ニワトリ", "ゾウ", "ペンギン", "カエル", "キリン", "ウサギ", "パンダ", "フクロウ",
    "カンガルー", "イカ", "ブタ", "ウマ", "ネコ", "イヌ", "ゴリラ", "トラ", "アヒル", "ハチ",
    "クマ", "サル", "ダチョウ", "フラミンゴ", "ヒヨコ", "オウム", "ハムスター", "リス", "コアラ", "ミーアキャット"];
  constructor({ players, host, seed }) {
    this.players = players; this.host = host; this.ranking = []; this.scores = {}; this.step = 0; this.over = false;
    this.pictures = players.map(() => []); this.votes = {}; this.before = {}; this.wholes = [];
    for (const p of players) this.scores[p.id] = 0;
    const pool = new RNG(seed).shuffle(Chimera.animalNames);
    this.animals = players.map((_, c) => [0, 1, 2].map(k => pool[(c * 3 + k) % pool.length]));
    this.log = "どの生き物も、二本足で立ち上がった姿で描こう";
  }
  get isOver() { return this.over; }
  get turn() { return this.isOver ? null : this.players[0]?.id ?? null; }
  botAction() { return null; }
  animal(c, k) { return this.animals[c]?.[k] ?? ""; }
  creature(i, k) { const n = this.players.length; return (i - k + n * 3) % n; }
  artists(c) { const n = this.players.length; return [0, 1, 2].map(k => this.players[(c + k) % n].id); }
  apply(a, p) {
    const i = this.players.findIndex(q => q.id === p);
    if (i < 0) throw notAllowed("部屋にいない人");
    member(this, p);
    if (a.t === "submit") {
      if (this.step < 3) {
        const c = this.creature(i, this.step);
        if (this.pictures[c].length !== this.step) throw notAllowed("もう描いたよ");
        this.pictures[c].push(Sketch.clamp(a.s));
        if (this.pictures.every(x => x.length === this.step + 1)) this.advanceDrawing();
      } else if (this.step === 3) {
        const n = parseInt(a.s, 10);
        if (!(n >= 0 && n < this.pictures.length)) throw notAllowed("生き物を選んでね");
        this.votes[p] = n;
        if (Object.keys(this.votes).length === this.players.length) this.tally();
      } else throw notAllowed("いまは描く時間じゃないよ");
    } else if (a.t === "next") {
      hostOnly(this, p);
      if (this.step < 3) { for (const x of this.pictures) if (x.length === this.step) x.push(""); this.advanceDrawing(); }
      else if (this.step === 3) this.tally();
      else { this.over = true; this.ranking = rankByScore(this.players, this.scores); this.log = "おしまい！"; }
    } else throw notAllowed("この遊びでは使えない操作");
  }
  advanceDrawing() {
    this.step++;
    if (this.step === 3) this.wholes = this.pictures.map(x => stackSketches(x, Chimera.overlap));
    this.log = this.step < 3 ? `次は${Chimera.parts[this.step]}。お題の生き物の${Chimera.parts[this.step]}を、上の線につなげて描こう` : "できあがり！ 一番好きな生き物に投票";
  }
  tally() {
    this.before = { ...this.scores };
    for (const c of Object.values(this.votes)) for (const a of new Set(this.artists(c))) this.scores[a] = (this.scores[a] || 0) + 1;
    this.step = 4; this.log = "投票の結果！";
  }
  whole(c) { return this.wholes[c] ?? stackSketches(this.pictures[c], Chimera.overlap); }
  view(p) {
    const info = { scores: this.scores }, i = Math.max(0, this.players.findIndex(q => q.id === p));
    if (this.step < 3) {
      const c = this.creature(i, this.step), st = this.step;
      info.phase = `${Chimera.parts[st]}を描く（${st + 1}/3）`; info.emoji = "🖍️";
      info.headline = st === 0 ? `立ち上がった「${this.animal(c, 0)}」の頭を描いてね` : `上のつなぎ目から、立ち上がった「${this.animal(c, st)}」の${Chimera.parts[st]}を描いてね`;
      info.input = this.pictures[c].length === st ? { t: "drawing", bg: st === 0 ? "" : seamSketch(this.pictures[c][st - 1], Chimera.overlap) } : { t: "none" };
      info.submitted = this.players.map((q, j) => [q, j]).filter(([, j]) => this.pictures[this.creature(j, st)].length > st).map(([q]) => q.id);
      info.hostNext = p === this.host ? "待たずに次へ" : null;
    } else {
      info.phase = this.step === 3 ? "投票" : "結果";
      info.headline = this.step === 3 ? "一番好きな生き物は？" : "できあがった生き物";
      const counts = {}; for (const c of Object.values(this.votes)) counts[c] = (counts[c] || 0) + 1;
      info.reveals = this.pictures.map((_, c) => reveal(this.artists(c)[0], `生き物 ${c + 1}：${this.animal(c, 0)}×${this.animal(c, 1)}×${this.animal(c, 2)}`,
        this.step === 4 ? `${counts[c] || 0}票` : "", this.whole(c)));
      if (this.step === 3 && this.votes[p] === undefined) info.input = { t: "choices", options: this.pictures.map((_, c) => `生き物 ${c + 1}`) };
      info.submitted = Object.keys(this.votes);
      info.hostNext = p === this.host && !this.over ? (this.step === 3 ? "待たずに集計" : "結果を見る") : null;
      if (this.step === 4) {
        info.gained = gains(this.scores, this.before);
        const g = info.gained[p] ?? 0, top = this.pictures.reduce((b, _, c) => (counts[c] || 0) > (counts[b] || 0) ? c : b, 0);
        if (!this.over) info.spotlight = spotlight(g > 0 ? `あなたの絵に${g}票！` : "票は入らなかった…", `いちばん人気：生き物 ${top + 1}（${counts[top] || 0}票）`, { gained: g, good: g > 0 });
      }
    }
    return party(Chimera.key, this, info);
  }
}

/// お絵描き選手権：3〜8人・お題5つ。同じお題を60秒で描き、名前を伏せて並べ、いちばんの絵に投票（自分の絵には入れられない）
export class Contest {
  static key = "contest";
  static seconds = 60;
  static rounds = 5;
  static topics = {
    "動物": ["ねこ", "いぬ", "ぞう", "キリン", "ペンギン", "ライオン", "うさぎ", "パンダ", "カエル", "タコ", "フラミンゴ", "カメ", "ハリネズミ", "ゴリラ", "クジラ", "ヘビ", "コアラ", "ニワトリ", "カンガルー", "ラッコ"],
    "食べもの": ["ラーメン", "おにぎり", "ショートケーキ", "たこ焼き", "ハンバーガー", "お寿司", "カレーライス", "目玉焼き", "ソフトクリーム", "ピザ", "パフェ", "焼きそば", "いちご", "スイカ", "ホットドッグ"],
    "乗り物": ["新幹線", "自転車", "ロケット", "パトカー", "ヘリコプター", "船", "観覧車", "バス", "飛行機", "消防車"],
    "人": ["サンタクロース", "忍者", "お姫さま", "サッカー選手", "コック", "宇宙飛行士", "おばけ", "お侍さん", "魔法使い", "アイドル"],
    "空想": ["宇宙人", "ドラゴン", "人魚", "雪だるま", "ロボット", "未来の車", "お菓子の家", "空飛ぶ魚", "かっぱ", "ゆうれい船"],
  };
  constructor({ players, host, seed, custom = [], clock = () => Date.now() }) {
    this.players = players; this.host = host; this.clock = clock; this.ranking = []; this.scores = {}; this.round = 1; this.phase = "draw";
    this.rng = new RNG(seed); this.pictures = {}; this.votes = {}; this.before = {};
    const mine = this.rng.shuffle(custom.map(s => String(s).trim()).filter(Boolean));
    const pool = this.rng.shuffle(Object.values(Contest.topics).flat());
    this.list = mine.concat(pool.filter(t => !mine.includes(t))).slice(0, Contest.rounds);
    this.order = this.rng.shuffle(players.map(p => p.id));
    this.deadline = clock() + Contest.seconds * 1000;
    for (const p of players) this.scores[p.id] = 0;
    this.log = "お題を60秒で描こう！";
  }
  get isOver() { return this.phase === "over"; }
  get turn() { return this.isOver ? null : this.players[0]?.id ?? null; }
  botAction() { return null; }
  get topic() { return this.list[(this.round - 1) % this.list.length]; }
  name(id) { return nameOf(this.players, id); }
  candidates(p) { return this.order.filter(q => q !== p); }
  number(q) { return this.order.indexOf(q) + 1; }
  apply(a, p) {
    member(this, p);
    if (a.t === "submit") {
      if (this.phase === "draw") {
        if (this.pictures[p] !== undefined) throw notAllowed("もう描いたよ");
        this.pictures[p] = Sketch.clamp(a.s);
        if (Object.keys(this.pictures).length === this.players.length) this.startVote();
      } else if (this.phase === "vote") {
        const c = this.candidates(p), i = parseInt(a.s, 10);
        if (this.votes[p] !== undefined || !(i >= 0 && i < c.length)) throw notAllowed("絵を1枚選んでね");
        this.votes[p] = c[i];
        if (Object.keys(this.votes).length === this.players.length) this.tally();
      } else throw notAllowed("いまは描く時間じゃないよ");
    } else if (a.t === "next") {
      hostOnly(this, p);
      if (this.phase === "draw") { for (const q of this.players) if (this.pictures[q.id] === undefined) this.pictures[q.id] = ""; this.startVote(); }
      else if (this.phase === "vote") this.tally();
      else if (this.phase === "result") {
        if (this.round >= Contest.rounds) { this.phase = "over"; this.ranking = rankByScore(this.players, this.scores); this.log = "おしまい！"; }
        else {
          this.round++; this.pictures = {}; this.votes = {}; this.phase = "draw";
          this.order = this.rng.shuffle(this.players.map(q => q.id)); this.deadline = this.clock() + Contest.seconds * 1000; this.log = "次のお題！";
        }
      }
    } else throw notAllowed("この遊びでは使えない操作");
  }
  startVote() { this.phase = "vote"; this.log = "いちばんの絵に投票！（自分の絵には入れられない）"; }
  get counts() { const c = {}; for (const q of Object.values(this.votes)) c[q] = (c[q] || 0) + 1; return c; }
  top(c) { let t = null; for (const q of this.order) if (t === null || (c[q] || 0) > (c[t] || 0)) t = q; return t !== null && (c[t] || 0) > 0 ? t : null; }
  tally() {
    this.phase = "result"; this.before = { ...this.scores };
    for (const q of Object.values(this.votes)) this.scores[q] = (this.scores[q] || 0) + 1;
    const c = this.counts, t = this.top(c);
    this.log = t !== null ? `👑 いちばんは ${this.name(t)} の絵！（${c[t] || 0}票）` : "今回は投票なし";
  }
  view(p) {
    const info = { headline: `お題「${this.topic}」`, emoji: "🎨", scores: this.scores, round: this.round, rounds: Contest.rounds };
    if (this.phase === "draw") {
      info.phase = "描く"; info.input = this.pictures[p] === undefined ? { t: "drawing", bg: "" } : { t: "none" };
      info.submitted = Object.keys(this.pictures); info.timerEnd = this.deadline; info.hostNext = p === this.host ? "待たずに投票へ" : null;
    } else if (this.phase === "vote") {
      info.phase = "投票";
      info.reveals = this.order.map(q => reveal("", `絵 ${this.number(q)}`, q === p ? "（あなたの絵）" : "", this.pictures[q] ?? ""));
      if (this.votes[p] === undefined) info.input = { t: "choices", options: this.candidates(p).map(q => `絵 ${this.number(q)}`) };
      info.submitted = Object.keys(this.votes); info.hostNext = p === this.host ? "待たずに集計" : null;
    } else {
      info.phase = this.phase === "over" ? "結果" : "投票の結果";
      const c = this.counts;
      info.reveals = this.order.slice().sort((a, b) => (c[b] || 0) - (c[a] || 0)).map(q => reveal(q, `絵 ${this.number(q)}`, `${c[q] || 0}票`, this.pictures[q] ?? ""));
      info.gained = gains(this.scores, this.before);
      info.hostNext = p === this.host && this.phase === "result" ? (this.round >= Contest.rounds ? "結果を見る" : "次のお題へ") : null;
      if (this.phase === "result") {
        const g = c[p] || 0, t = this.top(c), won = t === p && g > 0;
        info.spotlight = spotlight(won ? "👑 あなたの絵がいちばん！" : g > 0 ? `あなたの絵に${g}票！` : "票は入らなかった…",
          t !== null ? `いちばんは ${this.name(t)} の絵（${c[t] || 0}票）` : "今回は投票なし", { gained: g, good: g > 0 });
      }
    }
    return party(Contest.key, this, info);
  }
}
