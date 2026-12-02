// トランプの台（大富豪・ダウト・ページワン・セブンブリッジ・ババ抜き・ただのトランプ）。見え方は TableView のまま
"use strict";
import { SUITS, isRed, rankLabel } from "./core/common.js";
import { DAIFUGO_RULE_LABELS as LABELS, defaultDaifugoRules } from "./core/cards.js";

export const DAIFUGO_RULE_LABELS = LABELS.map(l => [l.key, l.name, l.note]);
export { defaultDaifugoRules };

let selected = new Set(), handKey = "", wildFor = null;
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
const CARD_FILE = c => c.suit === null ? `joker${c.id % 2 + 1}` : "shdc"[c.suit] + c.rank;
const cardHTML = (c, extra = "", style = "") => `<span class="pc real ${extra}" data-card="${c.id}" style="${style}" aria-label="${c.suit === null ? "ジョーカー" : SUITS[c.suit] + rankLabel(c)}"><img src="assets/cards/play/${CARD_FILE(c)}.png" alt="" draggable="false"></span>`;
/// 手札：多いときは少しずつ重ねて、1〜2段に収める（12/2 モリオ「重ねて」）
function handHTML(cards, cls) {
  const W = Math.min(560, window.innerWidth) - 32 - 24, w = 58;
  const perRow = cards.length > 13 ? Math.ceil(cards.length / 2) : cards.length;
  const rows = []; for (let i = 0; i < cards.length; i += perRow) rows.push(cards.slice(i, i + perRow));
  return rows.map(r => {
    const step = r.length > 1 ? Math.min(w + 2, (W - w) / (r.length - 1)) : w;
    return `<div class="handrow">${r.map((c, i) => cardHTML(c, cls(c), i ? `margin-left:${Math.round(step - w)}px` : "")).join("")}</div>`;
  }).join("");
}
const back = (i, extra = "") => `<span class="pc back ${extra}" data-back="${i}"><i></i></span>`;

export function renderCards(v, room, { isHost, me, esc, face, reach }) {
  const k = v.game, by = id => room.players.find(p => p.id === id) || { name: "?", color: 0 };
  const myTurn = v.turn === me && !v.over;
  const hk = v.myHand.map(c => c.id).join(",");
  if (hk !== handKey) { handKey = hk; selected = new Set([...selected].filter(id => v.myHand.some(c => c.id === id))); }
  // ほかの人（手札の数・番・上がり）
  const others = v.players.filter(p => p.id !== me).map(p => {
    const rank = v.ranking.indexOf(p.id);
    return `<div class="opp ${v.turn === p.id ? "turn" : ""}">${face(by(p.id), 34)}<div><b>${esc(p.name)}</b><small>${rank >= 0 ? `${rank + 1}抜け` : `${v.handCounts[p.id] ?? 0}枚`}</small></div>${reach ? reach(p.id) : ""}</div>`;
  }).join("");
  // 場
  let field = "";
  if (k === "sevenbridge") {
    field = `<div class="field"><div class="row"><span class="sub">山 ${v.drawPile}枚</span><span class="sub">捨て札</span>${v.discardTop ? cardHTML(v.discardTop, "big") : `<span class="sub">なし</span>`}</div>
      ${v.field.length ? v.field.map(m => `<div class="meld">${m.map(c => cardHTML(c, "sm")).join("")}</div>`).join("") : `<p class="sub">まだ役はない</p>`}</div>`;
  } else if (k === "doubt") {
    field = `<div class="field center"><div class="pile">${v.discard ? `${back(0, "big")}<b>×${v.discard}</b>` : `<span class="sub">場はからっぽ</span>`}</div></div>`;
  } else if (k === "babanuki") {
    const from = v.pickFrom;
    field = from && myTurn ? `<div class="field center"><p><b>${esc(by(from).name)}</b> の手札から1枚引いてね</p><div class="backs">${Array.from({ length: v.handCounts[from] ?? 0 }, (_, i) => back(i, v.hover === i ? "hover" : "")).join("")}</div></div>`
      : from && v.turn ? `<div class="field center"><p class="sub">${esc(by(v.turn).name)} が ${esc(by(from).name)} から引いています${v.hover !== null && from === me ? `（あなたの左から${v.hover + 1}枚目に指が…）` : ""}</p></div>` : "";
  } else {
    const top = v.field[v.field.length - 1];
    field = `<div class="field center">${top ? `<div class="played">${top.map(c => cardHTML(c, "big")).join("")}</div>` : `<span class="sub">場はからっぽ</span>`}${k === "pageone" || k === "free" ? `<div class="sub">山 ${v.drawPile}枚</div>` : ""}</div>`;
  }
  // 自分の手札
  const hand = `<div class="hand">${v.myHand.length ? handHTML(v.myHand, c => selected.has(c.id) ? "sel" : "") : `<span class="sub">手札なし</span>`}</div>`;
  // ボタン
  const btn = (id, label, on = true, cls = "") => `<button class="btn small ${cls}" id="${id}" ${on ? "" : "disabled"}>${label}</button>`;
  let buttons = "";
  const n = selected.size;
  if (k === "daifugo") {
    buttons = v.giveCount > 0 ? btn("give", `${v.giveCount}枚わたす`, n === v.giveCount) : myTurn ? btn("play", "出す", n > 0) + btn("pass", "パス", true, "ghost") : "";
  } else if (k === "doubt") {
    buttons = (myTurn ? btn("play", "裏向きで出す", n >= 1 && n <= 4) : "") + (v.pickFrom && v.pickFrom !== me && !v.over ? btn("doubt", "ダウト！", true, "hot") : "");
  } else if (k === "pageone") {
    buttons = myTurn ? btn("play", "出す", n === 1) + btn("draw", "山から引く", !v.canPass, "ghost") + (v.canPass ? btn("pass", "パス", true, "ghost") : "") : "";
    if (v.myHand.length <= 2 && !v.over) buttons += btn("declare", "ページワン！", true, "hot");
    if (v.pickFrom && v.pickFrom !== me && !v.over) buttons += btn("callout", `${esc(by(v.pickFrom).name)} 言い忘れ！`, true, "hot");
    if (wildFor !== null) buttons = `<p class="center"><b>8 のマークを選んでね</b></p><div class="row center">${SUITS.map((s, i) => `<button class="btn small ${i === 1 || i === 2 ? "redtxt" : ""}" data-suit="${i}">${s}</button>`).join("")}</div>`;
  } else if (k === "sevenbridge") {
    buttons = myTurn ? (v.canPass ? btn("play", "役を出す・つける", n > 0) + btn("discard", "1枚捨てて終わる", n === 1, "ghost") : btn("draw", "山から取る") + btn("take", "捨て札を取る", !!v.discardTop, "ghost")) : "";
  } else if (k === "babanuki") {
    buttons = !v.over && v.myHand.length ? btn("shuffle", "手札を混ぜる", true, "ghost") : "";
  } else {
    buttons = btn("play", "出す", n > 0) + btn("draw", "山から引く", true, "ghost") + btn("take", "場を取る", v.field.length > 0, "ghost") + btn("clear", "場を流す", v.field.length > 0, "ghost") + (isHost ? btn("deal", "配り直す", true, "ghost") : "");
  }
  return `<div class="opps">${others}</div>
    ${v.notes.length ? `<div class="notes">${v.notes.map(s => `<span>${esc(s)}</span>`).join("")}</div>` : ""}
    ${field}
    <p class="log">${esc(v.log)}</p>
    ${v.info ? `<p class="info">${esc(v.info)}</p>` : ""}
    ${v.over ? "" : `<div class="mine ${myTurn ? "turn" : ""}"><div class="row between"><b>${myTurn ? "あなたの番！" : v.turn ? `${esc(by(v.turn).name)} の番` : ""}</b><small class="sub">${v.myHand.length}枚</small></div>${hand}<div class="btns">${buttons}</div></div>`}`;
}

renderCards.bind = (v, room, { act, me }) => {
  const app = document.getElementById("app"), k = v.game, rerender = () => document.dispatchEvent(new CustomEvent("moripa-render"));
  app.querySelectorAll(".hand [data-card]").forEach(el => el.onclick = () => {
    const id = +el.dataset.card;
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
  app.querySelectorAll("[data-back]").forEach(el => {
    if (k !== "babanuki" || v.turn !== me) return;
    el.onpointerenter = el.onpointerdown = () => { if (v.hover !== +el.dataset.back) act({ t: "hover", i: +el.dataset.back }); };
    el.onclick = () => act({ t: "pick", i: +el.dataset.back });
  });
};
