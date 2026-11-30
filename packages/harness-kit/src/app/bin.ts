#!/usr/bin/env node
import { enableCompileCache } from 'node:module';

/**
 * The bin `harness-kit`. It turns on Node's compile cache before it loads the command line (`src/app/cli.ts`), so a warm
 * hook reuses the compiled bundle and the type-stripped `harness.config.ts` instead of compiling them on every tool
 * call: a warm `PreToolUse` hook with a TypeScript configuration takes about 125 ms with the cache against about 205 ms
 * without. The cache must be on before the modules load, so the command line is imported dynamically.
 */
enableCompileCache();

await import('#src/app/cli.ts');
