// もりパ Web の「盛り上げ」演出（12/2）。ios/Sources/Hype.swift と PartyBoard.swift の SwiftUI を、同じ間・動き・色・字・音で写したもの。
// 素の DOM だけ（枠組みなし）。演出は document.body に重ねて出し、終われば自分で消える。どの関数も、欄が欠けていても投げない。
// index.html で fx.css を読み込むこと：<link rel="stylesheet" href="fx.css">
//
// ■ どこから何を呼ぶか
//  fxOnView(prev, v, ctx)        … renderTable のあと毎回（遊びの画面を描くたび）。前と今の TableView を見て、出す演出を決める。
//                                   ctx = { me, isHost, players, gameName(key), act(action), tokenOf(info), root?, rerender? }
//                                   - トランプ：大事件の文字（革命・8切り・ダウト成功・上がり…）／「あなたの番！」の帯／結果発表（ドラムロール→順位ドン）
//                                   - 話す・描く遊び：答え合わせのドン（ドラムロール→カード）／マッチング・相性はハートの発表／進行役の語り／
//                                     秘密の長押しめくり（ひみつのお値段・王様）／お絵描き選手権の絵を1枚ずつ／結果発表
//                                   - 人狼：始まりの役職めくり／夜の空と「夜が来た…」＋遠吠え／朝のニワトリ／語り／終わりの正体めくり→結果
//                                   同じ段階で二度は出さない（自分で覚えている）。表を出る（待合室・トップへ）ときは fxReset() を。
//  fxReset()                     … 演出と覚えをすべて消す（待合室へ戻ったとき・部屋を出たとき）。
//  fxSpotSeen(v) → bool          … いまの段階のドンを見終えたか（PartyBoard の showGain。帯の「+点」を出してよいか）。
//  fxRevealCount(v) → number     … 発表（reveals）を上から何件見せるか。ドンのある段階は、ドンのあと1.6秒ごとに1件ずつ増える（Infinity＝全部）。
//                                   増えるたびに ctx.rerender()（なければ document に "moripa-render" イベント）で描き直しを頼む。
//  fxRevealAll(v)                … 「全部めくる」ボタン用。
//  bigCountdownHTML(end, total, label = "話し合いの残り", size = 150) → HTML 文字列
//                                … 大きな残り時間の輪（end は ms の時刻、total は秒）。置くだけで1秒ごとに動き、残り10秒はカチカチ、0で鐘。
//                                   PartyBoard と同じ使い分け：人狼 (end, 180)／contest (end, 60, "描く時間", 96)／relay (end, 60, "描く時間", 110)／
//                                   kokon (end, 5, "考える時間", 110)。描く画面の右上は (end, 60, "描く時間", 64)。
//  partyBandHTML(v, ctx) → HTML  … みんなの帯（点の多い順・増えた点・答えた/考え中）＋ まだ答えていない自分への「👉 あなたの番！ 答えてね」。
//  waitingHTML(v, ctx) → HTML    … 答えたあとの「✅ 答えた！」とまだの人（PartyBoard の waiting）。答える欄のすぐ下に。
//  secretCardHTML(v) / bindSecretCard(rootEl, v)
//                                … 押している間だけ見える秘密（人狼は裏向きの役職カード→押すと大きな表、ほかは「？？？」の枠）。
//  reachBadgeHTML(v, pid) → HTML … トランプの顔ぶれで、残り1〜2枚の人に「あと1枚！」（赤くゆれる）／「あと2枚」。当てはまらなければ ""。
//  roleCardFaceHTML(role)        … 人狼の役職カードの表（イロハの絵＋下の欄に名前）。
//  showSecretReveal(text, title, onClose) / showRoleReveal(role, secret, onClose) / showSplash(sp) / showSpotlight(spot, onClose)
//  showLoveReveal(spot, compat, onClose) / showNarration({emoji,title,sub}, ms) / showNightFall() / showGallery(pictures, onDone)
//  showWerewolfFinale(v, ctx, onDone) / showResult(v, ctx) / yourTurnBand() / shakeScreen()
//                                … 個別の演出（fxOnView が中で使う。試しの画面 fx_demo.html からも呼ぶ）。
//  Jingle.{play(good), drumroll, boom, turn, howl, rooster, heartbeat, tick, timeUp, penalty, pump, pop, whimper}
//                                … 音（WebAudio。Swift と同じ式で波を作る）。setSound(false) で鳴らさない（localStorage "moripa.sound"）。
"use strict";
import { Sketch, tokenOf as coreTokenOf } from "./core/common.js";

// ---------- 色・小道具 ----------
const COLORS = ["#FF7FAA", "#A88BFF", "#5FD3B0", "#FFA94D", "#5DB8FF", "#F2C94C", "#FF5E6C", "#34C3C9", "#B07CFF", "#7ED957", "#FF8FD8", "#4A90E2", "#E8A33D", "#9C6B4E", "#00A88F", "#8E9AAF"];   // Theme.playerColors
const INK = ["#2B2540", "#FF4D6D", "#3D8BFF", "#FFFFFF", "#8B5A2B", "#FFC83D", "#34C26B", "#FF8A2B", "#FF9EC8", "#9B6BFF", "#9AA0A6"];
const C = { purple: "#8B5CF6", red: "#FF4D6D", pink: "#FF5E94", orange: "#FF9F40", blue: "#4F7CFF", green: "#22C38E" };
const ROLE_CARD = { "人狼": 1, "村人": 2, "占い師": 3, "霊媒師": 4, "騎士": 5, "狂人": 6, "共有者": 7, "妖狐": 8 };   // WerewolfCards.number
const REACH_GAMES = ["daifugo", "doubt", "pageone", "babanuki", "sevenbridge"];
const ASSETS = (() => { try { return new URL("./assets/", import.meta.url).href; } catch { return "assets/"; } })();

const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const nl = s => esc(s).replace(/\n/g, "<br>");
const hasDOM = typeof document !== "undefined";
const reduced = () => { try { return matchMedia("(prefers-reduced-motion: reduce)").matches; } catch { return false; } };
const after = (ms, f) => setTimeout(() => { try { f(); } catch (e) { console.warn("fx", e); } }, ms);
const nap = ms => new Promise(r => setTimeout(r, ms));
const vib = p => { try { navigator.vibrate?.(p); } catch {} };
const nextFrame = f => requestAnimationFrame(() => requestAnimationFrame(() => { try { f(); } catch {} }));
const safe = (f, fallback) => (...a) => { try { return f(...a); } catch (e) { console.warn("fx", e); return fallback; } };

/// 顔（Avatar）：丸に名前の頭文字。CPU は「CPU」
function avatar(p, size = 34) {
  const bg = COLORS[((p?.color ?? 0) % COLORS.length + COLORS.length) % COLORS.length];
  const t = p?.isBot ? "CPU" : esc(String(p?.name || "?").slice(0, 1).toUpperCase());
  return `<span class="fx-face" style="width:${size}px;height:${size}px;font-size:${size * (p?.isBot ? .28 : .45)}px;background:${bg}">${t}</span>`;
}

/// 全画面の重ねを作る（cls：fx-ov に足すクラス）。.close(ms) でふわっと消える
function layer(name, cls, html) {
  if (!hasDOM) return null;
  drop(name, 0);
  const el = document.createElement("div");
  el.className = "fx-ov " + cls;
  el.innerHTML = html;
  el.dataset.fx = name;
  el.close = (ms = 300) => { if (el.dataset.closing) return; el.dataset.closing = "1"; el.classList.add("out"); el.classList.remove("in"); setTimeout(() => el.remove(), reduced() ? 60 : ms); if (live[name] === el) delete live[name]; };
  document.body.appendChild(el);
  live[name] = el;
  nextFrame(() => el.classList.add("in"));
  return el;
}
const live = {};
function drop(name, ms = 300) { const e = live[name]; if (e) { delete live[name]; e.close ? e.close(ms) : e.remove(); } }
const isLive = name => !!(live[name] && live[name].isConnected);

/// 散らばる絵文字（中心から x,y へ）
const burst = (cls, items) => `<div class="fx-burst ${cls}">${items.map(([e, x, y, size, rot, op]) =>
  `<span style="--x:${x}px;--y:${y}px;${rot !== undefined ? `--r:${rot}deg;` : ""}${op !== undefined ? `--o:${op};` : ""}${size ? `font-size:${size}px` : ""}">${e}</span>`).join("")}</div>`;
const confetti = (n, set, w, h, dy) => Array.from({ length: n }, (_, i) => [set[i % set.length], (i * 53) % w - w / 2, (i * 97) % h - dy]);

/// 1行の大きな字が入りきらないときに縮める（minimumScaleFactor）
function fitWidth(el, min = 0.5) {
  if (!el) return;
  const max = el.parentElement ? Math.min(el.parentElement.clientWidth || innerWidth, innerWidth - 40) : innerWidth - 40;
  const w = el.scrollWidth;
  if (w > max && w > 0) el.style.fontSize = (parseFloat(getComputedStyle(el).fontSize) * Math.max(min, max / w)) + "px";
}

// ---------- 音（Jingle）。Swift と同じ式で波を作り、2つの口（player / drum）で鳴らす ----------
let AC = null;
const chans = {};
const bufs = {};
export function soundOn() {
  try { const s = localStorage.getItem("moripa.sound"); return !(s === "0" || s === "false" || s === "off"); } catch { return true; }
}
export function setSound(on) {
  try { localStorage.setItem("moripa.sound", on ? "1" : "0"); } catch {}
  if (!on) { try { speechSynthesis.cancel(); } catch {} try { AC?.suspend(); } catch {} } else { try { AC?.resume(); } catch {} }
  if (hasDOM) document.querySelectorAll("[data-snd]").forEach(b => { b.innerHTML = spkSVG(on); b.classList.toggle("off", !on); b.setAttribute("aria-label", on ? "音を消す" : "音を出す"); });
  if (hasDOM) dispatchEvent(new CustomEvent("moripa-sound", { detail: on }));
}
/// 音のオンオフのボタン（どの画面にも同じものを置く）
/// スピーカーの絵（線で描く。絵文字は端末で見た目がばらばらなので使わない）。消しているときは波の代わりに ×
const spkSVG = on => `<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 9.5h3.5L12 5.5v13l-4.5-4H4z" fill="currentColor"/>${on ? `<path d="M15.5 9a4 4 0 0 1 0 6"/><path d="M18.3 6.3a8 8 0 0 1 0 11.4"/>` : `<path d="M16 9.5l5 5M21 9.5l-5 5"/>`}</svg>`;
export const soundBtnHTML = () => `<button class="sndbtn ${soundOn() ? "" : "off"}" data-snd aria-label="${soundOn() ? "音を消す" : "音を出す"}">${spkSVG(soundOn())}</button>`;
if (hasDOM) addEventListener("click", e => { const b = e.target.closest?.("[data-snd]"); if (b) { e.preventDefault(); setSound(!soundOn()); } }, true);
function ac() {
  try {
    if (!AC) { const K = window.AudioContext || window.webkitAudioContext; if (!K) return null; AC = new K(); }
    if (AC.state === "suspended") AC.resume().catch(() => {});
    return AC;
  } catch { return null; }
}
if (hasDOM) {   // 最初に触ったときに音を起こす（ブラウザは触るまで鳴らさない）
  const wake = () => { ac(); };
  for (const ev of ["pointerdown", "keydown", "touchstart"]) addEventListener(ev, wake, { capture: true, passive: true });
}
const noise = () => Math.random() * 2 - 1;
/// 長さと「時刻 → 波」から音を作る（Jingle.tone）
function tone(len, wave) {
  const a = ac(); if (!a) return null;
  const rate = a.sampleRate, n = Math.max(1, Math.floor(len * rate));
  const b = a.createBuffer(1, n, rate), d = b.getChannelData(0);
  for (let i = 0; i < n; i++) { const v = wave(i / rate, rate); d[i] = v > 1 ? 1 : v < -1 ? -1 : v; }
  return b;
}
function cached(key, make) { if (!bufs[key]) { try { bufs[key] = make(); } catch { bufs[key] = null; } } return bufs[key]; }
function out(chan, buf) {
  const a = ac(); if (!a || !buf) return;
  try {
    const old = chans[chan]; if (old) { try { old.stop(); } catch {} }
    const s = a.createBufferSource(); s.buffer = buf; s.connect(a.destination); s.start();
    chans[chan] = s;
  } catch {}
}
/// 音（高さ・長さ・後ろの間）を、ラッパっぽい音色で並べる
function renderNotes(notes, buzz) {
  const a = ac(); if (!a) return null;
  const rate = a.sampleRate, total = notes.reduce((s, n) => s + n[1] + n[2], 0);
  const b = a.createBuffer(1, Math.floor(total * rate), rate), d = b.getChannelData(0);
  let i = 0;
  for (const [hz, len, gap] of notes) {
    const m = Math.floor(len * rate);
    for (let k = 0; k < m && i < d.length; k++, i++) {
      const t = k / rate;
      const env = Math.min(1, t / 0.01) * (len > 0.3 ? Math.exp(-t * 2.2) : Math.max(0, 1 - t / len));
      const vibr = len > 0.3 ? 1 + 0.006 * Math.sin(2 * Math.PI * 6 * t) : 1;
      const ph = 2 * Math.PI * hz * vibr * t;
      let v = Math.sin(ph) + 0.5 * Math.sin(2 * ph) + 0.3 * Math.sin(3 * ph) + 0.15 * Math.sin(4 * ph);
      if (buzz) v = (Math.sin(ph) > 0 ? 1 : -1) * 0.6 + 0.4 * Math.sin(ph);
      d[i] = v * env * 0.28;
    }
    i += Math.floor(gap * rate);
  }
  return b;
}
const B = {
  good: () => cached("good", () => renderNotes([[784, 0.09, 0.04], [784, 0.08, 0.05], [1047, 0.10, 0], [1319, 0.55, 0]], false)),   // テッ・テ・レー
  bad: () => cached("bad", () => renderNotes([[196, 0.18, 0.08], [147, 0.45, 0]], true)),                                           // ブッ・ブー
  roll: () => cached("roll", () => tone(2.1, t => {   // ドゥルルル（1.6秒）→ ドン！
    const roll = 1.6, hit = 0.035, local = t % hit, n = noise();
    if (t < roll) { const swell = 0.25 + 0.75 * (t / roll), skin = Math.sin(2 * Math.PI * 180 * t) * 0.3; return (n * 0.8 + skin) * Math.exp(-local * 70) * swell * 0.3; }
    const u = t - roll, boom = Math.sin(2 * Math.PI * (70 - 25 * Math.min(u, 0.3)) * u) * Math.exp(-u * 7), crash = n * Math.exp(-u * 5) * 0.5;
    return (boom * 0.9 + crash) * 0.45;
  })),
  boom: () => cached("boom", () => tone(1.1, t => {   // 大事件の「ドーン！」
    const drum = Math.sin(2 * Math.PI * (90 - 50 * Math.min(t, 0.25)) * t) * Math.exp(-t * 5);
    const crash = noise() * Math.exp(-t * 4) * 0.3;
    const rise = Math.min(1, Math.max(0, t - 0.04) / 0.02) * Math.exp(-Math.max(0, t - 0.04) * 3);
    let chord = 0; for (const hz of [523.3, 659.3, 784.0, 1046.5]) chord += Math.sin(2 * Math.PI * hz * t * (1 + 0.02 * t));
    return drum * 0.7 + crash + chord * 0.08 * rise;
  })),
  turn: () => cached("turn", () => tone(0.35, t => {   // ポロン
    const a = Math.sin(2 * Math.PI * 880 * t) * Math.exp(-t * 14) * (t < 0.12 ? 1 : 0);
    const u = t - 0.1, b = u > 0 ? Math.sin(2 * Math.PI * 1318.5 * u) * Math.exp(-u * 9) : 0;
    return (a + b) * 0.45;
  })),
  howl: () => cached("howl", () => { let ph = 0; const len = 2.0; return tone(len, (t, rate) => {   // 遠吠え
    const u = t / len, hz = u < 0.25 ? 260 + 300 * (u / 0.25) : 560 - 160 * ((u - 0.25) / 0.75);
    ph += 2 * Math.PI * hz * (1 + 0.012 * Math.sin(2 * Math.PI * 5.5 * t)) / rate;
    const v = Math.sin(ph) + 0.35 * Math.sin(2 * ph) + 0.12 * Math.sin(3 * ph);
    return v * Math.min(1, t / 0.25) * Math.max(0, 1 - Math.max(0, u - 0.7) / 0.3) * 0.32;
  }); }),
  rooster: () => cached("rooster", () => { let ph = 0; const parts = [[0, 0.12, 700, 900], [0.16, 0.12, 800, 1000], [0.32, 0.14, 900, 1200], [0.5, 0.55, 1200, 800]];
    return tone(1.1, (t, rate) => {   // コ・ケ・コッ・コー
      const p = parts.find(q => t >= q[0] && t < q[0] + q[1]); if (!p) return 0;
      const u = (t - p[0]) / p[1], hz = p[2] + (p[3] - p[2]) * u;
      ph += 2 * Math.PI * hz / rate;
      return (Math.sin(ph) + 0.5 * Math.sin(2 * ph) + 0.3 * Math.sin(3 * ph)) * Math.sin(Math.PI * u) * 0.25;
    }); }),
  heartbeat: () => cached("heart", () => tone(0.3, t => {   // ドクン
    const a = Math.sin(2 * Math.PI * 62 * t) * Math.exp(-t * 28);
    const b = t > 0.13 ? Math.sin(2 * Math.PI * 54 * (t - 0.13)) * Math.exp(-(t - 0.13) * 30) * 0.7 : 0;
    return (a + b) * 0.9;
  })),
  tick: () => cached("tick", () => tone(0.06, t => Math.sin(2 * Math.PI * 1800 * t) * Math.exp(-t * 80) * 0.5)),
  timeUp: () => cached("timeUp", () => tone(1.9, t => {   // カンカンカーン
    let v = 0;
    for (const [st, len] of [[0, 0.35], [0.3, 0.35], [0.6, 1.2]]) if (t >= st) {
      const u = t - st, decay = Math.exp(-u * (len > 1 ? 2.2 : 7));
      v += (Math.sin(2 * Math.PI * 1046 * u) + 0.6 * Math.sin(2 * Math.PI * 2093 * u) + 0.4 * Math.sin(2 * Math.PI * 2637 * u)) * decay;
    }
    return v * 0.28;
  })),
  penalty: () => cached("penalty", () => tone(2.4, t => {   // ジャ・ジャーン
    const n = noise(), second = t >= 0.3, u = second ? t - 0.3 : t;
    const env = Math.min(1, u / 0.008) * (second ? Math.exp(-u * 1.6) * Math.min(1, (2.1 - u) / 0.2) : Math.max(0, 1 - u / 0.22));
    let brass = 0;
    for (const hz of [98.0, 196.0, 233.1, 277.2, 392.0]) for (let h = 1; h <= 6; h++) brass += Math.sin(2 * Math.PI * hz * h * (u + 0.0004 * Math.sin(2 * Math.PI * 5.5 * u))) / h;
    const boom = Math.sin(2 * Math.PI * (75 - 30 * Math.min(u, 0.3)) * u) * Math.exp(-u * 6);
    const crash = n * Math.exp(-u * (second ? 3.5 : 14)) * 0.35;
    return brass * 0.11 * env + boom * 0.5 + crash * 0.4;
  })),
  pump: () => { let low = 0; const len = 0.18; return tone(len, t => { low += (noise() - low) * (0.15 + 0.6 * t / len); return low * Math.min(1, t / 0.02) * (1 - t / len) * 0.6; }); },
  pop: () => tone(0.6, t => {
    const crack = noise() * (t < 0.012 ? 1 : Math.exp(-(t - 0.012) * 18));
    const thump = Math.sin(2 * Math.PI * (140 - 90 * Math.min(t, 0.3) / 0.3) * t) * Math.exp(-t * 14);
    return crack * 1.3 + thump * 0.8;
  }),
  whimper: () => { let ph = 0; return tone(0.9, (t, rate) => {
    const hz = 420 + 180 * Math.sin(Math.PI * Math.min(t / 0.9, 1)) + 22 * Math.sin(2 * Math.PI * 9 * t);
    ph += 2 * Math.PI * hz / rate;
    return (Math.sin(ph) + 0.45 * Math.sin(2 * ph) + 0.25 * Math.sin(3 * ph)) * Math.min(1, t / 0.08) * Math.max(0, 1 - t / 0.9) * 0.28;
  }); },
};
const sfx = (chan, make) => () => { if (!soundOn()) return; try { out(chan, make()); } catch {} };
export const Jingle = {
  /// テッテレー（good）／ブッブー
  play: good => { if (!soundOn()) return; try { out("player", good ? B.good() : B.bad()); } catch {} },
  drumroll: sfx("drum", B.roll), boom: sfx("drum", B.boom), turn: sfx("drum", B.turn), howl: sfx("drum", B.howl),
  rooster: sfx("drum", B.rooster), heartbeat: sfx("drum", B.heartbeat), tick: sfx("drum", B.tick), timeUp: sfx("drum", B.timeUp),
  penalty: sfx("drum", B.penalty), pump: sfx("drum", B.pump), pop: sfx("drum", B.pop), whimper: sfx("drum", B.whimper),
};

// ---------- 覚え ----------
const S = {
  last: null, ctx: {},
  seen: new Set(),        // ドンを見終えた段階（token）
  spotToken: null,        // いま出しているドンの段階
  reveal: { token: null, n: 0 }, revealTimer: null,
  splashSerial: 0, latest: null,
  ww: 0,                  // 人狼の演出の番号（古い予約を無効にする）
  party: 0,
  dealt: "", secretOpen: false, galleryOpen: false,
  finaleKey: null, finaleDone: null, resultKey: null,
};
const ctxOf = () => S.ctx || {};
const meId = () => ctxOf().me;
const tok = info => { try { return (ctxOf().tokenOf || coreTokenOf)(info); } catch { return `${info?.phase}|${info?.round}|${info?.headline}|${info?.timerEnd ?? 0}`; } };
const playersOf = v => (v && v.players) || ctxOf().players || [];
const playerOf = (v, id) => playersOf(v).find(p => p.id === id);
const nameOf = (v, id) => id === meId() ? "あなた" : (playerOf(v, id)?.name ?? "");
function rerender() {
  const c = ctxOf();
  try { if (typeof c.rerender === "function") return c.rerender(); } catch {}
  try { document.dispatchEvent(new Event("moripa-render")); } catch {}
}

/// 演出と覚えをすべて消す
export function fxReset() {
  for (const k of Object.keys(live)) drop(k, 0);
  clearInterval(S.revealTimer);
  Object.assign(S, { last: null, seen: new Set(), spotToken: null, reveal: { token: null, n: 0 }, revealTimer: null, latest: null,
    dealt: "", secretOpen: false, galleryOpen: false, finaleKey: null, finaleDone: null, resultKey: null });
  S.splashSerial++; S.ww++; S.party++;
}

// ---------- 入口 ----------
export const fxOnView = safe(function (prev, v, ctx) {
  if (ctx) S.ctx = ctx;
  if (!v) { fxReset(); return; }
  const before = S.last ?? prev ?? null;
  const old = before && before.game === v.game && !!before.party === !!v.party ? before : null;
  S.last = v; S.latest = v;
  if (old === v) return;                           // 同じ画面を描き直しただけ
  nightSky(v);
  if (v.party) partyFX(old, v);
  else cardFX(old, v);
  resultFX(old, v);
});

// ---------- トランプ（HypeLayer） ----------
function cardFX(old, v) {
  if (!old) return;
  if (v.over) { S.splashSerial++; drop("splash", 0); drop("turn", 0); return; }   // 終わったら結果発表だけにする
  const sp = findSplash(old, v);
  if (sp) fire(sp, v);
  else if (v.turn === meId() && old.turn !== meId() && v.game !== "free") yourTurnBand();
}

/// 前の画面と今の画面をくらべて、いちばん大きいできごとを1つ選ぶ（HypeSplash.find）
export function findSplash(old, nw) {
  if (!nw || nw.over) return null;
  const mk = (title, o = {}) => ({ title, sub: "", emoji: "", color: C.blue, tone: "big", shake: false, light: false, ...o });
  const log = String(nw.log ?? ""), changed = log !== String(old?.log ?? "");
  const afterArrow = () => { const i = log.indexOf("→ "); if (i < 0) return ""; let r = log.slice(i + 2); const c = r.indexOf("　"); return c >= 0 ? r.slice(0, c) : r; };
  if (changed) {
    if (log.includes("革命返し！")) return mk("革命返し！", { emoji: "🔄", color: C.purple, shake: true });
    if (log.includes("革命！")) return mk("革命！", { sub: "強さが逆になる！", emoji: "🌀", color: C.purple, shake: true });
    if (log.includes("ダウト！ → うそ！")) return mk("ダウト成功！", { sub: afterArrow(), emoji: "🕵️", color: C.red, shake: true });
    if (log.includes("ダウト！ → 本当だった")) return mk("ハズレ…", { sub: afterArrow(), emoji: "😇", color: C.blue, tone: "bad" });
    if (log.includes("都落ち")) return mk("都落ち…", { sub: "大富豪が1位を逃して最下位へ", emoji: "🏯", color: C.blue, tone: "bad", shake: true });
    if (log.includes("8切り！")) return mk("8切り！", { emoji: "✂️", color: C.orange });
    if (log.includes("スペ3返し！")) return mk("スペ3返し！", { emoji: "⚔️", color: C.orange, shake: true });
    if (log.includes("指摘！")) return mk("言い忘れ！", { sub: "2枚 引く", emoji: "🫢", color: C.red, tone: "bad" });
    if (log.includes("「ページワン！」")) return mk("ページワン！", { sub: "あと1枚！", emoji: "☝️", color: C.pink });
  }
  const oldRank = old?.ranking || [], up = (nw.ranking || []).find(id => !oldRank.includes(id));
  if (up !== undefined) {
    const place = (nw.ranking || []).length, mine = up === meId();
    return mk(mine ? "上がり！" : `${nameOf(nw, up)} 上がり！`, { sub: `${place}位`, emoji: place === 1 ? "👑" : "🎉", color: C.green, tone: mine ? "good" : "big" });
  }
  if (!changed) return null;
  if (log.includes("11バック")) return mk("11バック！", { sub: "強さが逆になる！", emoji: "🔁", color: C.purple, light: true });
  if (log.includes("しばり") && !(old?.notes || []).some(n => String(n).startsWith("しばり"))) return mk("しばり！", { sub: "同じマークしか出せない", emoji: "🔒", color: C.blue, light: true });
  const m = log.match(/次の人は (\d+)/);
  if (m && +m[1] >= 4) return mk(`+${m[1]}`, { sub: `次の人は ${m[1]}枚 引く`, emoji: "💥", color: C.red, shake: true });
  if (log.includes("1人飛ばし")) return mk("飛ばし！", { emoji: "⏭️", color: C.orange, light: true });
  if (log.includes("最後の札！")) return mk("最後の札！", { sub: "ダウトするなら今！", emoji: "⚠️", color: C.red });
  if (log.includes("が役 ")) return mk("役が出た！", { emoji: "🃏", color: C.blue, light: true });
  return null;
}

function fire(sp, v) {
  const mine = ++S.splashSerial;
  showSplash(sp);
  const myTurnNow = v.turn === meId();
  after(sp.light ? 1000 : 1600, () => {
    if (S.splashSerial !== mine) return;
    drop("splash", 250);
    const now = S.latest || v;
    if (myTurnNow && now.turn === meId() && !now.over) yourTurnBand();   // 事件のあとに自分の番なら、続けて知らせる
  });
}

/// 画面いっぱいの大事件の文字。sp = { title, sub, emoji, color, tone: "big"|"good"|"bad", shake, light }
export const showSplash = safe(function (sp) {
  sp = { title: "", sub: "", emoji: "🎉", color: C.pink, tone: "big", shake: false, light: false, ...sp };
  const items = sp.light ? [] : Array.from({ length: 14 }, (_, i) => { const a = i / 14 * 2 * Math.PI; return [esc(sp.emoji), Math.cos(a) * 170, Math.sin(a) * 260, 0, 0, .95]; });
  const size = [...String(sp.title)].length > 7 ? 46 : 64;
  const el = layer("splash", `fx-splash fx-z-splash nohit ${sp.light ? "light" : ""}`,
    `${burst("splash", items)}<div class="fx-sp-box"><div class="fx-sp-emoji">${esc(sp.emoji)}</div>
     <div class="fx-sp-title" style="font-size:${size}px;background:${sp.color};box-shadow:0 0 18px ${sp.color}99">${esc(sp.title)}</div>
     ${sp.sub ? `<div class="fx-sp-sub">${esc(sp.sub)}</div>` : ""}</div>`);
  if (!el) return;
  fitWidth(el.querySelector(".fx-sp-title"), 0.5);
  if (sp.shake) shakeScreen();
  if (sp.tone === "big" && sp.light) { Jingle.turn(); vib(15); }
  else if (sp.tone === "big") { Jingle.boom(); vib([30, 40, 30]); }
  else if (sp.tone === "good") { Jingle.play(true); vib([15, 60, 15]); }
  else { Jingle.play(false); vib([40, 50, 40, 50, 40]); }
});

/// 画面ゆらし（HypeShake）：左右に4往復、だんだん小さく
export const shakeScreen = safe(function (target) {
  if (reduced()) return;
  const el = target || ctxOf().root || document.getElementById("app") || document.body;
  if (!el.animate) return;
  const frames = Array.from({ length: 25 }, (_, i) => { const a = i / 24; return { transform: `translateX(${(Math.sin(a * Math.PI * 8) * 12 * (1 - a * 0.5)).toFixed(2)}px)` }; });
  el.animate(frames, { duration: 450, easing: "ease-out" });
});

/// 「あなたの番！」の帯（1.3秒）
export const yourTurnBand = safe(function () {
  if (!hasDOM) return;
  Jingle.turn(); vib(30);
  drop("turn", 0);
  const el = document.createElement("div");
  el.className = "fx-turn fx-z-band"; el.textContent = "あなたの番！";
  el.close = () => { el.classList.add("out"); setTimeout(() => el.remove(), 220); };
  document.body.appendChild(el); live.turn = el;
  nextFrame(() => el.classList.add("in"));
  after(1300, () => { if (live.turn === el) { delete live.turn; el.close(); } });
});

/// 顔ぶれの「あと1枚！」（残り1〜2枚の人。上がった人・終わった後は出さない）
export const reachBadgeHTML = safe(function (v, pid) {
  const n = v?.handCounts?.[pid];
  if (!v || !REACH_GAMES.includes(v.game) || v.over || (v.ranking || []).includes(pid) || !(n >= 1 && n <= 2)) return "";
  return `<span class="fx-reach ${n === 1 ? "one" : ""}">${n === 1 ? "あと1枚！" : `あと${n}枚`}</span>`;
}, "");

// ---------- 結果発表（ResultOverlay）：ドラムロール → 自分の順位ドン＋みんなの順位 ----------
function resultFX(old, v) {
  if (!v.over) { S.resultKey = null; S.finaleKey = null; S.finaleDone = null; return; }
  const key = `${v.game}|${(v.ranking || []).join(",")}`;
  if (v.game === "werewolf" && v.party && S.finaleDone !== key) return;   // 人狼は正体めくりのあと
  if (S.resultKey === key) return;
  S.resultKey = key;
  showResult(v);
}
function daifugoTitle(i, n) {
  if (i === 0) return "大富豪";
  if (i === n - 1) return "大貧民";
  if (n >= 4 && i === 1) return "富豪";
  if (n >= 4 && i === n - 2) return "貧民";
  return "平民";
}
const scoreLabel = (game, n) => game === "compat" ? `${n}%` : game === "match" ? `${n}回` : `${n}点`;

export const showResult = safe(function (v, ctx) {
  if (ctx) S.ctx = ctx;
  if (!v) return;
  const ranking = v.ranking || [], party = v.party, winLose = party?.winLose === true, daifugo = v.game === "daifugo";
  const label = i => daifugo ? daifugoTitle(i, ranking.length)
    : winLose ? (party?.scores?.[ranking[i]] === 1 ? "勝ち" : "負け")
    : party ? `${i + 1}位` : (i === ranking.length - 1 ? "負け" : `${i + 1}位`);
  const me = meId(), i = ranking.indexOf(me), myPlace = i >= 0 ? i : null;
  const good = myPlace === null ? false : winLose ? party?.scores?.[me] === 1 : v.game === "babanuki" ? myPlace < ranking.length - 1 : (myPlace === 0 || myPlace < ranking.length / 2);
  const rows = ranking.map((id, k) => {
    const p = playerOf(v, id); if (!p) return "";
    const sc = !winLose && party?.scores ? party.scores[id] : undefined;
    return `<div class="fx-res-row"><span class="l ${daifugo ? "w" : ""} ${k === ranking.length - 1 && !party ? "last" : ""}">${esc(label(k))}</span>${avatar(p, 32)}
      <span class="n">${esc(id === me ? "あなた" : p.name)}</span>${sc !== undefined ? `<span class="s">${esc(scoreLabel(v.game, sc))}</span>` : ""}
      ${v.game === "babanuki" && k === ranking.length - 1 ? `<span class="j">★JOKER</span>` : ""}</div>`;
  }).join("");
  const head = myPlace !== null
    ? `<div class="fx-res-me"><div class="e">${myPlace === 0 && !winLose ? "🏆" : good ? "🎉" : "😵"}</div><b class="${good ? "" : "bad"}">${esc(label(myPlace))}${good ? "！" : "…"}</b></div>`
    : `<div class="fx-res-me"><b class="bad" style="font-size:30px">結果</b></div>`;
  const el = layer("result", "fx-dim50 fx-result fx-z-result tap", drumHTML());
  if (!el) return;
  Jingle.drumroll();
  let ready = false;
  el.onclick = () => { if (ready) el.close(); };
  after(1600, () => {
    if (!el.isConnected) return;
    el.innerHTML = `${good ? burst("confetti", confetti(22, ["🎉", "✨", "🎊", "🏆"], 340, 640, 340)) : ""}
      <div class="fx-res-card">${head}${rows}<div class="fx-hint" style="text-align:center">タップでとじる</div></div>`;
    nextFrame(() => { el.classList.add("fx-pop"); el.querySelector(".fx-burst")?.classList.add("in"); });
    vib(good ? [15, 60, 15] : [40, 50, 40]);
    ready = true;
    after(350, () => { if (el.isConnected) Jingle.play(good); });
  });
});
const drumHTML = () => `<div class="fx-drum"><div class="fx-drum-ico">🥁</div><b>結果は……</b></div>`;

// ---------- 話す・描く遊び ----------
function partyFX(old, v) {
  const info = v.party || {}, token = tok(info);
  // ドン（答え合わせ）
  if (S.spotToken && S.spotToken !== token) { drop("spot", 200); S.spotToken = null; }
  if (info.spotlight && !S.seen.has(token) && S.spotToken !== token) {
    S.spotToken = token;
    const close = () => closeSpot(token);
    if (v.game === "match" || v.game === "compat") showLoveReveal(info.spotlight, v.game === "compat", close);
    else showSpotlight(info.spotlight, close);
  }
  if (v.game === "werewolf") werewolfFX(old, v);
  else otherFX(old, v);
}

/// ドンを閉じたら、1人ずつめくる（1.6秒ごと）
function closeSpot(token) {
  if (S.seen.has(token)) return;
  S.seen.add(token);
  if (S.spotToken === token) S.spotToken = null;
  drop("spot", 300);
  clearInterval(S.revealTimer);
  S.reveal = { token, n: 0 };
  const step = () => {
    const v = S.last, info = v?.party;
    if (!info || tok(info) !== token || S.reveal.token !== token || S.reveal.n >= (info.reveals || []).length) { clearInterval(S.revealTimer); return; }
    S.reveal.n++;
    rerender();
  };
  step();
  S.revealTimer = setInterval(step, reduced() ? 400 : 1600);
  rerender();
}
export const fxSpotSeen = safe(function (v) {
  const info = v?.party; if (!info || !info.spotlight) return true;
  return S.seen.has(tok(info));
}, true);
export const fxRevealCount = safe(function (v) {
  const info = v?.party; if (!info || !info.spotlight) return Infinity;
  const token = tok(info);
  if (S.reveal.token === token) return S.reveal.n;
  return S.seen.has(token) ? Infinity : 0;
}, Infinity);
export const fxRevealAll = safe(function (v) {
  const info = v?.party; if (!info) return;
  clearInterval(S.revealTimer);
  S.reveal = { token: tok(info), n: Infinity };
  rerender();
});

/// 答え合わせの「ドン」：ドラムロール 1.6秒 → カード。タップか 3.5秒で閉じる
export const showSpotlight = safe(function (spot, onClose) {
  spot = { title: "", sub: "", gained: 0, good: false, big: "", ...spot };
  const el = layer("spot", "fx-dim55 fx-z-spot tap", drumHTML());
  if (!el) return;
  let rolling = true, closed = false;
  const close = () => { if (closed) return; closed = true; el.close(); try { onClose?.(); } catch {} };
  el.onclick = () => { if (!rolling) close(); };
  Jingle.drumroll();
  after(1600, () => {
    if (!el.isConnected || closed) return;
    rolling = false;
    const big = spot.big || (spot.gained > 0 ? `+${spot.gained}点` : "0点");
    el.innerHTML = `${spot.good ? burst("confetti", confetti(18, ["🎉", "✨", "🎊"], 320, 520, 300)) : ""}
      <div class="fx-card"><div class="fx-spot-big ${spot.good ? "good" : "bad"}">${esc(big)}</div>
      <div class="fx-spot-title">${esc(spot.title)}</div><div class="fx-spot-sub">${esc(spot.sub)}</div><div class="fx-hint">タップでみんなの答えへ</div></div>`;
    nextFrame(() => { el.classList.add("fx-pop"); el.querySelector(".fx-burst")?.classList.add("in"); });
    vib(spot.good ? [15, 60, 15] : [40, 50, 40]);
    after(350, () => { if (!closed) Jingle.play(spot.good); });
    after(350 + 3500, close);
  });
});

/// マッチング・相性の発表：鼓動がだんだん速く → ハートが弾けて、名前と%がドン
export const showLoveReveal = safe(function (spot, compat, onClose) {
  spot = { title: "", sub: "", good: false, big: "", ...spot };
  const el = layer("spot", "fx-love fx-z-spot tap",
    `<div class="fx-love-wait"><div class="fx-beat">💓</div><b>${compat ? "相性を計算中…" : "相棒をさがし中…"}</b></div>`);
  if (!el) return;
  let finished = false, closed = false;
  const close = () => { if (closed) return; closed = true; el.close(); try { onClose?.(); } catch {} };
  el.onclick = () => { if (finished) close(); };
  const target = parseInt(String(spot.big).replace("%", ""), 10) || 0;
  const hearts = ["💘", "💖", "💗", "💕", "💞", "✨", "💓", "🎉"];
  (async () => {
    const beat = el.querySelector(".fx-beat");
    for (const gap of [0.62, 0.52, 0.42, 0.34, 0.27, 0.22, 0.18, 0.15]) {
      if (closed) return;
      Jingle.heartbeat(); vib(30);
      beat.style.transition = `transform ${gap * 0.4}s ease-out`; beat.classList.add("on");
      await nap(gap * 450);
      beat.style.transition = `transform ${gap * 0.5}s ease-in`; beat.classList.remove("on");
      await nap(gap * 550);
    }
    if (closed) return;
    if (!spot.good) el.classList.add("bad");
    const items = spot.good ? Array.from({ length: 36 }, (_, i) => { const a = i / 36 * 2 * Math.PI + (i % 3) * 0.3, r = 160 + (i * 37) % 200; return [hearts[i % hearts.length], Math.cos(a) * r, Math.sin(a) * r, 24 + (i * 7) % 26, i * 40, .95]; }) : [];
    el.innerHTML = `${burst("", items)}<div class="fx-love-res"><div class="fx-love-big ${compat ? "pct" : ""}">${compat ? "0%" : esc(spot.big)}</div>
      <div class="fx-love-title">${esc(spot.title)}</div><div class="fx-love-sub">${nl(spot.sub)}</div></div>`;
    nextFrame(() => { el.querySelector(".fx-love-res")?.classList.add("in"); el.querySelector(".fx-burst")?.classList.add("in"); });
    if (spot.good) { Jingle.boom(); vib([15, 60, 15]); } else { Jingle.play(false); vib([40, 50, 40]); }
    if (compat) {
      const big = el.querySelector(".fx-love-big");
      for (let k = 0; k <= 20; k++) { if (closed) return; big.textContent = `${Math.floor(target * k / 20)}%`; await nap(50); }
      if (spot.good) Jingle.play(true);
    } else if (spot.good) { await nap(350); if (closed) return; Jingle.play(true); }
    finished = true;
    el.querySelector(".fx-love-res")?.insertAdjacentHTML("beforeend", `<div class="fx-hint">タップでみんなの結果へ</div>`);
    await nap(5000);
    close();
  })().catch(e => console.warn("fx", e));
});

/// 進行役の語り（タップで閉じる。ms で自動で消える）
export const showNarration = safe(function (n, ms = 2400, sound = true) {
  if (!n) return;
  if (sound) { Jingle.turn(); vib(15); }
  const el = layer("narr", "fx-narr fx-z-narr tap",
    `<div class="fx-card"><div class="fx-narr-emoji">${esc(n.emoji)}</div><div class="fx-narr-title">${esc(n.title)}</div><div class="fx-narr-sub">${esc(n.sub)}</div></div>`);
  if (!el) return;
  el.onclick = () => el.close();
  if (ms) after(ms, () => { if (live.narr === el) el.close(); });
  return el;
});

/// 遊びと場面 → 進行役のひとこと（PartyFX.narration）
export function narrationFor(game, phase, info = {}) {
  const N = (emoji, title, sub) => ({ emoji, title, sub });
  const input = info.input?.t ?? "none";
  switch (`${game}|${phase}`) {
    case "price|値段をつける": return N(info.emoji, "値段をつけてください", "あなたの立場になりきって");
    case "price|値段の発表": return N("📢", "値段の発表です", "なぜその値段？ 理由を語ろう");
    case "price|立場を当てる": return N("🔍", "だれがどの立場？", "みんなの立場を当ててください");
    case "sync|こっそり答える": return N("🫶", "こっそり答えてください", "みんなとそろう答えを狙おう");
    case "story|こっそり書く": return N("✍️", "こっそり書いてください", "ほかの人に見せないで");
    case "story|読み上げて投票": return N("📣", "読み上げてください", "いちばん面白い文に投票");
    case "relay|何の絵？": return input !== "none" ? N("🤔", "何の絵か当ててください", "前の人の絵を見て、文字で答えてね") : null;
    case "chimera|投票": return N("🗳️", "投票の時間です", "いちばん好きな生き物に");
    case "trade|交換タイム": return N("🤝", "交換スタート！", "集める色を4枚そろえよう");
    case "contest|描く": return N("🎨", "描いてください", (info.headline || "") + "　（60秒）");
    case "contest|投票": return N("🗳️", "投票の時間です", "いちばんの絵に1票（自分の絵はだめ）");
    case "match|こっそり選ぶ": return N("💘", "こっそり選んでください", "10問。お互いに選んだ2人だけが発表されます");
    case "compat|こっそり答える": return N("💞", "直感で答えてください", "20問。答えが近い2人ほど相性ばつぐん");
    case "kokon|ことばリレー": case "kokon|古今東西": return N("👏", "ことばリレー！", info.headline || "");
  }
  if ((game === "relay" && String(phase).startsWith("描く") && input === "drawing") || (game === "chimera" && String(phase).includes("を描く"))) return N("🖍️", "描いてください", phase);
  return null;
}

/// 人狼以外：場面が変わったら語り、秘密が配られたら長押しめくり、お絵描き選手権は投票の前に絵を1枚ずつ
function otherFX(old, v) {
  const info = v.party || {};
  if (v.over && !old?.over) { S.party++; drop("narr", 0); drop("secret", 0); S.secretOpen = false; }
  const phaseChanged = !old || old.party?.phase !== info.phase;
  if (phaseChanged) {
    if (v.game === "contest" && info.phase === "投票" && !S.galleryOpen && !v.over) {
      const pics = (info.reveals || []).filter(r => r && r.drawing !== null && r.drawing !== undefined);
      if (pics.length) {
        S.galleryOpen = true;
        showGallery(pics, () => {
          S.galleryOpen = false;
          const now = S.last?.party; const n = now && narrationFor(S.last.game, now.phase, now);
          if (n && !S.last.over) { S.party++; showNarration(n, 2400); }
        });
      }
    } else if (!v.over) {
      const n = narrationFor(v.game, info.phase, info);
      if (n) {
        const mine = ++S.party;
        const wait = info.spotlight ? 5600 : (S.secretOpen ? 0 : 200);
        after(wait, () => {
          if (S.party !== mine || S.last?.over || S.secretOpen) return;
          showNarration(n, 0);
          after(2400, () => { if (S.party === mine) drop("narr"); });
        });
      }
    }
  }
  // 配られたときだけ（回ごと・中身が変わったとき）。立場・番号・集める色のある遊び
  const key = `${info.round}|${info.secret}`;
  if (["price", "king", "trade"].includes(v.game) && info.secret && !v.over && key !== S.dealt) {
    S.dealt = key;
    S.secretOpen = true;
    showSecretReveal(info.secret, v.game === "king" ? "👑 王様だーれだ？" : "✋ 画面を手で隠してね", () => { S.secretOpen = false; });
  }
}

/// お絵描き選手権：みんなの絵を1枚ずつ大きく（名前は伏せたまま）。タップで次へ、2.6秒で自動で次へ
export const showGallery = safe(function (pictures, onDone) {
  pictures = pictures || [];
  const el = layer("gallery", "fx-gallery fx-z-narr tap", "");
  if (!el) return;
  let index = -1, timer = null, finished = false;
  const done = () => { if (finished) return; finished = true; clearTimeout(timer); el.close(); try { onDone?.(); } catch {} };
  const show = i => {
    index = i; clearTimeout(timer);
    if (index >= pictures.length) return done();
    const r = pictures[index] || {};
    el.innerHTML = `<div class="fx-g-k">みんなの絵</div><div class="fx-g-t">${esc(r.text)}</div><div class="fx-g-pic"><canvas></canvas></div>
      ${r.sub ? `<div class="fx-g-s">${esc(r.sub)}</div>` : ""}<div class="fx-g-n">${index + 1} / ${pictures.length}</div>`;
    const d = safeParse(r.drawing), maxW = Math.min(302, innerWidth - 68), maxH = Math.min(392, innerHeight * 0.5);
    let w = maxW, h = w * d.height; if (h > maxH) { h = maxH; w = h / d.height; }
    drawSketch(el.querySelector("canvas"), d, w, h);
    Jingle.turn();
    nextFrame(() => el.querySelector(".fx-g-pic")?.classList.add("in"));
    timer = setTimeout(() => show(index + 1), 2600);
  };
  el.onclick = () => show(index + 1);
  show(0);
});
function safeParse(s) { try { return Sketch.parse(s || ""); } catch { return { height: 1, strokes: [] }; } }
/// 絵（線の文字列）を描く
function drawSketch(c, d, w, h) {
  if (!c) return;
  const ratio = window.devicePixelRatio || 1;
  c.width = w * ratio; c.height = h * ratio; c.style.width = w + "px"; c.style.height = h + "px";
  const x = c.getContext("2d"); x.scale(ratio, ratio); x.fillStyle = "#fff"; x.fillRect(0, 0, w, h);
  x.lineCap = "round"; x.lineJoin = "round";
  for (const st of d.strokes || []) {
    x.strokeStyle = INK[st.color] ?? INK[0]; x.lineWidth = st.width * w / 320;
    x.beginPath(); st.points.forEach(([px, py], i) => { const X = px * w, Y = py * h; if (i) x.lineTo(X, Y); else x.moveTo(X, Y); });
    if (st.points.length === 1) x.lineTo(st.points[0][0] * w + 0.5, st.points[0][1] * h);
    x.stroke();
  }
}

// ---------- 秘密・役職を長押しでめくる ----------
/// 押している間 flip。onPress は押したとき、release は離したとき
function holdToFlip(card, onPress, onRelease) {
  const down = e => { e.preventDefault(); try { card.setPointerCapture?.(e.pointerId); } catch {} card.classList.add("hold", "flip"); onPress?.(); };
  const up = () => { if (!card.classList.contains("hold")) return; card.classList.remove("hold", "flip"); onRelease?.(); };
  card.addEventListener("pointerdown", down);
  for (const ev of ["pointerup", "pointercancel", "lostpointercapture"]) card.addEventListener(ev, up);
  card.addEventListener("contextmenu", e => e.preventDefault());
}

/// 自分だけの秘密を「画面を隠して → 長押しでめくる」
export const showSecretReveal = safe(function (text, title = "✋ 画面を手で隠してね", onClose) {
  const el = layer("secret", "fx-secretov fx-z-narr",
    `<h3>${esc(title)}</h3><p class="fx-lead">カードを長押しすると、あなただけの秘密がわかる</p>
     <div class="fx-flip fx-sec-card"><div class="fx-flip-in"><div class="fx-face-b">？</div><div class="fx-face-f">${esc(text)}</div></div></div>
     <button class="fx-btn" disabled>覚えた！</button>`);
  if (!el) return;
  const btn = el.querySelector(".fx-btn"), card = el.querySelector(".fx-flip");
  holdToFlip(card, () => { Jingle.heartbeat(); vib(40); after(900, () => { btn.disabled = false; }); });
  btn.onclick = () => { el.close(); try { onClose?.(); } catch {} };
  const f = el.querySelector(".fx-face-f"); if (f && f.scrollHeight > f.clientHeight) f.style.fontSize = Math.max(15, 30 * f.clientHeight / f.scrollHeight) + "px";
});

/// 人狼の役職カードの表（イロハの絵＋下の欄に名前）
export const roleCardFaceHTML = role => `<span class="fx-rcf"><img src="${ASSETS}cards/ww_${ROLE_CARD[role] ?? 2}.png" alt="" draggable="false"><em>${esc(role)}</em></span>`;

/// 始まり：伏せたカードを長押しでめくる（心臓の音×2 → ゆっくりめくる）。離すと裏へ
/// この回に入っている役職の一覧（カードの絵・数・説明。チームごと）。配られたときと遊び中に見られる
const TEAM_LABEL = { "村": ["村人チーム", "#5FD3B0"], "人狼": ["人狼チーム", "#FF5E6C"], "妖狐": ["どちらでもない", "#5DB8FF"] };
export const rosterHTML = safe(function (roster, mine) {
  if (!roster?.length) return "";
  return `<div class="fx-roster">${["村", "人狼", "妖狐"].filter(t => roster.some(r => r.team === t)).map(t => `<div class="fx-ros-team"><b style="color:${TEAM_LABEL[t][1]}">${TEAM_LABEL[t][0]}</b>
    ${roster.filter(r => r.team === t).map(r => `<div class="fx-ros-row ${r.role === mine ? "me" : ""}"><span class="fx-ros-card">${roleCardFaceHTML(r.role)}</span>
      <span class="fx-ros-txt"><b>${esc(r.role)}<small>×${r.count}</small>${r.role === mine ? `<i>あなた</i>` : ""}</b><span>${esc(r.note)}</span></span></div>`).join("")}</div>`).join("")}</div>`;
}, "");
export const showRoster = safe(function (roster, mine) {
  const el = layer("roster", "fx-rosterov fx-z-role", `<h3>この回の役職</h3>${rosterHTML(roster, mine)}<button class="fx-btn">とじる</button>`);
  if (!el) return;
  el.querySelector(".fx-btn").onclick = () => el.close();
});
export const showRoleReveal = safe(function (role, secret, onClose, roster) {
  const el = layer("role", "fx-role fx-z-role",
    `<h3>✋ 画面を手で隠してね</h3><p class="fx-lead">カードを長押しすると、あなたの役職がわかる</p>
     <div class="fx-flip"><div class="fx-flip-in"><div class="fx-face-b"><img src="${ASSETS}cards/ww_0.png" alt="" draggable="false"></div><div class="fx-face-f">${roleCardFaceHTML(role)}</div></div></div>
     <div class="fx-role-text"><span>${nl(secret)}</span></div>
     <button class="fx-btn" disabled>覚えた！</button>
     ${roster?.length ? `<details class="fx-ros-more"><summary>この回の役職と説明を見る（${roster.reduce((a, r) => a + r.count, 0)}人）</summary>${rosterHTML(roster, null)}</details>` : ""}`);
  if (!el) return;
  const btn = el.querySelector(".fx-btn"), text = el.querySelector(".fx-role-text");
  let beat2 = null;
  holdToFlip(el.querySelector(".fx-flip"), () => {
    text.classList.add("on");
    Jingle.heartbeat(); vib(40);
    clearTimeout(beat2); beat2 = setTimeout(() => { Jingle.heartbeat(); vib(40); }, 500);
    after(1200, () => { btn.disabled = false; });   // 人狼だけふるわせない（机ごしに伝わる）。光り方も全員同じ
  }, () => { text.classList.remove("on"); });
  btn.onclick = () => { el.close(); try { onClose?.(); } catch {} };
});

/// 押している間だけ見える秘密（PartyBoard の secretCard）。人狼は裏向きの札、ほかは「？？？」
export const secretCardHTML = safe(function (v) {
  const info = v?.party; if (!info || !info.secret) return "";
  if (info.card && ROLE_CARD[info.card]) return `<div class="fx-peek" data-fx-peek="role"><small>あなただけの秘密（押している間だけ見える）</small><img class="fx-peek-back" src="${ASSETS}cards/ww_0.png" alt="役職カード" draggable="false"></div>`;
  return `<div class="fx-peek" data-fx-peek="text"><small>あなただけの秘密（押している間だけ見える）</small><div class="fx-peek-text">？？？</div></div>`;
}, "");
export const bindSecretCard = safe(function (root, v) {
  const info = v?.party; if (!info) return;
  const box = (root || document).querySelector("[data-fx-peek]"); if (!box) return;
  const role = box.dataset.fxPeek === "role";
  const target = role ? box.querySelector(".fx-peek-back") : box.querySelector(".fx-peek-text");
  if (!target) return;
  const open = e => {
    e.preventDefault(); try { target.setPointerCapture?.(e.pointerId); } catch {}
    box.classList.add("open");
    if (role) layer("peek", "fx-bigrole fx-z-peek nohit", `${roleCardFaceHTML(info.card)}<p>${nl(info.secret)}</p>`);
    else target.innerHTML = nl(info.secret);
  };
  const close = () => { if (!box.classList.contains("open")) return; box.classList.remove("open"); if (role) drop("peek", 150); else target.textContent = "？？？"; };
  target.addEventListener("pointerdown", open);
  for (const ev of ["pointerup", "pointercancel", "lostpointercapture"]) target.addEventListener(ev, close);
  target.addEventListener("contextmenu", e => e.preventDefault());
});

// ---------- 人狼（WerewolfFX） ----------
const isNight = info => info?.emoji === "🌙";
function werewolfFX(old, v) {
  const info = v.party || {};
  if (v.over && !old?.over) { S.ww++; drop("nightfall", 0); drop("narr", 0); drop("role", 0); }
  if (v.over) {
    const key = `${v.game}|${(v.ranking || []).join(",")}`;
    if (S.finaleKey !== key && S.finaleDone !== key) {
      S.finaleKey = key;
      showWerewolfFinale(v, null, () => { S.finaleDone = key; if (S.last) resultFX(null, S.last); });
    }
    return;
  }
  const oldPhase = old?.party?.phase, newPhase = info.phase || "";
  if (old && oldPhase === newPhase) return;
  wwChanged(old ? oldPhase : newPhase, newPhase, v);
}
function wwChanged(oldP, newP, v) {
  const info = v.party;
  S.ww++;
  drop("narr", 0);
  if (!isNight(info)) { drop("nightfall"); drop("role"); }
  if (isNight(info) && info.round === 1) {
    // 1日目の夜＝始まり：まず役職をめくる（「覚えた！」で夜が来る）
    drop("nightfall", 0);
    if (info.card) showRoleReveal(info.card, info.secret || info.card, () => { if (isNight(S.last?.party) && !S.last?.over) showNightFall(); }, info.roster);
    else showNightFall();
  } else if (isNight(info) && oldP !== newP) {
    showNightFall();
  } else if (String(newP).includes("昼")) {
    if (String(oldP).includes("夜")) Jingle.rooster();
    wwNarrate({ emoji: "🗣️", title: "話し合ってください", sub: "人狼はこの中にいます。時間は3分" }, 5600);   // 朝の発表（ドン）を見終わるころに
  } else if (String(newP).includes("投票")) {
    wwNarrate({ emoji: "🗳️", title: "投票の時間です", sub: "処刑する人を1人選んでください" }, 0);
  }
}
function wwNarrate(n, wait) {
  const mine = S.ww;
  after(wait, () => {
    if (S.ww !== mine || S.last?.over) return;
    showNarration(n, 0);
    after(2600, () => { if (S.ww === mine) drop("narr"); });
  });
}

/// 「夜が来た…」：画面いっぱいに暗く＋遠吠え（2.8秒）
export const showNightFall = safe(function () {
  const mine = ++S.ww;
  Jingle.howl(); vib(60);
  const el = layer("nightfall", "fx-nightfall fx-z-night nohit",
    `<div class="fx-moon">🌕</div><b>夜が来た…</b><p>人狼が動きだす…　全員こっそり、画面の指示どおりに押してください</p>`);
  after(2800, () => { if (S.ww === mine && live.nightfall === el) drop("nightfall", 500); });
});

/// 夜の空（暗い紺とまたたく星）。押せないので下の画面はそのまま触れる
function nightSky(v) {
  const on = v.game === "werewolf" && !!v.party && isNight(v.party) && !v.over;
  const el = live.sky;
  if (on && !el) {
    const s = document.createElement("div");
    s.className = "fx-sky";
    s.innerHTML = Array.from({ length: 28 }, (_, i) => { const d = 2 + i % 3; return `<i class="${i % 2 === 0 ? "even" : ""}" style="width:${d}px;height:${d}px;left:${(i * 37) % 100}%;top:${(i * 61) % 100}%;animation-duration:${(1.2 + (i % 5) * 0.3).toFixed(1)}s"></i>`; }).join("");
    document.body.appendChild(s); live.sky = s;
    nextFrame(() => s.classList.add("in"));
  } else if (!on && el) {
    delete live.sky; el.classList.remove("in"); setTimeout(() => el.remove(), reduced() ? 50 : 1200);
  }
}

/// 終わり：全員の正体を1人ずつめくる。人狼は最後にまとめて、遠吠え。赤い月（人狼の勝ち）か朝日（村の勝ち）で締める
export const showWerewolfFinale = safe(function (v, ctx, onDone) {
  if (ctx) S.ctx = ctx;
  const info = v?.party || {};
  const reveals = info.reveals || [];
  const wolvesWin = String(info.headline || "").includes("人狼チーム"), foxWin = String(info.headline || "").includes("妖狐");
  const order = reveals.filter(r => r.text !== "人狼").concat(reveals.filter(r => r.text === "人狼"));
  const villagers = reveals.filter(r => r.text !== "人狼").length;
  const el = layer("finale", "fx-finale fx-z-finale",
    `<h3>正体は…</h3><div class="fx-fin-list">${order.map(r => { const p = playerOf(v, r.player);
      return `<div class="fx-fin-row ${r.text === "人狼" ? "wolf" : ""}">${p ? avatar(p, 34) : ""}<span class="fx-fin-name">${esc(nameOf(v, r.player))}</span><span class="fx-fin-role">？？？</span></div>`; }).join("")}</div>`);
  if (!el) return;
  const rows = [...el.querySelectorAll(".fx-fin-row")];
  const open = k => { const row = rows[k]; if (!row || row.classList.contains("open")) return; row.classList.add("open"); row.querySelector(".fx-fin-role").textContent = order[k].text; };
  (async () => {
    await nap(800);
    for (let i = 0; i < order.length; i++) {
      if (!el.isConnected) return;
      if (i === villagers) {   // ここから人狼：ためて、まとめてめくる
        await nap(900); if (!el.isConnected) return;
        Jingle.howl(); vib([40, 50, 40]);
        for (let k = 0; k < order.length; k++) open(k);
        break;
      }
      open(i); Jingle.heartbeat(); vib(25);
      await nap(700);
    }
    for (let k = 0; k < order.length; k++) open(k);
    await nap(2000); if (!el.isConnected) return;
    if (wolvesWin) el.classList.add("red");
    el.innerHTML = `<div class="fx-fin-end">${wolvesWin ? "" : burst("", Array.from({ length: 20 }, (_, i) => [["🎉", "✨", "🎊"][i % 3], (i * 53) % 340 - 170, (i * 97) % 600 - 320, 30]))}
      <div class="fx-fin-emoji" style="text-shadow:0 0 30px ${wolvesWin ? "red" : foxWin ? "#5DB8FF" : "orange"}">${wolvesWin ? "🌕" : foxWin ? "🦊" : "🌅"}</div>
      <div class="fx-fin-head" style="color:${wolvesWin ? "#FF3355" : foxWin ? "#8FD6FF" : "#FFD166"}">${esc(info.headline)}</div></div>`;
    nextFrame(() => el.querySelector(".fx-fin-end")?.classList.add("in"));
    if (wolvesWin) Jingle.howl(); else Jingle.boom();
    await nap(2600); if (!el.isConnected) return;
    el.close();
    try { onDone?.(); } catch {}
  })().catch(e => console.warn("fx", e));
});

// ---------- 大きな残り時間（BigCountdown） ----------
const cdMem = new Map();   // end → { last, rang }
let cdTimer = null;
function cdState(end, total) {
  const left = Math.max(0, Math.ceil((end - Date.now()) / 1000));
  return { left, frac: total > 0 ? Math.min(1, left / total) : 0, hurry: left <= 10, text: left === 0 ? "時間切れ！" : `${Math.floor(left / 60)}:${String(left % 60).padStart(2, "0")}` };
}
export const bigCountdownHTML = safe(function (end, total, label = "話し合いの残り", size = 150) {
  end = +end || 0; total = +total || 60; size = +size || 150;
  const sw = 10 * 100 / size, r = 50 - sw / 2, circ = 2 * Math.PI * r, st = cdState(end, total);
  ensureTicker();
  return `<div class="fx-cd ${st.hurry ? "hurry" : ""}" data-fx-end="${end}" data-fx-total="${total}" data-fx-size="${size}" style="width:${size}px;height:${size}px">
    <svg viewBox="0 0 100 100"><circle class="trk" cx="50" cy="50" r="${r}" stroke-width="${sw}"/><circle class="arc" cx="50" cy="50" r="${r}" stroke-width="${sw}" stroke-dasharray="${circ}" stroke-dashoffset="${circ * (1 - st.frac)}"/></svg>
    <div class="fx-cd-in"><b class="fx-cd-num" style="font-size:${(st.left === 0 ? 26 : 46) * size / 150}px">${st.text}</b><small>${esc(label)}</small></div></div>`;
}, "");
function ensureTicker() {
  if (cdTimer || !hasDOM) return;
  cdTimer = setInterval(tickAll, 250);
  setTimeout(tickAll, 0);
}
function tickAll() {
  try {
    const els = document.querySelectorAll(".fx-cd[data-fx-end]");
    if (!els.length) { clearInterval(cdTimer); cdTimer = null; return; }
    const sounded = new Set();
    els.forEach(el => {
      const end = +el.dataset.fxEnd, total = +el.dataset.fxTotal, size = +el.dataset.fxSize, st = cdState(end, total);
      const arc = el.querySelector(".arc"), num = el.querySelector(".fx-cd-num");
      if (arc) { const circ = +arc.getAttribute("stroke-dasharray"); arc.setAttribute("stroke-dashoffset", String(circ * (1 - st.frac))); }
      if (num && num.textContent !== st.text) { num.textContent = st.text; num.style.fontSize = (st.left === 0 ? 26 : 46) * size / 150 + "px"; }
      el.classList.toggle("hurry", st.hurry);
      el.classList.toggle("beat", st.hurry && st.left > 0 && st.left % 2 === 0);
      // 音は時刻ごとに1回（描き直しで同じ数字をくり返さない）
      if (sounded.has(end)) return; sounded.add(end);
      const m = cdMem.get(end) || { last: null, rang: false };
      if (m.last !== st.left) {
        m.last = st.left;
        if (st.left === 0) { if (!m.rang) { m.rang = true; Jingle.timeUp(); vib([60, 60, 60]); } }
        else if (st.left <= 10) { Jingle.tick(); vib(8); }
      }
      cdMem.set(end, m);
    });
    if (cdMem.size > 50) { const keys = [...cdMem.keys()].slice(0, cdMem.size - 50); keys.forEach(k => cdMem.delete(k)); }
  } catch (e) { console.warn("fx", e); }
}

// ---------- みんなの帯・あなたの番の帯・答えた！（PartyBoard） ----------
const allAnswer = v => !["king", "kokon"].includes(v.game);
function answering(v) {
  const info = v.party, me = meId(), sub = info.submitted || [];
  if (!allAnswer(v)) return false;
  if ((info.input?.t ?? "none") === "none") return sub.length > 0 && (!(info.reveals || []).length || sub.includes(me));
  return true;
}
export const myTurnToAnswer = safe(function (v) {
  const info = v?.party, me = meId(); if (!info) return false;
  if ((info.input?.t ?? "none") === "none") return false;
  if (v.game === "kokon") return (info.reveals || [])[0]?.player === me;
  if (v.game === "king") return true;
  return !(info.submitted || []).includes(me);
}, false);

export const partyBandHTML = safe(function (v, ctx) {
  if (ctx) S.ctx = { ...S.ctx, ...ctx };
  const info = v?.party; if (!info || info.input?.t === "drawing") return "";
  const scores = info.scores || {}, gained = info.gained || {}, sub = info.submitted || [], me = meId();
  const players = playersOf(v);
  const hasScores = Object.keys(scores).length > 0;
  const ranked = !hasScores || info.winLose ? players : players.map((p, i) => [p, i]).sort((a, b) => (scores[b[0].id] ?? 0) - (scores[a[0].id] ?? 0) || a[1] - b[1]).map(x => x[0]);
  const showGain = fxSpotSeen(v), showPoints = hasScores && !info.winLose, ans = answering(v);
  const chips = ranked.map((p, i) => {
    const done = sub.includes(p.id), mine = p.id === me, g = gained[p.id];
    return `<div class="fx-chip ${mine ? "me" : ""}"><span class="fx-av">${avatar(p, 38)}${ans ? `<span class="fx-ring ${done ? "ok" : ""}"></span>` : ""}${showPoints && i === 0 && (scores[p.id] ?? 0) > 0 ? `<span class="fx-crown">👑</span>` : ""}</span>
      <span class="nm">${esc(mine ? "あなた" : p.name)}</span>
      ${showPoints ? `<span class="pt">${esc(scoreLabel(v.game, scores[p.id] ?? 0))}${showGain && g > 0 ? `<span class="fx-gain">+${g}</span>` : ""}</span>` : ""}
      ${ans ? `<span class="fx-st ${done ? "ok" : ""}">${done ? "✓ OK" : "考え中…"}</span>` : ""}</div>`;
  }).join("");
  return `<div class="fx-band">${chips}</div>${myTurnToAnswer(v) ? `<div class="fx-ribbon">👉 あなたの番！ 答えてね</div>` : ""}`;
}, "");

export const waitingHTML = safe(function (v, ctx) {
  if (ctx) S.ctx = { ...S.ctx, ...ctx };
  const info = v?.party; if (!info) return "";
  const sub = info.submitted || [], me = meId(), players = playersOf(v);
  const rest = players.filter(p => !sub.includes(p.id));
  if (sub.includes(me)) {
    return `<div class="fx-done"><div class="big">✅ 答えた！</div><div class="msg">${rest.length ? `あと${rest.length}人を待っています` : "全員そろった！"}</div>
      <div class="who">${players.map(p => { const d = sub.includes(p.id); return `<span class="${d ? "" : "no"}"><span class="fx-face" style="width:40px;height:40px;font-size:18px;background:${COLORS[(p.color ?? 0) % COLORS.length]}">${p.isBot ? "CPU" : esc(String(p.name || "?").slice(0, 1))}${d ? `<span class="ck">✓</span>` : ""}</span>${d ? "OK" : "考え中…"}</span>`; }).join("")}</div></div>`;
  }
  if (sub.length) return `<div class="fx-answered"><b>答えた人</b>${sub.map(id => { const p = playerOf(v, id); return p ? avatar(p, 30) : ""; }).join("")}<span class="n">${sub.length}/${players.length}</span></div>`;
  return "";
}, "");

/// 軽い紙吹雪と大きな一言（transform と opacity だけで動かす。1.6秒で消える）
const POP_COLORS = ["#FF5E94", "#FFD24A", "#4FE3F0", "#A88BFF", "#D8F536", "#FF9A3C"];
export function confettiPop(text = "") {
  if (!hasDOM) return;
  const el = document.createElement("div"); el.className = "cpop"; el.setAttribute("aria-hidden", "true");
  el.innerHTML = (text ? `<b>${esc(text)}</b>` : "") + Array.from({ length: 24 }, (_, i) => {
    const a = (i / 24) * Math.PI * 2, d = 120 + (i * 37) % 90;
    return `<i style="background:${POP_COLORS[i % 6]};--x:${Math.round(Math.cos(a) * d)}px;--y:${Math.round(Math.sin(a) * d - 60)}px;--r:${(i * 67) % 360}deg;animation-delay:${(i % 4) * 30}ms"></i>`;
  }).join("");
  document.body.appendChild(el);
  try { Jingle.play(true); } catch {}
  setTimeout(() => el.remove(), 1700);
}
