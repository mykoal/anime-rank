- One feature per branch and PR, ideally under 200 changed lines. Generated or vendored files (lockfiles, generated database types, shadcn/ui components added by its CLI, the initial scaffold) don't count toward the limit; list them in the PR description so they can be skimmed.
- When implementing a ticket, work on a new branch off main and open a PR that says `Closes #<ticket>`.
- Before saying "done", run tests and typecheck and show me the output.
- If a change contradicts docs/spec.md, GLOSSARY.md or an ADR, update the doc in the same PR and say so in the PR description.

## Agent skills

### Issue tracker

Issues are tracked in GitHub Issues (mykoal/anime-rank) via the `gh` CLI. See `docs/agents/issue-tracker.md`.

### Triage labels

Default five-role vocabulary: needs-triage, needs-info, ready-for-agent, ready-for-human, wontfix. See `docs/agents/triage-labels.md`.

Never put `ready-for-agent` on a spec issue; only its tickets get that label.

### Domain docs

Single-context: one root `GLOSSARY.md` plus `docs/adr/`. See `docs/agents/domain.md`.
