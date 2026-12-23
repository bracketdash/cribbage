// Works out how likely the other players are to throw each rank, for cribbage.js.
// Run with: npm run throws   (it takes about half a minute, and rewrites the numbers in cribbage.js)
//
// It deals a lot of hands and throws from each the way the page would advise. What gets thrown
// changes what a crib is worth, which changes what to throw, so it goes round a few times, starting
// from throws at random, until the numbers settle.
"use strict";
const fs = require("fs"), path = require("path");
const C = require("../cribbage.js");
const { seeded } = require("playset/utils").random;

const DEALS = 60000, ROUNDS = 5;
const T = C.rankTable();
const at = (a, b, c, d, e) => T[(((a * 13 + b) * 13 + c) * 13 + d) * 13 + e];
const PAIRS = [];
for (let hi = 0; hi < 13; hi++) for (let lo = 0; lo <= hi; lo++) PAIRS.push([hi, lo]);
/** How many ways there are to have two cards of these ranks. */
const ways = (hi, lo) => (hi === lo ? 6 : 16);

/** The crib's average for each pair of ranks thrown, given how the other player throws. */
const cribPairs = (w) => PAIRS.map(([a, b]) => {
  let total = 0, weight = 0;
  PAIRS.forEach(([c, d], k) => {
    for (let e = 0; e < 13; e++) {
      const p = w[k] * ways(c, d) * 4;
      total += p * at(a, b, c, d, e);
      weight += p;
    }
  });
  return total / weight;
});

/** The crib's average for each rank thrown, given how likely the other three cards are. */
const cribSingles = (seats) => Array.from({ length: 13 }, (_, a) => {
  let total = 0, weight = 0;
  for (let b = 0; b < 13; b++) for (let c = 0; c < 13; c++) for (let d = 0; d < 13; d++) for (let e = 0; e < 13; e++) {
    const p = seats[0][b] * seats[1][c] * seats[2][d];
    total += p * at(a, b, c, d, e);
    weight += p;
  }
  return total / weight;
});

/** Deal hands, throw the best from each, and count what's thrown. `value` is what throwing some ranks is worth. */
function throwsFrom(size, value, counts, index, rng) {
  const deck = Array.from({ length: 52 }, (_, i) => i);
  for (let g = 0; g < DEALS; g++) {
    for (let i = 0; i < size; i++) {
      const j = i + Math.floor(rng() * (52 - i));
      [deck[i], deck[j]] = [deck[j], deck[i]];
    }
    const dealt = deck.slice(0, size), rest = deck.slice(size);
    let best = -Infinity, pick = 0;
    for (let i = 0; i < size; i++) {
      for (let j = size === 6 ? i + 1 : i; j < (size === 6 ? size : i + 1); j++) {
        const [a, b, c, d] = dealt.filter((_, k) => k !== i && k !== j);
        let sum = 0;
        for (const cut of rest) sum += C.points(a, b, c, d, cut);
        const key = index(dealt[i] % 13, dealt[j] % 13), total = sum / rest.length + value[key];
        if (total > best) {
          best = total;
          pick = key;
        }
      }
    }
    counts[pick]++;
  }
  return counts;
}

const scale = (counts, sizes) => {
  const all = counts.reduce((a, b) => a + b, 0), cards = sizes.reduce((a, b) => a + b, 0);
  return counts.map((n, k) => n / all / (sizes[k] / cards));
};
const minus = (list) => list.map((x) => -x);

const rng = seeded(121);
let pairs = { owner: PAIRS.map(() => 1), other: PAIRS.map(() => 1) };
let singles = { owner: new Array(13).fill(1), other: new Array(13).fill(1) };
for (let round = 1; round <= ROUNDS; round++) {
  const pairSizes = PAIRS.map(([a, b]) => ways(a, b)), one = (r) => r;
  const mine = cribPairs(pairs.other), theirs = cribPairs(pairs.owner);
  pairs = {
    owner: scale(throwsFrom(6, mine, PAIRS.map(() => 0), C.pairIndex, rng), pairSizes),
    other: scale(throwsFrom(6, minus(theirs), PAIRS.map(() => 0), C.pairIndex, rng), pairSizes),
  };
  const ours = cribSingles([singles.owner, singles.other, singles.other]), yours = cribSingles([singles.owner, singles.owner, singles.other]);
  singles = {
    owner: scale(throwsFrom(5, ours, new Array(13).fill(0), one, rng), new Array(13).fill(4)),
    other: scale(throwsFrom(5, minus(yours), new Array(13).fill(0), one, rng), new Array(13).fill(4)),
  };
  const show = (hi, lo) => `${C.RANKS[lo]}${C.RANKS[hi]} ${mine[C.pairIndex(hi, lo)].toFixed(2)} / ${theirs[C.pairIndex(hi, lo)].toFixed(2)}`;
  console.log(`Round ${round}: the crib's average, yours / theirs: ${[[4, 4], [2, 1], [7, 6], [12, 0], [12, 8]].map(([a, b]) => show(a, b)).join(", ")}`);
}

const list = (numbers) => {
  // A throw that never came up can still happen.
  const text = numbers.map((n) => String(+Math.max(n, 0.01).toFixed(2)));
  const lines = [];
  for (let i = 0; i < text.length; i += 24) lines.push("      " + text.slice(i, i + 24).join(", ") + ",");
  return `[\n${lines.join("\n")}\n    ]`;
};
const block = (name, t) => `  const ${name} = {\n    owner: ${list(t.owner)},\n    other: ${list(t.other)},\n  };\n`;
const file = path.join(__dirname, "../cribbage.js");
const code = fs.readFileSync(file, "utf8");
const [start, end] = ["  // THROWS-START\n", "  // THROWS-END"];
const from = code.indexOf(start) + start.length;
fs.writeFileSync(file, code.slice(0, from) + block("PAIRS", pairs) + block("SINGLES", singles) + code.slice(code.indexOf(end)));
console.log("Wrote cribbage.js");
