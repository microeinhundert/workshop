import { bannedMembersRule } from '../../shared/lib/banned-members.ts';

/**
 * Bans `Router.subscription` outside the root component's module. It is the subscription that feeds route changes into
 * the root's `update`, holding the route from the root's Model; a page that uses it is a second route source, fed from
 * its props, whose order against the root's is an internal detail of `@effect/ui` (a non-root subscriber also calls
 * `engine.delivered`, and within one flush the first caller wins). A page keys a `Subscription.make(name, deps, build)`
 * on the prop instead. The root's module is exempt in the lint configuration, with its reason.
 */
export const routerSubscriptionInRoot = bannedMembersRule({
  description: 'Disallow Router.subscription outside the root component, which holds the route in its Model.',
  members: ['Router.subscription'],
  message:
    'Only the root component feeds route changes into its `update` with `Router.subscription`, holding the route in its Model; a second route source has no documented order against it. Key a `Subscription.make(name, deps, build)` on the prop that carries the route instead.',
  messageId: 'routerSubscription',
  packages: ['@effect/ui'],
});
