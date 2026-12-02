// ひみつのマッチング・相性チェック（Match.swift を写した）。Web 版は恋愛寄りのお題を戻す（12/2 モリオ「恋愛や飲み会要素は復活」）
"use strict";
import { RNG, notAllowed, nameOf, reveal, spotlight, rankedPairs, rankByScore } from "./common.js";
import { party, member, hostOnly } from "./party_words.js";

/// ひみつのマッチング：3〜8人・10問。お題に1人をこっそり選ぶ（だれも選ばないも可）。選び合った回数の多い2人から発表。片思いは見せない
export class Match {
  static key = "match";
  static romance = ["一緒に旅行に行きたいのは？", "2人で夜景を見に行くなら？", "手料理を食べてみたいのは？", "花火大会に誘うなら？", "2人でカフェに行くなら？", "誕生日を一緒に過ごしたいのは？", "悩みを打ち明けたいのは？", "無人島に2人で行くなら？", "一緒にお祭りに行きたいのは？", "ドライブの助手席に乗せたいのは？", "2人で映画を見るなら？", "寝る前に電話したいのは？", "クリスマスを一緒に過ごすなら？", "お弁当を作ってあげたいのは？", "水族館に一緒に行くなら？", "朝まで語り合いたいのは？", "おそろいの物を持つなら？", "遊園地で観覧車に乗るなら？", "雨の日に傘に入れてあげたいのは？", "2人で星を見に行くなら？", "一緒に初詣に行くなら？", "2人で温泉に行くなら？", "手をつないで歩きたいのは？", "おすすめの音楽を聞かせたいのは？", "落ちこんだときに会いたいのは？", "2人で海に行くなら？", "一緒に料理を作るなら？", "サプライズで喜ばせたいのは？", "朝ごはんを一緒に食べたいのは？", "将来の夢を話したいのは？", "2人でキャンプに行くなら？", "似合う服を選んであげたいのは？", "一緒に写真を撮りたいのは？", "雪の日に一緒に歩きたいのは？", "2人で桜を見に行くなら？", "おそろいの指輪をするなら？", "一緒に犬の散歩をするなら？", "2人で旅行の計画を立てるなら？", "夜中にラーメンを食べに行くなら？", "一緒にお酒を…ではなくジュースで乾杯するなら？", "2人で紅葉を見に行くなら？", "長電話したいのは？", "一緒にゲームセンターに行くなら？", "2人で夕日を見るなら？", "お弁当を一緒に食べたいのは？", "迷子になっても一緒にいたいのは？", "ケンカしてもすぐ仲直りできそうなのは？", "10年後も一緒にいたいのは？", "初デートで行きたい場所が合いそうなのは？", "秘密を打ち明けたいのは？"];
  static friends = ["一緒に旅行に行きたいのは？", "無人島に連れていくなら？", "2人でご飯に行くなら？", "ゲームでチームを組むなら？", "文化祭の出し物を一緒にするなら？", "悩みを相談したいのは？", "カラオケでデュエットするなら？", "お笑いコンビを組むなら？", "テスト前に一緒に勉強するなら？", "引っ越しを手伝ってほしいのは？", "一緒にお店を開くなら？", "肝だめしでペアになるなら？", "おそろいの服を着るなら？", "一緒に動画チャンネルを始めるなら？", "脱出ゲームでペアになるなら？", "朝まで語り合いたいのは？", "スポーツでペアを組むなら？", "一緒に料理するなら？", "買い物に付き合ってほしいのは？", "サプライズを一緒に考えるなら？", "ゾンビの世界で一緒に生き残るなら？", "クイズ番組でペアを組むなら？", "一緒にバンドを組むなら？", "宇宙旅行に一緒に行くなら？", "ドッジボールで同じチームになりたいのは？", "迷路で一緒に迷うなら？", "一緒にダンスを踊るなら？", "夏休みの宿題を手伝ってほしいのは？", "カフェめぐりをするなら？", "一緒に早起きして朝日を見るなら？", "名探偵の相棒にするなら？", "料理対決でペアを組むなら？", "一緒に旅の動画を撮るなら？", "大掃除を手伝ってほしいのは？", "人生ゲームで同じ車に乗るなら？", "一緒に山登りするなら？", "お化け屋敷に一緒に入るなら？", "誕生日を祝ってほしいのは？", "一緒にスイーツを食べ歩くなら？", "秘密基地を一緒に作るなら？", "宝探しのペアになるなら？", "一緒にボランティアをするなら？", "新しい趣味を一緒に始めるなら？", "隣の席になりたいのは？", "一緒に海外に住むなら？", "ラジオ番組を一緒にやるなら？", "困ったときに頼りたいのは？", "一緒に花火をするなら？", "ずっと友だちでいたいのは？", "将来、一緒に会社を作るなら？"];
  static count = 10;
  static nobody = "-nobody-";
  static nobodyLabel = "🙅 だれも選ばない";
  constructor({ players, host, seed, romance = true }) {
    this.players = players; this.host = host; this.ranking = []; this.scores = {}; this.phase = "pick"; this.picks = {};
    this.topics = new RNG(seed).shuffle(romance ? Match.romance : Match.friends).slice(0, Match.count);
    for (const p of players) { this.scores[p.id] = 0; this.picks[p.id] = []; }
    this.log = "10問、直感で1人を選ぼう。お互いに選んだ回数が多い2人ほどマッチ！";
  }
  get isOver() { return this.phase === "over"; }
  get turn() { return this.isOver ? null : this.players[0]?.id ?? null; }
  botAction() { return null; }
  name(id) { return nameOf(this.players, id); }
  choices(p) { return this.players.map(q => q.id).filter(q => q !== p); }
  done(p) { return (this.picks[p]?.length ?? 0) >= this.topics.length; }
  mutual(a, b) { const x = this.picks[a] || [], y = this.picks[b] || []; let n = 0; for (let i = 0; i < Math.min(x.length, y.length); i++) if (x[i] === b && y[i] === a) n++; return n; }
  get matches() { return rankedPairs(this.players.map(q => q.id), false, (a, b) => this.mutual(a, b)); }
  best(p) { let b = null; for (const q of this.choices(p)) { const n = this.mutual(p, q); if (n > 0 && (!b || n > b[1])) b = [q, n]; } return b; }
  apply(a, p) {
    member(this, p);
    if (a.t === "submit") {
      if (this.phase !== "pick" || this.done(p)) throw notAllowed("もう答えたよ");
      const others = this.choices(p), i = parseInt(a.s, 10);
      if (!(i >= 0 && i <= others.length)) throw notAllowed("ほかの人を1人選んでね");
      this.picks[p].push(i === others.length ? Match.nobody : others[i]);
      if (this.players.every(q => this.done(q.id))) this.reveal();
    } else if (a.t === "next") {
      hostOnly(this, p);
      if (this.phase === "pick") this.reveal(); else if (this.phase === "reveal") { this.phase = "over"; this.log = "おしまい！"; }
    } else throw notAllowed("この遊びでは使えない操作");
  }
  reveal() {
    this.phase = "reveal";
    for (const p of this.players) this.scores[p.id] = this.best(p.id)?.[1] ?? 0;
    this.ranking = rankByScore(this.players, this.scores);
    const m = this.matches[0];
    this.log = m ? `今日いちばんマッチした2人：${this.name(m[0])} × ${this.name(m[1])}（${m[2]}回）` : "今回はマッチングなし…";
  }
  view(p) {
    const info = { emoji: "💘", scores: this.phase === "pick" ? {} : this.scores, round: 1 };
    if (this.phase === "pick") {
      info.phase = "こっそり選ぶ";
      const k = this.picks[p]?.length ?? 0;
      if (k < this.topics.length) { info.headline = `Q${k + 1}/${this.topics.length}　${this.topics[k]}`; info.input = { t: "choices", options: this.choices(p).map(q => this.name(q)).concat([Match.nobodyLabel]) }; }
      else info.headline = "選び終わった！ みんなを待とう";
      info.submitted = this.players.map(q => q.id).filter(q => this.done(q));
      info.hostNext = p === this.host ? "待たずに発表" : null;
    } else {
      info.phase = this.phase === "over" ? "結果" : "マッチング発表";
      const m = this.matches;
      info.headline = m.length ? "マッチングした2人" : "今回はマッチングなし…";
      info.reveals = m.slice(0, 5).map(x => reveal(x[0], `💘 ${this.name(x[1])}`, `${this.topics.length}問中 ${x[2]}回 選び合った`));
      info.hostNext = p === this.host && this.phase === "reveal" ? "結果を見る" : null;
      if (this.phase === "reveal") {
        const b = this.best(p);
        info.spotlight = b ? spotlight(`${this.name(b[0])} とマッチング！`, `${this.topics.length}問中 ${b[1]}回、お互いに選んでいた！`, { good: true, big: "💘" })
          : spotlight("今回はマッチならず…", "だれを選んだかは、ひみつのまま", { good: false, big: "💭" });
      }
    }
    return party(Match.key, this, info);
  }
}

/// 相性チェック：2〜8人・1回。二択の質問20問にこっそり答え、答えが近い2人から「相性◯%」を発表
export class Compat {
  static key = "compat";
  static questions = [["休みの日は？", "家でゆっくり", "外に出かける"], ["朝と夜、どっち派？", "朝型", "夜型"], ["旅行は？", "計画をきっちり", "その場のノリ"], ["ごはんは？", "ご飯派", "パン派"], ["海と山なら？", "海", "山"], ["映画は？", "笑える映画", "泣ける映画"], ["連絡は？", "電話", "メッセージ"], ["おやつは？", "あまい", "しょっぱい"], ["犬と猫なら？", "犬", "猫"], ["夏と冬なら？", "夏", "冬"], ["買い物は？", "すぐ決める", "じっくり迷う"], ["カラオケでは？", "歌う", "聞く"], ["目玉焼きには？", "しょうゆ", "ソース"], ["お金は？", "貯める", "使う"], ["待ち合わせには？", "早めに着く", "ぴったりに着く"], ["ラーメンは？", "こってり", "あっさり"], ["サプライズは？", "する側", "される側"], ["部屋は？", "きれい好き", "ちょっと散らかっていい"], ["遊園地では？", "絶叫マシン", "観覧車"], ["飲み物は？", "コーヒー", "紅茶"], ["住むなら？", "都会", "田舎"], ["寝るときは？", "真っ暗", "少し明るく"], ["ケンカしたら？", "すぐ話し合う", "少し時間をおく"], ["プレゼントは？", "役に立つ物", "思い出に残る物"], ["お風呂は？", "シャワーだけ", "湯船につかる"], ["写真は？", "撮る側", "撮られる側"], ["初めての店は？", "どんどん行く", "なじみの店がいい"], ["音楽は？", "にぎやかな曲", "落ち着いた曲"], ["食べ放題では？", "好きな物だけ", "いろいろ少しずつ"], ["デザートは？", "ケーキ", "アイス"], ["旅先では？", "観光地をめぐる", "ホテルでのんびり"], ["本は？", "紙の本", "電子書籍"], ["雨の日は？", "家にこもる", "それでも出かける"], ["スマホの通知は？", "すぐ見る", "あとでまとめて"], ["朝ごはんは？", "しっかり食べる", "食べない"], ["運動は？", "体を動かすのが好き", "見るほうが好き"], ["ゲームは？", "協力プレイ", "対戦プレイ"], ["料理は？", "作るのが好き", "食べるのが好き"], ["服は？", "動きやすさ重視", "見た目重視"], ["髪型は？", "よく変える", "ずっと同じ"], ["SNS は？", "よく投稿する", "見るだけ"], ["お祭りでは？", "食べ歩き", "ゲームの屋台"], ["目覚ましは？", "1回で起きる", "何回も鳴らす"], ["宿題・仕事は？", "先に終わらせる", "ぎりぎりにやる"], ["座るなら？", "窓ぎわ", "通路がわ"], ["乗り物は？", "電車", "車"], ["寿司なら？", "まぐろ", "サーモン"], ["カレーは？", "甘口", "辛口"], ["たこ焼きとお好み焼きなら？", "たこ焼き", "お好み焼き"], ["きのことたけのこなら？", "きのこ派", "たけのこ派"], ["おにぎりの具は？", "鮭", "ツナマヨ"], ["麺なら？", "うどん", "そば"], ["焼肉では？", "タン塩から", "カルビから"], ["ピザは？", "トマト系", "チーズ系"], ["果物なら？", "いちご", "ぶどう"], ["卵焼きは？", "甘い", "しょっぱい"], ["アイスは？", "カップ", "棒つき"], ["チョコは？", "ミルク", "ビター"], ["鍋なら？", "すき焼き", "しゃぶしゃぶ"], ["飲み会では？", "盛り上げ役", "聞き役"], ["ひとりの時間は？", "大事", "あまりいらない"], ["友だちは？", "広く浅く", "狭く深く"], ["初対面では？", "自分から話しかける", "話しかけられるのを待つ"], ["悩んだら？", "人に相談", "自分で考える"], ["記念日は？", "大事にしたい", "あまり気にしない"], ["約束の時間は？", "絶対守る", "少しくらいなら"], ["怒ると？", "顔に出る", "顔に出ない"], ["泣ける話は？", "すぐ泣く", "泣かない"], ["ほめられると？", "素直に喜ぶ", "照れる"], ["人前で話すのは？", "好き", "苦手"], ["昔の写真は？", "見返す", "あまり見ない"], ["占いは？", "信じる", "信じない"], ["幽霊は？", "いると思う", "いないと思う"], ["宝くじが当たったら？", "すぐ使う", "とりあえず貯金"], ["1日だけ動物になるなら？", "鳥", "イルカ"], ["タイムマシンなら？", "過去へ", "未来へ"], ["超能力なら？", "空を飛ぶ", "瞬間移動"], ["無人島に持っていくなら？", "ナイフ", "火をおこす道具"], ["生まれ変わるなら？", "同じ性格", "ちがう性格"], ["住むなら？", "マンション", "一軒家"], ["ペットにするなら？", "小さい動物", "大きい動物"], ["色なら？", "あたたかい色", "つめたい色"], ["季節の行事は？", "全部楽しみたい", "特にこだわらない"], ["テレビは？", "ドラマ", "バラエティ"], ["漫画は？", "バトル物", "恋愛物"], ["ライブは？", "前のほうで盛り上がる", "後ろでゆったり"], ["お化け屋敷は？", "平気", "むり"], ["キャンプは？", "行きたい", "ホテルがいい"], ["温泉と遊園地なら？", "温泉", "遊園地"], ["休日の起きる時間は？", "いつもどおり", "昼まで寝る"], ["並ぶ店は？", "並んででも行く", "並ぶならやめる"], ["お土産は？", "たくさん買う", "あまり買わない"], ["新しいスマホは？", "すぐ買いかえる", "こわれるまで使う"], ["迷子になったら？", "地図アプリ", "人に聞く"], ["割り勘は？", "きっちり", "だいたいで"], ["誕生日は？", "盛大に祝ってほしい", "静かに過ごしたい"], ["手紙は？", "書くのが好き", "苦手"], ["家事なら？", "料理", "掃除"], ["映画館では？", "ポップコーン", "何も食べない"], ["海外旅行は？", "行きたい", "国内がいい"]];
  static count = 20;
  constructor({ players, host, seed }) {
    this.players = players; this.host = host; this.ranking = []; this.scores = {}; this.phase = "answer"; this.answers = {};
    this.order = new RNG(seed).shuffle([...Compat.questions.keys()]).slice(0, Compat.count);
    for (const p of players) { this.scores[p.id] = 0; this.answers[p.id] = []; }
    this.log = "直感で答えよう。答えが近い2人ほど相性がいい！";
  }
  get isOver() { return this.phase === "over"; }
  get turn() { return this.isOver ? null : this.players[0]?.id ?? null; }
  botAction() { return null; }
  name(id) { return nameOf(this.players, id); }
  done(p) { return (this.answers[p]?.length ?? 0) >= this.order.length; }
  matched(a, b) { const x = this.answers[a] || [], y = this.answers[b] || [], out = []; for (let i = 0; i < Math.min(x.length, y.length); i++) if (x[i] === y[i]) out.push(i); return out; }
  percent(a, b) { const n = Math.min(this.answers[a]?.length ?? 0, this.answers[b]?.length ?? 0); return n ? Math.floor(this.matched(a, b).length * 100 / n) : 0; }
  answer(p, k) { const q = Compat.questions[this.order[k]]; return (this.answers[p]?.[k] ?? 0) === 0 ? q[1] : q[2]; }
  get pairs() { return rankedPairs(this.players.map(q => q.id), true, (a, b) => this.percent(a, b)); }
  best(p) { let b = null; for (const q of this.players) if (q.id !== p) { const n = this.percent(p, q.id); if (!b || n > b[1]) b = [q.id, n]; } return b; }
  apply(a, p) {
    member(this, p);
    if (a.t === "submit") {
      if (this.phase !== "answer" || this.done(p)) throw notAllowed("もう答えたよ");
      const i = parseInt(a.s, 10);
      if (i !== 0 && i !== 1) throw notAllowed("どちらかを選んでね");
      this.answers[p].push(i);
      if (this.players.every(q => this.done(q.id))) this.reveal();
    } else if (a.t === "next") {
      hostOnly(this, p);
      if (this.phase === "answer") this.reveal(); else if (this.phase === "reveal") { this.phase = "over"; this.log = "おしまい！"; }
    } else throw notAllowed("この遊びでは使えない操作");
  }
  reveal() {
    this.phase = "reveal";
    for (const p of this.players) this.scores[p.id] = this.best(p.id)?.[1] ?? 0;
    this.ranking = rankByScore(this.players, this.scores);
    const t = this.pairs[0];
    this.log = t ? `相性ナンバーワンは ${this.name(t[0])} × ${this.name(t[1])}（${t[2]}%）` : "";
  }
  view(p) {
    const info = { emoji: "💞", scores: this.phase === "answer" ? {} : this.scores, round: 1 };
    if (this.phase === "answer") {
      info.phase = "こっそり答える";
      const k = this.answers[p]?.length ?? 0;
      if (k < this.order.length) { const q = Compat.questions[this.order[k]]; info.headline = `Q${k + 1}/${this.order.length}　${q[0]}`; info.input = { t: "choices", options: [q[1], q[2]] }; }
      else info.headline = "答え終わった！ みんなを待とう";
      info.submitted = this.players.map(q => q.id).filter(q => this.done(q));
      info.hostNext = p === this.host ? "待たずに発表" : null;
    } else {
      info.phase = this.phase === "over" ? "結果" : "相性の発表"; info.headline = "相性ランキング";
      const ps = this.pairs, rows = [];
      for (let k = 0; k < ps.length; k++) {
        const pr = ps[k], rank = ps.findIndex(x => x[2] === pr[2]) + 1;
        if (rank > 5) break;
        const tie = ps.filter(x => x[2] === pr[2]).length > 1;
        rows.push(reveal(pr[0], `💞 ${this.name(pr[1])}`, `${rank}位${tie ? "（同率）" : ""}　相性 ${pr[2]}%`));
      }
      if (this.answers[p]?.length) {
        const others = this.players.map(q => q.id).filter(q => q !== p).sort((a, b) => this.percent(p, b) - this.percent(p, a));
        for (const q of others) {
          const same = this.matched(p, q), list = same.slice(0, 6).map(k => `${Compat.questions[this.order[k]][0]}→${this.answer(p, k)}`).join("\n");
          rows.push(reveal(q, `あなたと ${this.percent(p, q)}%（${same.length}/${Math.min(this.answers[p].length, this.answers[q]?.length ?? 0)}問一致）`,
            same.length ? list + (same.length > 6 ? `\nほか${same.length - 6}問` : "") : "一致した質問なし"));
        }
      }
      info.reveals = rows;
      info.hostNext = p === this.host && this.phase === "reveal" ? "結果を見る" : null;
      const b = this.best(p);
      if (this.phase === "reveal" && b) {
        const mates = this.players.map(q => q.id).filter(q => q !== p && this.percent(p, q) === b[1]).map(q => this.name(q)).join("・");
        info.spotlight = spotlight(`${mates} と相性${b[1]}%！`, b[1] >= 80 ? "運命かも…！" : b[1] >= 50 ? "なかなかいい感じ" : "正反対の2人。それもまた良し", { good: b[1] >= 50, big: `${b[1]}%` });
      }
    }
    return party(Compat.key, this, info);
  }
}
