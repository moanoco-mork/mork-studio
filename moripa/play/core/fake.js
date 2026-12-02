// 仮の人（主催者モードの下見・試し）の答え方（FakePlayers.swift を写した）
"use strict";
import { formatGuess } from "./common.js";

const pick = a => a[Math.floor(Math.random() * a.length)];
const rand = (a, b) => a + Math.random() * (b - a);
const SYNC = {
  "赤いものといえば？": ["りんご", "いちご", "トマト", "ポスト"], "夏といえば？": ["海", "スイカ", "花火", "かき氷"],
  "コンビニで買うものといえば？": ["おにぎり", "からあげ", "コーヒー", "アイス"], "朝ごはんといえば？": ["パン", "ごはん", "目玉焼き", "納豆"],
  "動物園の人気者といえば？": ["パンダ", "ゾウ", "キリン", "ライオン"], "遠足のおやつといえば？": ["チョコ", "ポテチ", "グミ", "バナナ"],
  "冬のスポーツといえば？": ["スキー", "スノボ", "スケート"], "おでんの具といえば？": ["大根", "たまご", "ちくわ", "こんにゃく"],
  "丸いものといえば？": ["ボール", "月", "時計", "ドーナツ"], "雨の日に使うものといえば？": ["かさ", "長ぐつ", "カッパ"],
  "学校にあるものといえば？": ["黒板", "机", "チャイム", "体育館"], "お寿司のネタといえば？": ["まぐろ", "サーモン", "いくら", "たまご"],
  "ラーメンの味といえば？": ["しょうゆ", "みそ", "とんこつ", "塩"], "空を飛ぶものといえば？": ["飛行機", "鳥", "風船", "ヘリコプター"],
  "台所にあるものといえば？": ["包丁", "冷蔵庫", "なべ", "フライパン"], "お祭りの屋台といえば？": ["たこ焼き", "わたあめ", "金魚すくい", "焼きそば"],
  "黄色い食べものといえば？": ["バナナ", "レモン", "たまご", "カレー"], "海の生きものといえば？": ["イルカ", "クジラ", "サメ", "タコ"],
  "旅行に持っていくものといえば？": ["着がえ", "スマホ", "歯ブラシ", "カメラ"], "春といえば？": ["桜", "入学式", "お花見", "ちょうちょ"],
};
const STORY = {
  "例：ゆうべ": ["ゆうべ", "3年前", "誕生日に", "テスト中に", "真夜中に", "お正月に", "給食の時間に"],
  "例：公園で": ["公園で", "トイレで", "宇宙で", "コンビニで", "校長室で", "海の底で", "屋根の上で"],
  "例：校長先生が": ["校長先生が", "おばあちゃんが", "宇宙人が", "ねこが", "部長が", "となりの人が", "サンタが"],
  "例：おどった": ["おどった", "泣いた", "歌った", "寝た", "ラーメンを食べた", "逆立ちした", "告白した"],
};
export const SAMPLE_SKETCHES = [
  "0,5;0.3,0.35 0.25,0.15 0.42,0.3 0.58,0.3 0.75,0.15 0.7,0.35 0.75,0.6 0.5,0.78 0.25,0.6 0.3,0.35|0,5;0.4,0.48 0.41,0.5|0,5;0.6,0.48 0.61,0.5|1,4;0.47,0.58 0.5,0.62 0.53,0.58|0,3;0.2,0.55 0.05,0.52|0,3;0.8,0.55 0.95,0.52",
  "2,5;0.2,0.5 0.5,0.2 0.8,0.5|2,5;0.25,0.5 0.25,0.85 0.75,0.85 0.75,0.5|1,4;0.45,0.85 0.45,0.65 0.55,0.65 0.55,0.85|0,4;0.32,0.58 0.4,0.58 0.4,0.66 0.32,0.66 0.32,0.58",
  "1,6;0.5,0.3 0.62,0.35 0.68,0.48 0.62,0.62 0.5,0.67 0.38,0.62 0.32,0.48 0.38,0.35 0.5,0.3|1,4;0.5,0.12 0.5,0.2|1,4;0.5,0.78 0.5,0.88|1,4;0.15,0.48 0.23,0.48|1,4;0.77,0.48 0.85,0.48",
  "2,5;0.2,0.5 0.4,0.32 0.62,0.35 0.75,0.5 0.62,0.65 0.4,0.68 0.2,0.5|2,5;0.75,0.5 0.9,0.35 0.9,0.65 0.75,0.5|0,5;0.33,0.46 0.34,0.47|0,3;0.45,0.42 0.48,0.5 0.45,0.58",
];
const PARTS = [
  ["0,5;0.5,0.15 0.72,0.25 0.8,0.5 0.72,0.75 0.5,0.85 0.28,0.75 0.2,0.5 0.28,0.25 0.5,0.15|0,5;0.4,0.45 0.41,0.47|0,5;0.6,0.45 0.61,0.47|1,4;0.42,0.65 0.5,0.7 0.58,0.65|0,4;0.45,0.85 0.45,1.0|0,4;0.55,0.85 0.55,1.0"],
  ["0,5;0.45,0.0 0.3,0.2 0.25,0.55 0.35,0.85 0.4,1.0|0,5;0.55,0.0 0.7,0.2 0.75,0.55 0.65,0.85 0.6,1.0|1,4;0.4,0.45 0.6,0.45|1,4;0.4,0.6 0.6,0.6"],
  ["0,5;0.4,0.0 0.35,0.6 0.25,0.95 0.4,0.95|0,5;0.6,0.0 0.65,0.6 0.75,0.95 0.6,0.95"],
];

/// 考える時間（ミリ秒）。fast なら試し用にすぐ
export function fakeDelay(game, input, fast) {
  if (fast) return 30;
  const t = input?.t;
  const s = game === "kokon" ? rand(1, 4.6) : game === "compat" ? rand(1, 3.5) : game === "match" ? rand(1.5, 5) : game === "contest" ? rand(12, 45)
    : t === "drawing" ? rand(8, 25) : t === "text" ? rand(4, 11) : t === "number" ? rand(4, 10) : game === "werewolf" ? rand(3, 12) : rand(2, 7);
  return s * 1000;
}

/// 仮の人がいま答えること（なければ null）
export function fakeAction(game, key, p, hostId) {
  if (game.isOver) return null;
  const info = game.view(p).party;
  if (!info) return game.botAction(p);
  if (key === "kokon") return game.turn === p ? (Math.random() < 0.88 ? { t: "submit", s: "ok" } : null) : null;
  const inp = info.input;
  switch (inp.t) {
    case "number": { const v = 10 ** rand(2, 4.7), step = v < 1000 ? 10 : v < 10000 ? 100 : 1000; return { t: "submit", s: String(Math.round(v / step) * step) }; }
    case "text":
      if (key === "sync") return { t: "submit", s: pick(SYNC[game.topic] || ["りんご", "ねこ", "海"]) };
      if (STORY[inp.hint]) return { t: "submit", s: pick(STORY[inp.hint]) };
      if (key === "relay") return { t: "submit", s: Math.random() < 0.5 ? game.topic : pick(["ねこ", "いぬ", "家", "車", "花"]) };
      return { t: "submit", s: pick(["りんご", "ねこ", "海", "カレー"]) };
    case "choices": {
      const o = inp.options;
      if (key === "match") { const i = game.choices(p).indexOf(hostId); if (i >= 0 && Math.random() < 0.5) return { t: "submit", s: String(i) }; return { t: "submit", s: String(Math.floor(Math.random() * Math.max(o.length - 1, 1))) }; }
      if (key === "king") return { t: "submit", s: String(Math.floor(Math.random() * Math.min(3, o.length))) };
      return { t: "submit", s: String(Math.floor(Math.random() * o.length)) };
    }
    case "vote": return inp.players.length ? { t: "submit", s: pick(inp.players) } : null;
    case "guess": { const g = {}; for (const id of inp.players) g[id] = Math.floor(Math.random() * inp.options.length); return { t: "submit", s: formatGuess(g) }; }
    case "drawing":
      if (key === "chimera") return { t: "submit", s: pick(PARTS[Math.min(game.step, 2)]) };
      return { t: "submit", s: pick(SAMPLE_SKETCHES) };
    default: return null;
  }
}
