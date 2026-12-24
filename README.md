# Cribbage Helper

1. Go here: https://bracketdash.github.io/cribbage/
2. Say how many are playing (2, 3 or 4) and whose crib it is, then tap the cards you were dealt.
3. See the best cards to throw to the crib, lifted out of your hand. Below that is what the hand will score after each card that could be cut, and every other choice in order. Tap a choice to see it on your hand.
4. Tap Count a hand to score four cards and the cut: every fifteen, pair and run, a flush and nobs, with the running count to say out loud. Tick *This is the crib* for the crib, where a flush needs all five cards.

## How it works

For each way to throw, it counts the cards you'd keep with every card that could be cut, and takes the average. Then it does the same for the crib: your throw, with every pair the other player could throw and every cut. The total is the hand, plus the crib if it's yours, or less the crib if it's theirs. With three or four players you throw one card, and the rest of the crib comes from the others (and one off the deck, with three).

The other players don't throw at random. They keep their fives, and throw good cards to their own crib and poor ones to yours. So each throw they could make counts for as much as it's likely. Those odds are in `cribbage.js`, and `npm run throws` works them out: it deals hundreds of thousands of hands, throws the best from each, and goes round again until the numbers settle. The averages come out close to the published tables, such as about 8.9 for a pair of fives in your own crib.

It leaves out pegging, the points you make while playing the cards out. It doesn't know the score either: near the end of a game, a safe hand can be better than the best average.

## Built with

[Playset](https://bracketdash.github.io/playset/) draws the page: its stylesheet, controls, the help window and the light / dark / system switch. Its utils plugin shuffles, saves your cards and moves around the deck with the arrow keys. It loads from jsDelivr, so the folder is just the page, `app.js` (the page's code), `cribbage.js` (counting, and what to throw) and `styles.css`. Open `index.html` straight from disk, or see it live.

Tests: `npm install`, then `npm test`. `tests/cribbage.test.js` checks the count on known hands and on all 12,994,800 there are, and the averages against the long way of working them out. `tests/page.test.js` checks that `index.html` asks for the newest copy of each file. Run `npm run stamp` after changing one, so nobody's browser mixes the new page with an old file it had saved.
