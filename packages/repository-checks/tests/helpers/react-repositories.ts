import { unindent } from '@microeinhundert/effect-kit';
import type { FileTree } from '@microeinhundert/workspace-checks/testing';
import { Array, Effect, type Schema } from 'effect';

import { REACT_DOCTOR_CONSTRUCTOR } from '#src/features/workspace/lib/react-doctor-constructor.ts';
import { newViolations } from '#tests/helpers/new-violations.ts';

/**
 * A repository whose one workspace depends on React, two folders below its root as this repository's apps are.
 */
export const REPOSITORY: FileTree = {
  'doctor.config.ts': 'export default { rules: {} };\n',
  'package.json': {
    name: 'root',
    type: 'module',
    workspaces: ['packages/*', 'projects/*/apps/*'],
  },
  'projects/demo/apps/site/package.json': {
    dependencies: {
      react: '19.3.1',
    },
    name: '@demo/site',
  },
};

/**
 * A repository with a program in React Doctor's place that prints a report on the workspace, then runs one more line.
 */
export const answering = (project: Schema.Json, line = '') => {
  return {
    ...REPOSITORY,
    'node_modules/react-doctor/bin/react-doctor.js': unindent`
      import { resolve } from 'node:path';
      import report from '../report.json' with { type: 'json' };

      const projects = [{ ...report, directory: resolve(report.directory) }];

      console.log(JSON.stringify({ ok: true, projects }));
      ${line}
    `,
    'node_modules/react-doctor/package.json': {
      name: 'react-doctor',
      type: 'module',
    },
    'node_modules/react-doctor/report.json': project,
  };
};

/**
 * What the Check says of a repository, without how to fix it.
 */
export const messagesOf = (files: FileTree) => {
  return Effect.map(
    newViolations(REACT_DOCTOR_CONSTRUCTOR, files),
    Array.map(({ message }) => {
      return message;
    }),
  );
};
