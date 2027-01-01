import type { CollectionName } from '@microeinhundert/owner-dashboard-documents';
import { Array } from 'effect';

import { shellCommands } from '#src/features/keeping/model/shell-commands.ts';

/**
 * A command of GitHub's command line that changes what the owner sees on the Dashboard.
 */
interface VisibleCommand {
  readonly happened: string;
  readonly pattern: RegExp;
  /**
   * Where a session stores it.
   */
  readonly storedIn: readonly CollectionName[];
}

/**
 * The commands after which the Dashboard is behind. The program bin/dashboard-keeper
 * passes on what begins as one of them, so another beginning has to go into both.
 */
const VISIBLE_COMMANDS: readonly VisibleCommand[] = [
  {
    happened: 'a pull request was merged',
    pattern: /^gh (?:pr merge\b|api\b.*\/pulls\/\d+\/merge\b)/su,
    storedIn: ['log', 'merges', 'streams'],
  },
  {
    happened: 'a pull request was opened',
    pattern: /^gh (?:pr create\b|api\b.*\/pulls["']? .*\bhead=)/su,
    storedIn: ['merges', 'sessions'],
  },
  {
    happened: 'a pull request was closed or opened again',
    pattern: /^gh pr (?:close|ready|reopen)\b/u,
    storedIn: ['merges', 'sessions'],
  },
  {
    happened: 'an issue was closed or opened again',
    pattern: /^gh (?:issue (?:close|reopen)\b|api\b.*\/issues\/\d+\b.*\bstate=)/su,
    storedIn: ['log', 'streams', 'tasks'],
  },
  {
    happened: 'a session took a ticket or gave it back',
    pattern: /^gh (?:issue edit\b|api\b(?=.*\/issues\/\d+\/labels\b)(?=.* (?:-[FXf]|--(?:field|input|method|raw-field)\b))).*\bin-progress\b/su,
    storedIn: ['sessions', 'streams'],
  },
];

/**
 * What a shell command did that the owner sees on the Dashboard, each once; nothing where it did no such thing.
 */
export const visibleEvents = (shellCommand: string): readonly string[] => {
  const commands = shellCommands(shellCommand);

  const seen = Array.filter(VISIBLE_COMMANDS, ({ pattern }) => {
    return Array.some(commands, (command) => {
      return pattern.test(command);
    });
  });

  return Array.map(seen, ({ happened }) => {
    return happened;
  });
};

/**
 * Whether something that happened is told once these collections were written.
 */
export const isToldIn = (event: string, written: readonly CollectionName[]): boolean => {
  return Array.some(VISIBLE_COMMANDS, ({ happened, storedIn }) => {
    return happened === event && Array.isReadonlyArrayNonEmpty(Array.intersection(storedIn, written));
  });
};
