// トランプの台（大富豪・ダウト・ページワン・セブンブリッジ・ババ抜き・ただのトランプ）。並べ方はアプリの TableScreen／〇〇Board に合わせる（12/2）。見た目は cards.css
"use strict";
import { confettiPop } from "./fx.js";
import { SUITS, isRed, rankLabel } from "./core/common.js";
import { DAIFUGO_RULE_LABELS as LABELS, defaultDaifugoRules } from "./core/cards.js";

export const DAIFUGO_RULE_LABELS = LABELS.map(l => [l.key, l.name, l.note]);
export { defaultDaifugoRules };

let selected = new Set(), handKey = "", wildFor = null;
let hidden = false, lastTop = "", lastHandN = 0, lastRanks = 0;   // 手札をかくす（アプリの HideHandButton。押している間だけ見える）・最後に出た組
/// 新しく出た組だけ「バン！」と出す（選ぶたびの描き直しでは動かさない）
const bang = top => { const key = top.map(c => c.id).join("-"); if (key === lastTop) return ""; lastTop = key; return "bang"; };
// 紙のトランプの見た目（SVG。100×140 の札に、角の数字とマーク・本物と同じマークの並び・絵札の枠）
const PIPS = {
  2: [[50, 30], [50, 110]], 3: [[50, 30], [50, 70], [50, 110]], 4: [[30, 30], [70, 30], [30, 110], [70, 110]],
  5: [[30, 30], [70, 30], [50, 70], [30, 110], [70, 110]], 6: [[30, 30], [70, 30], [30, 70], [70, 70], [30, 110], [70, 110]],
  7: [[30, 30], [70, 30], [50, 50], [30, 70], [70, 70], [30, 110], [70, 110]],
  8: [[30, 30], [70, 30], [50, 50], [30, 70], [70, 70], [50, 90], [30, 110], [70, 110]],
  9: [[33, 28], [67, 28], [33, 56], [67, 56], [50, 70], [33, 84], [67, 84], [33, 112], [67, 112]],
  10: [[33, 28], [67, 28], [50, 42], [33, 56], [67, 56], [33, 84], [67, 84], [50, 98], [33, 112], [67, 112]],
};
const FIGURE = { 11: "💂", 12: "👸", 13: "🤴" };
function cardSVG(c) {
  const red = isRed(c.suit), ink = red ? "#d61f45" : "#1d1d2b";
  if (c.suit === null) {
    return `<svg viewBox="0 0 100 140"><rect x="1" y="1" width="98" height="138" rx="9" fill="#fff" stroke="#0002"/>
      <text x="9" y="20" font-size="11" font-weight="900" fill="#7b3fe4" writing-mode="tb" letter-spacing="1">JOKER</text>
      <text x="50" y="88" font-size="50" text-anchor="middle">🤡</text>
      <text x="91" y="120" font-size="11" font-weight="900" fill="#d61f45" writing-mode="tb" letter-spacing="1" transform="rotate(180 91 100)">JOKER</text></svg>`;
  }
  const r = rankLabel(c), sym = SUITS[c.suit];
  const corner = `<text x="11" y="21" font-size="${r === "10" ? 15 : 17}" font-weight="900" text-anchor="middle" fill="${ink}">${r}</text><text x="11" y="36" font-size="14" text-anchor="middle" fill="${ink}">${sym}</text>`;
  let mid = "";
  if (c.rank === 1) mid = `<text x="50" y="${c.suit === 0 ? 92 : 88}" font-size="${c.suit === 0 ? 62 : 50}" text-anchor="middle" fill="${ink}">${sym}</text>`;
  else if (PIPS[c.rank]) mid = PIPS[c.rank].map(([x, y]) => `<text x="${x}" y="${y}" font-size="21" text-anchor="middle" dominant-baseline="central" fill="${ink}"${y > 70 ? ` transform="rotate(180 ${x} ${y})"` : ""}>${sym}</text>`).join("");
  else {
    // 絵札：本物と同じく、上下に同じ人物が逆さに並ぶ（K 王・Q 女王・J 兵士）
    const half = `<text x="50" y="62" font-size="36" text-anchor="middle">${FIGURE[c.rank]}</text><text x="${c.rank === 11 ? 30 : 72}" y="40" font-size="15" text-anchor="middle" fill="${ink}">${sym}</text>`;
    mid = `<rect x="20" y="20" width="60" height="100" rx="4" fill="${red ? "#fff4f6" : "#f4f3fb"}" stroke="${ink}" stroke-width="1.6"/>
      <rect x="23" y="23" width="54" height="94" rx="3" fill="none" stroke="#c99a17" stroke-width="1"/>
      <line x1="23" y1="70" x2="77" y2="70" stroke="#c99a17" stroke-width="1"/>
      ${half}<g transform="rotate(180 50 70)">${half}</g>`;
  }
  return `<svg viewBox="0 0 100 140"><rect x="1" y="1" width="98" height="138" rx="9" fill="#fff" stroke="#0002"/>${corner}<g transform="rotate(180 50 70)">${corner}</g>${mid}</svg>`;
}
// 札の絵：昔ながらのトランプ（Byron Knoll の Vector Playing Cards。パブリックドメイン。assets/cards/play/LICENSE_README.md）。12/2 モリオ「オーソドックスなのでいい」
// 札の絵：昔ながらのトランプ（Byron Knoll の Vector Playing Cards。パブリックドメイン。assets/cards/play/LICENSE_README.md）。12/2 モリオ「オーソドックスなのでいい」
const CARD_FILE = c => c.suit === null ? `joker${c.id % 2 + 1}` : "shdc"[c.suit] + c.rank;
const cardHTML = (c, extra = "", style = "") => `<span class="pc real ${extra}" data-card="${c.id}" style="${style}" aria-label="${c.suit === null ? "ジョーカー" : SUITS[c.suit] + rankLabel(c)}"><img src="assets/cards/play/${CARD_FILE(c)}.png" alt="" draggable="false"></span>`;
const back = (i, extra = "", style = "") => `<span class="pc back ${extra}" data-back="${i}" style="${style}"><i></i></span>`;
const RATIO = 1.45;
const dockWidth = () => Math.min(560, window.innerWidth || 390) - 16;

/// 手札の扇（アプリの HandFan と同じ計算）。15枚以上は2段。選んだ札・指をかけられた札は上に浮く
function fanHTML(cards, { pointed = null, cls = () => "" } = {}) {
  const n = cards.length, W = dockWidth();
  const rows = n >= 15 && pointed === null ? 2 : 1, perRow = Math.ceil(n / rows);
  const w = rows === 2 ? 58 : 66, usable = W - 24;
  return cards.map((c, i) => {
    const r = rows === 2 && i >= perRow ? 1 : 0, j = i - r * perRow, m = r === 0 ? Math.min(perRow, n) : n - perRow;
    const step = m > 1 ? Math.min(40, (usable - w) / (m - 1)) : 0, total = w + step * Math.max(m - 1, 0);
    const maxA = rows === 2 ? Math.min(10, m) : Math.min(24, m * 2.2), mid = (m - 1) / 2;
    const a = m > 1 ? (j - mid) / Math.max(mid, 1) * maxA / 2 : 0;
    const baseY = rows === 2 ? (r === 0 ? 2 : 58) : 30;
    const x = (W - total) / 2 + j * step, y = baseY + Math.abs(a) * 0.9;
    const style = `width:${w}px;height:${Math.round(w * RATIO)}px;left:${x.toFixed(1)}px;top:${y.toFixed(1)}px;transform:rotate(${a.toFixed(2)}deg);z-index:${i + 1};--up:${rows === 2 ? -18 : -26}px`;
    return cardHTML(c, `${cls(c)} ${pointed === i ? "pointed" : ""}`, style);
  }).join("");
}
/// 場に出た組：大きく重ねる（幅に収まるよう重なりを詰める）
function comboHTML(cards, w = 96) {
  const W = Math.min(560, window.innerWidth || 390) - 32 - 40, n = cards.length;
  const step = n > 1 ? Math.min(w - (n > 3 ? 54 : 34), (W - w) / (n - 1)) : 0;
  return cards.map((c, i) => cardHTML(c, "", `width:${w}px;height:${Math.round(w * RATIO)}px;${i ? `margin-left:${(step - w).toFixed(1)}px` : ""}`)).join("");
}
const smallCards = (cards, w = 46) => `<span class="ct-mini">${cards.map((c, i) => cardHTML(c, "", `width:${w}px;height:${Math.round(w * RATIO)}px;${i ? "margin-left:-30px" : ""}`)).join("")}</span>`;

export function renderCards(v, room, { isHost, me, esc, face, reach }) {
  const k = v.game, by = id => room.players.find(p => p.id === id) || { name: "?", color: 0 };
  const name = id => id == null ? "" : id === me ? "あなた" : esc(by(id).name);
  const myTurn = v.turn === me && !v.over;
  const hk = v.myHand.map(c => c.id).join(",");
  if (hk !== handKey) { handKey = hk; selected = new Set([...selected].filter(id => v.myHand.some(c => c.id === id))); }
  if (v.over) wildFor = null;
  const n = selected.size;

  // 上：顔ぶれ（アプリの PlayersRow。自分も「あなた」で並ぶ）
  const players = `<div class="ct-players">${v.players.map(p => {
    const rank = v.ranking.indexOf(p.id);
    return `<div class="ct-p ${v.turn === p.id && !v.over ? "turn" : ""}"><div class="ct-av">${face(by(p.id), 42)}<b class="ct-cnt">${v.handCounts[p.id] ?? 0}</b></div>
      <span class="ct-name">${name(p.id)}</span>${rank >= 0 ? `<span class="ct-out">${rank + 1}抜け</span>` : reach ? reach(p.id) : ""}</div>`;
  }).join("")}</div>`;

  // 真ん中：場（アプリの FieldView・各 Board の場）
  const pill = (t, cls = "") => `<span class="ct-pill ${cls}">${esc(t)}</span>`;
  const noteCls = s => k === "daifugo" ? (s.startsWith("革命") ? "purple" : "pink") : s.startsWith("マーク") ? "blue" : s.startsWith("2が") ? "red" : "pink";
  const topOf = () => v.field[v.field.length - 1];
  let field = "", status = "";
  const turnText = v.turn ? `${name(v.turn)} の番` : "";
  if (k === "daifugo") {
    const exchanging = v.notes.includes("カード交換中"), top = topOf(), under = v.field.length > 1 ? v.field[v.field.length - 2] : null;
    field = `<div class="ct-head">${pill("場")}${v.notes.map(s => pill(s, noteCls(s))).join("")}<span class="grow"></span><span class="ct-meta">流れた ${v.discard}</span></div>
      <div class="ct-stage">${top ? `${under ? `<div class="ct-under">${comboHTML(under, 76)}</div>` : ""}<div class="ct-combo ${bang(top)}">${comboHTML(top)}</div>`
        : `<span class="ct-empty">${exchanging ? "交換が終わったら始まります" : myTurn ? "好きな札から出せます" : "場は空です"}</span>`}</div>`;
    status = v.giveCount > 0 ? `返す${v.giveCount}枚を選んでね` : exchanging ? "カード交換中…" : myTurn ? "あなたの番！" : turnText;
  } else if (k === "doubt") {
    const number = (v.notes[0] || "").replace("次は", ""), top = topOf();
    const big = v.discard >= 25 ? "l" : v.discard >= 12 ? "m" : "";
    const canDoubt = v.pickFrom && v.pickFrom !== me && !v.over;
    field = `<div class="ct-head">${pill("出す数")}<b class="ct-num">${esc(number)}</b><span class="grow"></span><span class="ct-meta ct-heap ${big}">山 ${v.discard}枚</span></div>
      <div class="ct-stage">${top ? `<div class="ct-combo">${comboHTML(top)}</div>`
        : v.discard > 0 ? `<div class="ct-heapcards">${Array.from({ length: Math.min(v.discard, 5) }, (_, i) => `<span class="pc back" style="width:88px;height:128px;transform:translateX(${i * 3 - 6}px) rotate(${i * 7 - 14}deg)"><i></i></span>`).join("")}</div>`
        : `<span class="ct-empty">${myTurn ? `「${esc(number)}」として、1〜4枚出してね` : "山は空です"}</span>`}</div>
      ${canDoubt ? `<button class="ct-doubt" id="doubt">ダウト！</button><p class="ct-hint">${name(v.pickFrom)} の札があやしい？</p>` : ""}`;
    status = myTurn ? `あなたの番！「${esc(number)}」を出す` : turnText;
  } else if (k === "pageone") {
    const row = v.field[0] || [], penalty = v.notes.some(s => s.startsWith("2が重なって"));
    field = `${v.notes.length ? `<div class="ct-head">${v.notes.map(s => pill(s, noteCls(s))).join("")}</div>` : ""}
      <div class="ct-stage ct-p1"><div class="ct-deck">${back(-1, "", "width:70px;height:101px")}<span class="ct-meta">山 ${v.drawPile}</span></div>
        <div class="ct-pile">${row.map((c, i) => { const d = i - row.length + 1; return cardHTML(c, d ? "dim" : "", `width:104px;height:151px;transform:translateX(${d * 10}px) rotate(${d * 8}deg)`); }).join("")}</div></div>
      ${v.pickFrom && v.pickFrom !== me && !v.over && v.myHand.length ? `<button class="ct-doubt small" id="callout">${name(v.pickFrom)} 言ってない！</button>` : ""}`;
    status = myTurn ? (penalty ? "2を重ねるか、引いてね" : "あなたの番！") : turnText;
  } else if (k === "sevenbridge") {
    const drew = v.canPass, off = !myTurn || drew;
    field = `<div class="ct-head ct-sb"><button class="ct-deck" id="draw" ${off ? "disabled" : ""}>${back(-1, "", "width:70px;height:101px")}<span class="ct-meta">山 ${v.drawPile}</span></button>
        <button class="ct-deck" id="take" ${off || !v.discardTop ? "disabled" : ""}>${v.discardTop ? cardHTML(v.discardTop, "", "width:70px;height:101px") : `<span class="ct-slot"></span>`}<span class="ct-meta">捨て札</span></button></div>
      <p class="ct-label">場の役（だれの役にもつけられる）</p>
      <div class="ct-melds">${v.field.length ? v.field.map(m => `<div class="ct-meld">${smallCards(m)}</div>`).join("") : `<span class="ct-empty">まだ役はありません</span>`}</div>`;
    status = myTurn ? (drew ? "役を出す・つける → 1枚捨てる" : "山か捨て札から1枚取ってね") : turnText;
  } else if (k === "babanuki") {
    const from = v.pickFrom;
    let c = "";
    if (myTurn && from) {
      const cnt = v.handCounts[from] ?? 0, w = 56, W = Math.min(560, window.innerWidth || 390) - 32 - 24;
      const step = cnt > 1 ? Math.min(34, (W - 24 - w) / (cnt - 1)) : 0, total = w + step * Math.max(cnt - 1, 0);
      c = `<p class="ct-call">${name(from)} から1枚引いてね</p>
        <div class="ct-pick">${Array.from({ length: cnt }, (_, i) => back(i, v.hover === i ? "hover" : "", `width:${w}px;height:81px;left:${((W - total) / 2 + i * step).toFixed(1)}px;top:${v.hover === i ? 0 : 12}px`)).join("")}</div>
        <p class="ct-hint">${v.hover === null || v.hover === undefined ? "押すと、相手の画面に「指をかけた」が出ます" : "もう1回押すと引く。ほかのカードに替えてもいい"}</p>`;
    } else if (from === me) {
      c = v.hover !== null && v.hover !== undefined ? `<p class="ct-call">${name(v.turn)} が指をかけた！</p><p class="ct-hint">顔に出さないで…</p>`
        : `<p class="ct-call plain">${name(v.turn)} が、あなたの手札から引きます</p><p class="ct-hint">ジョーカーの場所を変えたいときは「手札を混ぜる」</p>`;
    } else if (v.turn) c = `<p class="ct-call plain">${name(v.turn)} が ${name(from)} から引く番</p>`;
    field = `<div class="ct-baba">${c}<div class="ct-pairs"><span class="ct-meta">そろった組 ${v.discard / 2}</span>${v.field.slice(-4).map(p => smallCards(p)).join("")}</div></div>`;
  } else {
    const top = topOf(), under = v.field.length > 1 ? v.field[v.field.length - 2] : null;
    field = `<div class="ct-head">${pill("場")}<span class="grow"></span><span class="ct-meta">山 ${v.drawPile}</span><span class="ct-meta">流れた ${v.discard}</span></div>
      <div class="ct-stage">${top ? `${under ? `<div class="ct-under">${comboHTML(under, 78)}</div>` : ""}<div class="ct-combo ${bang(top)}">${comboHTML(top)}</div>` : `<span class="ct-empty">まだ何も出ていません</span>`}</div>
      <div class="ct-tools"><button class="ct-chip" id="take" ${v.field.length ? "" : "disabled"}>場を取る</button><button class="ct-chip" id="clear" ${v.field.length ? "" : "disabled"}>場を流す</button>${isHost ? `<button class="ct-chip" id="deal">配り直す</button>` : ""}</div>`;
    status = myTurn ? "あなたの番！" : "";
  }

  // 下：手札の扇とボタン（アプリの HandFan＋HStack）
  const sb = (id, label, on = true) => `<button class="ct-sbtn" id="${id}" ${on ? "" : "disabled"}>${label}</button>`;
  const bb = (id, label, on = true, cls = "") => `<button class="ct-bbtn ${cls}" id="${id}" ${on ? "" : "disabled"}>${label}</button>`;
  let buttons = "", extra = "";
  if (k === "daifugo") {
    const exchanging = v.notes.includes("カード交換中");
    buttons = v.giveCount > 0 ? bb("give", `返す（${n}/${v.giveCount}枚）`, n === v.giveCount)
      : sb("pass", "パス", myTurn && v.field.length > 0 && !exchanging) + bb("play", n ? `出す（${n}枚）` : "出す", myTurn && !exchanging && n > 0);
  } else if (k === "doubt") {
    const number = (v.notes[0] || "").replace("次は", "");
    buttons = bb("play", n ? `「${esc(number)}」として${n}枚出す` : "裏向きで出す", myTurn && n >= 1 && n <= 4);
  } else if (k === "pageone") {
    if (v.myHand.length >= 1 && v.myHand.length <= 2 && !v.over) extra = `<button class="ct-declare" id="declare">ページワン！</button>`;
    buttons = (v.canPass ? sb("pass", "パス", myTurn) : sb("draw", "引く", myTurn)) + bb("play", "出す", myTurn && n === 1);
  } else if (k === "sevenbridge") {
    const ok = myTurn && v.canPass;
    buttons = sb("play", "役を出す", ok && n > 0) + bb("discard", "1枚捨てる", ok && n === 1);
  } else if (k === "babanuki") {
    buttons = bb("shuffle", "手札を混ぜる", !v.over && v.myHand.length > 0);
  } else {
    buttons = sb("draw", "引く") + sb("pass", "パス") + bb("play", n ? `出す（${n}枚）` : "出す", n > 0);
  }
  const hide = hidden
    ? `<div class="ct-hide on"><button class="ct-peek" id="peek"><span>🙈</span>押して見る</button><button class="ct-unhide" id="unhide">もどす</button></div>`
    : `<button class="ct-hide" id="hide"><span>🙈</span>手札をかくす</button>`;
  const out = v.myHand.length === 0;
  const fan = out ? `<div class="ct-fan ct-done">${k === "doubt" && !v.ranking.includes(me) ? "最後の札… ダウトされないで！" : "上がり！ みんなを見守ろう"}</div>`
    : `<div class="ct-fan ${hidden ? "hid" : ""}">${fanHTML(v.myHand, { pointed: k === "babanuki" && v.pickFrom === me ? v.hover ?? null : null, cls: c => selected.has(c.id) ? "sel" : "" })}</div>`;
  const wild = wildFor !== null ? `<div class="ct-sheet"><div class="ct-sheet-in"><b>8 のマークを選んでね</b>
      <div class="ct-suits">${SUITS.map((s, i) => `<button class="${isRed(i) ? "red" : ""}" data-suit="${i}">${s}<small>${["スペード", "ハート", "ダイヤ", "クラブ"][i]}</small></button>`).join("")}</div>
      <button class="ct-unhide" id="wildcancel">やめる</button></div></div>` : "";
  const dock = v.over ? "" : `<div class="ct-dock ${myTurn ? "turn" : ""}">${fan}${extra}<div class="ct-actions">${hide}${buttons}</div></div>${wild}`;

  return `<div class="ct ct-${k}">${players}
    <div class="ct-field">${field}</div>
    ${status ? `<p class="ct-status ${myTurn || v.giveCount > 0 ? "me" : ""}">${status}</p>` : ""}
    <p class="ct-log">${esc(v.log || "")}</p>
    ${v.info ? `<p class="ct-info">⇄ ${esc(v.info)}</p>` : ""}
    ${v.over ? "" : `<div class="ct-room ${extra ? "x" : ""}"></div>`}</div>${dock}`;
}

let resizeHooked = false;
renderCards.bind = (v, room, { act, me }) => {
  const app = document.getElementById("app"), k = v.game, rerender = () => document.dispatchEvent(new CustomEvent("moripa-render"));
  if (!resizeHooked) {   // 幅が変わったら扇を引き直す
    resizeHooked = true; let t = 0;
    window.addEventListener("resize", () => { clearTimeout(t); t = setTimeout(() => { if (document.querySelector(".ct-dock")) rerender(); }, 150); });
  }
  // 配る：手札がまとめて増えたら、上から1枚ずつ飛んでくる。上がった人が出たら紙吹雪
  const nowN = v.myHand.length, fanEl = app.querySelector(".ct-fan");
  if (fanEl && nowN > lastHandN + 3) { fanEl.querySelectorAll("[data-card]").forEach((el, i) => { el.style.animationDelay = `${i * 45}ms`; }); fanEl.classList.add("deal"); }
  lastHandN = nowN;
  if (v.ranking.length > lastRanks && lastRanks >= 0 && !v.over) { const who = v.ranking[v.ranking.length - 1]; confettiPop(who === me ? "上がり！" : `${by(who).name} 上がり！`); }
  lastRanks = v.over ? -1 : v.ranking.length; if (!v.ranking.length) lastRanks = 0;
  app.querySelectorAll(".ct-fan [data-card]").forEach(el => el.onclick = () => {
    if (hidden) return;
    const id = +el.dataset.card;
    if (k === "babanuki") return;
    if (k === "pageone" || k === "sevenbridge" && !v.canPass) { selected = selected.has(id) ? new Set() : new Set([id]); }
    else selected.has(id) ? selected.delete(id) : selected.add(id);
    el.classList.toggle("sel", selected.has(id));
    rerender();
  });
  const on = (id, f) => { const e = document.getElementById(id); if (e) e.onclick = f; };
  const sel = () => [...selected];
  const done = a => { act(a); selected = new Set(); };
  on("play", () => {
    if (k === "pageone") { const c = v.myHand.find(x => x.id === sel()[0]); if (c && c.rank === 8) { wildFor = c.id; rerender(); return; } }
    done({ t: "play", cards: sel() });
  });
  app.querySelectorAll("[data-suit]").forEach(b => b.onclick = () => { const c = wildFor; wildFor = null; done({ t: "wild", card: c, suit: +b.dataset.suit }); });
  on("wildcancel", () => { wildFor = null; rerender(); });
  on("pass", () => done({ t: "pass" }));
  on("give", () => done({ t: "give", cards: sel() }));
  on("doubt", () => act({ t: "doubt" }));
  on("draw", () => act({ t: "draw" }));
  on("take", () => act({ t: "takeField" }));
  on("clear", () => act({ t: "clearField" }));
  on("deal", () => act({ t: "deal", n: null }));
  on("declare", () => act({ t: "declare" }));
  on("callout", () => act({ t: "callOut" }));
  on("discard", () => done({ t: "discard", card: sel()[0] }));
  on("shuffle", () => act({ t: "shuffle" }));
  // 手札をかくす：押している間だけ見える
  on("hide", () => { hidden = true; rerender(); });
  on("unhide", () => { hidden = false; rerender(); });
  const peek = document.getElementById("peek"), fan = app.querySelector(".ct-fan");
  if (peek && fan) {
    const face = peek.querySelector("span");
    const show = e => { e.preventDefault(); fan.classList.remove("hid"); face.textContent = "👀"; };
    const hideAgain = () => { fan.classList.add("hid"); face.textContent = "🙈"; };
    peek.onpointerdown = show; peek.onpointerup = peek.onpointercancel = peek.onpointerleave = hideAgain;
    peek.oncontextmenu = e => e.preventDefault();
  }
  // ババ抜き：1回押すと指をかける、同じ札をもう1回押すと引く（アプリの PickFan）
  app.querySelectorAll(".ct-pick [data-back]").forEach(el => {
    if (k !== "babanuki" || v.turn !== me) return;
    const i = +el.dataset.back;
    el.onclick = () => act(v.hover === i ? { t: "pick", i } : { t: "hover", i });
  });
};
