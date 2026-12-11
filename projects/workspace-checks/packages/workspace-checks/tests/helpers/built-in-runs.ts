import { Array, Effect, type Schema } from 'effect';

import type { CheckReport } from '#src/features/check/model/check-report.ts';
import { runConfig } from '#src/features/testing/lib/check-runs.ts';
import { type FileTree, type RepositoryExtras, temporaryRepository } from '#src/features/testing/lib/temporary-repository.ts';

/**
 * The description of a monorepo of projects as a consumer's configuration writes it: shared workspaces in `apps/` and
 * `packages/`, projects in `projects/`, packages under the `@acme/` scope, a README and AGENTS.md in every project and
 * a glossary map at the root.
 */
export const PROJECTS_DESCRIPTION = {
  layout: {
    projects: {
      folder: 'projects',
      globs: ['apps/*', 'packages/*'],
    },
    shared: ['apps/*', 'packages/*'],
  },
  naming: {
    scope: '@acme/',
  },
  projectFiles: {
    glossary: {
      file: 'GLOSSARY.md',
      map: 'GLOSSARY-MAP.md',
    },
    required: ['README.md', 'AGENTS.md'],
  },
};

/**
 * Runs a JSON configuration with the package's own constructors over a temporary repository of the given files, its
 * configuration at the root as `workspace-checks.config.json`.
 */
export const builtInRun = Effect.fnUntraced(function* (config: Schema.Json, files: FileTree, extras: RepositoryExtras = {}) {
  const root = yield* temporaryRepository(
    {
      ...files,
      'workspace-checks.config.json': config,
    },
    extras,
  );

  return yield* runConfig(root);
});

/**
 * The Violations of a run, each as `<entry>: <subject>`, in the order the run found them.
 */
export const foundSubjects = (report: CheckReport): readonly string[] => {
  return Array.map(report.violations, ({ entry, subject }) => {
    return `${entry}: ${subject}`;
  });
};

/**
 * A Violation with its entry id as a plain string, to compare with a literal.
 */
interface PlainViolation {
  readonly entry: string;
  readonly fix: string;
  readonly message: string;
  readonly subject: string;
}

/**
 * The Violations of a run with their entry ids as plain strings, to compare with literals.
 */
export const plainViolations = (report: CheckReport) => {
  return Array.map(report.violations, ({ entry, fix, message, subject }): PlainViolation => {
    return {
      entry,
      fix,
      message,
      subject,
    };
  });
};
