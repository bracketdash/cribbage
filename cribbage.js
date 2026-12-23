/* Cribbage: counting hands, and working out which cards to throw to the crib. Shared by the
 * page, the tests and tools/throws.js.
 *
 * A card is a number from 0 to 51: 13 for each suit (spades, hearts, clubs, diamonds), ace
 * to king. So its rank is card % 13, with 0 for an ace and 12 for a king.
 */
(function (root) {
  "use strict";

  const RANKS = "A23456789TJQK", SUITS = "shcd";
  const SYMBOLS = ["♠", "♥", "♣", "♦"];
  const SUIT_NAMES = ["spades", "hearts", "clubs", "diamonds"];
  const RANK_NAMES = ["ace", "2", "3", "4", "5", "6", "7", "8", "9", "10", "jack", "queen", "king"];
  const JACK = 10;

  const rankOf = (card) => card % 13;
  const suitOf = (card) => Math.floor(card / 13);
  const worth = (card) => Math.min(rankOf(card) + 1, 10);
  const rankText = (rank) => (rank === 9 ? "10" : RANKS[rank]);
  /** A card in brief, as in 5♥. */
  const cardText = (card) => rankText(rankOf(card)) + SYMBOLS[suitOf(card)];
  const cardName = (card) => `${RANK_NAMES[rankOf(card)]} of ${SUIT_NAMES[suitOf(card)]}`;
  /** A card from two letters, as in "5h" or "Ts". */
  const parse = (text) => SUITS.indexOf(text[1]) * 13 + RANKS.indexOf(text[0]);
  const isCard = (card) => Number.isInteger(card) && card >= 0 && card < 52;

  /** Lowest first, by rank then suit. */
  const inOrder = (cards) => cards.slice().sort((a, b) => rankOf(a) - rankOf(b) || a - b);

  /* ---------- counting a hand ---------- */

  /**
   * Count four cards and the cut, the way you would out loud: every fifteen, pair and run,
   * then a flush and a jack that matches the cut. In the crib, a flush needs the cut as well.
   * Gives { total, parts: [{ kind, cards, points }] }.
   */
  function count(hand, cut, isCrib = false) {
    const all = inOrder([...hand, cut]), parts = [];
    const add = (kind, cards, points) => parts.push({ kind, cards, points });
    const sets = [];
    for (let bits = 1; bits < 1 << all.length; bits++) sets.push(all.filter((_, k) => bits & (1 << k)));
    sets.sort((a, b) => a.length - b.length);
    for (const set of sets) if (set.reduce((sum, card) => sum + worth(card), 0) === 15) add("fifteen", set, 2);
    // Two of a kind is one pair, three is three pairs and four is six.
    for (let r = 0; r < 13; r++) {
      const same = all.filter((card) => rankOf(card) === r);
      if (same.length > 1) add("pair", same, same.length * (same.length - 1));
    }
    // Only the longest runs count, but each way of making one does.
    const isRun = (set) => set.every((card, k) => !k || rankOf(card) === rankOf(set[k - 1]) + 1);
    for (let n = 5; n >= 3; n--) {
      const runs = sets.filter((set) => set.length === n && isRun(set));
      runs.forEach((set) => add("run", set, n));
      if (runs.length) break;
    }
    if (hand.every((card) => suitOf(card) === suitOf(hand[0]))) {
      if (suitOf(cut) === suitOf(hand[0])) add("flush", all, 5);
      else if (!isCrib) add("flush", inOrder(hand), 4);
    }
    const nobs = hand.find((card) => rankOf(card) === JACK && suitOf(card) === suitOf(cut));
    if (nobs !== undefined) add("nobs", [nobs], 1);
    return { total: parts.reduce((sum, part) => sum + part.points, 0), parts };
  }

  /* ---------- counting fast ----------
     Working out averages takes hundreds of thousands of counts. Fifteens, pairs and runs
     depend only on the five ranks, so their points are kept in a table, one entry for each
     of the 13 x 13 x 13 x 13 x 13 ways to list them. */

  let table = null;

  function rankTable() {
    if (table) return table;
    table = new Uint8Array(13 ** 5);
    const ranks = [0, 0, 0, 0, 0];
    (function rec(k, from) {
      if (k === 5) {
        const points = rankPoints(ranks);
        if (points) spread(ranks, points);
        return;
      }
      for (let r = from; r < 13; r++) {
        ranks[k] = r;
        rec(k + 1, r);
      }
    })(0, 0);
    return table;
  }

  /** Fifteens, pairs and runs for five ranks in order. */
  function rankPoints(ranks) {
    let points = 0;
    for (let bits = 3; bits < 32; bits++) {
      let sum = 0;
      for (let k = 0; k < 5; k++) if (bits & (1 << k)) sum += Math.min(ranks[k] + 1, 10);
      if (sum === 15) points += 2;
    }
    for (let i = 0; i < 5; i++) for (let j = i + 1; j < 5; j++) if (ranks[i] === ranks[j]) points += 2;
    // Walk up the ranks: a stretch of three or more in a row scores its length, once for each way to make it.
    let length = 1, ways = 1, same = 1;
    for (let k = 1; k <= 5; k++) {
      if (k < 5 && ranks[k] === ranks[k - 1]) same++;
      else {
        ways *= same;
        same = 1;
        if (k < 5 && ranks[k] === ranks[k - 1] + 1) length++;
        else {
          if (length >= 3) points += length * ways;
          length = ways = 1;
        }
      }
    }
    return points;
  }

  /** Put the points at every order the five ranks can come in. */
  function spread(ranks, points) {
    const used = [false, false, false, false, false];
    (function rec(k, at) {
      if (k === 5) {
        table[at] = points;
        return;
      }
      for (let i = 0; i < 5; i++) {
        if (used[i] || (i && ranks[i] === ranks[i - 1] && !used[i - 1])) continue;
        used[i] = true;
        rec(k + 1, at * 13 + ranks[i]);
        used[i] = false;
      }
    })(0, 0);
  }

  const RANK = Uint8Array.from({ length: 52 }, (_, card) => card % 13);
  const SUIT = Uint8Array.from({ length: 52 }, (_, card) => Math.floor(card / 13));

  /** Just the points for four cards and a cut. */
  function points(a, b, c, d, cut, isCrib = false) {
    const t = table || rankTable();
    let n = t[(((RANK[a] * 13 + RANK[b]) * 13 + RANK[c]) * 13 + RANK[d]) * 13 + RANK[cut]];
    const s = SUIT[cut];
    if (SUIT[a] === SUIT[b] && SUIT[a] === SUIT[c] && SUIT[a] === SUIT[d]) n += SUIT[a] === s ? 5 : isCrib ? 0 : 4;
    if ((RANK[a] === JACK && SUIT[a] === s) || (RANK[b] === JACK && SUIT[b] === s) || (RANK[c] === JACK && SUIT[c] === s) || (RANK[d] === JACK && SUIT[d] === s)) n++;
    return n;
  }

  /* ---------- what the others throw ----------
     The other players don't throw at random. They hold on to fives for their own hands, and throw
     what suits the crib's owner. These say how likely each throw is next to an average one (1),
     by rank. They come from tools/throws.js, which plays a few hundred thousand deals. */

  // THROWS-START
  const PAIRS = {
    owner: [
      2.93, 1.87, 3.29, 2.33, 2.83, 2.91, 1.82, 1.57, 1.61, 2.26, 0.36, 0.39, 0.47, 0.45, 1.71, 0.71, 0.65, 0.56, 0.27, 0.55, 2.64, 1.04, 0.97, 0.7,
      0.61, 0.71, 1.94, 4.23, 0.81, 0.79, 0.72, 0.5, 0.59, 2.26, 3.65, 3.47, 0.53, 0.64, 0.59, 0.37, 0.41, 2.3, 1.84, 2.06, 2.85, 0.45, 0.34, 0.29,
      0.36, 0.93, 0.31, 0.33, 0.91, 1.33, 1.81, 0.42, 0.32, 0.32, 0.32, 0.98, 0.21, 0.25, 0.25, 0.55, 1.43, 1.83, 0.55, 0.52, 0.51, 0.48, 1.43, 0.34,
      0.4, 0.33, 0.31, 0.94, 1.92, 2.56, 0.8, 0.84, 0.76, 0.66, 1.74, 0.55, 0.74, 0.47, 0.37, 0.63, 1.42, 2.05, 3.04,
    ],
    other: [
      0.6, 1.5, 0.57, 1.03, 0.27, 0.42, 0.52, 0.92, 0.48, 0.29, 0.13, 0.16, 0.06, 0.06, 0.02, 0.95, 0.91, 0.88, 0.29, 0.04, 0.27, 1.17, 1.26, 0.91,
      0.99, 0.11, 0.38, 0.35, 1.62, 1.47, 1.1, 0.93, 0.18, 0.86, 0.23, 0.71, 1.54, 1.45, 0.98, 0.93, 0.19, 0.43, 1.19, 0.9, 0.69, 1.43, 0.93, 0.9,
      0.93, 0.07, 1.16, 1.6, 0.59, 0.46, 0.49, 1.24, 0.94, 0.8, 0.83, 0.07, 0.81, 0.89, 1.26, 0.76, 0.62, 0.41, 2.01, 1.37, 1.27, 1.22, 0.05, 1.31,
      1.45, 1.68, 1.69, 1.82, 0.75, 0.68, 2.28, 1.48, 1.33, 1.43, 0.07, 1.76, 2.14, 2.19, 2.12, 3.9, 1.36, 2.56, 0.72,
    ],
  };
  const SINGLES = {
    owner: [
      0.73, 1.02, 1.15, 0.7, 0.96, 0.83, 1.29, 1.34, 0.95, 0.89, 0.84, 1.39, 0.91,
    ],
    other: [
      1.38, 0.87, 0.53, 0.63, 0.05, 0.87, 0.86, 0.94, 1.22, 1.12, 0.67, 1.29, 2.57,
    ],
  };
  // THROWS-END

  /** Where two ranks are in PAIRS: every pair with the higher rank first, from A-A up to K-K. */
  const pairIndex = (r1, r2) => (r1 > r2 ? (r1 * (r1 + 1)) / 2 + r2 : (r2 * (r2 + 1)) / 2 + r1);

  /* ---------- which cards to throw ---------- */

  const DEALT = { 2: 6, 3: 5, 4: 5 }; // cards each, by the number of players
  const deckWithout = (cards) => Array.from({ length: 52 }, (_, card) => card).filter((card) => !cards.includes(card));

  /** Four kept cards over every cut: the average, the lowest, the highest and the average for each rank cut. */
  function handStats(keep, rest) {
    const [a, b, c, d] = keep;
    const sum = new Array(13).fill(0), n = new Array(13).fill(0);
    let total = 0, min = 99, max = 0;
    for (const cut of rest) {
      const p = points(a, b, c, d, cut);
      total += p;
      sum[RANK[cut]] += p;
      n[RANK[cut]]++;
      if (p < min) min = p;
      if (p > max) max = p;
    }
    return { mean: total / rest.length, min, max, byRank: sum.map((s, r) => (n[r] ? s / n[r] : null)) };
  }

  /** The crib's average with your two cards in it, against one other player's two. */
  function cribOfTwo(thrown, rest, mine) {
    const [a, b] = thrown, w = mine ? PAIRS.other : PAIRS.owner;
    let total = 0, weight = 0;
    for (let i = 0; i < rest.length; i++) {
      for (let j = i + 1; j < rest.length; j++) {
        const c = rest[i], d = rest[j], p = w[pairIndex(RANK[c], RANK[d])];
        let sum = 0;
        for (let k = 0; k < rest.length; k++) if (k !== i && k !== j) sum += points(a, b, c, d, rest[k], true);
        total += p * sum;
        weight += p;
      }
    }
    return total / weight / (rest.length - 2);
  }

  /**
   * The crib's average with your one card in it, and three more. With four players that's one from
   * each of the others. With three, it's one from each of the others and one off the deck.
   */
  function cribOfOne(card, rest, mine, players) {
    const own = SINGLES.owner, other = SINGLES.other;
    // How likely a rank is on the whole, over the three places the cards come from: a friend of
    // the crib's or not, or the deck (null). With four players, both sides have two.
    const from = players === 3 ? [mine ? other : own, other, null] : mine ? [own, other, other] : [own, own, other];
    const w = Array.from({ length: 13 }, (_, r) => from.reduce((sum, seat) => sum + (seat ? seat[r] : 1), 0) / 3);
    let total = 0, weight = 0;
    for (let i = 0; i < rest.length; i++) {
      for (let j = i + 1; j < rest.length; j++) {
        const wij = w[RANK[rest[i]]] * w[RANK[rest[j]]];
        for (let k = j + 1; k < rest.length; k++) {
          const p = wij * w[RANK[rest[k]]];
          let sum = 0;
          for (let m = 0; m < rest.length; m++) if (m !== i && m !== j && m !== k) sum += points(card, rest[i], rest[j], rest[k], rest[m], true);
          total += p * sum;
          weight += p;
        }
      }
    }
    return total / weight / (rest.length - 3);
  }

  /**
   * Every way to throw from the cards you were dealt, the best first:
   * [{ keep, thrown, hand: { mean, min, max, byRank }, crib, total }]. The crib counts for you
   * when it's yours (or your partner's), and against you when it isn't.
   */
  function choices(dealt, mine, players = 2) {
    const cards = inOrder(dealt), rest = deckWithout(cards);
    const throws = players === 2 ? cards.flatMap((a, i) => cards.slice(i + 1).map((b) => [a, b])) : cards.map((card) => [card]);
    return throws.map((thrown) => {
      const keep = cards.filter((card) => !thrown.includes(card)), hand = handStats(keep, rest);
      const crib = players === 2 ? cribOfTwo(thrown, rest, mine) : cribOfOne(thrown[0], rest, mine, players);
      return { keep, thrown, hand, crib, total: hand.mean + (mine ? crib : -crib) };
    }).sort((a, b) => b.total - a.total || b.hand.mean - a.hand.mean);
  }

  const api = {
    RANKS, SUITS, SYMBOLS, RANK_NAMES, DEALT, PAIRS, SINGLES, rankOf, suitOf, rankText, cardText, cardName, parse, isCard, inOrder,
    count, points, rankTable, pairIndex, deckWithout, handStats, choices,
  };
  if (typeof module === "object" && module.exports) module.exports = api;
  else root.Cribbage = api;
})(typeof globalThis !== "undefined" ? globalThis : this);
