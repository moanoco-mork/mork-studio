// トランプの遊びで使う小道具（Swift の Int の桁あふれ計算・SeededRNG の1回目・並べ替え）
"use strict";
import { notAllowed } from "./common.js";

// ---------- Swift の &* &+（64ビットで回る計算）。コンピューターの迷いを Swift と同じ式で ----------
export const i64 = x => BigInt.asIntN(64, x);
export const u64 = x => BigInt.asUintN(64, x);
/// hand.reduce(start) { $0 &* 31 &+ $1.id }
export function foldIds(start, cards) {
  let s = i64(BigInt(start));
  for (const c of cards) s = i64(s * 31n + BigInt(c.id));
  return s;
}
/// SeededRNG(seed:).next() の1回目（splitmix64）
export function mixFirst(seed) {
  const M = 0xFFFFFFFFFFFFFFFFn, G = 0x9E3779B97F4A7C15n;
  let state = u64(seed);
  if (state === 0n) state = G;
  state = (state + G) & M;
  let z = state;
  z = ((z ^ (z >> 30n)) * 0xBF58476D1CE4E5B9n) & M;
  z = ((z ^ (z >> 27n)) * 0x94D049BB133111EBn) & M;
  return z ^ (z >> 31n);
}
export const absBig = x => (x < 0n ? -x : x);

// ---------- 並べ替え（Swift の「a が先なら true」を sort に） ----------
export const sorter = less => (a, b) => (less(a, b) ? -1 : less(b, a) ? 1 : 0);
/// タプルの比べ（[1, 2] < [1, 3]）
export function tupleLess(a, b) {
  for (let i = 0; i < a.length; i++) { if (a[i] < b[i]) return true; if (a[i] > b[i]) return false; }
  return false;
}
/// Swift の min(by:)（同じなら先の物）
export function minBy(arr, less) {
  let r; let first = true;
  for (const e of arr) { if (first) { r = e; first = false; } else if (less(e, r)) r = e; }
  return r;
}
/// Swift の max(by:)（同じなら先の物）
export function maxBy(arr, less) {
  let r; let first = true;
  for (const e of arr) { if (first) { r = e; first = false; } else if (less(r, e)) r = e; }
  return r;
}
/// 同じ鍵でまとめる（Swift の Dictionary(grouping:)。並びは最初に出た順）
export function groupBy(arr, key) {
  const m = new Map();
  for (const e of arr) { const k = key(e); if (!m.has(k)) m.set(k, []); m.get(k).push(e); }
  return m;
}

/// 手札の数（view の handCounts）
export function countsOf(hands) {
  const r = {};
  for (const [k, v] of Object.entries(hands)) r[k] = v.length;
  return r;
}
/// 操作の札の id の並び（送られてきた形が変でも落ちないように）
export function idList(a) {
  const ids = a && a.cards;
  if (!Array.isArray(ids) || !ids.every(Number.isInteger)) return null;
  return ids;
}
export const has = (obj, k) => typeof k === "string" && Object.prototype.hasOwnProperty.call(obj, k);
export function member(hands, p) { if (!has(hands, p)) throw notAllowed("部屋にいない人"); }
