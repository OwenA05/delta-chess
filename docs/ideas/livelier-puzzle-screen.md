# Livelier puzzle screen

## Problem Statement
How might we make the puzzle screen feel full and alive without adding text to read?

## Recommended Direction
Reuse the Play and Review pages' parts so puzzles look like the rest of the site, then
add light game feedback. The board opens one move early and slides in the opponent's
last move with its sound. The title is general, so it never hints at the answer.

## Key Assumptions to Validate
- [ ] It feels full, not crowded. Test: try step 1 before adding step 2.
- [x] The board stays big enough on a phone: it still fills the width at 320 and 390 px.
      On a laptop screen (800 px tall) the player bars shrink it from 610 to 528 px.
      The win bar takes another 28 px on a phone.
- [ ] The opening slide doesn't feel slow. It takes 0.7 s, and played correctly in ten
      puzzles in a row. Whether it feels slow needs a person to try it.

## MVP Scope
Step 1: general title, opponent's move slides in with sound, player bars with captured
pieces, move list that fills in as you play.
Step 2: ten progress dots, streak, win bar once solved, green flash and sound, with a
bigger moment every 5 in a row. A hint gives a yellow dot and leaves the streak
alone; a wrong move or Show answer resets it.

## Not Doing (and Why)
- Skill titles while solving: they give the answer away. Practice keeps its title,
  because the player picked that skill.
- Points, levels or a puzzle rating: a lot to build, and too few puzzles to rate.
- Confetti on every solve: gets old quickly.
- Game details such as date and result: more text, and "See the game" covers it.

## Open Questions
- Should the streak carry over to the next day? Starting with: only the best one is kept.
