const C = window.Cribbage;
const STORAGE_KEY = "cribbage";
const FEW = 5; // how many choices to show before "Show all"
const THROW_COUNT = { 2: "two cards", 3: "one card", 4: "one card" };
const KINDS = { fifteen: "Fifteen", pair: "Pair", run: "Run", flush: "Flush", nobs: "Nobs" };

const $ = (id) => document.getElementById(id);
const modeEl = $("mode"), setupEl = $("setup"), playersEl = $("players"), cribEl = $("crib"), handLabel = $("hand-label"), handEl = $("hand");
const isCribEl = $("is-crib"), hintEl = $("hint"), deckEl = $("deck"), clearEl = $("clear"), randomEl = $("random"), resultsEl = $("results");
const paneEl = document.querySelector(".ps-panes");

/* `dealt` is the hand to throw from. `held` is the hand to count: up to four cards, with the cut apart from them. */
const state = load();
let picked = 0;       // which choice is shown on the hand: 0 is the best
let showAll = false;
let worked = { key: "", choices: [] }; // the last answer, kept so showing another choice is instant

/* ---------- saving ---------- */

function load() {
  const saved = Playset.store.read(STORAGE_KEY) || {};
  const cards = (list, top) => (Array.isArray(list) && list.length <= top && list.every(C.isCard) && new Set(list).size === list.length ? list : []);
  const players = C.DEALT[saved.players] ? saved.players : 2;
  const held = cards(saved.held, 4);
  return {
    mode: saved.mode === "count" ? "count" : "throw", players, mine: saved.mine !== false, dealt: cards(saved.dealt, C.DEALT[players]),
    held, cut: C.isCard(saved.cut) && !held.includes(saved.cut) ? saved.cut : null, crib: saved.crib === true,
  };
}

const save = () => Playset.store.write(STORAGE_KEY, state);

/* ---------- the cards ---------- */

const inHand = () => (state.mode === "throw" ? state.dealt : state.cut === null ? state.held : [...state.held, state.cut]);
const size = () => (state.mode === "throw" ? C.DEALT[state.players] : 5);
const isFull = () => inHand().length === size();
const isRed = (card) => C.suitOf(card) === 1 || C.suitOf(card) === 3;

function addCard(card) {
  if (inHand().includes(card) || isFull()) return;
  if (state.mode === "throw") state.dealt = C.inOrder([...state.dealt, card]);
  else if (state.held.length < 4) state.held = C.inOrder([...state.held, card]);
  else state.cut = card;
  changed();
}

function removeCard(card) {
  if (state.mode === "throw") state.dealt = state.dealt.filter((c) => c !== card);
  else if (card === state.cut) state.cut = null;
  else state.held = state.held.filter((c) => c !== card);
  changed();
}

function changed() {
  picked = 0;
  showAll = false;
  save();
  render();
}

/** Every choice for the hand shown, best first. */
function choices() {
  const key = [state.players, state.mine, ...state.dealt].join();
  if (worked.key !== key) worked = { key, choices: C.choices(state.dealt, state.mine, state.players) };
  return worked.choices;
}

/* ---------- drawing ---------- */

const mini = (card) => `<span class="card mini${isRed(card) ? " red" : ""}">${C.cardText(card)}</span>`;
const one = (n) => n.toFixed(1);
const signed = (n) => (state.mine ? "+" : "−") + one(n);
const plural = (n, word) => `${n} ${word}${n === 1 ? "" : "s"}`;

function buildDeck() {
  deckEl.innerHTML = Array.from({ length: 52 }, (_, card) => {
    const r = C.rankOf(card);
    const cls = `ps-plain card${isRed(card) ? " red" : ""}${r === 0 ? " starts" : ""}${r < 7 ? " top-row" : ""}`;
    return `<button type="button" class="${cls}" data-card="${card}" aria-label="${C.cardName(card)}">${C.cardText(card)}</button>`;
  }).join("");
}

function drawHand() {
  const thrown = state.mode === "throw" && isFull() ? choices()[picked].thrown : [];
  const cards = state.mode === "throw" ? state.dealt : state.held;
  const slot = (cls) => `<span class="slot${cls}" aria-hidden="true"></span>`;
  const button = (card, cls = "") =>
    `<button type="button" class="ps-plain card${isRed(card) ? " red" : ""}${thrown.includes(card) ? " is-thrown" : ""}${cls}" data-card="${card}" aria-label="${C.cardName(card)}${thrown.includes(card) ? ", throw this" : ""}${cls ? ", the cut" : ""}, tap to take it out">`
    + `<span>${C.rankText(C.rankOf(card))}</span><span class="suit">${C.SYMBOLS[C.suitOf(card)]}</span></button>`;
  const places = state.mode === "throw" ? size() : 4;
  let html = cards.map((card) => button(card)).join("");
  for (let k = cards.length; k < places; k++) html += slot(k === cards.length ? " is-next" : "");
  if (state.mode === "count") html += state.cut === null ? slot(` cut${cards.length === 4 ? " is-next" : ""}`) : button(state.cut, " cut");
  handEl.innerHTML = html;
}

function hintText() {
  const n = inHand().length;
  if (state.mode === "throw") {
    if (isFull()) return "The lifted cards go to the crib. Tap a card to change it.";
    return n ? `Tap ${size() - n} more.` : `Tap the ${C.DEALT[state.players]} cards you were dealt.`;
  }
  if (isFull()) return "Tap a card to change it.";
  if (state.held.length === 4) return "Now tap the card that was cut.";
  return state.held.length ? `Tap ${4 - state.held.length} more.` : "Tap the four cards in the hand, then the cut.";
}

function throwResults() {
  if (!isFull()) return `<div class="ps-panel advice"><p class="ps-hint">The best ${state.players === 2 ? "cards" : "card"} to throw will show here once your hand is in.</p></div>`;
  const all = choices(), c = all[picked];
  const best = picked === 0;
  const lead = all[0].total - c.total;
  const low = Math.min(...c.hand.byRank.filter((x) => x !== null)), high = Math.max(...c.hand.byRank.filter((x) => x !== null));
  const rows = (showAll ? all : all.slice(0, Math.max(FEW, picked + 1))).map((x, k) => `<li><button type="button" class="ps-plain choice" data-pick="${k}" aria-pressed="${k === picked}" aria-label="Throw ${x.thrown.map(C.cardName).join(" and ")}: hand ${one(x.hand.mean)}, crib ${signed(x.crib)}, total ${one(x.total)}">
      <span>${x.thrown.map(mini).join("")}</span><span>${one(x.hand.mean)}</span><span>${signed(x.crib)}</span><b>${one(x.total)}</b></button></li>`).join("");
  return `<div class="ps-panel ps-panel--advice advice">
      <h2>Throw ${c.thrown.map(mini).join(" ")}</h2>
      <div class="sums">
        <span><small>Hand</small> <b>${one(c.hand.mean)}</b></span><span class="sign" aria-hidden="true">${state.mine ? "+" : "−"}</span>
        <span><small>${state.mine ? (state.players === 4 ? "Our crib" : "My crib") : "Their crib"}</small> <b>${one(c.crib)}</b></span><span class="sign" aria-hidden="true">=</span>
        <span><small>Total</small> <b>${one(c.total)}</b></span>
      </div>
      <p class="range">${best ? "The best throw, on average." : lead < 0.05 ? "As good as the best throw." : `${one(lead)} behind the best throw.`} The hand scores ${c.hand.min === c.hand.max ? c.hand.min : `${c.hand.min} to ${c.hand.max}`}.</p>
    </div>
    <h2 class="ps-label">What the hand scores after each cut</h2>
    <ol class="cuts">${c.hand.byRank.map((x, r) => (x === null
      ? `<li style="--good:0"><b>${C.rankText(r)}</b>–</li>`
      : `<li style="--good:${high > low ? ((x - low) / (high - low)).toFixed(2) : 0}"><b>${C.rankText(r)}</b>${Math.round(x)}</li>`)).join("")}</ol>
    <h2 class="ps-label">Every choice</h2>
    <div class="choice heads" aria-hidden="true"><span>Throw</span><span>Hand</span><span>Crib</span><span>Total</span></div>
    <ol class="choices">${rows}</ol>
    <div class="more">${all.length > FEW ? `<button type="button" class="ps-btn--quiet ps-btn--sm" id="all">${showAll ? "Show fewer" : `Show all ${all.length}`}</button>` : ""}
    <button type="button" class="ps-btn--quiet ps-btn--sm" id="count-it">Count this hand with the cut</button></div>`;
}

function countResults() {
  if (!isFull()) return `<div class="ps-panel advice"><p class="ps-hint">The count will show here once all five cards are in.</p></div>`;
  const { total, parts } = C.count(state.held, state.cut, state.crib);
  let sum = 0;
  const name = (part) => (part.kind === "pair" ? { 2: "Pair", 6: "Three of a kind", 12: "Four of a kind" }[part.points] : part.kind === "run" ? `Run of ${part.points}` : KINDS[part.kind]);
  return `<div class="ps-panel ps-panel--advice advice"><p class="total">${total}</p><p class="range">${total ? plural(total, "point").replace(/^\d+ /, "") + (state.crib ? " in the crib" : " in the hand") : "Nothing this time"}</p></div>
    ${parts.length ? `<ol class="parts">${parts.map((part) => `<li><span class="kind">${name(part)} for ${part.points}</span>${part.cards.map(mini).join("")}<b class="points" title="So far"><span class="ps-sr-only">so far: </span>${(sum += part.points)}</b></li>`).join("")}</ol>` : ""}`;
}

function press(el, key, value) {
  el.querySelectorAll("button").forEach((b) => b.setAttribute("aria-pressed", String(b.dataset[key] === value)));
}

function render() {
  const throwing = state.mode === "throw", full = isFull(), hand = inHand();
  press(modeEl, "mode", state.mode);
  press(playersEl, "players", String(state.players));
  press(cribEl, "mine", state.mine ? "1" : "");
  cribEl.firstElementChild.textContent = state.players === 4 ? "Ours" : "Mine";
  setupEl.hidden = !throwing;
  isCribEl.hidden = throwing;
  isCribEl.firstElementChild.checked = state.crib;
  handLabel.textContent = throwing ? `Your cards: throw ${THROW_COUNT[state.players]}` : "The hand and the cut";
  drawHand();
  hintEl.textContent = hintText();
  deckEl.querySelectorAll("button").forEach((b, card) => { b.disabled = full || hand.includes(card); });
  clearEl.disabled = !hand.length;
  paneEl.classList.toggle("is-full", full);
  resultsEl.innerHTML = throwing ? throwResults() : countResults();
}

/* ---------- taps and keys ---------- */

const tapped = (e, key) => {
  const b = e.target.closest(`[data-${key}]`);
  return b && !b.disabled ? b.dataset[key] : undefined;
};

buildDeck();
render();

modeEl.addEventListener("click", (e) => {
  const mode = tapped(e, "mode");
  if (!mode || mode === state.mode) return;
  state.mode = mode;
  changed();
});

playersEl.addEventListener("click", (e) => {
  const players = Number(tapped(e, "players"));
  if (!players) return;
  state.players = players;
  state.dealt = state.dealt.slice(0, C.DEALT[players]); // fewer are dealt with more players
  changed();
});

cribEl.addEventListener("click", (e) => {
  const mine = tapped(e, "mine");
  if (mine === undefined) return;
  state.mine = !!mine;
  changed();
});

isCribEl.addEventListener("change", (e) => {
  state.crib = e.target.checked;
  changed();
});

deckEl.addEventListener("click", (e) => {
  const card = tapped(e, "card");
  if (card === undefined) return;
  addCard(Number(card));
  // The card's button is off now, so with a keyboard the focus goes to the next one, or to the answer.
  if (e.detail === 0) {
    const next = isFull() ? handEl.querySelector("button") : nextInDeck(Number(card), 1);
    if (next) next.focus();
  }
});

handEl.addEventListener("click", (e) => {
  const card = tapped(e, "card");
  if (card === undefined) return;
  removeCard(Number(card));
  if (e.detail === 0) deckEl.children[Number(card)].focus();
});

/** The nearest card still in the deck, going one way and then the other. */
function nextInDeck(card, step) {
  const all = [...deckEl.children];
  for (const by of [step, -step]) for (let c = card + by; c >= 0 && c < 52; c += by) if (!all[c].disabled) return all[c];
  return null;
}

/** Arrow keys move around the deck: each suit is a row of seven and a row of six. */
deckEl.addEventListener("keydown", (e) => {
  const card = [...deckEl.children].indexOf(e.target);
  if (card < 0) return;
  const cell = (c) => C.suitOf(c) * 14 + C.rankOf(c), at = (k) => Math.floor(k / 14) * 13 + (k % 14);
  const to = Playset.grid.arrow(cell(card), e.key, 8, 7, { skip: (k) => k % 14 === 13 || deckEl.children[at(k)].disabled });
  if (to < 0) return;
  e.preventDefault();
  deckEl.children[at(to)].focus();
});

resultsEl.addEventListener("click", (e) => {
  const pick = tapped(e, "pick"), button = e.target.closest("button");
  if (pick !== undefined) {
    picked = Number(pick);
    render();
    resultsEl.querySelector(`[data-pick="${pick}"]`).focus({ preventScroll: true });
  } else if (button && button.id === "all") {
    showAll = !showAll;
    if (!showAll) picked = 0;
    render();
    $("all").focus({ preventScroll: true });
  } else if (button && button.id === "count-it") {
    state.held = choices()[picked].keep;
    state.cut = null;
    state.crib = false;
    state.mode = "count";
    changed();
    paneEl.scrollIntoView({ block: "start" });
  }
});

clearEl.addEventListener("click", () => {
  if (state.mode === "throw") state.dealt = [];
  else {
    state.held = [];
    state.cut = null;
  }
  changed();
});

randomEl.addEventListener("click", () => {
  const cards = Playset.random.shuffle(C.deckWithout([])).slice(0, size());
  if (state.mode === "throw") state.dealt = C.inOrder(cards);
  else {
    state.held = C.inOrder(cards.slice(0, 4));
    state.cut = cards[4];
  }
  changed();
});

window.CribbageApp = {
  state,
  /** Show a hand from text, as in "5h 5d Jc Qs 2h 3h". */
  set(text, more = {}) {
    Object.assign(state, more, { dealt: C.inOrder(text.split(" ").map(C.parse)) });
    changed();
  },
};
