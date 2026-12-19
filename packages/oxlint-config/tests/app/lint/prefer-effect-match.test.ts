import { assert, describe, it } from '@effect/vitest';

import { preferEffectMatch } from '#src/app/lint/prefer-effect-match.ts';
import { scriptRuleTester } from '#src/shared/lib/rule-tester.ts';
import { messageOf } from '#tests/helpers/message-of.ts';

/**
 * The diagnostic of a ternary chain, or a ternary over several literals of one value.
 */
const TERNARY = {
  messageId: 'preferMatch',
};

/**
 * The diagnostic a rejected ternary between two values reports.
 */
const TWO_WAY = {
  messageId: 'preferTwoWay',
};

/**
 * The diagnostic a rejected `if` statement reports.
 */
const STATEMENT = {
  messageId: 'preferMatchStatement',
};

scriptRuleTester.run('house/prefer-effect-match', preferEffectMatch, {
  invalid: [
    {
      code: 'kind === "a" ? first : kind === "b" ? second : fallback;',
      errors: [TERNARY],
    },
    {
      code: '`a` !== kind ? first : `b` === kind ? second : fallback;',
      errors: [TERNARY],
    },
    {
      code: 'const width = view === "tile" ? small : large;',
      errors: [TWO_WAY],
    },
    {
      code: 'const widths = Record.map(entries, (value, name) => name === "x" ? value : fallback);',
      errors: [TWO_WAY],
      name: 'a two-way ternary in a callback names the helper with an early return',
    },
    {
      code: 'const width = view === "tile" || "cover" === view ? small : large;',
      errors: [TERNARY],
      name: 'a ternary over several literals of one value is a Match.whenOr',
    },
    {
      code: 'function pick(view) { if (view === "tile") { return small; } return large; }',
      errors: [STATEMENT],
    },
    {
      code: 'function pick(card) { if (card.kind === "group") { return group(card); } else { return single(card); } }',
      errors: [STATEMENT],
    },
    {
      code: 'function pick(view) { if (view === "tile") { throw new Error(view); } return large; }',
      errors: [STATEMENT],
    },
    {
      code: 'function pick(view) { if (view === "tile" || view === "cover") { return small; } return large; }',
      errors: [STATEMENT],
    },
    {
      code: 'const width = view === "tile" || "cover" === view || view === "folder" ? small : large;',
      errors: [TERNARY],
    },
    {
      code: 'function pick(filters, status) { if (filters.setting === "any" || status === filters.setting) { return true; } return false; }',
      errors: [STATEMENT],
      name: 'an || of a literal test and an equality test of the same value',
    },
    {
      code: 'function pick(filters, status) { if (filters.setting === "any" && status === filters.setting) { return small; } return large; }',
      errors: [STATEMENT],
      name: 'an && of a literal test and an equality test of the same value',
    },
  ],
  valid: [
    'function pick(filters, status) { if (filters.setting === "any" || other === status) { return small; } return large; }',
    'function pick(filters, status) { if (filters.setting === "any" || status === filters.setting || ready) { return small; } return large; }',
    'function pick(card) { if (card.kind !== "group") return single(card); return group(card); }',
    'function pick(card) { if (card.kind != "group") { return single(card); } return group(card); }',
    'function pick(card) { if ("group" !== card.kind) { return single(card); } else { return group(card); } }',
    'function pick(flag) { if (flag === true) { return small; } return large; }',
    'const width = ready === false ? small : large;',
    'const ready = status === "Ready";',
    'const first = count === 0 ? none : some;',
    'const chosen = condition ? first : fallback;',
    'function check(url) { if (url.protocol !== "https:" || hasCredentials(url)) { return fail(); } return url; }',
    'function check(id) { if (id !== INSTALLER_ID) { return null; } return source; }',
    'function last(view) { if (view === "tile") { return small; } }',
    'function record(view) { if (view === "tile") { log(view); } return view; }',
    'function pick(view, card) { if (view === "tile" || card === "cover") { return small; } return large; }',
    'function pick(view) { if (view !== "tile" || view !== "cover") { return small; } return large; }',
    'const width = view === "tile" && ready ? small : large;',
  ],
});

describe('house/prefer-effect-match message', () => {
  it.each([{ messageId: 'preferMatch' }, { messageId: 'preferMatchStatement' }, { messageId: 'preferTwoWay' }])('$messageId names both rewrites', ({ messageId }) => {
    const message = messageOf(preferEffectMatch, messageId);

    assert.include(message, 'an early return');
    assert.include(message, 'Match.value(x)');
  });
});
