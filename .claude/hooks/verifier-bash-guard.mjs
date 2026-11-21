#!/usr/bin/env node
// PreToolUse guard for the verifier subagent: lets it run the repository's
// checks and read-only git commands, and blocks everything else.
import { readFileSync } from 'node:fs';

const { tool_input: { command } } = JSON.parse(readFileSync(0, 'utf8'));
const nodeBin = String.raw`(?:export PATH=[\w./:-]+:\$PATH && )?`;
const arg = String.raw`[\w@/.:=*~^-]+`;
const allowed = [
  new RegExp(String.raw`^${nodeBin}npm run (?:check|lint|test|fmt:check|boundaries)(?: -- ${arg}(?: ${arg})*)?$`),
  new RegExp(String.raw`^git (?:status|diff|log|show)(?: ${arg})*$`),
  /^node -v$/,
];
const trimmed = command.trim();

if (!trimmed.includes('--output') && allowed.some((pattern) => pattern.test(trimmed))) process.exit(0);

process.stderr.write(
  `The verifier only runs npm run check|lint|test|fmt:check|boundaries and read-only git commands. Blocked: ${trimmed}\n`,
);
process.exit(2);
