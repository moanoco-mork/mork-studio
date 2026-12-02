// 遊びの一覧と作り方（Table.swift の TableGames）。Web 版は王様ゲーム・ひみつのマッチング（恋愛寄り）・古今東西を戻す（12/2 モリオ）
"use strict";
import { Sync, Story } from "./party_words.js";
import { Price } from "./party_price.js";
import { Relay, Chimera, Contest } from "./party_draw.js";
import { Match, Compat } from "./party_match.js";
import { King, Kokon } from "./party_classics.js";
import { Werewolf } from "./party_werewolf.js";
import { makeCardGame } from "./cards.js";

export const GAMES = [
  { key: "daifugo", name: "大富豪", note: "強い札を順に出す。地方ルールを選べる", category: "トランプ", min: 2, max: 8, bots: true, botLevels: true, emoji: "👑" },
  { key: "doubt", name: "ダウト", note: "数の順に裏向きで出す。うそを見抜いて「ダウト！」", category: "トランプ", min: 3, max: 8, bots: true, botLevels: true, emoji: "🤥" },
  { key: "pageone", name: "ページワン", note: "同じマークか同じ数を出す。残り1枚で「ページワン！」", category: "トランプ", min: 2, max: 8, bots: true, botLevels: true, emoji: "1️⃣" },
  { key: "sevenbridge", name: "セブンブリッジ", note: "取って、役を出して、1枚捨てる。7は1枚でも役", category: "トランプ", min: 2, max: 6, bots: true, botLevels: true, emoji: "7️⃣" },
  { key: "babanuki", name: "ババ抜き", note: "隣の人から1枚ずつ引く。最後にジョーカーを持っていた人の負け", category: "トランプ", min: 2, max: 8, bots: true, botLevels: false, emoji: "🃏" },
  { key: "werewolf", name: "人狼", note: "役職は自分だけに。夜はこっそり、昼は話し合い。進行はアプリ", category: "しゃべる", min: 4, max: 12, bots: false, emoji: "🐺" },
  { key: "price", name: "ひみつのお値段", note: "立場になりきって値段をつけ、だれがどの立場か当てる", category: "しゃべる", min: 3, max: 16, bots: false, emoji: "💴" },
  { key: "sync", name: "以心伝心", note: "お題に全員でこっそり答えて、せーので開く。そろうほど点", category: "しゃべる", min: 3, max: 16, bots: false, emoji: "🫶" },
  { key: "story", name: "いつどこで", note: "いつ・どこで・だれが・なにをしたを別々に書いて、へんな文に", category: "しゃべる", min: 3, max: 16, bots: false, emoji: "📜" },
  { key: "match", name: "ひみつのマッチング", note: "お題に1人をこっそり選ぶ。お互いに選んだ2人だけ発表", category: "しゃべる", min: 3, max: 16, bots: false, emoji: "💘" },
  { key: "compat", name: "相性チェック", note: "二択の質問に答えて、答えが近い2人から相性◯%を発表", category: "しゃべる", min: 2, max: 16, bots: false, emoji: "💞" },
  { key: "relay", name: "ずれていくお題", note: "前の人の絵だけを見て、0から描き直していく。最後の人が何の絵か当てる", category: "描く", min: 3, max: 10, bots: false, emoji: "🖍️" },
  { key: "contest", name: "お絵描き選手権", note: "同じお題を60秒で描いて、いちばんの絵に投票。5回の票の合計で優勝", category: "描く", min: 3, max: 16, bots: false, emoji: "🎨" },
  { key: "chimera", name: "つぎはぎの生き物", note: "頭・からだ・脚を別々に描いて、ふしぎな生き物に（どれも立ち上がった姿で）", category: "描く", min: 3, max: 16, bots: false, emoji: "🦄" },
  { key: "king", name: "王様ゲーム", note: "番号はこっそり。王様が命令を選ぶ", category: "定番", min: 3, max: 16, bots: false, emoji: "👑" },
  { key: "kokon", name: "古今東西", note: "お題に合う言葉を5秒以内に。つまったらアウト", category: "定番", min: 2, max: 16, bots: false, emoji: "👏" },
];
export const CATEGORIES = ["トランプ", "しゃべる", "描く", "定番"];
/// 「定番」の札にも出す遊び（ほかの分類と重なってよい）
export const CLASSICS = ["werewolf", "daifugo", "babanuki"];
export const info = key => GAMES.find(g => g.key === key);
export const gameName = key => info(key)?.name ?? "トランプ";
export function gamesIn(tab) {
  const own = GAMES.filter(g => g.category === tab);
  return tab === "定番" ? CLASSICS.map(info).concat(own) : own;
}
/// 順番を使わない遊び（始める前のルーレットを回さない）
export const ORDERLESS = new Set(["price", "sync", "story", "chimera", "werewolf", "king", "match", "compat", "contest"]);
export const people = key => `${info(key)?.min ?? 2}〜${info(key)?.max ?? 8}人` + (info(key)?.bots === false ? "・人だけ" : "");

const PARTY = { sync: Sync, story: Story, price: Price, relay: Relay, chimera: Chimera, contest: Contest, match: Match, compat: Compat, king: King, kokon: Kokon, werewolf: Werewolf };

/// 遊びを作る。o：{ players, host, starter, seed, daifugo, werewolf, contestTopics, matchRomance, previousRanking }
export function makeGame(key, o) {
  const humans = o.players.filter(p => !p.isBot);
  if (PARTY[key]) return new PARTY[key]({ players: humans, host: o.host, seed: o.seed, rules: o.werewolf, custom: o.contestTopics || [], romance: o.matchRomance !== false });
  return makeCardGame(key, o);
}

/// 今の人数で始められるか。だめなら理由（文字）、よければ null
export function cannotStart(key, players, werewolfRules) {
  const g = info(key), least = g?.min ?? 2, most = g?.max ?? 8;
  if (g && !g.bots) {
    const humans = players.filter(p => !p.isBot).length;
    if (humans < least) return `${g.name}は人だけで遊ぶよ。あと${least - humans}人で遊べる`;
  }
  if (players.length > most) return `${gameName(key)}は${most}人までです`;
  if (players.length < least) return `${gameName(key)}は${least}人から遊べます（コンピューターも足せます）`;
  if (key === "werewolf") { const r = Werewolf.roles(players.filter(p => !p.isBot).length, werewolfRules); if (r.error) return r.error; }
  return null;
}
