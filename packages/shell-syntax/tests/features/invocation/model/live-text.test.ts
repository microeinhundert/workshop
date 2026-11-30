import { assert, describe, it } from '@effect/vitest';
import { Array } from 'effect';

import { liveText } from '#src/features/invocation/model/live-text.ts';
import { parse } from '#src/features/parser/model/parse.ts';
import { summarize } from '#tests/helpers/invocation-summary.ts';

/**
 * The live text of a command line.
 */
const live = (source: string) => {
  return liveText(parse(source));
};

/**
 * The command lines a text runs.
 */
const commandsOf = (source: string) => {
  return Array.map(summarize(source), ({ command }) => {
    return command;
  });
};

describe('liveText: heredoc bodies (lib.sh strip_heredocs)', () => {
  it('a real body is removed, and the opener and the line after it are kept', () => {
    assert.strictEqual(live('cat <<EOF > notes.md\ngit push\nEOF\necho done'), 'cat <<EOF > notes.md\necho done');
  });

  it('a body after a backslash-escaped delimiter is removed', () => {
    assert.strictEqual(live('cat <<\\EOF\ngit push\nEOF\nls'), 'cat <<\\EOF\nls');
  });

  it('a quoted delimiter closes its body', () => {
    assert.strictEqual(live("cat <<'EOF'\ngit push\nEOF\nls"), "cat <<'EOF'\nls");
  });

  it('a <<- body may close on an indented line', () => {
    assert.strictEqual(live('cat <<-EOF\n\tgit push\n\tEOF\nls'), 'cat <<-EOF\nls');
  });

  it('a here-string opens no body', () => {
    const source = 'cat <<<EOF\ngit push\nEOF';

    assert.strictEqual(live(source), source);
    assert.deepStrictEqual(commandsOf(source), ['cat', 'git push', 'EOF']);
  });

  it('a quoted << opens no body', () => {
    const source = 'echo "a <<EOF"\ngit push\nEOF';

    assert.strictEqual(live(source), source);
    assert.include(commandsOf(source), 'git push');
  });

  it('an unclosed opener is not an opener: its held lines come back as commands', () => {
    const source = 'cat <<EOF\ngit push';

    assert.strictEqual(live(source), source);
    assert.deepStrictEqual(commandsOf(source), ['cat', 'git push']);
  });

  it('a bare << is not closed by an indented delimiter', () => {
    const source = 'cat <<EOF\ngit push\n  EOF';

    assert.strictEqual(live(source), source);
    assert.include(commandsOf(source), 'git push');
  });

  it('every opener of a line has its body, where the reference tracked only the last', () => {
    assert.strictEqual(live('cat <<A <<B\none\nA\ntwo\nB\nls'), 'cat <<A <<B\nls');
  });

  it.each([
    {
      source: 'bash <<EOF\ngit push\nEOF',
    },
    {
      source: 'python3 <<EOF\nprint(1)\nEOF',
    },
    {
      source: 'cat <<EOF | sh\ngit push\nEOF',
    },
    {
      source: 'sudo ssh host <<EOF\ngit push\nEOF',
    },
    {
      source: 'sh -s <<EOF\ngit push\nEOF',
    },
  ])('a heredoc that feeds an interpreter keeps its body: $source', ({ source }) => {
    assert.strictEqual(live(source), source);
  });

  it('a heredoc line that merely quotes a command is dropped with its body', () => {
    assert.strictEqual(live('cat <<EOF > deploy.sh\nk apply -f x\nEOF'), 'cat <<EOF > deploy.sh\n');
  });

  it('drops the bodies of heredocs nested in a substitution', () => {
    assert.strictEqual(live('echo "$(cat <<EOF\ngit push\nEOF\n)"'), 'echo "$(cat <<EOF\n)"');
  });
});
