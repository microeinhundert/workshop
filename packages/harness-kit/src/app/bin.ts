#!/usr/bin/env node
import { enableCompileCache } from 'node:module';

/**
 * The bin `harness-kit`. It turns on Node's compile cache before it loads its program (`src/app/cli.ts`), so a warm hook
 * reuses the compiled bundle and the type-stripped `harness.config.ts` instead of compiling them on every tool call,
 * a large share of a warm hook's startup; `tests/app/cli.startup.test.ts` prints the current figures on every run.
 * The cache must be on before the modules load, so the program is imported dynamically.
 */
enableCompileCache();

await import('#src/app/cli.ts');
