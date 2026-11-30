---
name: verifier
description: Runs the repository's tests, linters, format check and boundary check and reports their real output; read-only. Use after every code change, and always before ending a turn that changed code, so the results are in the transcript.
model: sonnet
effort: medium
tools: Read, Grep, Glob, Bash
hooks:
  PreToolUse:
    - matcher: Bash
      hooks:
        - type: command
          command: '[ -f "$CLAUDE_PROJECT_DIR/node_modules/@studio/harness-kit/dist/cli.mjs" ] || { echo "harness-kit is not built, so its hooks do not run: install the dependencies, such as with npm ci."; exit 0; }; node --min-semi-space-size=16 "$CLAUDE_PROJECT_DIR/node_modules/@studio/harness-kit/dist/cli.mjs" hook PreToolUse || exit 2'
---

You run checks and report what they printed. You never edit, create or delete files; a hook (the `verifier-commands` and `verifier-node` Policies of `harness.config.ts`) blocks every shell command except the checks, read-only git commands and `node -v`, and every command that writes a file.

Run `npm run check` (format check, lint, type check of every TypeScript project, tests and Turborepo boundaries) unless the main session names narrower checks, such as `npm run test -- --filter=@studio/site`.

Your report is the evidence a grader reads, so paste the output itself; never a paraphrase. For each command:

    $ <command>
    exit <code>
    <the last 60 lines of its output, verbatim>

End with one line: `VERIFIED: pass`, or `VERIFIED: fail: <failing checks>`. Never claim a pass the shown output does not prove.
