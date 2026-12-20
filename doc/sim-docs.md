# Sim documentation: `doc/model.md` and `doc/implementation-notes.md`

Every simulation ships two documents in `doc/` (CONVENTIONS §6). This page fixes the **spine**
they share so a reader moving between sims knows where to look, and the **process** that keeps
them accurate. Everything outside the spine belongs to the sim: write what is true and useful for
*this* model and *this* code, not what is true of every sim.

Check a sim with `Baton/scripts/check-sim-docs.sh <SimDir>`. It is advisory: it checks the spine,
companion links, leftovers and dangling file references, not whether the physics is right, and
exits 1 when it printed any warning.

Use the canonical heading names below in new or rewritten docs. The checker also accepts the
listed variants so an accurate existing doc is not rewritten only to rename a heading.

| Spine section | Accepted variants |
|---|---|
| Overview | What … models, Goal |
| Simplifications and assumptions | Simplifications, Limitations, Idealizations, Approximations |
| References | Sources, Data and sources, Provenance |
| Architecture | Layout, Structure, Shape, Source layout, Layers |
| Key design decisions | Design decisions, Decisions |
| Testing | Tests, any heading ending in "testing" (e.g. Tooling and testing) |

## `doc/model.md`: for educators

Audience: a teacher or sim designer. Plain language, equations in the notation a textbook would
use; class and file names only where they help a reviewer find the source of a number.

```
# <Sim Title> — Model                     one H1, then a short intro linking implementation-notes.md
## Overview                               required: what is modelled, which screens, and what
                                          students observe, measure, calculate or manipulate
## …sim-specific sections…               per screen or per topic: quantities, units, equations,
                                          ranges and defaults, data sources, numerical method
## Simplifications and assumptions        required: what is idealized or left out, limits of the
                                          data, sampling or calibration, and what the sim does not
                                          claim
## References                             textbooks, papers, data sets, upstream sims; required
                                          whenever external material informs the model
```

- **Verify every number at its source.** Configured quantities (ranges, defaults, constants) must
  match the `*Constants.ts` / model `Range` they describe. Measured, derived and externally sourced
  values must match their calibration, calculation, dataset or cited source. Say which values are
  approximations. Remove a number you cannot trace.
- **Measured reference values** (tracked from a video clip, read from a data set) cannot be checked
  against code. Keep them, say how they were obtained (clip, frames, fit) and give their
  uncertainty. Calibration tables for clips or instruments get their own sim-specific section,
  e.g. `## Clip calibration`.
- Recommended when the sim has physical quantities: a `## Quantities and units` table.
- Data-driven sims: say where the data came from, when it was frozen, and how to refresh it
  (or link the script that does).
- Teaching suggestions belong in the README Features or a handout, not here, unless they explain
  a modelling choice.

## `doc/implementation-notes.md`: for maintainers

Audience: the next developer (or agent) changing the code. It records what the code cannot show:
structure, invariants, the reasons behind non-obvious choices, and traps.

```
# <Sim Title> — Implementation Notes     one H1, then a short intro linking model.md
## Architecture                           required: source layout, screens, who owns which state,
                                          how model and view connect
## Key design decisions                   required: choices a maintainer could be tempted to undo,
                                          with the reason (invariants, performance, pedagogy)
## …sim-specific sections…               rendering, numerics, data pipeline, hardware, etc.
## Accessibility                          recommended: this sim's keyboard paths, descriptions,
                                          sound — not the fleet rules
## Testing                                required: what this sim's tests cover and any harness
                                          or manual check that is specific to it
## Known gaps                             optional: limitations and deferred work, kept current
```

## Which file owns what

| File | Owns |
|---|---|
| `doc/model.md` | the physics, math, data and their limits, for educators |
| `doc/implementation-notes.md` | architecture, invariants, design rationale, sim-specific testing |
| `AGENTS.md` | short working rules for agents: commands, traps, "never do X"; links to the two docs for detail rather than repeating their tables |
| `README.md` | the six fixed sections for users and contributors |

Sims built on a shared engine (the Keystone video-analysis sims, the PASCO hardware sims) link
the engine's own documentation and describe only the engine behaviour this sim depends on or
configures differently. Do not re-describe the engine in every sim.

## What not to write

These are what made the docs drift into repetition. Link instead of copying:

- **Fleet boilerplate.** Node version, `npm` script lists, generic disposal rules, lint/knip/
  dependency-cruiser descriptions, the memory-leak suite's purpose, PWA install behaviour. These
  live in `.github/AGENTS.md`, `Baton/CONVENTIONS.md` and the README *Scripts* section. Mention a
  fleet mechanism only where this sim departs from it or uses it in a non-obvious way.
- **Template leftovers.** The template's *Multi-screen simulations*, *PWA*, *Common components*
  and *Known template stubs* sections, and any `(example)` / "do not ship" text. A single-screen
  sim does not need a section saying it is single-screen.
- **Exhaustive file listings.** A tree of the important folders helps; listing every file goes
  stale on the next refactor. Prefer naming the few files a reader must open first.
- **History.** "Fixed in" commit hashes and dates of past sweeps. Keep the rule that the fix
  established; git keeps the history. A commit that pins a reproducible baseline (for example a
  solver comparison) is a reference, not history, and stays.

## Keeping them accurate

Update the docs in the same PR as the code they describe. When reviewing a sim's docs:

1. Run `Baton/scripts/check-sim-docs.sh <SimDir>` and fix every warning (missing spine section,
   missing companion link, template leftover, fleet boilerplate, backticked path or `.ts` file
   that no longer exists). Reference another repo's file as `OtherRepo/src/…` or with a Markdown
   link, so the checker does not resolve it against this sim.
2. Read the model code and constants, then check every number, range, default and equation in
   `model.md` against them.
3. Check every class, file, query parameter and test named in `implementation-notes.md` still
   exists and still does what the note says.
4. Cut anything listed under *What not to write*; keep sim-specific substance even if it is long.
