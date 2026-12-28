import type { TextFile } from '@microeinhundert/workspace-checks';
import { Array, pipe, String } from 'effect';

import { ownDocuments } from '#src/shared/lib/own-documents.ts';

/**
 * The paths of the documents that instruct an agent, at the root and in a project or a package alike: an `AGENTS.md`,
 * the documents of a `docs/agents/`, the conventions, and the agents, skills and rules of a `.agents/`.
 */
const INSTRUCTION_PATH = /(?:^|\/)(?:AGENTS\.md$|CONVENTIONS\.md$|docs\/(?:agents|conventions)\/|docs\/conventions\.md$|\.agents\/(?:agents|rules|skills)\/)/u;

/**
 * The documents among the repository's own that instruct an agent. The vendored skills are left out.
 */
export const instructionFiles = (files: readonly TextFile[]): readonly TextFile[] => {
  return Array.filter(ownDocuments(files), ({ path }) => {
    return INSTRUCTION_PATH.test(path);
  });
};

/**
 * Whether a path is an `AGENTS.md` below the repository root.
 */
export const isNestedInstructions = (path: string): boolean => {
  return pipe(path, String.endsWith('/AGENTS.md'));
};

/**
 * Whether a path is a file of a skill.
 */
export const isSkillFile = (path: string): boolean => {
  return pipe(path, String.includes('.agents/skills/'));
};
