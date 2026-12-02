// 1台で遊ぶ（SoloViews.swift・PowderCamera.swift を写した）。ドキドキ系3つ・道具・お題くじ・お題タイム（写真・動画）。
// Web 版は、お題くじ・変顔のお題を元の形に戻す（12/2 モリオ「恋愛や飲み会要素は復活」「1台で遊ぶに入ってた遊びも入れる」）
"use strict";
import { PENALTIES, FACES, POSES } from "./solo_data.js";

const app = () => document.getElementById("app");
const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const store = { get(k, d) { try { return localStorage.getItem(k) ?? d; } catch { return d; } }, set(k, v) { try { localStorage.setItem(k, v); } catch {} } };
const rint = (a, b) => a + Math.floor(Math.random() * (b - a + 1));
const pick = a => a[Math.floor(Math.random() * a.length)];
const shuffle = a => { a = a.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
const buzz = ms => { try { navigator.vibrate?.(ms); } catch {} };
let route = null, cleanup = [];
const onLeave = f => cleanup.push(f);
export function setBg(name) {
  const dark = matchMedia("(prefers-color-scheme: dark)").matches ? "D" : "L";
  document.documentElement.style.setProperty("--bgimg", `url("assets/bg/${name}_${dark}.jpg")`);
}

// ---------- 音（WebAudio で作る。泣き声だけアプリの録音） ----------
let ac = null;
const audio = () => { try { ac ||= new (window.AudioContext || window.webkitAudioContext)(); if (ac.state === "suspended") ac.resume(); } catch {} return ac; };
function noise(dur, freq, gain = 0.4, type = "bandpass") {
  const a = audio(); if (!a) return;
  const b = a.createBuffer(1, a.sampleRate * dur, a.sampleRate), d = b.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / d.length);
  const s = a.createBufferSource(), f = a.createBiquadFilter(), g = a.createGain();
  s.buffer = b; f.type = type; f.frequency.value = freq; g.gain.value = gain;
  s.connect(f).connect(g).connect(a.destination); s.start();
}
function tone(freq, dur, gain = 0.3, type = "sine", glide = 0) {
  const a = audio(); if (!a) return;
  const o = a.createOscillator(), g = a.createGain(), t = a.currentTime;
  o.type = type; o.frequency.setValueAtTime(freq, t); if (glide) o.frequency.exponentialRampToValueAtTime(freq * glide, t + dur);
  g.gain.setValueAtTime(gain, t); g.gain.exponentialRampToValueAtTime(0.001, t + dur);
  o.connect(g).connect(a.destination); o.start(t); o.stop(t + dur);
}
const Jingle = {
  pump: () => noise(0.18, 900, 0.5),
  pop: () => { noise(0.5, 1400, 1.2, "lowpass"); tone(90, 0.3, 0.6, "square", 0.5); },
  heartbeat: () => { tone(60, 0.12, 0.7); setTimeout(() => tone(55, 0.12, 0.5), 160); },
  whimper: () => tone(700, 0.5, 0.18, "triangle", 1.4),
  cry: () => { try { const s = new Audio("assets/solo/cry.m4a"); s.play(); onLeave(() => s.pause()); return s; } catch { return null; } },
  fanfare: () => [523, 659, 784, 1047].forEach((f, i) => setTimeout(() => tone(f, 0.25, 0.25, "triangle"), i * 110)),
  dun: () => { tone(110, 0.6, 0.5, "sawtooth", 0.9); setTimeout(() => tone(82, 0.9, 0.5, "sawtooth", 0.9), 260); },
};
const speak = t => { try { speechSynthesis.cancel(); const u = new SpeechSynthesisUtterance(t); u.lang = "ja-JP"; u.rate = 1.05; speechSynthesis.speak(u); } catch {} };

// ---------- 動き（揺れ・傾き）。iPhone は押したときに許可を聞く ----------
async function askMotion() {
  try { if (typeof DeviceMotionEvent !== "undefined" && DeviceMotionEvent.requestPermission) await DeviceMotionEvent.requestPermission(); } catch {}
  try { if (typeof DeviceOrientationEvent !== "undefined" && DeviceOrientationEvent.requestPermission) await DeviceOrientationEvent.requestPermission(); } catch {}
}
function onShake(threshold, fn, minGap = 1000) {
  let last = 0;
  const h = e => { const a = e.acceleration || {}; const m = Math.hypot(a.x || 0, a.y || 0, a.z || 0) / 9.8; if (m > threshold && Date.now() - last > minGap) { last = Date.now(); fn(); } };
  window.addEventListener("devicemotion", h); onLeave(() => window.removeEventListener("devicemotion", h));
}

// ---------- 名前（あみだ・チーム分け・ルーレット） ----------
const NAMES_KEY = "moripa.toolNames";
export const toolNames = () => (store.get(NAMES_KEY, "") || [store.get("moripa.name", "わたし"), "みお", "そう", "ゆな"].filter((v, i, a) => v && a.indexOf(v) === i).join("\n")).split("\n").map(s => s.trim()).filter(Boolean);

// ---------- 自分のお題（お題くじ・お題タイム。まぜるは10回のうち2回以上） ----------
const MY_KEY = "moripa.myOdai", MODE_KEY = "moripa.myOdaiMode";
const myList = () => store.get(MY_KEY, "").split("\n").map(s => s.trim()).filter(Boolean);
const myMode = () => store.get(MODE_KEY, "mix");
let deck = [], dealtFor = "";
function dealOdai(builtInCount, mine, mode) {
  if (!mine.length || mode === "builtIn") return Array(10).fill(null);
  if (mode === "mine") return shuffle(mine);
  const k = Math.min(10, Math.max(2, Math.round(mine.length / (mine.length + builtInCount) * 10)));
  let picks = []; while (picks.length < k) picks = picks.concat(shuffle(mine));
  return shuffle(picks.slice(0, k).concat(Array(10 - k).fill(null)));
}
function nextMyOdai() {
  const mine = myList(), now = myMode() + "\n" + mine.join("\n");
  if (!deck.length || now !== dealtFor) { deck = dealOdai(PENALTIES.length, mine, myMode()); dealtFor = now; }
  return deck.shift();
}

// ---------- 画面の部品 ----------
const header = (title, backTo = "menu") => `<div class="bar"><button class="mini wide" data-go="${backTo}">‹ もどる</button><b class="grow center">${esc(title)}</b><span style="width:60px"></span></div>`;
function intro(emoji, title, how, rules) {
  return `<div class="spot good" id="intro"><div class="sbig">${emoji}</div><div class="stitle">${esc(title)}</div>
    ${rules ? `<img src="assets/rules/${rules}.png" alt="" style="width:150px;border-radius:20px;background:#fff">` : ""}
    <div class="ssub">${esc(how).replace(/\n/g, "<br>")}</div>
    <div class="ssub" style="font-weight:900">負けた人は…お題タイム！<br>何が来るかはお楽しみ。写真か動画を撮られる！</div>
    <button class="btn" id="go" style="max-width:320px">はじめる</button></div>`;
}
function passCurtain(text, done) {
  const d = document.createElement("div"); d.className = "spot good"; d.innerHTML = `<div class="sbig">🤲</div><div class="stitle">${esc(text)}</div><div class="ssub">受け取ったらタップ</div>`;
  d.onclick = () => { d.remove(); done(); }; app().appendChild(d);
}
/// 負けた人：暗転して「お題タイム」→ カメラ
function toPenalty(again) {
  const kindPick = () => { const mine = nextMyOdai(); if (mine) return { kind: "pose", text: mine }; return Math.random() < 0.5 ? { kind: "face", text: pick(FACES) } : { kind: "pose", text: pick(POSES) }; };
  const k = kindPick();
  const d = document.createElement("div"); d.className = "spot curtain";
  d.innerHTML = `<div class="odai">お題タイム</div>`; app().appendChild(d); Jingle.dun();
  setTimeout(() => { d.remove(); camera(k, again); }, 2200);
}

// ---------- 1台で遊ぶの一覧 ----------
const MENU = [
  ["balloon", "🎈", "ふくらむフーセン", "好きなだけふくらませて次へ。割ったら罰ゲーム"],
  ["sleepy", "😴", "おこしちゃダメ", "1〜3回なでて次へ。揺らしても起きる。起こしたら罰ゲーム"],
  ["tower", "🧱", "ぐらぐらタワー", "1つ積んでそっと次の人へ。崩したら罰ゲーム"],
];
const TOOLS = [
  ["dice", "🎲", "サイコロ", "1〜5個。押すか、振って転がす"], ["coin", "🪙", "コイントス", "表か裏か"],
  ["amida", "🪜", "あみだくじ", "名前を押すと、線をたどって結果へ"], ["roulette", "🎯", "ルーレット", "中身は自由に書ける"],
  ["lottery", "🎟️", "くじ引き", "当たりは1枚。順にめくる"], ["team", "🤝", "チーム分け・順番決め", "名前を入れて、まぜるだけ"],
  ["penalty", "📦", "罰ゲームのお題くじ", "負けた人が引く"],
];
export function openSolo(r, back) {
  for (const f of cleanup) try { f(); } catch {}
  cleanup = []; route = r; openSolo.back = back || openSolo.back;
  const fn = { menu, tools: () => menu(true), balloon, sleepy, tower, dice, coin, amida, roulette, lottery, team, penalty, names, myodai }[r] || menu;
  fn();
  app().querySelectorAll("[data-go]").forEach(b => b.onclick = () => b.dataset.go === "top" ? openSolo.back() : openSolo(b.dataset.go));
}
function menu(toolsOnly = false) {
  setBg("kuji");
  const row = ([k, e, t, n], game) => `<button class="game" data-go="${k}">${game ? `<img class="gthumb" src="assets/rules/${k}.png" alt="">` : `<span class="gemoji">${e}</span>`}<span class="gtext"><b>${esc(t)}</b><small>${esc(n)}</small></span></button>`;
  app().innerHTML = `${header(toolsOnly ? "道具" : "1台で遊ぶ", "top")}
    ${toolsOnly ? "" : `<h2>ドキドキ系（1台を回す）</h2><div class="list">${MENU.map(m => row(m, true)).join("")}</div>`}
    <h2>設定</h2><div class="list">${row(["names", "📝", "名前の設定", "あみだくじ・チーム分け・ルーレットで使う名前"])}${row(["myodai", "✏️", "自分のお題", "お題くじ・お題タイムに足す"])}</div>
    <h2>くじの道具</h2><div class="list">${TOOLS.map(m => row(m)).join("")}</div>`;
}

// ---------- ふくらむフーセン ----------
function balloon() {
  setBg("balloon");
  let limit = rint(6, 26), pumps = 0, mine = 0, burst = false, started = false;
  const draw = () => {
    const size = 70 + pumps * 9, shaking = pumps > limit * 2 / 3;
    app().innerHTML = `${header("ふくらむフーセン")}
      <p class="sub center">この番：${mine}回</p>
      <div class="stage" id="pumpzone">
        ${burst ? `<div class="bang" style="font-size:${size}px">💥</div>` : `<div class="balloon ${shaking ? "shake" : ""}" style="width:${size}px;height:${size * 1.15}px"></div><div class="string"></div>`}
        <div class="pump"><div class="handle" id="handle"></div><div class="body">ポンプ</div></div>
      </div>
      ${burst ? `<div class="card center"><div class="stitle">割れた！</div><p class="sub">いま持っている人の負け</p><button class="btn" id="photo">もう一度撮る 📸</button><button class="btn ghost" id="again">もう1回</button></div>`
        : `<button class="btn big" id="pump">押す！</button><button class="btn ghost" id="pass" ${mine ? "" : "disabled"}>次の人へ渡す</button>`}
      ${started ? "" : intro("🎈", "ふくらむフーセン", "自分の番で好きなだけポンプを押して、次の人へ。\nいつ割れるかは、だれにも分からない。", "balloon")}`;
    bind();
  };
  const press = () => {
    if (burst || !started) return;
    pumps++; mine++; Jingle.pump(); buzz(pumps > limit * 2 / 3 ? 40 : 15);
    const h = document.getElementById("handle"); if (h) { h.classList.add("down"); setTimeout(() => h.classList.remove("down"), 120); }
    if (pumps >= limit) { burst = true; Jingle.pop(); buzz([100, 50, 200]); draw(); setTimeout(() => toPenalty(), 2200); return; }
    draw();
  };
  const bind = () => {
    const on = (id, f) => { const e = document.getElementById(id); if (e) e.onclick = f; };
    on("go", () => { started = true; audio(); draw(); });
    on("pump", press); on("pumpzone", press);
    on("pass", () => { if (!mine) return; mine = 0; passCurtain("次の人に渡してね", draw); });
    on("photo", () => toPenalty());
    on("again", () => { limit = rint(6, 26); pumps = 0; mine = 0; burst = false; draw(); });
    app().querySelectorAll("[data-go]").forEach(b => b.onclick = () => b.dataset.go === "top" ? openSolo.back() : openSolo(b.dataset.go));
  };
  draw();
}

// ---------- おこしちゃダメ ----------
function sleepy() {
  setBg("nemuri");
  const newLimit = () => rint(24, 60);
  let limit = newLimit(), noise = 0, mine = 0, awake = false, started = false, fuss = null, sinceFuss = 0, stir = false, wailing = false, beatT = null;
  const danger = () => Math.max(0, (noise / limit - 0.6) / 0.4);
  const line = () => awake ? "ガバッ！！" : fuss === "cry" ? "ふぇ…" : fuss === "slept" ? "…ほっ、寝た" : stir ? "ん…" : "z".repeat(1 + noise % 4);
  const draw = () => {
    const img = awake ? "cry" : (stir || fuss === "cry") ? "stir" : "sleep";
    app().innerHTML = `${header("おこしちゃダメ")}
      <p class="sub center">1回の番で1〜3回なでてね（いま ${mine}回）<br>スマホを揺らすと起きやすくなるよ</p>
      <div class="stage"><img id="baby" class="baby ${wailing ? "sob" : stir || fuss === "cry" ? "shake" : ""}" src="assets/solo/baby_${img}.png" alt=""><div class="zz ${fuss === "cry" ? "hot" : ""}">${esc(line())}</div></div>
      ${awake ? (wailing ? "" : `<button class="btn" id="photo">もう一度撮る 📸</button><button class="btn ghost" id="again">もう1回</button>`)
        : `<button class="btn big blue" id="pat" ${mine >= 3 || fuss === "cry" ? "disabled" : ""}>なでる</button><button class="btn ghost" id="pass" ${mine && fuss !== "cry" ? "" : "disabled"}>次の人へ渡す</button>`}
      ${started ? "" : intro("👶", "おこしちゃダメ", "自分の番で1〜3回なでて、そっと次の人へ。\nスマホを揺らしても起きちゃうよ。", "sleepy")}`;
    const on = (id, f) => { const e = document.getElementById(id); if (e) e.onclick = f; };
    on("go", async () => { await askMotion(); started = true; audio(); draw(); heart(); });
    on("pat", pat);
    on("pass", () => { if (!mine || fuss === "cry") return; mine = 0; passCurtain("起こさないように、そっと渡してね", draw); });
    on("photo", () => toPenalty());
    on("again", () => { limit = newLimit(); noise = 0; mine = 0; sinceFuss = 0; awake = false; draw(); heart(); });
    app().querySelectorAll("[data-go]").forEach(b => b.onclick = () => b.dataset.go === "top" ? openSolo.back() : openSolo(b.dataset.go));
  };
  const add = (n, stirred) => {
    if (awake || !started) return;
    noise += n;
    if (stirred) { stir = true; buzz(30); setTimeout(() => { stir = false; if (!awake) draw(); }, 900); }
    if (noise >= limit) { fuss = null; awake = true; wail(); return; }
    draw();
  };
  const pat = () => {
    mine++; buzz(10); add(2, false);
    if (awake || !started) return;
    sinceFuss++;
    if (sinceFuss >= 3 && Math.random() < 0.3) {
      sinceFuss = 0; fuss = "cry"; Jingle.whimper(); buzz(60); draw();
      setTimeout(() => { if (awake) return; fuss = "slept"; draw(); setTimeout(() => { if (awake) return; fuss = null; draw(); }, 1200); }, 1800);
    }
  };
  const wail = () => { wailing = true; clearTimeout(beatT); Jingle.cry(); buzz([200, 100, 200, 100, 200]); draw(); setTimeout(() => { wailing = false; draw(); toPenalty(); }, 4200); };
  const heart = () => {
    clearTimeout(beatT);
    const loop = () => {
      if (awake || route !== "sleepy") return;
      if (noise * 5 >= limit * 3 && !fuss) { Jingle.heartbeat(); buzz(20); const b = document.getElementById("baby"); if (b) { b.classList.add("beat"); setTimeout(() => b.classList.remove("beat"), 120); } }
      beatT = setTimeout(loop, (1.1 - 0.7 * Math.min(danger(), 1)) * 1000);
    };
    loop(); onLeave(() => clearTimeout(beatT));
  };
  onShake(0.9, () => add(1, true), 500);
  draw();
}

// ---------- ぐらぐらタワー ----------
function tower() {
  setBg("tower");
  const colors = ["#FF8DC7", "#6C8CFF", "#FFD23F", "#3DDC97", "#A88BFF"], H = 26;
  let xs = [0], started = false, placed = false, fallen = false, falling = null, swingStart = performance.now(), roll = 0, raf = 0;
  const floors = () => xs.length - 1, period = () => Math.max(1.1, 2.6 - 0.07 * floors());
  const swing = t => Math.sin(2 * Math.PI * ((t - swingStart) / 1000) / period());
  const weakest = () => {
    let worst = 0, level = 1, sum = 0;
    for (let i = xs.length - 1; i > 0; i--) { sum += xs[i]; const n = xs.length - i, off = (sum / n - xs[i - 1] + roll * n * 0.04) / 0.5; if (Math.abs(off) > Math.abs(worst)) { worst = off; level = i; } }
    return { level, strain: worst };
  };
  const tilt = e => { if (e.gamma !== null) { roll = Math.max(-1, Math.min(1, e.gamma / 45)); if (!fallen && Math.abs(weakest().strain) > 1 && xs.length > 2) collapse(); } };
  window.addEventListener("deviceorientation", tilt); onLeave(() => window.removeEventListener("deviceorientation", tilt));
  const draw = () => {
    const s = weakest().strain;
    app().innerHTML = `${header("ぐらぐらタワー")}
      <div class="center"><b style="font-size:26px">${floors()}段</b><p class="${Math.abs(s) > 0.7 && !fallen ? "err" : "sub"}">${Math.abs(s) > 0.7 && !fallen ? "ぐらぐら…！" : "渡すときは、そっと。傾けるとゆれるよ"}</p></div>
      <div class="stage tower" id="stage"><div class="stack" id="stack"></div><div class="mover" id="mover"></div>${fallen ? `<div class="crash">ガラガラ…！</div>` : ""}</div>
      ${fallen ? `<button class="btn" id="photo">もう一度撮る 🎥</button><button class="btn ghost" id="again">もう1回</button>`
        : `<button class="btn big orange" id="drop" ${placed ? "disabled" : ""}>落とす</button><button class="btn ghost" id="pass" ${placed ? "" : "disabled"}>次の人へ渡す</button>`}
      ${started ? "" : intro("🧱", "ぐらぐらタワー", "自分の番で、動くブロックをねらって1つ落とす。\nずれがたまると崩れるよ。", "tower")}`;
    paint();
    const on = (id, f) => { const e = document.getElementById(id); if (e) e.onclick = f; };
    on("go", async () => { await askMotion(); started = true; swingStart = performance.now(); draw(); });
    on("drop", drop); on("stage", drop);
    on("pass", () => { if (!placed) return; passCurtain("そーっと渡してね", () => { placed = false; swingStart = performance.now() - Math.random() * period() * 1000; draw(); }); });
    on("photo", () => toPenalty());
    on("again", () => { xs = [0]; fallen = false; placed = false; swingStart = performance.now(); draw(); });
    app().querySelectorAll("[data-go]").forEach(b => b.onclick = () => b.dataset.go === "top" ? openSolo.back() : openSolo(b.dataset.go));
  };
  const blockHTML = (i, x, w, extra = "") => `<div class="blk ${extra}" style="width:${w}px;left:calc(50% + ${x * w - w / 2 + roll * i * 4}px);bottom:${i * H}px;background:${colors[i % colors.length]}"></div>`;
  const paint = () => {
    const st = document.getElementById("stack"), stage = document.getElementById("stage"); if (!st) return;
    const w = stage.clientWidth * 0.3, down = Math.max(0, xs.length * H - (stage.clientHeight - 145));
    const s = Math.max(-1, Math.min(1, weakest().strain));
    st.style.transform = `translateY(${down}px) rotate(${s * 5}deg)`;
    st.innerHTML = xs.map((x, i) => blockHTML(i, x, w, fallen && i >= weakest().level ? "fall" + (weakest().strain >= 0 ? "R" : "L") : "")).join("") + (falling !== null ? blockHTML(xs.length, falling, w, "drop") : "");
    cancelAnimationFrame(raf);
    const mv = document.getElementById("mover");
    const loop = t => {
      if (!document.body.contains(mv)) return;
      if (started && !placed && !fallen && falling === null) { mv.style.display = "block"; mv.innerHTML = blockHTML(0, swing(t), w); mv.style.bottom = `${xs.length * H + 48 - down}px`; }
      else mv.style.display = "none";
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop); onLeave(() => cancelAnimationFrame(raf));
  };
  const drop = () => {
    if (!started || fallen || placed || falling !== null) return;
    const x = swing(performance.now()); falling = x; paint();
    setTimeout(() => {
      xs.push(x); falling = null; placed = true; buzz(30);
      if (Math.abs(weakest().strain) > 1) { collapse(); return; }
      draw();
    }, 240);
  };
  const collapse = () => { if (fallen) return; fallen = true; buzz([150, 60, 150]); Jingle.pop(); draw(); setTimeout(() => toPenalty(), 1600); };
  draw();
}

// ---------- 道具 ----------
function dice() {
  setBg("kuji");
  let count = +store.get("moripa.dice", 2), faces = Array(count).fill(1), rolling = false;
  const pips = { 1: [4], 2: [0, 8], 3: [0, 4, 8], 4: [0, 2, 6, 8], 5: [0, 2, 4, 6, 8], 6: [0, 2, 3, 5, 6, 8] };
  const die = f => `<div class="die">${[...Array(9).keys()].map(i => `<span class="${pips[f].includes(i) ? (f === 1 ? "pip red" : "pip") : ""}"></span>`).join("")}</div>`;
  const draw = () => {
    app().innerHTML = `${header("サイコロ")}<div class="row between card"><span>サイコロの数</span><span class="row"><button class="mini" id="minus">−</button><b>${count}</b><button class="mini" id="plus">＋</button></span></div>
      <div class="dice ${rolling ? "rolling" : ""}">${faces.map(die).join("")}</div><p class="center big">${faces.length > 1 ? "合計 " + faces.reduce((a, b) => a + b, 0) : ""}</p><button class="btn" id="roll">転がす！</button><p class="sub center">スマホを振っても転がるよ</p>`;
    const on = (id, f) => { const e = document.getElementById(id); if (e) e.onclick = f; };
    on("minus", () => { if (count > 1) { count--; store.set("moripa.dice", count); faces = Array(count).fill(1); draw(); } });
    on("plus", () => { if (count < 5) { count++; store.set("moripa.dice", count); faces = Array(count).fill(1); draw(); } });
    on("roll", async () => { await askMotion(); roll(); });
    app().querySelectorAll("[data-go]").forEach(b => b.onclick = () => openSolo(b.dataset.go));
  };
  const roll = () => { if (rolling) return; rolling = true; for (let k = 0; k < 8; k++) setTimeout(() => { faces = faces.map(() => rint(1, 6)); buzz(8); if (k === 7) rolling = false; draw(); }, k * 70); };
  onShake(1.2, roll);
  draw();
}
function coin() {
  setBg("kuji");
  let heads = true, flipping = false;
  const draw = () => {
    app().innerHTML = `${header("コイントス")}<div class="stage"><div class="coin ${flipping ? "flip" : ""} ${heads ? "" : "tails"}">${flipping ? "" : heads ? "表" : "裏"}</div></div><button class="btn" id="flip">投げる！</button>`;
    document.getElementById("flip").onclick = () => { if (flipping) return; flipping = true; const r = Math.random() < 0.5; draw(); setTimeout(() => { heads = r; flipping = false; buzz(30); draw(); }, 1000); };
    app().querySelectorAll("[data-go]").forEach(b => b.onclick = () => openSolo(b.dataset.go));
  };
  draw();
}
function namesSummary() { return `<button class="card row between wide-btn" data-go="names"><span><small class="sub">名前（${toolNames().length}人）</small><br><b>${esc(toolNames().join("・"))}</b></span><b class="accent">名前の設定 ›</b></button>`; }
function amida() {
  setBg("kuji");
  const rows = 10;
  let goals = store.get("moripa.amidaGoals", "当たり\nはずれ\nはずれ\nはずれ"), rungs = [], traced = null, editing = true;
  const top = toolNames();
  const bottom = () => { const g = goals.split("\n").map(s => s.trim()).filter(Boolean); return top.map((_, i) => g[i] ?? "はずれ"); };
  const make = () => {
    const r = [], gaps = [...Array(Math.max(top.length - 1, 0)).keys()];
    const free = (row, col) => !r.some(x => x.row === row && Math.abs(x.col - col) <= 1);
    for (const col of shuffle(gaps)) for (const row of shuffle([...Array(rows).keys()]).filter(rw => free(rw, col)).slice(0, 2)) r.push({ row, col });
    for (let row = 0; row < rows; row++) for (const col of shuffle(gaps)) if (free(row, col) && Math.random() < 0.3) r.push({ row, col });
    rungs = r; editing = false; traced = null; draw();
  };
  const path = start => { let c = start; const out = [c]; for (let row = 0; row < rows; row++) { if (rungs.some(x => x.row === row && x.col === c)) c++; else if (rungs.some(x => x.row === row && x.col === c - 1)) c--; out.push(c); } return out; };
  const draw = () => {
    if (editing) {
      app().innerHTML = `${header("あみだくじ")}${namesSummary()}<div class="card"><b>下の結果（1行に1つ）</b><textarea id="goals" rows="5">${esc(goals)}</textarea></div><button class="btn" id="make" ${top.length < 2 ? "disabled" : ""}>あみだを作る</button>`;
      document.getElementById("goals").oninput = e => { goals = e.target.value; store.set("moripa.amidaGoals", goals); };
      document.getElementById("make").onclick = make;
    } else {
      const n = top.length, W = 320, colX = i => 20 + i * (W - 40) / Math.max(n - 1, 1), rowY = r => 40 + (r + 1) * 300 / (rows + 1);
      let svg = top.map((_, i) => `<line x1="${colX(i)}" y1="40" x2="${colX(i)}" y2="340" class="ln"/>`).join("") + rungs.map(x => `<line x1="${colX(x.col)}" y1="${rowY(x.row)}" x2="${colX(x.col + 1)}" y2="${rowY(x.row)}" class="ln"/>`).join("");
      if (traced !== null) {
        const p = path(traced); let d = `M${colX(p[0])},40`;
        for (let row = 0; row < rows; row++) { d += ` L${colX(p[row])},${rowY(row)} L${colX(p[row + 1])},${rowY(row)}`; }
        d += ` L${colX(p[rows])},340`; svg += `<path d="${d}" class="trace"/>`;
      }
      const end = traced !== null ? path(traced)[rows] : null;
      app().innerHTML = `${header("あみだくじ")}<div class="card"><svg viewBox="0 0 ${W} 380" class="amida">
        ${top.map((nm, i) => `<text x="${colX(i)}" y="26" class="nm ${traced === i ? "on" : ""}" data-start="${i}">${esc(nm)}</text>`).join("")}${svg}
        ${bottom().map((g, i) => `<text x="${colX(i)}" y="366" class="nm ${end === i ? "on" : ""}">${esc(g)}</text>`).join("")}</svg>
        <p class="center">${traced !== null ? `<b>${esc(top[traced])}</b> → <b class="accent">${esc(bottom()[end])}</b>` : "上の名前を押してね"}</p></div><button class="btn ghost" id="remake">作り直す</button>`;
      app().querySelectorAll("[data-start]").forEach(t => t.onclick = () => { traced = +t.dataset.start; draw(); });
      document.getElementById("remake").onclick = () => { editing = true; traced = null; draw(); };
    }
    app().querySelectorAll("[data-go]").forEach(b => b.onclick = () => openSolo(b.dataset.go));
  };
  draw();
}
function roulette() {
  setBg("kuji");
  const colors = ["#FF8DC7", "#6C8CFF", "#FFD23F", "#3DDC97", "#A88BFF", "#FF9F40"];
  let items = store.get("moripa.roulette", toolNames().join("\n")), angle = 0, result = "", spinning = false;
  const list = () => items.split("\n").map(s => s.trim()).filter(Boolean);
  const draw = () => {
    const l = list(), n = Math.max(l.length, 1);
    const grad = l.map((_, i) => `${colors[i % colors.length]} ${i / n * 360}deg ${(i + 1) / n * 360}deg`).join(",");
    app().innerHTML = `${header("ルーレット")}<div class="stage"><div class="arrow">▼</div><div class="wheel" id="wheel" style="background:conic-gradient(${grad});transform:rotate(${angle}deg)">
      ${l.map((s, i) => `<span style="transform:rotate(${(i + 0.5) / n * 360}deg) translateY(-90px)">${esc(s)}</span>`).join("")}</div></div>
      <p class="center stitle">${result ? "🎉 " + esc(result) : "&nbsp;"}</p><button class="btn" id="spin" ${l.length < 2 || spinning ? "disabled" : ""}>回す！</button>
      <div class="card"><div class="row between"><small>中身（1行に1つ）</small><button class="mini wide" id="fromnames">名前の設定から入れる</button></div><textarea id="items" rows="5">${esc(items)}</textarea></div>`;
    document.getElementById("items").oninput = e => { items = e.target.value; store.set("moripa.roulette", items); };
    document.getElementById("fromnames").onclick = () => { items = toolNames().join("\n"); store.set("moripa.roulette", items); draw(); };
    document.getElementById("spin").onclick = () => {
      const l2 = list(); result = ""; spinning = true;
      angle += 360 * 5 + Math.random() * 360;
      const pointed = (360 - (angle % 360)) % 360, picked = l2[Math.floor(pointed / (360 / l2.length)) % l2.length];
      const w = document.getElementById("wheel"); w.style.transition = "transform 2.5s cubic-bezier(.2,.8,.2,1)"; w.style.transform = `rotate(${angle}deg)`;
      setTimeout(() => { result = picked; spinning = false; Jingle.fanfare(); draw(); }, 2600);
    };
    app().querySelectorAll("[data-go]").forEach(b => b.onclick = () => openSolo(b.dataset.go));
  };
  draw();
}
function lottery() {
  setBg("kuji");
  let count = 5, hit = rint(0, 4), opened = new Set();
  const draw = () => {
    app().innerHTML = `${header("くじ引き")}<div class="row between card"><span>くじの数</span><span class="row"><button class="mini" id="minus">−</button><b>${count}</b><button class="mini" id="plus">＋</button></span></div>
      <div class="lots">${[...Array(count).keys()].map(i => `<button class="lot ${opened.has(i) ? (i === hit ? "hit" : "miss") : ""}" data-lot="${i}" ${opened.has(i) ? "disabled" : ""}>${opened.has(i) ? (i === hit ? "当たり" : "はずれ") : i + 1}</button>`).join("")}</div>
      <button class="btn" id="mix">まぜ直す</button>`;
    const on = (id, f) => { const e = document.getElementById(id); if (e) e.onclick = f; };
    on("minus", () => { if (count > 2) { count--; hit = rint(0, count - 1); opened = new Set(); draw(); } });
    on("plus", () => { if (count < 20) { count++; hit = rint(0, count - 1); opened = new Set(); draw(); } });
    on("mix", () => { hit = rint(0, count - 1); opened = new Set(); draw(); });
    app().querySelectorAll("[data-lot]").forEach(b => b.onclick = () => { const i = +b.dataset.lot; opened.add(i); speak(i === hit ? "当たり" : "はずれ"); if (i === hit) { buzz(80); Jingle.fanfare(); } draw(); });
    app().querySelectorAll("[data-go]").forEach(b => b.onclick = () => openSolo(b.dataset.go));
  };
  draw();
}
function team() {
  setBg("kuji");
  let teams = 2, result = [], order = [];
  const draw = () => {
    app().innerHTML = `${header("チーム分け・順番決め")}${namesSummary()}<div class="row between card"><span>チームの数</span><span class="row"><button class="mini" id="minus">−</button><b>${teams}</b><button class="mini" id="plus">＋</button></span></div>
      <button class="btn" id="split">チームに分ける</button><button class="btn ghost" id="order">順番を決める</button>
      ${result.length ? `<div class="card">${result.map((t, i) => `<p><b>チーム${i + 1}</b>：${esc(t.join("・"))}</p>`).join("")}</div>` : ""}
      ${order.length ? `<div class="card">${order.map((n, i) => `<p><b>${i + 1}.</b> ${esc(n)}</p>`).join("")}</div>` : ""}`;
    const on = (id, f) => { const e = document.getElementById(id); if (e) e.onclick = f; };
    on("minus", () => { if (teams > 2) { teams--; draw(); } }); on("plus", () => { if (teams < 6) { teams++; draw(); } });
    on("split", () => { const sh = shuffle(toolNames()); result = [...Array(teams).keys()].map(k => sh.filter((_, i) => i % teams === k)); order = []; draw(); });
    on("order", () => { order = shuffle(toolNames()); result = []; draw(); });
    app().querySelectorAll("[data-go]").forEach(b => b.onclick = () => openSolo(b.dataset.go));
  };
  draw();
}
function penalty() {
  setBg("kuji");
  let picked = null, bag = [];
  const draw = () => {
    app().innerHTML = `${header("罰ゲームのお題くじ")}<div class="stage"><div style="font-size:90px">📦</div></div>
      <p class="center stitle">${esc(picked ?? "負けた人が引いてね")}</p><button class="btn" id="draw">引く！</button>
      <button class="btn ghost" data-go="myodai">自分のお題を書く</button>`;
    document.getElementById("draw").onclick = () => {
      const mine = nextMyOdai();
      if (!mine && !bag.length) bag = shuffle(PENALTIES);
      picked = mine ?? bag.pop(); speak(picked); Jingle.fanfare(); draw();
    };
    app().querySelectorAll("[data-go]").forEach(b => b.onclick = () => openSolo(b.dataset.go));
  };
  draw();
}
function listEditor(title, key, initial, footer, extra = "") {
  return `${header(title)}${extra}<div class="card"><textarea id="list" rows="9" placeholder="1行に1つ">${esc(initial)}</textarea><p class="sub">${esc(footer)}</p></div>`;
}
function names() {
  setBg("kuji");
  app().innerHTML = listEditor("名前の設定", NAMES_KEY, toolNames().join("\n"), "あみだくじ・チーム分け・ルーレットで使います。1行に1人。このスマホに覚えておきます。");
  document.getElementById("list").oninput = e => store.set(NAMES_KEY, e.target.value);
  app().querySelectorAll("[data-go]").forEach(b => b.onclick = () => openSolo(b.dataset.go));
}
function myodai() {
  setBg("kuji");
  const mode = myMode();
  app().innerHTML = listEditor("自分のお題", MY_KEY, store.get(MY_KEY, ""), "罰ゲームのお題くじと、1台で遊ぶ遊びのお題タイムで出ます。「まぜる」は、10回のうち2回以上は自分のお題が出ます。このスマホに覚えておきます。",
    `<div class="card"><b>出し方</b><div class="seg">${[["builtIn", "いつものお題だけ"], ["mix", "まぜる"], ["mine", "自分のお題だけ"]].map(([v, l]) => `<button class="${mode === v ? "on" : ""}" data-mode="${v}">${l}</button>`).join("")}</div></div>`);
  document.getElementById("list").placeholder = "例：好きな歌をワンフレーズ（1行に1つ）";
  document.getElementById("list").oninput = e => store.set(MY_KEY, e.target.value);
  app().querySelectorAll("[data-mode]").forEach(b => b.onclick = () => { store.set(MODE_KEY, b.dataset.mode); myodai(); });
  app().querySelectorAll("[data-go]").forEach(b => b.onclick = () => openSolo(b.dataset.go));
}

// ---------- お題タイム（カメラ）：まわりの人に渡す → スタンバイ → 声で読み上げて 3・2・1 → 写真（全身のお題は5秒の動画） ----------
async function camera(k, again) {
  const movie = k.kind === "pose";
  const label = k.kind === "face" ? `${k.text}キメて！` : `お題、${k.text}！`;
  const wrap = document.createElement("div"); wrap.className = "cam"; app().appendChild(wrap);
  let stream = null, facing = "environment", rec = null;
  const stop = () => { try { stream?.getTracks().forEach(t => t.stop()); } catch {} };
  onLeave(stop);
  const close = () => { stop(); wrap.remove(); };
  const step = (html, bind) => { wrap.innerHTML = html; wrap.querySelector("#camclose")?.addEventListener("click", close); bind?.(); };
  const frameText = `<div class="camframe">${esc(k.kind === "face" ? k.text : "？？？")}</div>`;
  step(`<div class="cammsg"><div class="sbig">📱</div><div class="stitle">まわりの人に<br>スマホを渡して！</div><button class="btn" id="ok">受け取った</button><button class="btn ghost" id="camclose">とじる</button></div>`,
    () => wrap.querySelector("#ok").onclick = open);
  /// 映っているか（真っ暗でないか）を、小さく写して確かめる
  function lit(v) {
    if (!v.videoWidth) return false;
    try { const c = document.createElement("canvas"); c.width = 32; c.height = 32; const x = c.getContext("2d"); x.drawImage(v, 0, 0, 32, 32);
      const d = x.getImageData(0, 0, 32, 32).data; let sum = 0; for (let i = 0; i < d.length; i += 4) sum += d[i] + d[i + 1] + d[i + 2]; return sum / (d.length / 4) > 12; } catch { return true; }
  }
  /// iPhone の外側のカメラは何台もあり（広角・超広角など）、最初に選ばれた物が真っ暗なことがある。
  /// 映らなければ、ふつうの背面カメラを名前で選び直し、それでもだめなら内側に切りかえる（12/2 モリオ「アウトカメラが真っ暗」）
  async function getStream(tryNo) {
    const audio = movie;
    if (facing === "user") return navigator.mediaDevices.getUserMedia({ video: { facingMode: "user" }, audio });
    if (tryNo === 0) return navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: "environment" } }, audio });
    const cams = (await navigator.mediaDevices.enumerateDevices()).filter(d => d.kind === "videoinput");
    const back = cams.find(d => /^(back camera|背面カメラ)$/i.test(d.label.trim())) || cams.find(d => /back|背面|rear/i.test(d.label) && !/ultra|超広角|telephoto|望遠|dual|デュアル|triple|トリプル/i.test(d.label)) || cams.find(d => /back|背面|rear/i.test(d.label));
    if (!back) throw new Error("no back camera");
    return navigator.mediaDevices.getUserMedia({ video: { deviceId: { exact: back.deviceId } }, audio });
  }
  async function open(tryNo = 0) {
    try { stream = await getStream(tryNo); }
    catch {
      if (facing === "environment" && tryNo < 1) return open(tryNo + 1);
      if (facing === "environment") { facing = "user"; return open(0); }
      step(`<div class="cammsg"><div class="stitle">カメラが使えませんでした</div><p class="ssub">ブラウザの設定でカメラを許可してね。<br>お題：${esc(label)}</p><button class="btn" id="camclose">とじる</button></div>`); return;
    }
    step(`<video id="cv" playsinline autoplay muted></video>${frameText}<div class="camtop"><button class="mini wide" id="flipcam">カメラ切りかえ</button><button class="mini wide" id="camclose">とじる</button></div>
      <div class="cambottom"><div class="stitle">スタンバイOK？</div><button class="btn" id="shoot">OK！</button></div>`, () => {
      const v = wrap.querySelector("#cv");
      v.muted = true; v.setAttribute("playsinline", ""); v.srcObject = stream;
      v.play?.().catch(() => {});
      wrap.querySelector("#flipcam").onclick = () => { stop(); facing = facing === "user" ? "environment" : "user"; open(0); };
      wrap.querySelector("#shoot").onclick = countdown;
      // 真っ暗なら選び直す
      if (facing === "environment") setTimeout(() => {
        if (!document.body.contains(v) || lit(v)) return;
        stop();
        if (tryNo < 1) open(tryNo + 1);
        else { facing = "user"; open(0); const t = document.createElement("div"); t.className = "toast"; t.textContent = "外側のカメラが映らないので、内側のカメラにしました"; document.body.appendChild(t); setTimeout(() => t.remove(), 3500); }
      }, 1500);
    });
  }
  function countdown() {
    const bottom = wrap.querySelector(".cambottom"); wrap.querySelector(".camframe").textContent = k.text;
    speak(label + "　3、2、1");
    let n = 3; bottom.innerHTML = `<div class="sbig">${n}</div>`;
    const t = setInterval(() => { n--; if (n > 0) { bottom.innerHTML = `<div class="sbig">${n}</div>`; return; } clearInterval(t); movie ? record() : snap(); }, 1000);
  }
  function compose(video, c) {
    const w = video.videoWidth || 720, h = video.videoHeight || 1280; c.width = w; c.height = h;
    const x = c.getContext("2d"); x.drawImage(video, 0, 0, w, h);
    const fs = Math.round(w / 12); x.font = `900 ${fs}px "M PLUS Rounded 1c", sans-serif`; x.textAlign = "center";
    x.lineWidth = fs / 5; x.strokeStyle = "#FF7FAA"; x.fillStyle = "#fff";
    x.strokeText(label, w / 2, h - fs * 1.2); x.fillText(label, w / 2, h - fs * 1.2);
    x.font = `900 ${Math.round(fs * 0.55)}px sans-serif`; x.strokeText("もりパ お題タイム", w / 2, fs * 1.1); x.fillText("もりパ お題タイム", w / 2, fs * 1.1);
  }
  function snap() {
    const v = wrap.querySelector("#cv"), c = document.createElement("canvas"); compose(v, c); stop(); buzz(50);
    c.toBlob(b => result(b, "image/jpeg", "moripa.jpg"), "image/jpeg", 0.9);
  }
  function record() {
    const v = wrap.querySelector("#cv"), c = document.createElement("canvas"); compose(v, c);
    const cs = c.captureStream(30); const at = stream.getAudioTracks()[0]; if (at) cs.addTrack(at);
    const type = MediaRecorder.isTypeSupported?.("video/mp4") ? "video/mp4" : "video/webm";
    const chunks = []; rec = new MediaRecorder(cs, { mimeType: type });
    rec.ondataavailable = e => e.data.size && chunks.push(e.data);
    rec.onstop = () => { stop(); result(new Blob(chunks, { type }), type, type === "video/mp4" ? "moripa.mp4" : "moripa.webm"); };
    const bottom = wrap.querySelector(".cambottom"); let left = 5; bottom.innerHTML = `<div class="stitle">🔴 撮っています ${left}</div>`;
    let raf; const loop = () => { compose(v, c); raf = requestAnimationFrame(loop); }; loop(); rec.start();
    const t = setInterval(() => { left--; bottom.innerHTML = `<div class="stitle">🔴 撮っています ${left}</div>`; if (left <= 0) { clearInterval(t); cancelAnimationFrame(raf); rec.stop(); } }, 1000);
  }
  function result(blob, type, name) {
    const url = URL.createObjectURL(blob); onLeave(() => URL.revokeObjectURL(url));
    Jingle.fanfare();
    step(`<div class="cammsg">${type.startsWith("video") ? `<video src="${url}" playsinline autoplay loop controls class="shot"></video>` : `<img src="${url}" class="shot" alt="">`}
      <button class="btn" id="save">保存・送る</button><button class="btn ghost" id="retake">撮り直す</button><button class="btn ghost" id="camclose">とじる</button></div>`, () => {
      wrap.querySelector("#save").onclick = async () => {
        const file = new File([blob], name, { type });
        try { if (navigator.canShare?.({ files: [file] })) { await navigator.share({ files: [file], title: "もりパ" }); return; } } catch { return; }
        const a = document.createElement("a"); a.href = url; a.download = name; a.click();
      };
      wrap.querySelector("#retake").onclick = () => { wrap.remove(); camera(k, again); };
    });
  }
}
