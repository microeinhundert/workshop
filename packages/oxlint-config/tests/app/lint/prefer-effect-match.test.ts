import { preferEffectMatch } from '#src/app/lint/prefer-effect-match.ts';
import { scriptRuleTester } from '#src/shared/lib/rule-tester.ts';

/**
 * The diagnostic a rejected ternary reports.
 */
const TERNARY = {
  messageId: 'preferMatch',
};

/**
 * The diagnostic a rejected `if` statement reports.
 */
const STATEMENT = {
  messageId: 'preferMatchStatement',
};

scriptRuleTester.run('prefer-effect-match', preferEffectMatch, {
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
      errors: [TERNARY],
    },
    {
      code: 'function pick(view) { if (view === "tile") { return small; } return large; }',
      errors: [STATEMENT],
    },
    {
      code: 'function pick(card) { if (card.kind !== "group") return single(card); return group(card); }',
      errors: [STATEMENT],
    },
    {
      code: 'function pick(card) { if (card.kind === "group") { return group(card); } else { return single(card); } }',
      errors: [STATEMENT],
    },
  ],
  valid: [
    'const ready = status === "Ready";',
    'const first = count === 0 ? none : some;',
    'const chosen = condition ? first : fallback;',
    'function check(url) { if (url.protocol !== "https:" || hasCredentials(url)) { return fail(); } return url; }',
    'function check(id) { if (id !== INSTALLER_ID) { return null; } return source; }',
    'function last(view) { if (view === "tile") { return small; } }',
    'function record(view) { if (view === "tile") { log(view); } return view; }',
  ],
});
