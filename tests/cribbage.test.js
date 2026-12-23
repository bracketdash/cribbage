// Run with: npm test, or node tests/cribbage.test.js
"use strict";
const C = require("../cribbage.js");
const { seeded, sample } = require("playset/utils").random;
const { check, eq, section, done } = require("./check.js").suite();

const cards = (text) => text.split(" ").map(C.parse);
/** What a hand and cut score, as in "5h 5c 5d Js" with "5s". */
const total = (hand, cut, crib) => C.count(cards(hand), C.parse(cut), crib).total;
const kinds = (hand, cut, crib) => C.count(cards(hand), C.parse(cut), crib).parts.map((p) => p.kind + p.points).join(" ");
const near = (a, b, by) => Math.abs(a - b) <= by;

section("Cards", () => {
  eq("there and back", ["As", "Th", "Kd"].map((t) => C.cardText(C.parse(t))), ["A♠", "10♥", "K♦"]);
  eq("names", C.cardName(C.parse("Jc")), "jack of clubs");
  eq("in order by rank", C.inOrder(cards("Kh 2s Ad 2c")).map(C.cardText), ["A♦", "2♠", "2♣", "K♥"]);
});

section("Counting", () => {
  eq("the best hand there is", total("5h 5c 5d Js", "5s"), 29);
  eq("the next best", total("5h 5c 5d 5s", "Jd"), 28);
  eq("nothing at all", kinds("2h 4c 6d Ks", "Qh"), "");
  eq("a double run", kinds("7h 8c 8d 9s", "Kh"), "fifteen2 fifteen2 pair2 run3 run3");
  eq("a double double run", total("4h 5c 5d 6s", "6h"), 24);
  eq("a triple run", total("3h 3c 3d 4s", "5h"), 21);
  eq("a run of five is one run", kinds("8h 9c Td Js", "Qh"), "run5");
  eq("an ace is low only", kinds("Qh Kc Ad 2s", "7h"), "");
  eq("three of a kind", kinds("9h 9c 9d Ks", "Qh"), "pair6");
  eq("four in hand make a flush", kinds("2h 4h 6h Kh", "Qs"), "flush4");
  eq("but not in the crib", kinds("2h 4h 6h Kh", "Qs", true), "");
  eq("all five do, in both", [kinds("2h 4h 6h Kh", "Qh"), kinds("2h 4h 6h Kh", "Qh", true)], ["flush5", "flush5"]);
  eq("three and the cut aren't a flush", kinds("2h 4h 6h Ks", "Qh"), "");
  eq("nobs is the jack in hand", [kinds("2h 4h 6s Jd", "Qd"), kinds("2h 4h 6s Qd", "Jd")], ["nobs1", ""]);
});

section("The fast count agrees", () => {
  const rng = seeded(3), deck = C.deckWithout([]);
  let ok = 0;
  const n = 20000;
  for (let i = 0; i < n; i++) {
    const [a, b, c, d, cut] = sample(deck, 5, rng), crib = i % 2 === 1;
    if (C.points(a, b, c, d, cut, crib) === C.count([a, b, c, d], cut, crib).total) ok++;
  }
  eq(`with the full one (${n} hands)`, ok, n);
});

section("Every hand there is", () => {
  // The counts for all 12,994,800 hands and cuts are well known.
  const tally = new Array(30).fill(0);
  for (let a = 0; a < 52; a++) for (let b = a + 1; b < 52; b++) for (let c = b + 1; c < 52; c++) for (let d = c + 1; d < 52; d++) {
    for (let cut = 0; cut < 52; cut++) if (cut !== a && cut !== b && cut !== c && cut !== d) tally[C.points(a, b, c, d, cut)]++;
  }
  eq("how many score 29, 28, 24 and 0", [tally[29], tally[28], tally[24], tally[0]], [4, 76, 3680, 1009008]);
  eq("19, 25, 26 and 27 can't be made", [tally[19], tally[25], tally[26], tally[27]], [0, 0, 0, 0]);
});

section("What to throw", () => {
  const all = C.choices(cards("5h 5c Jd Qs 2h 3h"), true);
  eq("15 ways to throw two of six", all.length, 15);
  eq("the best keeps the fives and faces", all[0].thrown.map(C.cardText), ["2♥", "3♥"]);
  check("best first", all.every((x, k) => !k || x.total <= all[k - 1].total));
  const theirs = C.choices(cards("5h 5c Jd Qs 2h 3h"), false);
  check("their crib counts against you", theirs.every((x) => near(x.total, x.hand.mean - x.crib, 1e-9)));
  check("nobody gives away a pair of fives", C.choices(cards("5h 5c 9d Ks 2h 7h"), false)[0].thrown.every((c) => C.rankOf(c) !== 4));
  eq("three and four players throw one of five", [3, 4].map((n) => C.choices(cards("5h 5c Jd Qs 2h"), true, n).map((x) => x.thrown.length + x.keep.length)), [[5, 5, 5, 5, 5], [5, 5, 5, 5, 5]]);
});

section("The averages", () => {
  const dealt = cards("5h 5c Jd Qs 2h 3h"), rest = C.deckWithout(dealt);
  const x = C.choices(dealt, true).find((c) => c.thrown.map(C.cardText).join() === "5♥,5♣");
  const hand = rest.map((cut) => C.count(x.keep, cut).total);
  check("the hand's is over every cut", near(x.hand.mean, hand.reduce((a, b) => a + b, 0) / 46, 1e-9) && x.hand.min === Math.min(...hand) && x.hand.max === Math.max(...hand));
  // The crib's, the long way.
  let sum = 0, weight = 0;
  rest.forEach((c, i) => rest.slice(i + 1).forEach((d) => {
    const p = C.PAIRS.other[C.pairIndex(C.rankOf(c), C.rankOf(d))];
    for (const cut of rest) {
      if (cut === c || cut === d) continue;
      sum += p * C.count([...x.thrown, c, d], cut, true).total;
      weight += p;
    }
  }));
  check("the crib's is over every throw and cut", near(x.crib, sum / weight, 1e-9), [x.crib, sum / weight]);
  // Published tables, from millions of games, put these near 8.9, 7.0 and 3.4 in your own crib.
  const own = (throwing, others) => C.choices(cards(`${throwing} ${others}`), true).find((c) => c.thrown.map(C.cardText).join() === C.inOrder(cards(throwing)).map(C.cardText).join()).crib;
  check("and close to the published ones", near(own("5h 5s", "9c Kd Ac 7d"), 8.9, 0.5) && near(own("2h 3s", "9c Kd 8c 7d"), 7, 0.5) && near(own("As Kh", "9c 4d 8c 7d"), 3.4, 0.5), [own("5h 5s", "9c Kd Ac 7d"), own("2h 3s", "9c Kd 8c 7d"), own("As Kh", "9c 4d 8c 7d")]);
  check("there's a likelihood for every throw", [C.PAIRS.owner, C.PAIRS.other].every((w) => w.length === 91 && w.every((n) => n > 0)) && [C.SINGLES.owner, C.SINGLES.other].every((w) => w.length === 13 && w.every((n) => n > 0)));
  check("a five goes in your own crib far more than theirs", C.SINGLES.owner[4] > 5 * C.SINGLES.other[4]);
});

done();
