# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users

Developers and teams who run Claude Code on their repositories and want guardrails around the agent. They configure the guardrails in one TypeScript file rather than writing hooks by hand. The docs homepage is mainly for evaluators deciding whether to adopt harness-kit; its next step for them is installation or the quick start.

## Product Purpose

harness-kit answers every Claude Code hook (before and after each tool call, at a session's start, on each prompt and at a stop) from one configuration, `harness.config.ts`. It turns guardrails into configuration: permission rules written into Claude Code's settings protect the harness's own files and keep `kubectl` read-only, and built-in Policies format edits, lint before the agent stops and hold a turn until its work is saved. Success is a team that adds guardrails in minutes and an agent that corrects course instead of retrying.

## Positioning

- The hook fails closed: a Policy that crashes or times out follows its fail mode, and the hook never lets a call through by accident.
- Every refusal carries its reason and the fix that clears it, so the agent can act on it.
- Your own rules: a Policy in TypeScript beside the built-in ones, or an executable in any language over a small JSON protocol.
- Shared configurations only tighten: a central configuration is extended by each repository, which may make rules stricter, never looser.

## Operating Context

A repository with Claude Code, Node.js 26 or newer on macOS or Linux, installed with npm, pnpm or bun. The package comes from the npm registry. `harness-kit settings sync` writes the hook entries into `.claude/settings.json`; `harness-kit config check` and `explain` test a configuration without an agent.

## Capabilities and Constraints

- The terms follow `GLOSSARY.md`: a Policy, a Decision, a Preset, a Gate, a Touch, a Stack, each in its one sense.
- The docs site is a fumadocs sub-site of the repository's docs shell, prerendered to static HTML.

## Brand Commitments

- The name is written `harness-kit`, lowercase.
- The logo must read at 16 px in a single colour, as a favicon, and appears with the wordmark "harness-kit" beside it in the sidebar.
- The demo of a refused call (`kubectl delete pod web-1`, refused with its reason and fix) stays on the homepage, as secondary proof below the opening.
