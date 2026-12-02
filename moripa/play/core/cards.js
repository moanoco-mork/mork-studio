// トランプの遊びをまとめて出す（Table.swift の TableGames.make のトランプの分）
"use strict";
import { Daifugo, defaultDaifugoRules, DAIFUGO_RULE_LABELS } from "./cards_daifugo.js";
import { Doubt } from "./cards_doubt.js";
import { PageOne } from "./cards_pageone.js";
import { SevenBridge } from "./cards_sevenbridge.js";
import { Babanuki } from "./cards_babanuki.js";
import { FreeTrump } from "./cards_free.js";

export { Daifugo, defaultDaifugoRules, DAIFUGO_RULE_LABELS, Doubt, PageOne, SevenBridge, Babanuki, FreeTrump };

export const CARD_GAMES = { daifugo: Daifugo, doubt: Doubt, pageone: PageOne, sevenbridge: SevenBridge, babanuki: Babanuki, free: FreeTrump };

/// 遊びの名前の鍵から、トランプの遊びを作る（知らない鍵は、ただのトランプを全部配って）
export function makeCardGame(key, { players, host, starter, seed, daifugo, previousRanking = null }) {
  switch (key) {
    case "daifugo": return new Daifugo({ players, starter, rules: daifugo, previousRanking, seed });
    case "doubt": return new Doubt({ players, starter, seed });
    case "pageone": return new PageOne({ players, starter, seed });
    case "sevenbridge": return new SevenBridge({ players, starter, seed });
    case "babanuki": return new Babanuki({ players, starter, seed });
    default: {
      const g = new FreeTrump({ players, host, starter, jokers: 1, seed });
      try { g.apply({ t: "deal", n: null }, host); } catch { /* 親がいなければ配らない */ }
      return g;
    }
  }
}
