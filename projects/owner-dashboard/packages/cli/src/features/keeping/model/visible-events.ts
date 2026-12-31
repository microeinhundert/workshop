import { Array, String } from 'effect';

/**
 * A command of GitHub's command line that changes what the owner sees on the Dashboard.
 */
interface VisibleCommand {
  readonly happened: string;
  readonly pattern: RegExp;
}

/**
 * The commands after which the Dashboard is behind.
 */
const VISIBLE_COMMANDS: readonly VisibleCommand[] = [
  {
    happened: 'a pull request was merged',
    pattern: /^gh (?:pr merge\b|api\b.*\/pulls\/\d+\/merge\b)/su,
  },
  {
    happened: 'a pull request was opened',
    pattern: /^gh (?:pr create\b|api\b.*\/pulls["']? .*\bhead=)/su,
  },
  {
    happened: 'a pull request was closed or opened again',
    pattern: /^gh pr (?:close|ready|reopen)\b/u,
  },
  {
    happened: 'an issue was closed or opened again',
    pattern: /^gh (?:issue (?:close|reopen)\b|api\b.*\/issues\/\d+\b.*\bstate=)/su,
  },
  {
    happened: 'a session took a ticket or gave it back',
    pattern: /^gh (?:issue edit|api)\b.*\bin-progress\b/su,
  },
];

/**
 * Where one command of a line ends and the next begins.
 */
const COMMAND_END = /[\n;&|(]+/u;

/**
 * What a shell command did that the owner sees on the Dashboard, each once; nothing where it did no such thing.
 */
export const visibleEvents = (shellCommand: string): readonly string[] => {
  const commands = Array.map(String.split(shellCommand, COMMAND_END), String.trim);

  const seen = Array.filter(VISIBLE_COMMANDS, ({ pattern }) => {
    return Array.some(commands, (command) => {
      return pattern.test(command);
    });
  });

  return Array.map(seen, ({ happened }) => {
    return happened;
  });
};
