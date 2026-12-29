# Agent evals

Replays failures that fleet reviews keep finding, against any version of the guidance and tools agents work with.
Each case checks out a real sim just before the fix, removes the faulty code, and asks an agent to write it again.
Hidden tests then check behaviour (real touch input, screen-reader clicks, a real language switch), not code style.

```bash
cd evals
node run.mjs verify                                # graders vs history; no model calls
node run.mjs run --variant live --trials 2         # run and grade the guidance as it is now
node run.mjs run --variant baseline --case step-back-name
node run.mjs report                                # compare finished runs
node run.mjs regrade <run-id>                      # rescore saved work after changing a grader
```

Options: `--split dev|holdout`, `--case` (repeatable), `--trials`, `--jobs`, `--model`, `--effort`, `--timeout` (seconds),
`--keep-workspaces`. Needs Linux with `bwrap`, a logged-in `claude`, and each sim cloned beside Baton with its
`node_modules` installed. Runs use your own Claude plan: roughly $1 (API-equivalent) per small case and $3 to $5 per
`screen-*` case. A run cut off by a usage limit is left out of the scores.

## Change what the agent sees

| To change | Edit |
|---|---|
| Skills, tools, conventions | this Baton checkout (`skills/`, `scripts/`, `*.md`), then run `--variant live` |
| Shared `AGENTS.md` | the sibling `.github` clone, or another checkout named by `EVAL_GITHUB_DIR` |
| Root `AGENTS.md`, `.claude/` | the superproject, or another checkout named by `EVAL_ROOT_DIR` |
| System prompt | `variants/<name>/system-prompt.md` (appended to Claude Code's own) |
| Anything else in the workspace, including a sim's `AGENTS.md` | files under `variants/<name>/`, copied over the workspace |
| A pinned version to compare with | `variants/<name>.json`: a commit or `worktree` for each repo |

`variants/baseline.json` pins the guidance as it was on 2026-12-24, including the plugin version installed then.

## Language-switch experiment

Run `node run.mjs run --variant locale --case locale-switch-panel --case screen-hadron-builder` from here.
The variant uses live guidance and adds [a visible regression test](variants/locale/ParticleZoo/tests/hadronLocale.test.ts)
to the sandbox. Inside ParticleZoo, `npm test -- hadronLocale` runs just that test. Ordinary `npm test` includes it.
The setup enables switching for that file alone. The hidden graders stay separate.

In [locale.json](variants/locale.json), `overlayCases` limits the overlay to the listed cases. The runner applies
`edits` to the sim after stripping the task code and before copying the overlay. Each marker must match once.
The panel case informed this experiment, so report it as a regression case and exclude it from claims about
unseen tasks. The visible test detected the original Spanish label error and both faulty saved attempts, and
passed on the historical fix and the successful attempt. This measures detection only.

## Cases

`cases/<id>/case.json` names the sim, the commit that fixed it, what to remove, and the review finding it came from;
`prompt.md` is the whole task; `hidden.test.ts` holds the graders. `[target]` tests check the historical defect,
`[basic]` tests check that the feature works at all. A run is solved when both pass and the sim type-checks.

`verify` must pass before a case counts: the shipped code has to fail `[target]` and pass `[basic]`, and the fixed code
has to pass both. When an agent fails, read its diff before believing the score; a grader can be wrong too.

Tune against `dev`. Score `holdout` only to check that a change carries over, and don't write guidance from it.

## Sandbox

The agent sees a read-only machine with a copy of the workspace mounted at the usual path. The fixed sims, these evals,
past transcripts, memories, SSH keys and the GitHub login are hidden, so it can't look up answers or push. `~/.claude`
is writable, because the CLI needs it to use your login.
