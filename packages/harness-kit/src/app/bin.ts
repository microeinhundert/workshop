#!/usr/bin/env node
import { enableCompileCache } from 'node:module';

/**
 * The bin `harness-kit`. It turns on Node's compile cache before it loads its program (`src/app/cli.ts`), so a warm hook
 * reuses the compiled bundle and the type-stripped `harness.config.ts` instead of compiling them on every tool call,
 * a large share of a warm hook's startup; `tests/app/cli.startup.test.ts` prints the current figures on every run.
 * The cache must be on before the modules load, so the program is imported dynamically, and without a top-level
 * `await`: one in any module of the bundle turns off `vp pack`'s chunk optimizations, which then splits every module a
 * rule chunk shares with the hook path into a chunk of its own that every hook call loads (README, "A hook call loads
 * only what answering it needs"). A program that fails to load rejects the import, which ends Node with an error, and
 * the hook command's `|| exit 2` blocks the call.
 */
enableCompileCache();

void import('#src/app/cli.ts');
