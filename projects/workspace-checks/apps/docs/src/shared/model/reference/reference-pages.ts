import { commandLinePage } from '@microeinhundert/docs/shared/model/command-line-reference.ts';
import { encodeJson, type GeneratedPage, inlineCode, table, tableCell } from '@microeinhundert/docs/shared/model/markdown.ts';
import { Array, Effect } from 'effect';

import { checksPage } from '#src/shared/model/reference/checks-page.ts';
import { configurationPage } from '#src/shared/model/reference/configuration-page.ts';
import type { WorkspaceChecksReference } from '#src/shared/model/workspace-checks-reference.ts';

/**
 * The folder below `content/docs/` the reference pages are written into, which only the build writes.
 */
export const REFERENCE_FOLDER = 'reference';

/**
 * The exit codes section of the command-line page: each code and when the process ends with it.
 */
const exitCodesSection = (reference: WorkspaceChecksReference) => {
  const rows = Array.map(reference.exitCodes, (exitCode) => {
    return [inlineCode(globalThis.String(exitCode.code)), tableCell(exitCode.meaning)];
  });

  return `## Exit codes\n\nEvery failure prints its message and a ${inlineCode('Fix:')} line on standard error.\n\n${table(['Code', 'When'], rows)}\n`;
};

/**
 * The command-line reference page: every command of workspace-checks' `effect/cli` tree, then its exit codes.
 */
const cliPage = Effect.fn('cliPage')(function* (reference: WorkspaceChecksReference) {
  const page = yield* commandLinePage({
    description: 'Every command of workspace-checks, generated from its effect/cli command tree, and its exit codes.',
    file: `${REFERENCE_FOLDER}/cli.mdx`,
    reference,
    title: 'Command line',
  });

  const withExitCodes: GeneratedPage = {
    file: page.file,
    text: `${page.text}\n${exitCodesSection(reference)}`,
  };

  return withExitCodes;
});

/**
 * The reference pages generated from workspace-checks' reference (the command line, the configuration and the built-in
 * Checks), with the folder's `meta.json`, which makes the folder the sidebar's API reference tab, apart from the
 * guides.
 */
export const referencePages = Effect.fn('referencePages')(function* (reference: WorkspaceChecksReference) {
  const cli = yield* cliPage(reference);
  const configuration = yield* configurationPage(reference);
  const checks = yield* checksPage(reference);

  const meta = yield* encodeJson({
    description: 'Every command, configuration key and built-in Check',
    pages: ['cli', 'configuration', 'checks'],
    root: true,
    title: 'API reference',
  });

  const metaPage: GeneratedPage = {
    file: `${REFERENCE_FOLDER}/meta.json`,
    text: `${meta}\n`,
  };

  return [cli, configuration, checks, metaPage];
});
