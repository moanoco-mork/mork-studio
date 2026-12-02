// もりパ Web 版（12/2 モリオ「全部移して」「全部繋いだパッケージとして出す。もりパとして」）
// 部屋を作った人（親）のブラウザが遊びを進め、Cloudflare の中継（relay/）でみんなとつなぐ。中継は遊びの中身を持たない。
"use strict";
import { GAMES, CATEGORIES, gamesIn, info as gameInfo, gameName, people, makeGame, cannotStart, ORDERLESS } from "./core/games.js";
import { fakeAction, fakeDelay } from "./core/fake.js";
import { RNG, Sketch, tokenOf, starterFor, cardLabel, isRed, SUITS } from "./core/common.js";
import { Werewolf } from "./core/party_werewolf.js";
import { renderCards, DAIFUGO_RULE_LABELS, defaultDaifugoRules } from "./cards_ui.js";
import { openSolo } from "./solo.js";
import { RULES } from "./rules_data.js";
import { showRoster, fxOnView, fxReset, fxRevealCount, fxRevealAll, bigCountdownHTML, partyBandHTML, waitingHTML, secretCardHTML, bindSecretCard, reachBadgeHTML, soundBtnHTML, setSound, confettiPop } from "./fx.js";

const MAX_PLAYERS = 16;   // Web 版は16人まで。遊びごとの上限は core/games.js の max
const COLORS = ["#FF7FAA", "#A88BFF", "#5FD3B0", "#FFA94D", "#5DB8FF", "#F2C94C", "#FF5E6C", "#34C3C9", "#B07CFF", "#7ED957", "#FF8FD8", "#4A90E2", "#E8A33D", "#9C6B4E", "#00A88F", "#8E9AAF"];   // アプリと同じ（Theme.playerColors）
const INK = ["#2B2540", "#FF4D6D", "#3D8BFF", "#FFFFFF", "#8B5A2B", "#FFC83D", "#34C26B", "#FF8A2B", "#FF9EC8", "#9B6BFF", "#9AA0A6"];
const PALETTE = [0, 1, 2, 4, 5, 6, 7, 8, 9, 10];
const ROLE_CARD = { "人狼": 1, "村人": 2, "占い師": 3, "霊媒師": 4, "騎士": 5, "狂人": 6 };
const app = document.getElementById("app");
const Q = new URLSearchParams(location.search);
const FAST = Q.get("fast") === "1";   // 試し用：仮の人がすぐ答える

// ---------- 小道具 ----------
const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const nl = s => esc(s).replace(/\n/g, "<br>");
const store = { get(k, d) { try { return localStorage.getItem(k) ?? d; } catch { return d; } }, set(k, v) { try { localStorage.setItem(k, v); } catch {} } };
const newCode = () => Array.from({ length: 4 }, () => "ABCDEFGHJKLMNPQRSTUVWXYZ"[Math.floor(Math.random() * 24)]).join("");
// その人の印。タブごと（同じタブなら読み込み直しても同じ＝つなぎ直しで同じ人として戻れる）
const myKey = (() => { let k = ""; try { k = sessionStorage.getItem("moripa.pid") || ""; } catch {} if (!k) { k = "p" + Math.random().toString(36).slice(2, 10); try { sessionStorage.setItem("moripa.pid", k); } catch {} } return k; })();
const face = (p, size = 46) => `<div class="face" style="width:${size}px;height:${size}px;font-size:${size * .43}px;background:${COLORS[(p?.color ?? 0) % COLORS.length]}">${esc((p?.name || "?").slice(0, 1))}</div>`;
let wakeLock = null;
async function keepAwake() { try { if ("wakeLock" in navigator && !wakeLock) { wakeLock = await navigator.wakeLock.request("screen"); wakeLock.addEventListener("release", () => { wakeLock = null; }); } } catch {} }
document.addEventListener("visibilitychange", () => { if (document.visibilityState === "visible" && (host || guest)) keepAwake(); });

// ---------- 中継 ----------
const RELAY = Q.get("relay") || (/^(127\.0\.0\.1|localhost)$/.test(location.hostname) ? "ws://127.0.0.1:8787" : "wss://moripa-relay.moripa-relay.workers.dev");
const openSocket = (code, role) => new WebSocket(`${RELAY}/room/${code}?role=${role}`);
/// 知らない人と遊ぶときの名前（自動。12/2 モリオ）
const ADJ = ["はやい", "ねむい", "ふしぎな", "げんきな", "まじめな", "のんびり", "きらきら", "もふもふ", "つよい", "やさしい", "ゆかいな", "しずかな"];
const ANIMAL = ["ペンギン", "パンダ", "ラッコ", "コアラ", "カメ", "ウサギ", "キツネ", "タヌキ", "アザラシ", "フクロウ", "カエル", "ハムスター"];
const autoName = () => ADJ[Math.floor(Math.random() * ADJ.length)] + ANIMAL[Math.floor(Math.random() * ANIMAL.length)];

// ---------- 親（部屋を作った人） ----------
let host = null, guest = null;
let screen = { phase: "top" };   // いま見せている物：top / connecting / error / lobby / table
let notice = "", noticeTimer = null;
function showNotice(s) { notice = s; clearTimeout(noticeTimer); noticeTimer = setTimeout(() => { notice = ""; render(); }, 3500); render(); }

class Host {
  constructor(name, match = null) {
    this.match = match;   // オンライン対戦：{ game, humans, size }
    this.code = match ? match.code : newCode(); this.me = { id: myKey, name, color: +store.get("moripa.color", 0), isBot: false, botLevel: 2 };
    this.players = [this.me]; this.sock = {};   // pid → 中継の id
    this.gameKey = "daifugo"; this.game = null; this.lastRanking = null; this.lastStarter = null; this.botLevel = 2;
    this.opts = { daifugo: defaultDaifugoRules(), werewolf: Werewolf.defaultRules(), matchRomance: true, contestTopics: [], orderRule: "loserFirst" };
    this.timers = new Set(); this.fakePlans = {}; this.timerFor = null; this.tries = 0;
    this.connect();
  }
  connect() {
    const ws = this.ws = openSocket(this.code, "host"); let welcomed = false;
    ws.onmessage = e => {
      const m = JSON.parse(e.data);
      if (m.t === "welcome") {
        welcomed = true; this.relayId = m.id;
        if (this.match) { this.gameKey = this.match.game; this.later(10000, () => this.matchStart()); }   // 来ない人がいても10秒で始める
        this.broadcast(); this.matchReady();
      }
      else if (m.t === "data") this.receive(m.from, m.data);
      else if (m.t === "close") this.left(m.from);
    };
    ws.onclose = () => {
      if (!welcomed && this.tries++ < 3) { if (!this.match) this.code = newCode(); setTimeout(() => this.connect(), this.match ? 800 : 0); return; }   // 同じ番号の部屋があったら作り直す
      error("部屋との接続が切れました。ネットをたしかめて、もう一度部屋を作ってね。");
    };
  }
  send(sid, msg) { if (this.ws.readyState === 1) this.ws.send(JSON.stringify({ to: sid, msg })); }
  pidOf(sid) { return Object.keys(this.sock).find(k => this.sock[k] === sid); }
  receive(sid, m) {
    if (m.t === "hello") {
      const pid = String(m.pid || sid).slice(0, 40), name = String(m.name || "ゲスト").slice(0, 10);
      const known = this.players.find(p => p.id === pid);
      if (pid === this.me.id || (known && known.isBot)) { this.send(sid, { t: "notice", s: "この名前では入れません" }); return; }
      if (!known) {
        if (this.game) { this.send(sid, { t: "full", why: "いま遊んでいる最中です。終わるまで待ってね" }); return; }
        if (this.players.length >= MAX_PLAYERS) { this.send(sid, { t: "full", why: "部屋がいっぱいです（16人まで）" }); return; }
        const used = new Set(this.players.map(p => p.color));
        const want = +m.color; this.players.push({ id: pid, name, color: want >= 0 && want < COLORS.length && !used.has(want) ? want : [...COLORS.keys()].find(i => !used.has(i)) ?? 0, isBot: false, botLevel: 2 });
      } else if (!this.game) known.name = name;
      this.sock[pid] = sid; this.broadcast(); this.matchReady(); return;
    }
    const pid = this.pidOf(sid);
    if (pid && m.t === "act") this.apply(m.a, pid);
  }
  left(sid) {
    const pid = this.pidOf(sid); if (!pid) return;
    delete this.sock[pid];
    if (!this.game) { this.players = this.players.filter(p => p.id !== pid); this.broadcast(); }
    else { const p = this.players.find(x => x.id === pid); if (p) showNotice(`${p.name} の接続が切れました（同じ画面を開き直すと戻れます）`); }
  }
  /// オンライン対戦：来るはずの人がそろったら始める
  matchReady() { if (this.match && !this.game && this.players.filter(p => !p.isBot).length >= this.match.humans) this.matchStart(); }
  matchStart() {
    if (!this.match || this.game) return;
    while (this.players.length < this.match.size) this.addBot();
    this.start();
  }
  /// 子が自分で抜けた（アプリの peerLeft と同じ：遊んでいる最中なら待合室へ）
  leave(pid) {
    const p = this.players.find(x => x.id === pid); if (!p) return;
    this.players = this.players.filter(x => x.id !== pid); delete this.sock[pid];
    if (this.rules) this.rules.delete(pid);
    showNotice(`${p.name} が抜けました`);
    if (this.game) this.backToLobby(); else if (this.rules && !this.rules.size) this.ready(this.me.id); else this.broadcast();
  }
  // 人の出入り（遊んでいないときだけ）
  addBot() {
    if (this.game || this.players.length >= MAX_PLAYERS) return;
    const used = new Set(this.players.map(p => p.color)), n = this.players.filter(p => p.isBot).length + 1;
    this.players.push({ id: "cpu-" + Math.random().toString(36).slice(2, 8), name: "CPU" + n, color: [...COLORS.keys()].find(i => !used.has(i)) ?? 0, isBot: true, botLevel: this.botLevel });
    this.broadcast();
  }
  addFake() {
    if (this.game || this.players.length >= MAX_PLAYERS) return;
    const used = new Set(this.players.map(p => p.color)), names = ["みお", "そう", "ゆな", "けん", "りく", "あおい", "はる"];
    const name = names.find(n => !this.players.some(p => p.name === n)) ?? "仮の人";
    this.players.push({ id: "fake-" + Math.random().toString(36).slice(2, 8), name, color: [...COLORS.keys()].find(i => !used.has(i)) ?? 0, isBot: false, botLevel: 2, fake: true });
    this.broadcast();
  }
  removeLast(pred) { if (this.game) return; const i = this.players.map(pred).lastIndexOf(true); if (i > 0) { this.players.splice(i, 1); this.broadcast(); } }
  setGame(k) { if (this.game) return; if (k !== this.gameKey) this.lastRanking = null; this.gameKey = k; this.broadcast(); }
  start() {
    if (this.game || this.rules || this.spinning) return;
    const why = cannotStart(this.gameKey, this.players, this.opts.werewolf);
    if (why) { showNotice(why); return; }
    // この部屋でまだ説明していない遊びなら、先にルールの絵（アプリの RulesGate。全員が「わかった」で始まる）。オンライン対戦は飛ばす
    this.explained ||= new Set();
    if (!this.match && !this.explained.has(this.gameKey) && ruleCards(this.gameKey, this.opts, this.players.length).length) {
      this.rules = new Set(this.players.filter(p => !p.isBot && !p.fake && (p.id === this.me.id || this.sock[p.id])).map(p => p.id));
      this.broadcast(); return;
    }
    this.spin();
  }
  ready(pid) {
    if (!this.rules) return;
    this.rules.delete(pid);
    if (this.rules.size) { this.broadcast(); return; }
    this.rules = null; this.explained.add(this.gameKey); this.broadcast(); this.spin();
  }
  skipRules() { if (this.rules) { this.rules = new Set(); this.ready(this.me.id); } }
  /// 順番を決めるルーレット（順番のある遊びだけ。全員の画面で同じく回す）→ 始まる
  spin() {
    const rng = new RNG();
    const starter = starterFor(this.gameKey === "daifugo" ? (this.opts.daifugo.diamond3 ? "diamond3" : this.opts.orderRule) : this.opts.orderRule,
      this.players, this.lastRanking, this.lastStarter, {}, rng);
    if (ORDERLESS.has(this.gameKey)) { this.begin(starter, rng); return; }
    this.spinning = true;
    const msg = { t: "roulette", players: this.players.map(p => ({ id: p.id, name: p.name, color: p.color })), winner: starter };
    for (const p of this.players) if (!p.isBot && !p.fake && p.id !== this.me.id && this.sock[p.id]) this.send(this.sock[p.id], msg);
    showRoulette(msg);
    this.later(3400, () => { this.spinning = false; this.begin(starter, rng); });
  }
  begin(starter, rng) {
    if (this.game) return;
    this.lastStarter = starter;
    this.game = makeGame(this.gameKey, { players: this.players, host: this.me.id, starter, seed: rng.int(2 ** 31),
      daifugo: this.opts.daifugo, werewolf: this.opts.werewolf, contestTopics: this.opts.contestTopics, matchRomance: this.opts.matchRomance, previousRanking: this.lastRanking });
    this.starterNote = ORDERLESS.has(this.gameKey) ? "" : `${this.players.find(p => p.id === starter)?.name ?? ""} から！`;
    this.fakePlans = {};
    keepAwake(); this.broadcast();
  }
  backToLobby() { this.rules = null; this.spinning = false; this.game = null; this.clearTimers(); this.fakePlans = {}; this.broadcast(); }
  apply(a, pid) {
    if (a && a.t === "leave" && pid !== this.me.id) { this.leave(pid); return; }
    if (a && a.t === "ready") { this.ready(pid); return; }
    if (a && a.t === "skipRules" && pid === this.me.id) { this.skipRules(); return; }
    const g = this.game; if (!g || !a) return;
    if (a.token !== undefined) { const v = g.view(pid); if (!v.party || tokenOf(v.party) !== a.token) return; }   // 段階が変わっていたら捨てる
    try { g.apply(a, pid); } catch (e) { if (!e.kind) console.error(e); this.notify(pid, e.message_ja || e.message || "うまくいかなかったよ"); return; }
    if (g.isOver) this.lastRanking = g.ranking;
    this.broadcast();
  }
  notify(pid, s) { if (pid === this.me.id) showNotice(s); else if (this.sock[pid]) this.send(this.sock[pid], { t: "notice", s }); }
  roomView() {
    return { code: this.code, hostId: this.me.id, players: this.players.map(p => ({ id: p.id, name: p.name, color: p.color, isBot: p.isBot, fake: !!p.fake, online: p.isBot || p.fake || p.id === this.me.id || !!this.sock[p.id] })),
      gameKey: this.gameKey, opts: this.opts, botLevel: this.botLevel, match: !!this.match };
  }
  broadcast() {
    const room = this.roomView();
    for (const p of this.players) {
      if (p.isBot || p.fake) continue;
      const msg = this.game ? { t: "table", room, view: this.game.view(p.id), note: this.starterNote }
        : this.rules ? { t: "rules", room, game: this.gameKey, waiting: [...this.rules] } : { t: "lobby", room };
      if (p.id === this.me.id) show(msg); else if (this.sock[p.id]) this.send(this.sock[p.id], msg);
    }
    this.schedule();
  }
  clearTimers() { for (const t of this.timers) clearTimeout(t); this.timers.clear(); this.timerFor = null; }
  later(ms, fn) { const t = setTimeout(() => { this.timers.delete(t); fn(); }, ms); this.timers.add(t); }
  /// コンピューターの番・仮の人の答え・時間切れを仕込む
  schedule() {
    const g = this.game; if (!g || g.isOver) { if (!g) this.clearTimers(); return; }
    // コンピューター（トランプ）
    const t = g.turn, bot = this.players.find(p => p.id === t && p.isBot);
    if (bot && !this.botPending) {
      this.botPending = true;
      this.later(this.gameKey === "doubt" ? 2500 : 1000, () => { this.botPending = false; this.stepBot(t); });
    }
    // 仮の人
    for (const p of this.players.filter(x => x.fake)) {
      const v = g.view(p.id), moment = `${v.party ? tokenOf(v.party) : g.turn + "|" + v.log}`;
      if (this.fakePlans[p.id] === moment) continue;
      this.fakePlans[p.id] = moment;
      this.later(fakeDelay(this.gameKey, v.party?.input, FAST), () => {
        if (this.game !== g) return;
        const a = fakeAction(g, this.gameKey, p.id, this.me.id);
        if (a) { if (v.party && a.t === "submit") a.token = tokenOf(g.view(p.id).party); this.apply(a, p.id); }
        else { delete this.fakePlans[p.id]; }
      });
    }
    // 時間切れ（親の時計で次へ）
    const end = g.view(this.me.id).party?.timerEnd;
    if (end && this.timerFor !== end) {
      this.timerFor = end;
      const wait = Math.max(0, end - Date.now()) + (["contest", "relay"].includes(this.gameKey) ? 2000 : 0);
      this.later(wait, () => { if (this.game === g && g.view(this.me.id).party?.timerEnd === end) this.apply({ t: "next" }, this.me.id); });
    }
  }
  stepBot(t) {
    const g = this.game; if (!g || g.turn !== t) return;
    let ok = false;
    const a = g.botAction(t);
    if (a) { try { g.apply(a, t); ok = true; } catch {} }
    if (!ok && g.turn === t && !g.isOver) { try { g.apply({ t: "pass" }, t); ok = true; } catch {} }
    if (!ok) return;
    if (g.isOver) this.lastRanking = g.ranking;
    this.broadcast();
  }
}

// ---------- 子（入った人） ----------
class Guest {
  constructor(code, name, retries = 0) { this.code = code; this.name = name; this.retries = retries; this.connect(); }
  connect() {
    const ws = this.ws = openSocket(this.code, "guest"); let welcomed = false;
    ws.onmessage = e => {
      const m = JSON.parse(e.data);
      if (m.t === "welcome") { welcomed = true; ws.send(JSON.stringify({ t: "hello", name: this.name, pid: myKey, color: +store.get("moripa.color", 0) })); }
      else if (m.t === "lobby" || m.t === "table" || m.t === "rules") show(m);
      else if (m.t === "roulette") showRoulette(m);
      else if (m.t === "notice") showNotice(m.s);
      else if (m.t === "full") { this.closed = true; error(m.why); }
    };
    ws.onclose = e => {
      if (this.closed) return;
      if (!welcomed && this.retries-- > 0) { setTimeout(() => this.connect(), 1000); return; }   // オンライン対戦：親の部屋ができるのを待つ
      if (!welcomed) { error("部屋が見つからないか、満員です（番号をたしかめてね）"); return; }
      if (e.code === 4000) { error("親が部屋を閉じました。"); return; }
      // 画面が消えた・電波が切れた：自動でつなぎ直す（同じ人として戻る）
      screen = { ...screen, reconnecting: true }; render();
      setTimeout(() => this.connect(), 1500);
    };
  }
  act(a) { if (this.ws.readyState === 1) this.ws.send(JSON.stringify({ t: "act", a })); }
}
document.addEventListener("visibilitychange", () => { if (document.visibilityState === "visible" && guest && guest.ws.readyState > 1 && !guest.closed) guest.connect(); });

function act(a) { if (host) host.apply(a, host.me.id); else if (guest) guest.act(a); }
const myId = () => myKey;
function error(msg) { if (host) { host.clearTimers(); host = null; } if (guest) { guest.closed = true; guest = null; } screen = { phase: "error", msg }; render(); }
let lastToken = null, spotSeen = null;
function show(m) {
  const prev = screen;
  screen = m.t === "lobby" ? { phase: "lobby", room: m.room } : m.t === "rules" ? { phase: "rules", room: m.room, game: m.game, waiting: m.waiting }
    : { phase: "table", room: m.room, view: m.view, note: m.note };
  if (m.t === "table" && prev.phase !== "table") keepAwake();
  render();
}

// ---------- 画面 ----------
/// 画面が変わったときだけ、ふわっと出す（同じ画面の書き直しでは動かさない）
let lastPhase = "", seenPlayers = new Set(), seenOnce = new Set(), overShown = false;
/// 遊びが始まった瞬間の「スタート！」
function startPop() { const d = document.createElement("div"); d.className = "startpop"; d.innerHTML = "<b>スタート！</b>"; document.body.appendChild(d); setTimeout(() => d.remove(), 1200); }
function enterFx() {
  const key = screen.phase === "table" ? "table:" + (screen.view?.game || "") : screen.phase;
  if (key !== lastPhase) {
    app.classList.remove("enter"); void app.offsetWidth; app.classList.add("enter");
    clearTimeout(enterFx.t); enterFx.t = setTimeout(() => app.classList.remove("enter"), 900);   // 同じ画面の書き直しでは動かさない（12/2 モリオ「仮の人を足すたびに再読み込みが入るみたい」）
    if (key.startsWith("table:") && !screen.view?.over) startPop();
    lastPhase = key;
  }
  // 初めて出たものだけ動かす（発表・順位。描き直しでは動かさない）
  app.querySelectorAll("[data-once]").forEach(e => { if (!seenOnce.has(e.dataset.once)) { e.classList.add("fresh"); seenOnce.add(e.dataset.once); } });
  // 勝ち負けが決まった瞬間に紙吹雪
  const v = screen.phase === "table" ? screen.view : null;
  if (v?.over && !overShown) { overShown = true; const w = screen.room?.players.find(p => p.id === v.ranking[0]); if (w) confettiPop(`🏆 ${w.name}${v.party?.winLose ? " たちの勝ち！" : " の勝ち！"}`); }
  if (v && !v.over) overShown = false;
  // 入ってきた人だけポンと出す
  app.querySelectorAll("[data-pid]").forEach(e => { if (!seenPlayers.has(e.dataset.pid)) { e.classList.add("newcomer"); seenPlayers.add(e.dataset.pid); } });
}
/// 画面を書き替える。まるごと作り直さず、変わった所だけ直す（画像を作り直すと一瞬消えて「読み込み直し」に見える。12/2 モリオ）
function paint(html) { morphChildren(app, Object.assign(document.createElement("template"), { innerHTML: html }).content); enterFx(); }
const sameNode = (o, n) => o.nodeType === n.nodeType && o.nodeName === n.nodeName && (o.nodeType !== 1 || ((o.id || "") === (n.id || "") && !o.hasAttribute("data-fx-peek")));
function morphAttrs(o, n) {
  for (const { name } of [...o.attributes]) if (!n.hasAttribute(name)) o.removeAttribute(name);
  for (const { name, value } of [...n.attributes]) if (o.getAttribute(name) !== value) o.setAttribute(name, value);
}
function morphChildren(from, to) {
  const a = [...from.childNodes], b = [...to.childNodes];
  b.forEach((n, i) => {
    const o = a[i];
    if (!o) return from.appendChild(n);
    if (!sameNode(o, n)) return from.replaceChild(n, o);
    if (o.nodeType !== 1) { if (o.nodeValue !== n.nodeValue) o.nodeValue = n.nodeValue; return; }
    const keep = o.hasAttribute("data-keep") && o.getAttribute("data-keep") === n.getAttribute("data-keep");
    morphAttrs(o, n);
    if (o.tagName === "INPUT" || o.tagName === "TEXTAREA") {
      if (document.activeElement !== o) { if (o.type === "checkbox" || o.type === "radio") o.checked = n.hasAttribute("checked"); else if (o.value !== (n.getAttribute("value") ?? n.textContent ?? "")) o.value = n.getAttribute("value") ?? (o.tagName === "TEXTAREA" ? n.textContent : ""); }
      return;
    }
    if (keep) return;   // 中身をあとで作るもの（QR など）は、印が同じならそのまま
    morphChildren(o, n);
  });
  for (let i = a.length - 1; i >= b.length; i--) a[i].remove();
}
function render() {
  const s = screen;
  if (s.phase === "solo") return;
  setBackground(s.phase === "table" ? s.view : null);
  let html = "";
  if (s.phase === "top") return renderTop();
  if (s.phase === "match") return renderMatch();
  if (s.phase === "connecting") html = `${logo()}<p class="wait">つないでいます…</p>`;
  else if (s.phase === "error") html = `${logo()}<div class="card"><p class="err">${esc(s.msg)}</p><button class="btn" id="home">はじめにもどる</button></div>`;
  else if (s.phase === "lobby") return renderLobby(s.room);
  else if (s.phase === "rules") return renderRules(s);
  else if (s.phase === "table") return renderTable(s);
  paint(html + noticeBar());
  const h = document.getElementById("home"); if (h) h.onclick = () => { location.href = location.pathname; };
}
const logo = (small = false) => `<h1 class="logo ${small ? "small" : ""}"><img src="assets/logo.png" alt="もりもりパーティーゲーム（もりパ）" width="1000" height="367"></h1>`;
/// 遊びの絵（アプリのルール絵の1枚目。イロハ）
const THUMB = { contest: "relay", match: "sync", compat: "sync" };
const thumb = key => `<img class="gthumb" src="assets/rules/${THUMB[key] || key}.png" alt="" loading="lazy">`;
/// 遊びの背景（アプリと同じ絵。人狼は夜と昼で別）
const BG = { babanuki: "baba", free: "trump", relay: "relaydraw", story: "itsudoko", match: "sync", compat: "sync", contest: "relaydraw" };
function setBackground(v) {
  let n = "top";
  if (v) n = v.game === "werewolf" ? ((v.party?.phase || "").includes("夜") || !v.party ? "jinronight" : "jinroday") : (BG[v.game] || v.game);
  document.documentElement.style.setProperty("--bgimg", `url("assets/bg/${n}_${isDark() ? "D" : "L"}.jpg")`);
}
const noticeBar = () => (notice ? `<div class="toast">${esc(notice)}</div>` : "") + (screen.reconnecting ? `<div class="toast">つなぎ直しています…</div>` : "");

// ---------- 遊び方（初めて開いたときだけ。アプリの GuideView と同じ形。12/2 モリオ「サイトを開いた時に、遊び方を出す」） ----------
const GUIDE = [
  ["その場のみんなの\nスマホで遊ぶ", "アプリはいりません。\nスマホでもパソコンでも、URL を開くだけ", ""],
  ["1人が「部屋を作る」\nみんなは QR で入る", "QR を読むか、送られた URL を開けば\n同じ部屋に入れます", ""],
  ["遊びを選んで\n「はじめる」", "司会はおまかせ。\nみんなは遊ぶだけ", "ひとりで試すなら「練習用の仮の人」を足してね。\n知らない人と遊ぶなら「みんなと遊ぶ」"],
];
function showGuide() {
  const d = document.createElement("div"); d.className = "guide"; let page = 0;
  const draw = () => {
    d.innerHTML = `<div class="gskip">${page < GUIDE.length - 1 ? `<button id="gskip">スキップ</button>` : ""}</div>
      <div class="gslides" id="gslides">${GUIDE.map(([t, l, n], i) => `<section class="gslide"><h2>${esc(t).replace(/\n/g, "<br>")}</h2><p class="glead">${esc(l).replace(/\n/g, "<br>")}</p>
        <div class="gimg"><img src="assets/guide/guide_${i + 1}.jpg" alt=""></div>${n ? `<p class="gnote">${esc(n).replace(/\n/g, "<br>")}</p>` : ""}</section>`).join("")}</div>
      <div class="gdots">${GUIDE.map((_, i) => `<i class="${i === page ? "on" : ""}"></i>`).join("")}</div>
      <button class="gnext" id="gnext">${page < GUIDE.length - 1 ? "次へ" : "はじめる"}</button>`;
    const sl = d.querySelector("#gslides"); sl.scrollLeft = page * sl.clientWidth;
    sl.onscroll = () => { const p = Math.round(sl.scrollLeft / sl.clientWidth); if (p !== page) { page = p; d.querySelectorAll(".gdots i").forEach((x, k) => x.classList.toggle("on", k === page)); d.querySelector("#gnext").textContent = page < GUIDE.length - 1 ? "次へ" : "はじめる"; const sk = d.querySelector(".gskip"); sk.innerHTML = page < GUIDE.length - 1 ? `<button id="gskip">スキップ</button>` : ""; const b = d.querySelector("#gskip"); if (b) b.onclick = finish; } };
    d.querySelector("#gnext").onclick = () => { if (page < GUIDE.length - 1) { page++; sl.scrollTo({ left: page * sl.clientWidth, behavior: "smooth" }); } else finish(); };
    const b = d.querySelector("#gskip"); if (b) b.onclick = finish;
  };
  const finish = () => { store.set("moripa.guideShown", "1"); d.remove(); };
  document.body.appendChild(d); draw();
}

// ---------- 見た目の設定（自動・明るい・暗い）と音 ----------
function themeMode() { return store.get("moripa.theme", "auto"); }
function isDark() { const m = themeMode(); return m === "dark" || (m === "auto" && matchMedia("(prefers-color-scheme: dark)").matches); }
function applyTheme() { const m = themeMode(); if (m === "auto") delete document.documentElement.dataset.theme; else document.documentElement.dataset.theme = m; }
applyTheme();
function showSettings() {
  const d = document.createElement("div"); d.className = "sheet";
  const draw = () => {
    const m = themeMode(), snd = store.get("moripa.sound", "1") !== "0";
    d.innerHTML = `<div class="sheetbox"><div class="row between"><h2>設定</h2><button class="mini wide" id="sclose">閉じる</button></div>
      <div class="card"><b>見た目</b><div class="seg">${[["auto", "スマホに合わせる"], ["light", "ライト"], ["dark", "ダーク"]].map(([v, l]) => `<button class="${m === v ? "on" : ""}" data-theme="${v}">${l}</button>`).join("")}</div></div>
      <div class="card"><label class="toggle"><span>効果音（テッテレー・ブッブー）</span><input type="checkbox" id="snd" ${snd ? "checked" : ""}></label></div>
      <div class="card"><button class="linkbtn" id="showguide">📖 遊び方をもう一度見る</button></div>
      <p class="note">遊びのやりとりは、つなぐためだけの中継（Cloudflare）を通ります。中継は中身を保存しません。名前・答え・絵は、その部屋の人にだけ届き、遊び終われば残りません。アカウント登録はいりません。ほかの会社の広告はありません（MORK STUDIO のアプリの案内だけ）。<br>サイトの使われ方は Google アナリティクスで数えています（名前・答え・絵は送りません）。<br>© MORK STUDIO</p></div>`;
    d.querySelector("#sclose").onclick = () => d.remove();
    d.onclick = e => { if (e.target === d) d.remove(); };
    d.querySelectorAll("[data-theme]").forEach(b => b.onclick = () => { store.set("moripa.theme", b.dataset.theme); applyTheme(); render(); draw(); });
    d.querySelector("#snd").onchange = e => setSound(e.target.checked);
    d.querySelector("#showguide").onclick = () => { d.remove(); showGuide(); };
  };
  document.body.appendChild(d); draw();
}

// ---------- MORK STUDIO のほかのアプリ（12/2 モリオ「駅間とてくてくと日報の広告を」）----------
// App Store の ct＝どこから来たか（App Store Connect の App アナリティクスの「キャンペーン」に出る）。pt＝提供元の番号（App Store Connect で確かめて入れる）
const STORE_PT = "129773337";   // App Store Connect の提供元の番号（12/2 確かめた）
const PROMOS = [
  { app: "ekikan", name: "駅間アラーム", catch: "降りる駅の手前で、イヤホンにだけアラーム。寝過ごし防止に", icon: "assets/promo/ekikan-icon.png", store: "6833436198" },
  { app: "tekuteku", name: "てくてくダイヤリー", catch: "歩いた歩数と行った場所が、カレンダーと日記に自動で残る", icon: "assets/promo/tekuteku-icon.jpg", store: "6834400667" },
  { app: "nippo", name: "てくてく営業日報", catch: "予定と移動から、日報の下書き。見て直して送るだけ", icon: "assets/promo/nippo-icon.png", store: "6841345499" },
];
const storeURL = (p, place) => `https://apps.apple.com/jp/app/id${p.store}?${STORE_PT ? `pt=${STORE_PT}&` : ""}ct=moripa_web_${place}&mt=8`;
function promoHTML(place, list = PROMOS) {
  return `<div class="promos">${list.map(p => `<a class="promo" href="${storeURL(p, place)}" target="_blank" rel="noopener" data-promo="${p.app}" data-place="${place}">
    <img src="${p.icon}" alt="" width="52" height="52" loading="lazy"><span class="grow"><span class="ios">iPhone</span><b>${esc(p.name)}</b><small>${esc(p.catch)}</small></span><img class="badge" src="assets/promo/app-store-badge-ja.svg" alt="App Store からダウンロード" width="96" height="32"></a>`).join("")}</div>`;
}
// 押されたら Google アナリティクスに「どの宣伝を・どこで」押したかを送る
document.addEventListener("click", e => {
  const a = e.target.closest?.("[data-promo]"); if (!a) return;
  try { window.gtag?.("event", "promo_click", { app: a.dataset.promo, place: a.dataset.place, transport_type: "beacon" }); } catch {}
}, true);
let promoTurn = 0;
const onePromo = place => promoHTML(place, [PROMOS[promoTurn++ % PROMOS.length]]);

/// いま人気（アプリの PopularCard）
const POPULAR = [["werewolf", "🌙", "#A88BFF"], ["contest", "🎨", "#F2C94C"], ["daifugo", "♠️", "#FF7FAA"]];
function renderTop() {
  const code = (Q.get("r") || "").toUpperCase();
  // 初めて開いた人に遊び方。部屋の QR・URL から来た人は、すぐ部屋に入れるよう出さない
  if (!code && !Q.get("noguide") && !store.get("moripa.guideShown", "") && !document.querySelector(".guide")) setTimeout(showGuide, 50);
  const myColor = +store.get("moripa.color", 0);
  const name = store.get("moripa.name", "");
  paint(`
    <div class="homebar">${soundBtnHTML()}<button class="sndbtn" id="settings" aria-label="設定"><svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z"/></svg></button></div>
    <div class="homelogo"><img src="assets/logo.png" alt="もりもりパーティーゲーム（もりパ）" width="1000" height="367"></div>
    <p class="tagline">アプリなしで、目の前のみんなと。</p>
    <div class="chips left"><span>URL を開くだけ</span><span>16人までつながる</span><span>ルールは絵で</span></div>
    <div class="namecard">
      <div class="row">${face({ name: name || "？", color: myColor }, 46)}<label class="grow namefield" for="name"><small class="sub">あなたの名前（押して変えられます）</small><span class="nameinput"><input id="name" type="text" maxlength="10" placeholder="名前を入れてね" value="${esc(name)}" autocomplete="nickname"><svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4z"/></svg></span></label></div>
      <div class="colors">${COLORS.map((c, i) => `<button class="dot ${i === myColor ? "on" : ""}" data-color="${i}" style="background:${c}" aria-label="色 ${i + 1}"></button>`).join("")}</div>
    </div>
    ${code ? `<div class="card center"><div class="sub">入る部屋</div><div class="code">${esc(code)}</div><button class="btn" id="join">この部屋に入る</button></div>` : `
      <button class="btn" id="create">部屋を作る<small>QR を見せて、みんなを呼ぶ</small></button>
      <button class="btn ghost" id="joinopen">部屋に入る<small>部屋の番号を入れる・送られた URL を開く</small></button>
      <div class="card hidden" id="joinbox"><div class="sub">部屋の番号（4文字）</div>
        <div class="row"><input id="code" type="text" maxlength="4" placeholder="ABCD" autocapitalize="characters"><button class="btn small" id="join">入る</button></div></div>
      <button class="btn online" id="online">みんなと遊ぶ（オンライン）<small>トランプで、知らない人と対戦</small></button>
      <button class="btn ghost" id="solo">1台で遊ぶ<small>1台を回して遊ぶ・何人でも</small></button>
      <button class="soloentry" id="tools"><span>🎲</span><span><b>道具</b><small>サイコロ・くじ・ルーレット</small></span></button>
      <h3 class="poptitle">いま人気</h3>
      <div class="popular">${POPULAR.map(([k, e, tint]) => `<button class="poptile" data-pop="${k}" style="--tint:${tint}"><span class="pe">${e}</span><b>${esc(gameName(k))}</b><small>${people(k).replace("・人だけ", "")}</small></button>`).join("")}</div>`}
    <p class="center"><button class="linkbtn" id="howto">📖 遊び方</button></p>
    ${code ? "" : `<h3 class="poptitle">MORK STUDIO の iPhone アプリ</h3>${promoHTML("home")}`}
    <p class="note">部屋を作った人のスマホが進行役です。遊んでいる間は画面を閉じないでね。ネットが必要です。<br>© MORK STUDIO</p>`);
  const nameOf = () => { const i = document.getElementById("name"), n = i.value.trim(); if (!n) { i.focus(); i.classList.add("need"); showNotice("名前を入れてね"); return null; } store.set("moripa.name", n); return n; };
  const backTop = () => { screen = { phase: "top" }; render(); };
  const on = (id, f) => { const e = document.getElementById(id); if (e) e.onclick = f; };
  on("settings", showSettings); on("howto", showGuide);
  document.getElementById("name").oninput = e => { const v = e.target.value.trim(); store.set("moripa.name", v); const f = app.querySelector(".namecard .face"); if (f) f.textContent = v.slice(0, 1) || "？"; };
  app.querySelectorAll("[data-color]").forEach(b => b.onclick = () => { store.set("moripa.color", b.dataset.color); render(); });
  on("joinopen", () => { document.getElementById("joinbox").classList.toggle("hidden"); document.getElementById("code").focus(); });
  on("online", () => { screen = { phase: "match" }; render(); });
  on("solo", () => { screen = { phase: "solo" }; openSolo("menu", backTop); });
  on("tools", () => { screen = { phase: "solo" }; openSolo("tools", backTop); });
  on("create", () => { const n = nameOf(); if (!n) return; screen = { phase: "connecting" }; render(); host = new Host(n); });
  app.querySelectorAll("[data-pop]").forEach(b => b.onclick = () => { const n = nameOf(); if (!n) return; screen = { phase: "connecting" }; render(); host = new Host(n); host.gameKey = b.dataset.pop; lobbyTab = gameInfo(b.dataset.pop)?.category; });
  on("join", () => {
    const n = nameOf(); if (!n) return;
    const k = (code || document.getElementById("code").value).trim().toUpperCase();
    if (k.length !== 4) return;
    try { sessionStorage.setItem("moripa.room", k); } catch {}
    screen = { phase: "connecting" }; render(); guest = new Guest(k, n);
  });
  // 読み込み直した・画面が戻った：入っていた部屋なら、そのまま入り直す
  let was = ""; try { was = sessionStorage.getItem("moripa.room") || ""; } catch {}
  if (code && was === code && store.get("moripa.name", "")) document.getElementById("join").click();
}

// ---------- みんなと遊ぶ（オンライン対戦）：遊びを選ぶ → 待つ → そろったら同じ部屋へ ----------
const MATCH_GAMES = ["daifugo", "doubt", "pageone", "sevenbridge", "babanuki"];
let matchSock = null, matchTimer = null;
function renderMatch() {
  const m = screen;
  if (!m.game) {
    paint(`${logo(true)}<h2>みんなと遊ぶ</h2><p class="sub">遊びを選ぶと、同じ遊びを待っている人と自動で同じ部屋に入ります。30秒で人がそろわなければ、コンピューターが入って始まります。名前は自動でつきます。</p>
      <div class="list">${MATCH_GAMES.map(k => `<button class="game" data-mgame="${k}">${thumb(k)}<span class="gtext"><b>${esc(gameName(k))}</b><small>${esc(gameInfo(k).note)}</small><em>4人で対戦</em></span></button>`).join("")}</div>
      <button class="btn ghost" id="home">もどる</button>${noticeBar()}`);
    app.querySelectorAll("[data-mgame]").forEach(b => b.onclick = () => searchMatch(b.dataset.mgame));
    document.getElementById("home").onclick = () => { screen = { phase: "top" }; render(); };
    return;
  }
  const left = Math.max(0, 30 - Math.floor((Date.now() - m.since) / 1000));
  paint(`${logo(true)}<div class="card center"><div class="big">🔎</div><h2>${esc(gameName(m.game))} の相手をさがしています…</h2>
    <p class="stitle">${m.n ?? 1} / ${m.size ?? 4} 人</p><p class="sub">あと ${left} 秒でそろわなければ、コンピューターが入って始まります</p>
    <p class="sub">あなたの名前：<b>${esc(m.name)}</b></p></div><button class="btn ghost" id="cancel">やめる</button>${noticeBar()}`);
  document.getElementById("cancel").onclick = () => { clearInterval(matchTimer); try { matchSock?.close(); } catch {} matchSock = null; screen = { phase: "match" }; render(); };
}
function searchMatch(game) {
  const name = autoName();
  screen = { phase: "match", game, name, since: Date.now(), n: 1, size: 4 }; render();
  const ws = matchSock = new WebSocket(`${RELAY}/match?game=${game}`);
  clearInterval(matchTimer); matchTimer = setInterval(() => { if (screen.phase === "match" && screen.game) render(); }, 1000);
  ws.onmessage = e => {
    const m = JSON.parse(e.data);
    if (m.t === "count") { screen.n = m.n; screen.size = m.size; render(); }
    if (m.t === "host" || m.t === "join") {
      clearInterval(matchTimer); matchSock = null; screen = { phase: "connecting" }; render();
      if (m.t === "host") host = new Host(name, { code: m.code, game: m.game, humans: m.humans, size: m.size });
      else guest = new Guest(m.code, name, 8);
    }
  };
  ws.onclose = () => { if (matchSock === ws) { clearInterval(matchTimer); matchSock = null; error("待合所との接続が切れました。もう一度さがしてね。"); } };
}

// ---------- はじめる前のルール（アプリの RulesGateView・RuleCards） ----------
const ROLE_KEY = { wolf: "人狼", villager: "村人", seer: "占い師", medium: "霊媒師", knight: "騎士", madman: "狂人" };
function ruleCards(key, opts, players) {
  return (RULES[key] || []).filter(([, , when]) => {
    if (when === "always") return true;
    let m = when.match(/daifugo\("(\w+)"\)/); if (m) return !opts?.daifugo || opts.daifugo[m[1]] !== false;
    m = when.match(/role\("(\w+)"\)/); if (m) { const r = Werewolf.roles(players, opts?.werewolf); return (r.roles || []).includes(ROLE_KEY[m[1]] || m[1]); }
    return true;
  });
}
function renderRules(s) {
  setBackground(null);
  const cards = ruleCards(s.game, s.room.opts, s.room.players.length), me = myId(), mine = s.waiting.includes(me);
  const others = s.waiting.filter(id => id !== me).map(id => s.room.players.find(p => p.id === id)?.name).filter(Boolean);
  paint(`<div class="rulesgate"><h2>${esc(gameName(s.game))}のルール</h2><p class="sub">左右にめくって読んでね</p>
    <div class="rulecards big">${cards.map(([img, text], i) => `<figure class="rulecard"><img src="assets/rules/full/${img}.png" alt=""><figcaption><b>${i + 1}</b>${esc(text)}</figcaption></figure>`).join("")}</div>
    <div class="dots">${cards.map((_, i) => `<i class="${i ? "" : "on"}"></i>`).join("")}</div>
    ${mine ? `<button class="btn" id="ready">わかった</button>` : `<p class="wait"><span class="spin"></span>${esc(others.length ? others.join("・") + " が読んでいます" : "まもなく始まります")}</p>`}
    ${host ? `<button class="linkbtn" id="skiprules">待たずに始める</button>` : ""}</div>${noticeBar()}`);
  const rc = app.querySelector(".rulecards"); rc.onscroll = () => { const i = Math.round(rc.scrollLeft / rc.clientWidth); app.querySelectorAll(".dots i").forEach((d, k) => d.classList.toggle("on", k === i)); };
  const r = document.getElementById("ready"); if (r) r.onclick = () => act({ t: "ready" });
  const sk = document.getElementById("skiprules"); if (sk) sk.onclick = () => act({ t: "skipRules" });
}
/// 子が部屋を抜ける（12/2 モリオ「子の端末からもゲームを抜ける選択を小さく」）
function confirmLeave() {
  const d = document.createElement("div"); d.className = "sheet";
  d.innerHTML = `<div class="sheetbox center"><h2>部屋を抜ける？</h2><p class="sub">いま遊んでいる途中なら、みんなは待合室に戻ります。</p>
    <button class="btn" id="leaveyes">抜ける</button><button class="btn ghost" id="leaveno">続ける</button></div>`;
  document.body.appendChild(d);
  d.onclick = e => { if (e.target === d) d.remove(); };
  d.querySelector("#leaveno").onclick = () => d.remove();
  d.querySelector("#leaveyes").onclick = () => { d.remove(); leaveRoom(); };
}
/// 親が部屋を閉じてトップへ（入っていた人には「親が部屋を閉じました」）
function confirmClose() {
  const others = host ? host.players.filter(p => !p.isBot && !p.fake && p.id !== host.me.id).length : 0;
  if (!others) { closeRoom(); return; }
  const d = document.createElement("div"); d.className = "sheet";
  d.innerHTML = `<div class="sheetbox center"><h2>部屋を閉じる？</h2><p class="sub">入っている ${others} 人も、部屋から出ます。</p>
    <button class="btn" id="closeyes">閉じる</button><button class="btn ghost" id="closeno">やめておく</button></div>`;
  document.body.appendChild(d);
  d.onclick = e => { if (e.target === d) d.remove(); };
  d.querySelector("#closeno").onclick = () => d.remove();
  d.querySelector("#closeyes").onclick = () => { d.remove(); closeRoom(); };
}
function closeRoom() {
  if (host) { host.clearTimers(); const ws = host.ws; host = null; try { ws.onclose = null; ws.close(1000, "closed"); } catch {} }
  try { sessionStorage.removeItem("moripa.room"); } catch {}
  fxReset(); prevView = null;
  screen = { phase: "top" }; history.replaceState(null, "", location.pathname); render();
}
function leaveRoom() {
  if (guest) { try { guest.act({ t: "leave" }); } catch {} guest.closed = true; setTimeout(() => { try { guest?.ws.close(); } catch {} guest = null; }, 300); }
  try { sessionStorage.removeItem("moripa.room"); } catch {}
  fxReset(); prevView = null;
  screen = { phase: "top" }; history.replaceState(null, "", location.pathname); render();
}

/// 遊び中にルールを見る（アプリの RuleSheet）
function showRuleSheet(key, room) {
  const cards = ruleCards(key, room.opts, room.players.length);
  const d = document.createElement("div"); d.className = "sheet";
  d.innerHTML = `<div class="sheetbox"><div class="row between"><h2>${esc(gameName(key))}のルール</h2><button class="mini wide" id="sclose">とじる</button></div>
    <div class="rulecards big">${cards.map(([img, text], i) => `<figure class="rulecard"><img src="assets/rules/full/${img}.png" alt=""><figcaption><b>${i + 1}</b>${esc(text)}</figcaption></figure>`).join("")}</div>
    <div class="dots center">${cards.map((_, i) => `<i class="${i ? "" : "on"}"></i>`).join("")}</div></div>`;
  document.body.appendChild(d);
  d.querySelector("#sclose").onclick = () => d.remove(); d.onclick = e => { if (e.target === d) d.remove(); };
  const rc = d.querySelector(".rulecards"); rc.onscroll = () => { const i = Math.round(rc.scrollLeft / rc.clientWidth); d.querySelectorAll(".dots i").forEach((x, k) => x.classList.toggle("on", k === i)); };
}
/// 順番を決めるルーレット（アプリの RouletteOverlay）
function showRoulette(m) {
  const n = Math.max(m.players.length, 1), slice = 360 / n, wi = Math.max(0, m.players.findIndex(p => p.id === m.winner));
  const grad = m.players.map((p, i) => `${COLORS[p.color % COLORS.length]} ${i * slice}deg ${(i + 1) * slice}deg`).join(",");
  const d = document.createElement("div"); d.className = "roulette";
  d.innerHTML = `<div class="rarrow">▼</div><div class="rbox"><div class="rwheel" style="background:conic-gradient(${grad})">${m.players.map((p, i) => `<span style="transform:rotate(${(i + 0.5) * slice}deg) translateY(-90px)">${esc(p.name)}</span>`).join("")}</div>
    <div class="rhub">くるくる</div></div><div class="rtext">順番を決めています…</div>`;
  document.body.appendChild(d);
  const w = d.querySelector(".rwheel");
  requestAnimationFrame(() => { w.style.transform = `rotate(${360 * 5 - (wi + 0.5) * slice}deg)`; });
  setTimeout(() => { d.querySelector(".rtext").textContent = `最初は ${m.players[wi]?.name ?? ""} から！`; }, 2600);
  setTimeout(() => d.remove(), 3500);
}

let lobbyTab = null;
function renderLobby(room) {
  if (prevView) { fxReset(); prevView = null; }
  const isHost = !!host, g = gameInfo(room.gameKey);
  if (room.match) {
    paint(`<div class="backrow"><button class="backbtn" id="lobbyback" aria-label="トップへ戻る">‹</button></div>${logo(true)}<div class="card center"><div class="big">🤝</div><h2>${esc(g?.name ?? "")}</h2><p class="sub">みんながそろったら始まります</p>
      <div class="players" style="justify-content:center">${room.players.map(p => `<div class="chip" data-pid="${esc(p.id)}">${face(p)}<span>${esc(p.name)}</span></div>`).join("")}</div></div>${noticeBar()}`);
    document.getElementById("lobbyback").onclick = isHost ? confirmClose : confirmLeave;
    return;
  }
  lobbyTab ||= g?.category ?? "トランプ";
  const url = location.origin + location.pathname + "?r=" + room.code;
  const humans = room.players.filter(p => !p.isBot).length;
  paint(`
    <div class="backrow"><button class="backbtn" id="lobbyback" aria-label="トップへ戻る">‹</button></div>
    <div class="roombanner" data-once="banner:${esc(room.code)}"><span class="dec">🎉</span><span class="dec">🎈</span><span class="dec">✨</span><span class="dec">🎊</span><span class="dec">⭐️</span><span class="dec">🎈</span>
      <b>${isHost ? "部屋を作ったよ！" : "部屋に入ったよ！"}</b><small>${isHost ? "みんなを呼ぼう。QR か URL で入れます" : "親が遊びを選ぶのを待とう"}</small></div>
    <div class="card center">
      <div class="sub">部屋の番号</div><div class="code">${esc(room.code)}</div>
      <div class="qrframe"><span>✨</span><span>⭐️</span><span>💫</span><span>✨</span><div id="qr" data-keep="${esc(room.code)}"></div></div>
      <p class="sub">カメラで QR を読むか、URL を送ってね</p>
      <button class="btn ghost" id="share">URL を送る</button>
      <button class="btn ghost" id="copy">URL をコピー</button>
    </div>
    <h2>入った人（${room.players.length}/${MAX_PLAYERS}）</h2>
    <div class="players">${room.players.map(p => `<div class="chip ${p.online ? "" : "off"}" data-pid="${esc(p.id)}">${face(p)}<span>${esc(p.name)}${p.id === room.hostId ? "（親）" : ""}</span></div>`).join("")}</div>
    ${isHost ? `
      <h2>遊び</h2>
      <div class="tabs">${CATEGORIES.map(c => `<button class="tab ${c === lobbyTab ? "on" : ""}" data-tab="${c}">${c}</button>`).join("")}</div>
      <div class="list">${gamesIn(lobbyTab).map(x => `<button class="game ${x.key === room.gameKey ? "on" : ""}" data-game="${x.key}">
        ${thumb(x.key)}<span class="gtext"><b>${esc(x.name)}</b><small>${esc(x.note)}</small><em>${people(x.key)}</em></span></button>`).join("")}</div>
      ${optionsHTML(room)}
      <div class="card">
        ${g?.bots ? `<div class="row between"><span>コンピューターを足す</span><span class="row"><button class="mini" id="botminus">−</button><b>${room.players.filter(p => p.isBot).length}人</b><button class="mini" id="botplus">＋</button></span></div>` : ""}
        <div class="row between"><span>🧪 練習用の仮の人<small class="sub block">ひとりで中身を確かめる用。答えは自動</small></span><span class="row"><button class="mini" id="fakeminus">−</button><b>${room.players.filter(p => p.fake).length}人</b><button class="mini" id="fakeplus">＋</button></span></div>
      </div>
      <button class="btn" id="start">はじめる（${esc(g?.name ?? "")}）</button>` : `
      <div class="card row">${g ? thumb(g.key) : ""}<div><b>${esc(g?.name ?? "")}</b><p class="sub">${esc(g?.note ?? "")}</p></div></div>
      <p class="wait">親が遊びを選んで「はじめる」を押すのを待っています…</p>
      <p class="center"><button class="quitbtn small" id="leavelobby">部屋を抜ける</button></p>`}
    ${noticeBar()}`);
  const qrBox = document.getElementById("qr"); if (qrBox && !qrBox.firstChild) try { const q = qrcode(0, "M"); q.addData(url); q.make(); qrBox.innerHTML = q.createSvgTag({ cellSize: 5, margin: 2 }); } catch {}
  document.getElementById("copy").onclick = async () => {
    try { await navigator.clipboard.writeText(url); showNotice("URL をコピーしました"); }
    catch { const t = document.createElement("textarea"); t.value = url; document.body.appendChild(t); t.select(); try { document.execCommand("copy"); showNotice("URL をコピーしました"); } catch { showNotice(url); } t.remove(); }
  };
  document.getElementById("share").onclick = async () => {
    try { if (navigator.share) await navigator.share({ title: "もりパ", text: "もりパの部屋 " + room.code, url }); else { await navigator.clipboard.writeText(url); showNotice("URL をコピーしました"); } } catch {}
  };
  const ll = document.getElementById("leavelobby"); if (ll) ll.onclick = confirmLeave;
  const lb = document.getElementById("lobbyback"); if (lb) lb.onclick = isHost ? confirmClose : confirmLeave;
  if (!isHost) return;
  app.querySelectorAll("[data-tab]").forEach(b => b.onclick = () => { lobbyTab = b.dataset.tab; render(); });
  app.querySelectorAll("[data-game]").forEach(b => b.onclick = () => host.setGame(b.dataset.game));
  const on = (id, f) => { const e = document.getElementById(id); if (e) e.onclick = f; };
  on("botplus", () => host.addBot()); on("botminus", () => host.removeLast(p => p.isBot));
  on("fakeplus", () => host.addFake()); on("fakeminus", () => host.removeLast(p => !!p.fake));
  on("start", () => host.start());
  bindOptions(room);
}

/// 遊びごとの設定（親だけ）
function optionsHTML(room) {
  const o = room.opts, k = room.gameKey;
  if (k === "daifugo") return `<div class="card"><b>地方ルール</b>${DAIFUGO_RULE_LABELS.map(([key, label, note]) => `<label class="toggle"><span>${esc(label)}<small class="sub block">${esc(note)}</small></span><input type="checkbox" data-drule="${key}" ${o.daifugo[key] ? "checked" : ""}></label>`).join("")}</div>`;
  if (k === "werewolf") {
    const w = o.werewolf;
    return `<div class="card"><b>役職</b>
      <label class="toggle"><span>人数に合わせておまかせ</span><input type="checkbox" data-wrule="auto" ${w.auto ? "checked" : ""}></label>
      ${w.auto ? `<p class="sub">${esc(Werewolf.rolesFor(room.players.filter(p => !p.isBot).length).join("・"))}</p>` : `
        <div class="row between"><span>人狼の数</span><span class="row"><button class="mini ${w.wolves === 1 ? "on" : ""}" data-wolves="1">1</button><button class="mini ${w.wolves === 2 ? "on" : ""}" data-wolves="2">2</button></span></div>
        ${Werewolf.labels.map(([label, key]) => `<label class="toggle"><span>${label}</span><input type="checkbox" data-wrule="${key}" ${w[key] ? "checked" : ""}></label>`).join("")}`}</div>`;
  }
  if (k === "match") return `<div class="card"><b>お題</b><div class="seg"><button class="${o.matchRomance ? "on" : ""}" data-romance="1">💘 恋愛寄り</button><button class="${o.matchRomance ? "" : "on"}" data-romance="0">🤝 友だち寄り</button></div></div>`;
  if (k === "contest") return `<div class="card"><b>お題を自分で入れる（なくてもよい）</b>
    <div class="tags">${o.contestTopics.map((t, i) => `<span class="tag">${esc(t)}<button data-deltopic="${i}">×</button></span>`).join("")}</div>
    <div class="row"><input id="topic" type="text" maxlength="20" placeholder="例：部長の顔"><button class="btn ghost small" id="addtopic">足す</button></div></div>`;
  if (!ORDERLESS.has(k)) return `<div class="card"><b>2回目からの順番</b><div class="seg">${[["loserFirst", "負けた人から"], ["winnerFirst", "勝った人から"], ["nextOfPrevious", "次の人"], ["rouletteEveryTime", "毎回ランダム"]].map(([v, l]) => `<button class="${o.orderRule === v ? "on" : ""}" data-order="${v}">${l}</button>`).join("")}</div></div>`;
  return "";
}
function bindOptions(room) {
  const o = host.opts, re = () => host.broadcast();
  app.querySelectorAll("[data-drule]").forEach(i => i.onchange = () => { o.daifugo[i.dataset.drule] = i.checked; re(); });
  app.querySelectorAll("[data-wrule]").forEach(i => i.onchange = () => { o.werewolf[i.dataset.wrule] = i.checked; re(); });
  app.querySelectorAll("[data-wolves]").forEach(b => b.onclick = () => { o.werewolf.wolves = +b.dataset.wolves; re(); });
  app.querySelectorAll("[data-romance]").forEach(b => b.onclick = () => { o.matchRomance = b.dataset.romance === "1"; re(); });
  app.querySelectorAll("[data-order]").forEach(b => b.onclick = () => { o.orderRule = b.dataset.order; re(); });
  app.querySelectorAll("[data-deltopic]").forEach(b => b.onclick = () => { o.contestTopics.splice(+b.dataset.deltopic, 1); re(); });
  const add = document.getElementById("addtopic");
  if (add) add.onclick = () => { const i = document.getElementById("topic"), t = i.value.trim(); if (t && o.contestTopics.length < 5) { o.contestTopics.push(t); re(); } };
}

// ---------- 遊んでいる画面 ----------
let tick = null;
let prevView = null;
const fxCtx = room => ({ me: myId(), isHost: !!host, players: room.players, gameName, act, tokenOf, rerender: () => render() });
function renderTable(s) {
  clearInterval(tick);
  const v = s.view, room = s.room, isHost = !!host;
  const top = `<div class="gbar"><b>${esc(gameName(v.game))}</b>${v.party && v.party.rounds > 1 ? `<span class="sub">${v.party.round}/${v.party.rounds}</span>` : ""}
    <span class="grow"></span><span id="clock" class="clock"></span>${isHost ? `<button class="quitbtn" id="quit">✕ やめる</button>` : `<button class="quitbtn small" id="leavegame">抜ける</button>`}${soundBtnHTML()}<button class="morebtn" id="rulesbtn" aria-label="ルール">…</button></div>`;
  let body;
  if (v.party) body = partyHTML(v, room, isHost);
  else body = renderCards(v, room, { act, isHost, me: myId(), esc, face, reach: id => reachBadgeHTML(v, id) });
  paint(top + body + overHTML(v, room, isHost) + noticeBar());
  const q = document.getElementById("quit"); if (q) q.onclick = () => host.backToLobby();
  const rb = document.getElementById("rulesbtn"); if (rb) rb.onclick = () => showRuleSheet(v.game, room);
  const lg = document.getElementById("leavegame"); if (lg) lg.onclick = confirmLeave;
  if (v.party) bindParty(v);
  else if (renderCards.bind) renderCards.bind(v, room, { act, isHost, me: myId() });
  try { fxOnView(prevView, v, fxCtx(room)); } catch (e) { console.error(e); }
  prevView = v;
  const again = document.getElementById("again"); if (again) again.onclick = () => { host.backToLobby(); };
  const re = document.getElementById("rematch"); if (re) re.onclick = () => { host.backToLobby(); host.matchStart(); };
  const lv = document.getElementById("leave"); if (lv) lv.onclick = () => { if (host) { host.clearTimers(); try { host.ws.close(); } catch {} host = null; } if (guest) { guest.closed = true; try { guest.ws.close(); } catch {} guest = null; } try { sessionStorage.removeItem("moripa.room"); } catch {} screen = { phase: "top" }; history.replaceState(null, "", location.pathname); render(); };
  const end = v.party?.timerEnd;
  if (end) { const c = document.getElementById("clock"), upd = () => { const left = Math.max(0, Math.ceil((end - Date.now()) / 1000)); c.textContent = `${Math.floor(left / 60)}:${String(left % 60).padStart(2, "0")}`; c.classList.toggle("hot", left <= 10); }; upd(); tick = setInterval(upd, 250); }
}
function overHTML(v, room, isHost) {
  if (!v.over) return "";
  const by = id => room.players.find(p => p.id === id) || { name: "?", color: 0 };
  const sc = v.party?.scores || {}, winLose = v.party?.winLose;
  return `<div class="card result" data-once="result:${esc(room.code)}:${v.ranking.join("")}"><div class="big">🏆</div><h2 class="center">${esc(by(v.ranking[0]).name)} ${winLose ? "たちの勝ち！" : "の勝ち！"}</h2>
    ${v.ranking.map((id, i) => `<div class="rank ${i === 0 ? "first" : ""}" data-once="over:${esc(room.code)}:${v.ranking.join("")}:${i}" style="--d:${i * 160}ms"><b class="pos">${winLose ? (sc[id] ? "勝ち" : "負け") : (i + 1) + "位"}</b>${face(by(id), 36)}<span class="grow">${esc(by(id).name)}</span>${v.party && !winLose ? `<b>${sc[id] ?? 0}</b>` : ""}</div>`).join("")}
    ${room.match ? `${isHost ? `<button class="btn" id="rematch">もう1回（同じメンバーで）</button>` : `<p class="wait">もう1回やるかは、部屋を作った人が決めます</p>`}<button class="btn ghost" id="leave">やめる</button>`
      : isHost ? `<button class="btn" id="again">待合室へ（次の遊びを選ぶ）</button>` : `<p class="wait">親の操作を待っています…</p>`}</div>${onePromo("result")}`;
}

// 話す・描く遊び（PartyInfo の共通の画面。帯・秘密・答えた人・発表の順・大きな残り時間・ドンは fx.js＝アプリの PartyBoard／Hype）
const COUNTDOWN = { werewolf: [180, "話し合いの残り", 150], contest: [60, "描く時間", 96], relay: [60, "描く時間", 110], kokon: [5, "考える時間", 110] };
function partyHTML(v, room, isHost) {
  const P = v.party, by = id => room.players.find(p => p.id === id), ctx = fxCtx(room);
  const head = (P.headline || P.emoji) ? `<div class="headline">${P.emoji && P.input.t !== "drawing" ? `<div class="emoji">${esc(P.emoji)}</div>` : ""}<div>${esc(P.headline)}</div></div>` : "";
  const cd = P.timerEnd && COUNTDOWN[v.game] && P.input.t !== "drawing" ? bigCountdownHTML(P.timerEnd, ...COUNTDOWN[v.game]) : "";
  const n = fxRevealCount(v), shown = P.reveals.slice(0, n === Infinity ? P.reveals.length : n);
  const reveals = shown.length ? `<div class="reveals">${shown.map((r, i) => `<div class="rv" data-once="rv:${esc(P.phase)}:${i}:${esc(String(r.text).slice(0, 12))}">${r.player && by(r.player) ? face(by(r.player), 34) : ""}<div class="grow">${r.player && by(r.player) ? `<small class="sub">${esc(by(r.player).name)}</small><br>` : ""}<b>${nl(r.text)}</b>${r.sub ? `<div class="sub">${nl(r.sub)}</div>` : ""}${r.drawing !== null && r.drawing !== undefined ? `<canvas class="sk" data-sketch="${esc(r.drawing)}"></canvas>` : ""}</div></div>`).join("")}</div>
    ${shown.length < P.reveals.length ? `<button class="linkbtn center block" id="revealall">全部めくる</button>` : ""}` : "";
  const next = P.hostNext && isHost ? `<button class="btn ghost" id="next">${esc(P.hostNext)}</button>` : "";
  return `${safe(() => partyBandHTML(v, ctx))}<div class="pill">${esc(P.phase)}</div>${cd}${head}${safe(() => secretCardHTML(v))}${P.roster ? `<p class="center"><button class="linkbtn" id="roster">📖 この回の役職と説明</button></p>` : ""}${inputHTML(P, room)}${safe(() => waitingHTML(v, ctx))}${reveals}${next}<p class="log">${esc(v.log)}</p>`;
}
const safe = f => { try { return f() || ""; } catch (e) { console.error(e); return ""; } };
function inputHTML(P, room) {
  const I = P.input, by = id => room.players.find(p => p.id === id);
  switch (I.t) {
    case "text": return `<div class="card"><div class="row"><input id="ans" type="text" maxlength="60" placeholder="${esc(I.hint)}"><button class="btn small" id="send">送る</button></div></div>`;
    case "number": return `<div class="card"><div class="row"><input id="ans" type="text" inputmode="numeric" placeholder="数字"><span>${esc(I.unit)}</span><button class="btn small" id="send">送る</button></div></div>`;
    case "choices": return `<div class="choices">${I.options.map((o, i) => `<button class="choice" data-choice="${i}">${esc(o)}</button>`).join("")}</div>`;
    case "vote": return `<div class="choices">${I.players.map(id => `<button class="choice who" data-vote="${esc(id)}">${face(by(id), 30)}${esc(by(id)?.name ?? "?")}</button>`).join("")}</div>`;
    case "guess": return `<div class="card">${I.players.map(id => `<div class="row between gq"><span class="row">${face(by(id), 30)}${esc(by(id)?.name ?? "?")}</span><select data-guess="${esc(id)}"><option value="">？</option>${I.options.map((o, i) => `<option value="${i}">${esc(o)}</option>`).join("")}</select></div>`).join("")}<button class="btn" id="sendguess">これで答える</button></div>`;
    case "drawing": return `<div class="drawbox"><canvas id="pad"></canvas><div class="inks">${PALETTE.map((c, i) => `<button class="ink ${i === 0 ? "on" : ""}" data-ink="${c}" style="background:${INK[c]}"></button>`).join("")}<button class="ink txt" data-ink="3">けす</button><button class="ink txt" id="undo">戻す</button></div><button class="btn" id="senddraw">描けた！</button></div>`;
    default: return "";
  }
}
function bindParty(v) {
  const P = v.party, token = tokenOf(P);
  const send = s => act({ t: "submit", s: String(s), token });
  const on = (id, f) => { const e = document.getElementById(id); if (e) e.onclick = f; };
  on("send", () => { const i = document.getElementById("ans"); if (i.value.trim()) send(i.value.trim()); });
  on("roster", () => showRoster(P.roster, P.card));
  const ans = document.getElementById("ans"); if (ans) { ans.onkeydown = e => { if (e.key === "Enter" && !e.isComposing) document.getElementById("send").click(); }; }
  app.querySelectorAll("[data-choice]").forEach(b => b.onclick = () => send(b.dataset.choice));
  app.querySelectorAll("[data-vote]").forEach(b => b.onclick = () => send(b.dataset.vote));
  on("sendguess", () => { const g = []; app.querySelectorAll("[data-guess]").forEach(s => { if (s.value !== "") g.push(`${s.dataset.guess}=${s.value}`); }); if (g.length) send(g.sort().join(";")); else showNotice("だれか1人は当ててね"); });
  on("next", () => act({ t: "next", token }));
  const ra = document.getElementById("revealall"); if (ra) ra.onclick = () => { fxRevealAll(v); render(); };
  safe(() => bindSecretCard(app, v));
  app.querySelectorAll("canvas.sk").forEach(c => drawSketch(c, c.dataset.sketch));
  if (P.input.t === "drawing") setupPad(P, send);
}

// 絵（線の文字列）を描く。横幅いっぱい、縦は絵の比率で
function drawSketch(c, s, faint = false) {
  const d = Sketch.parse(s), w = c.clientWidth || 300, h = w * d.height, ratio = window.devicePixelRatio || 1;
  c.width = w * ratio; c.height = h * ratio; c.style.height = h + "px";
  const x = c.getContext("2d"); x.scale(ratio, ratio); x.fillStyle = "#fff"; x.fillRect(0, 0, w, h);
  x.globalAlpha = faint ? 0.35 : 1; x.lineCap = "round"; x.lineJoin = "round";
  for (const st of d.strokes) {
    x.strokeStyle = INK[st.color] ?? INK[0]; x.lineWidth = st.width * w / 320;
    x.beginPath(); st.points.forEach(([px, py], i) => { const X = px * w, Y = py * h; if (i) x.lineTo(X, Y); else x.moveTo(X, Y); });
    if (st.points.length === 1) x.lineTo(st.points[0][0] * w + 0.5, st.points[0][1] * h);
    x.stroke();
  }
}
const padMemo = { token: null, strokes: [], sent: false };
function setupPad(P, send) {
  const tk = tokenOf(P);
  if (padMemo.token !== tk) { padMemo.token = tk; padMemo.strokes = []; padMemo.sent = false; }
  const c = document.getElementById("pad"), strokes = padMemo.strokes;
  let color = 0, cur = null, sent = false;
  const redraw = () => {
    const bg = P.input.bg; drawSketch(c, bg || "", true);
    if (strokes.length || cur) {
      const w = c.clientWidth, x = c.getContext("2d"); x.globalAlpha = 1;
      for (const st of strokes.concat(cur ? [cur] : [])) {
        x.strokeStyle = INK[st.color]; x.lineWidth = st.width * w / 320; x.beginPath();
        st.points.forEach(([px, py], i) => { if (i) x.lineTo(px * w, py * w); else x.moveTo(px * w, py * w); });
        if (st.points.length === 1) x.lineTo(st.points[0][0] * w + 0.5, st.points[0][1] * w);
        x.stroke();
      }
    }
  };
  c.style.width = "100%"; redraw();
  const pos = e => { const r = c.getBoundingClientRect(); return [Math.max(0, Math.min(1, (e.clientX - r.left) / r.width)), Math.max(0, Math.min(1, (e.clientY - r.top) / r.height))]; };
  c.onpointerdown = e => { c.setPointerCapture(e.pointerId); cur = { color, width: color === 3 ? 18 : 4, points: [pos(e)] }; redraw(); };
  c.onpointermove = e => { if (!cur) return; cur.points.push(pos(e)); redraw(); };
  c.onpointerup = c.onpointercancel = () => { if (cur) { strokes.push(cur); cur = null; } };
  app.querySelectorAll("[data-ink]").forEach(b => b.onclick = () => { color = +b.dataset.ink; app.querySelectorAll("[data-ink]").forEach(x => x.classList.toggle("on", x === b)); });
  document.getElementById("undo").onclick = () => { strokes.pop(); redraw(); };
  const submit = () => { if (padMemo.sent) return; padMemo.sent = true; send(Sketch.encode(1, strokes, Sketch.maxPoints)); };
  document.getElementById("senddraw").onclick = submit;
  // 時間切れ（お絵描き選手権・ずれていくお題）は、描きかけを送る
  if (P.timerEnd) { const t = setInterval(() => { if (!document.body.contains(c)) { clearInterval(t); return; } if (Date.now() >= P.timerEnd - 300) { clearInterval(t); submit(); } }, 250); }
}

document.addEventListener("moripa-render", () => render());
// 試し用（?fast=1 のときだけ）：親の番の一手をコンピューターの考えで打つ
if (FAST) window.__moripa = { hostMove() { const g = host?.game; if (!g || g.isOver) return false; const a = g.botAction(host.me.id); if (!a) return false; host.apply(a, host.me.id); return true; } };
window.addEventListener("beforeunload", e => { if (host && host.players.length > 1) { e.preventDefault(); e.returnValue = ""; } });
render();
