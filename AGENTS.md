# Agent instructions

This repository holds the Studio Site (`site/`) and its ChatGPT plugin (`plugin/`). Work inside `site/` follows `site/AGENTS.md`.

## Agent skills

### Issue tracker

Issues and specs live as GitHub issues in `microeinhundert/flux-person-compose-studio`, managed with the `gh` CLI. See `docs/agents/issue-tracker.md`.

### Triage labels

The five default triage labels: `needs-triage`, `needs-info`, `ready-for-agent`, `ready-for-human` and `wontfix`. See `docs/agents/triage-labels.md`.

### Domain docs

Single-context: one `GLOSSARY.md` and `docs/adr/` at the repository root, created when the first term or decision is recorded. See `docs/agents/domain.md`.
