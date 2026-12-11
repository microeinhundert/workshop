import { codeTexts, commandLineProblems } from '@microeinhundert/docs/shared/model/command-line-reference.ts';
import { configurationKeyProblems } from '@microeinhundert/docs/shared/model/configuration-keys.ts';
import { Array, Option, pipe, String } from 'effect';

import type { WorkspaceChecksReference } from '#src/shared/model/workspace-checks-reference.ts';

/**
 * The constructor an entry names: `use: 'broken-link'`, in single or double quotes.
 */
const USED_CONSTRUCTOR = /\buse: ['"](?<name>[^'"\n]+)['"]/gu;

/**
 * What is wrong with the constructors the entries of a code line name: each `use` no built-in constructor has.
 */
const constructorProblems = (reference: WorkspaceChecksReference, code: string): readonly string[] => {
  const known = Array.map(reference.checks, (check) => {
    return check.name;
  });

  const used = pipe(
    code,
    String.matchAll(USED_CONSTRUCTOR),
    Array.fromIterable,
    Array.flatMap((match) => {
      return Option.toArray(Option.fromUndefinedOr(match.groups?.name));
    }),
  );

  return Array.map(Array.difference(used, known), (name) => {
    return `no built-in constructor ${name}`;
  });
};

/**
 * Every name a page of the docs gives that workspace-checks' code does not have: a command or flag of a
 * `workspace-checks` command line, a key of `workspace-checks.config.ts`, or a constructor an entry's `use` names. A
 * page that names only what exists has none.
 */
export const unknownDocsNames = (reference: WorkspaceChecksReference, text: string): readonly string[] => {
  const code = codeTexts(text);

  return [
    ...Array.flatMap(code, (line) => {
      return commandLineProblems('workspace-checks', reference, line);
    }),
    ...configurationKeyProblems(reference.configuration, text),
    ...Array.flatMap(code, (line) => {
      return constructorProblems(reference, line);
    }),
  ];
};
