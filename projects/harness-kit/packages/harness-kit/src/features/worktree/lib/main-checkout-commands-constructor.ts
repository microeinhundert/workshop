// @public-surface: part of the kit's public surface, so a change here updates the kit's docs in the same change.

import { Duration, Effect, Function, Option } from 'effect';

import { builtInConstructor } from '#src/features/config/lib/built-in-constructor.ts';
import { linkedWorktreeOf } from '#src/features/session/api/worktree-marks.ts';
import { mainCheckoutCommandsLoosenings, MainCheckoutCommandsOptionsSchema } from '#src/features/worktree/model/main-checkout-commands-options.ts';

/**
 * The constructor `main-checkout-commands`: `{ "use": "main-checkout-commands", "id": "main-checkout-commands" }`
 * refuses a Bash command that an agent working in a linked git worktree (the payload's `cwd`) would run in the main
 * checkout of its repository: after a `cd`, `pushd` or `popd` the parser follows, or with `git -C`, and a line that
 * leaves the shell there. A folder inside another linked worktree, which usually lies below the main checkout, is not
 * reported, and one the parser cannot follow only with `unknown: "refuse"`, whose fix names a form it can follow; a
 * command that names a path in the main checkout's own files, or redirects into one, is reported only with
 * `paths: "refuse"`, whose fix names the worktree's path. A call from the main checkout, from outside a repository,
 * from a worktree of a bare repository or where git cannot list the worktrees is always allowed. The refusal names the
 * command, the main checkout and the same command aimed at the worktree's matching folder; with `decision: "ask"` the
 * user confirms instead. It does not tell reads from writes, since a command that starts in the main checkout can write
 * whatever it reads. Where the gate cannot read the worktree's git dir the rule decides, and the rule fails open.
 */
export const MAIN_CHECKOUT_COMMANDS_CONSTRUCTOR = builtInConstructor({
  admits: () => {
    return (input) => {
      return linkedWorktreeOf(input.cwd).pipe(Effect.map(Option.isSome), Effect.orElseSucceed(Function.constTrue));
    };
  },
  decide: ({ mainCheckoutCommandsRule }, options) => {
    return mainCheckoutCommandsRule(options);
  },
  failMode: 'open',
  loosenings: mainCheckoutCommandsLoosenings,
  matchers: Function.constant({
    events: ['PreToolUse'],
    tools: ['Bash'],
  }),
  name: 'main-checkout-commands',
  options: MainCheckoutCommandsOptionsSchema,
  rules: () => {
    return import('#src/features/worktree/lib/main-checkout-commands-rule.ts');
  },
  timeout: Duration.seconds(10),
});
