import { checkConstructor, type CheckContext, NoOptionsSchema } from '@microeinhundert/workspace-checks';
import { Array, Effect, HashSet, Option, pipe, String } from 'effect';

import { instructionFiles } from '#src/features/agents/lib/instruction-files.ts';
import { proseLines } from '#src/shared/lib/prose-lines.ts';

/**
 * The agents Claude Code brings that a document may name in lower case.
 */
const BUILT_IN_AGENTS: readonly string[] = ['claude', 'claude-code-guide', 'general-purpose', 'statusline-setup', 'web-fetch'];

/**
 * The file that defines an agent, at the root or in a project: its name is the first group.
 */
const AGENT_FILE = /(?:^|\/)\.agents\/agents\/([^/]+)\.md$/u;

/**
 * The name of an agent in prose: a backticked name before "agent" or "subagent", or the one `--agent` starts.
 */
const NAMED_AGENT = /`([a-z][a-z\d-]*)` (?:sub)?agents?\b|--agent ([a-z][a-z\d-]*)/gu;

/**
 * How to repair the name of an agent that is gone.
 */
const FIX = "Name an agent that `.agents/agents/` or a project's `.agents/agents/` defines, or one that Claude Code brings, or take the sentence out.";

/**
 * The agents a document may name: the ones a tracked file defines and the ones Claude Code brings.
 */
const knownAgents = (trackedPaths: readonly string[]): HashSet.HashSet<string> => {
  const defined = Array.flatMap(trackedPaths, (path) => {
    return Option.toArray(Option.fromUndefinedOr(AGENT_FILE.exec(path)?.[1]));
  });

  return HashSet.fromIterable(Array.appendAll(BUILT_IN_AGENTS, defined));
};

/**
 * The agents a line names.
 */
const namedAgents = (text: string): readonly string[] => {
  return pipe(
    text,
    String.matchAll(NAMED_AGENT),
    Array.fromIterable,
    Array.flatMap((match) => {
      return Option.toArray(Option.fromUndefinedOr(match[1] ?? match[2]));
    }),
  );
};

/**
 * The findings of the instruction files.
 */
const agentFindings = ({ files, trackedPaths }: Pick<CheckContext, 'files' | 'trackedPaths'>) => {
  const known = knownAgents(trackedPaths);

  return Array.flatMap(instructionFiles(files), ({ path, text }) => {
    return Array.flatMap(proseLines(text), ({ line, text: content }) => {
      const gone = Array.filter(namedAgents(content), (agent) => {
        return !HashSet.has(known, agent);
      });

      return Array.map(gone, (agent) => {
        return {
          fix: FIX,
          message: `Line ${line} of ${path} names the agent \`${agent}\`, which does not exist.`,
          subject: `${path}:${line}`,
        };
      });
    });
  });
};

/**
 * Builds the `agent-names` Check: every agent an instruction file names, as a backticked name before "agent" or behind
 * `--agent`, is one a file of an `.agents/agents/` folder defines or one Claude Code brings, so an agent that is
 * removed or renamed fails where it is still handed work. It reports each name by the file's path and the line number.
 */
export const AGENT_NAMES_CONSTRUCTOR = checkConstructor({
  make: (_options, entry) => {
    return {
      id: entry.id,
      run: (context) => {
        return Effect.succeed(agentFindings(context));
      },
    };
  },
  name: 'agent-names',
  options: NoOptionsSchema,
});
