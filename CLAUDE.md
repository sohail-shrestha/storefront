# Claude Code Instructions

## Read first — every session, no exceptions

Before writing any code or continuing any task, you **must** read these two files:

1. **`BUILD_PROMT.md`** — the complete product specification, tech stack, working rules (Section 1), milestones, and extension points.
2. **`PROGRESS.md`** — where the last session stopped, what is half-done, the exact next step, and all recorded decisions.

Also run `git log --oneline -10` to verify PROGRESS.md matches reality.

## Working rules (from BUILD_PROMT.md Section 1)

- Work milestone by milestone, task by task.
- After every completed task: update PROGRESS.md, commit with a clear message (e.g. `M2: add variant generation`).
- At the end of each milestone: tests pass, `docker compose up` works, PROGRESS.md updated, **README.md milestone list updated** (checkboxes + percentage), commit, then **stop and summarize for review**. Do not start the next milestone until told to continue.
- Record every non-obvious decision in the Decisions section of PROGRESS.md.
- If context is running low: stop new work, update PROGRESS.md with exactly where you are, and commit.

## Resume prompt (paste into a new session)

> Read BUILD_PROMT.md and PROGRESS.md in this repository.
> BUILD_PROMT.md is the full specification; PROGRESS.md records where the last session stopped.
> Check the git log and the current state of the code to confirm PROGRESS.md is accurate.
> If there is half-finished work, finish or safely revert it first.
> Then continue from the "Next step" in PROGRESS.md, following the working rules in Section 1 of BUILD_PROMT.md:
> update PROGRESS.md and commit after every task, and stop for review at the end of the current milestone.
