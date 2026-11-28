# G02-03 Mine Signal source profile

This uses the existing library's Mine Signal mechanism and native chapter shapes:
5x5/4 mines, 5x6/5, 6x6/7 and 6x7/9. It does not create a second catalogue or
claim that a generated picture is executable game logic.

## Source additions

- `src/playmind/mine-signal-runtime.ts`: exact layout validation, deterministic
  procedural layout generator, reference session and snapshot-driven UI bindings.
- `examples/mine-signal.html`: isolated click/touch preview with explicit reveal
  and flag modes, pause/resume, restart and independently keyed local progress.
- Formal native project: new `SeedarkNativePlayMindMineSignalLayout.java` and
  `SeedarkNativePlayMindMineSignalSession.java`, plus package-private import/reveal
  helpers in the existing `SeedarkNativeLogicBoardEngine.java`.

The native wrapper delegates to the original first-reveal relocation, clue,
flag-limit and flood-fill implementation. Normal App sessions are not redirected.
No Activity, HTTP import, full-definition compiler profile, model host capability
or APK admission is installed. The native wrapper does not add persistence.

## Bounded data and actual rules

Layout has exactly profile, rows, seed and moveBudget. Rows use only `.` and `*`,
the four shapes and their fixed mine counts. Seed is signed 32-bit. Reveal budget
is at least the safe-cell count and at most 512. Native/reference actions are
limited to 2048 successful reveal/flag operations before restart is required.

Only the first revealed cell is safe. If that cell contains a mine, it is moved
to the first permitted non-mine cell in a deterministic circular scan using the
native seed/row/column convention. The surrounding cells need not be safe.
Flagging before first reveal does not consume that protection. Flags block
reveal, have a mine-count limit, and do not consume reveal budget. Zero cells
expand through unflagged safe cells. All safe cells revealed wins; a mine hit or
exhausted reveal budget without victory loses. No chord, undo or omniscient hint
has been added or claimed.

## Hidden information and local progress

Player snapshots omit unrevealed values: clues are null for covered/flagged cells.
They show the clicked mine only after an explosion. This is a presentation/data
boundary, not a security sandbox: a browser locally holds the original layout.
Save exports contain that layout and must not be used as a player UI response,
signed proof, authoritative result or reward receipt. Restore revalidates layout
and legally replays successful cell operations, reconstructing first-reveal
relocation rather than trusting saved board values.

The generator uses a bounded shuffle, not the native random generator. Identical
generator seeds do not claim identical native chapter boards. Imported layouts
and action sequences are intended for later native/reference parity tests.
Existence of safe cells is not a no-guess solvability proof. Some generated
positions may require guessing; no measured difficulty or neural generation is
claimed.

## Validation and release

This stage has not run compilation, tests, Java build, browser preview, phone
tests or real model calls. The HTML needs newly compiled CommonJS output in
`dist/playmind/mine-signal-runtime.js`; no preview server was started. New source
is a fourth reference mechanism, not a fourth verified or App-admitted game.
Prior 22 tests and two mechanism successes apply only to the earlier tree.

Next acceptance work: imported-board parity, first-hit mine relocation and integer
overflow, flags before first reveal, flood blocking, terminal behavior, replay
bounds, hidden-clue projection, then real model definition/profile and Lab UI
integration. Live Mix remains unimplemented and publication remains blocked.
