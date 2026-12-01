import { routerSubscriptionInRoot } from '#src/app/lint/router-subscription-in-root.ts';
import { ruleTester } from '#src/shared/lib/rule-tester.ts';

/**
 * The diagnostic each rejected case reports.
 */
const ERROR = {
  messageId: 'routerSubscription',
};

ruleTester.run('studio/router-subscription-in-root', routerSubscriptionInRoot, {
  invalid: [
    {
      code: "import { Router } from '@effect/ui'; const feed = Router.subscription(StudioRoute, model.route, toMessage);",
      errors: [ERROR],
      name: 'a call of Router.subscription',
    },
    {
      code: "import { Router as Routes } from '@effect/ui'; const feed = Routes.subscription(StudioRoute, model.route, toMessage);",
      errors: [ERROR],
      name: 'an aliased import',
    },
    {
      code: "import { subscription } from '@effect/ui/Router'; const feed = subscription(StudioRoute, model.route, toMessage);",
      errors: [ERROR],
      name: 'a named import from the Router module, reported at the import',
    },
    {
      code: "import { Router } from '@effect/ui'; const { subscription } = Router;",
      errors: [ERROR],
      name: 'destructuring it from Router',
    },
  ],
  valid: [
    "import { Subscription } from '@effect/ui'; const feed = Subscription.make('route', [props.path], build);",
    "import { Router } from '@effect/ui'; const href = Router.href(StudioRoute, route);",
    "import { Router } from 'other'; const feed = Router.subscription(StudioRoute, model.route, toMessage);",
  ],
});
