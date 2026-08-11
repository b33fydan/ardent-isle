# Fresh critic and coherence review protocol

The purpose of review is to create actionable visual evidence, not ceremonial approval.

## Builder/critic separation

- The builder may provide only the exact run URL, controls, capture viewport, and a request to inspect the current game.
- The critic receives no builder summary, rationale, self-score, or list of intended successes.
- The critic must load the actual running entry through the real browser path. A static code review is invalid.
- If live control is unavailable, the fallback is a fresh, representative 1600 by 900 starting capture plus a traversal capture and the instrumentation receipt. The limitation must be stated.

## Blind paired comparison

For a visual wave, prepare two same-size, unlabeled panels called A and B:

- One is the current Ardent Isle capture.
- One is a legally accessed Tunic reference frame selected for an equivalent category: overworld traversal, landmark composition, depth, or tactile readability.
- Match viewport crop and broad gameplay context where practical. Do not alter either image to favor one.
- Randomize panel order and do not tell the critic which is Ardent Isle until after the verdict.
- Never commit the Tunic frame unless its license permits redistribution.

The critic answers:

1. Which panel is stronger overall, A or B?
2. Which panel is more readable in three seconds?
3. Which has stronger depth, landmark hierarchy, lighting, material separation, and environmental story?
4. What is the single biggest observable gap in the weaker panel?
5. What one bounded change would most reduce that gap?

The critic must choose; ties are not accepted unless both fail the category.

## Verdict states

- Pending: no fresh runtime or paired visual inspection yet.
- Revise: Ardent Isle loses and one focused gap is returned to the builder.
- Competitive: the critic cannot reliably identify the reference as stronger for the tested category.
- Wow: Ardent Isle is chosen as stronger and the critic can name concrete reasons visible in the frame or play.

The word wow without observable evidence is not a passing verdict.

## Iteration loop

1. Record the critic and comparison scope in public/progress.json.
2. Record only the largest gap; defer smaller notes.
3. Send the builder one focused brief and acceptance sentence.
4. Rebuild and verify the actual runtime.
5. Spawn a fresh critic with no prior verdict context.
6. Repeat while the change remains inside Slice 0/1.

The loop does not authorize combat, grapple, crafting, later mystery systems, or unbounded content. If the largest gap belongs to a later slice, record it as deferred and choose the largest in-scope gap.

## Whole-slice coherence pass

Between major waves, a separate fresh reviewer traverses at least two chunk boundaries and judges the integrated result:

- Does the player, terrain, dressing, lighting, fog, camera, and interface feel like one place?
- Are transitions invisible during ordinary movement?
- Do both landmarks remain useful for navigation?
- Can any starting or traversal view see a finite board edge?
- Is anything visually beautiful in isolation but harmful to the whole?

The reviewer returns one integration seam. The builder receives one polish pass, then the production checks and capture protocol run again.
