import { Predicate, Record } from 'effect';

import { type BannedMembers, bannedMembersRule } from '../../../shared/lib/banned-members.ts';
import type { RuleEntry, RuleTable } from '../../../shared/lib/rule-plugin.ts';

/**
 * The rules that each ban a few members of a module, by rule name: one row each, so a package's configuration still
 * turns each one off where it legitimately applies (Oxlint replaces a rule's options between overlapping overrides
 * rather than merging them, so one rule with a list in its options could not be exempted file by file).
 */
const BANNED_MEMBERS = {
  /**
   * Bans recovering from or ignoring a whole cause (`catchCause*` and `ignoreCause` of `Effect`, `Stream`, `Channel`,
   * `Sink` and `Layer`), which also handles defects and interruption as if they were failures. Typed failures are
   * mapped with `Effect.mapError` and observed with `Effect.tapError`, a foreign crash is reported before
   * `Effect.catchDefect` translates it, and `Effect.matchCause*` stays allowed, as do the `tapCause*` functions: they
   * observe a cause and leave it as it was unless the observer itself fails. The boundaries that report every cause are
   * exempt in the lint configuration.
   */
  'no-catch-cause': {
    description: 'Disallow catchCause and ignoreCause of Effect, Stream, Channel, Sink and Layer outside the boundaries that report causes.',
    members: [
      'Effect.catchCause',
      'Effect.catchCauseFilter',
      'Effect.catchCauseIf',
      'Effect.ignoreCause',
      'Channel.catchCause',
      'Channel.catchCauseFilter',
      'Channel.catchCauseIf',
      'Channel.ignoreCause',
      'Layer.catchCause',
      'Sink.catchCause',
      'Stream.catchCause',
      'Stream.catchCauseFilter',
      'Stream.catchCauseIf',
      'Stream.ignoreCause',
    ],
    message:
      'Catching or ignoring the whole cause also handles defects and interruption as failures. Map typed failures with `Effect.mapError`; to translate a foreign crash, report it to `ErrorReporter` and use `Effect.catchDefect`. `tapCause` observes a cause and leaves it as it was unless the observer itself fails. To log a failure and carry on, run the effect with `Effect.exit` and log an annotated event (`log-event-name`) for a failed exit.',
  },
  /**
   * Bans `definePlugin` of `vite-plus/lint/plugins`: a plugin is assembled with `rulePlugin` of
   * `src/shared/lib/rule-plugin.ts` (`@microeinhundert/oxlint-config/rule-kit`), which guards every rule
   * and takes the namespace once, from the table that also gives the rules' levels. `rulePlugin` itself is exempt in
   * the lint configuration of this package.
   */
  'no-define-plugin': {
    description: 'Disallow definePlugin; assemble an Oxlint plugin with rulePlugin, which guards its rules and configures them from one table.',
    members: ['definePlugin'],
    message: 'Assemble the plugin with `rulePlugin(namespace, table)` of `@microeinhundert/oxlint-config/rule-kit`: it guards every rule so a crash is reported once, and one table gives the rules and their levels.',
    packages: ['vite-plus/lint/plugins'],
  },
  /**
   * Bans running an effect or a stream without the services of the application runtime: the fiber it starts has no
   * application loggers, error reporters or scheduler. A foreign Promise or stream callback is bridged on the calling
   * fiber's services instead. Every spelling counts: an aliased or namespace import of `effect/Effect` or `effect`, and
   * a function imported by name (`import { runPromise } from 'effect/Effect'`). Code with no application runtime around
   * it is exempt in the lint configuration of the package that holds it, by file and with its reason there: tests
   * (`house-rule-exemptions.ts`), code a build tool or a framework calls outside any runtime (a Vite plugin's hooks, a
   * prerender list, a lint rule) and a browser entry point. A `vite.config.ts` is not exempt: it imports `COVERAGE`
   * of `src/app/coverage-run.ts` of this package instead of reading `HOUSE_COVERAGE` itself, so a detached run in one
   * is reported.
   */
  'no-detached-effect-run': {
    description: 'Disallow Effect.run*, Stream.toAsyncIterable and Stream.toReadableStream, which run outside the application runtime.',
    members: ['Effect.runCallback', 'Effect.runFork', 'Effect.runPromise', 'Effect.runPromiseExit', 'Effect.runSync', 'Effect.runSyncExit', 'Stream.toAsyncIterable', 'Stream.toReadableStream'],
    message:
      'This runs outside the application runtime, without its loggers, error reporters and scheduler. Capture the calling fiber services with `Effect.context()` and use `Effect.runPromiseWith(services)`, `Effect.runSyncWith(services)`, `Stream.toAsyncIterableWith(stream, services)` or `Stream.toReadableStreamWith(stream, services)`.',
  },
  /**
   * Bans `Effect.fromResult`, which lifts a `Result` already evaluated, for a package with a helper of its own that
   * lifts pure, fallible logic lazily on each run (a `domain(() => …)` helper): such a package enables the rule and
   * exempts its helper.
   */
  'no-effect-from-result': {
    description: 'Disallow Effect.fromResult; lift a Result with domain(() => …).',
    level: 'off',
    members: ['Effect.fromResult'],
    message: 'Lift a `Result` into an Effect with `domain(() => …)` of `#src/shared/lib/domain-effect.ts`, which evaluates it lazily on each run.',
    note: 'A package enables it where its rule applies: one with a `domain(() => …)` helper of its own.',
  },
  /**
   * Bans transferring or keeping open the request scope by hand (`HttpEffect.scopeTransferToStream` and
   * `HttpEffect.scopeDisableClose`). `toWebHandlerWith` transfers the scope to every stream body it sends and leaves a
   * body it omits (a `HEAD` answer, a `204`, a `304`) alone, so a handler that transfers it itself leaves the request
   * scope open whenever its body is never started, and never aborts the provider fetch the scope holds. A handler
   * returns its `HttpServerResponse.stream` as it is.
   */
  'no-manual-scope-transfer': {
    description: 'Disallow HttpEffect.scopeTransferToStream and HttpEffect.scopeDisableClose, which the web handler applies to the bodies it sends.',
    members: ['HttpEffect.scopeDisableClose', 'HttpEffect.scopeTransferToStream'],
    message:
      'The web handler transfers the request scope to every stream body it sends and skips the bodies it omits, such as a `HEAD` answer; a manual transfer leaves the scope open when the body is never started. Return the `HttpServerResponse.stream` as it is.',
  },
  /**
   * Bans `Predicate.isError` in source. What is asked whether it is an error was thrown or rejected with, so it may be
   * anything: the test throws for a value that refuses to be looked at, such as a revoked proxy, and a read of an
   * error whose getter throws does too, inside the handler that was to give a typed failure. `thrownError` of
   * `@microeinhundert/effect-kit` guards both. A module that guards the test and its reads itself, that only its own
   * package's code throws in, or that cannot import effect-kit is exempt in the lint configuration of its package. A
   * test reads what it threw itself.
   */
  'no-predicate-is-error': {
    description: 'Disallow Predicate.isError in source; ask what was thrown with thrownError, which never throws in turn.',
    level: 'off',
    members: ['Predicate.isError'],
    message:
      '`Predicate.isError` throws for a thrown value that refuses to be looked at, such as a revoked proxy, and so does a read of an error whose getter throws. Read the name and message of an error with `thrownError(cause)` of `@microeinhundert/effect-kit`, or put what was thrown into words with `thrownText(cause)`. Where the module guards the read itself or cannot import them, exempt it in the lint configuration of its package, with the reason.',
    note: 'Enabled for `src/**` (`HOUSE_RULE_EXEMPTIONS`): a test narrows the errors it made itself.',
  },
  /**
   * Bans `Reflect.apply`, which bypasses ordinary typed function calls.
   */
  'no-reflect-apply': {
    description: 'Disallow Reflect.apply; call typed functions directly or model dynamic dispatch behind an interface.',
    members: ['Reflect.apply'],
    message: 'Replace `Reflect.apply` with a typed function call. Model dynamic dispatch behind a named interface.',
    // A global, not a member of an Effect package.
    packages: [],
  },
  /**
   * Bans `Reflect.get`, which bypasses ordinary property access and useful type evidence.
   */
  'no-reflect-get': {
    description: 'Disallow Reflect.get; use typed property access or parse dynamic input into a domain type.',
    members: ['Reflect.get'],
    message: 'Replace `Reflect.get` with typed property access. Parse dynamic input into a named domain type before reading it.',
    // A global, not a member of an Effect package.
    packages: [],
  },
  /**
   * Bans `Schema.optional`, whose Type admits an explicit `undefined`; an optional field is an absent key, which
   * `Schema.optionalKey` describes. A foreign shape the code only reads (response headers) is exempt in the lint
   * configuration of the package that reads it.
   */
  'no-schema-optional': {
    description: 'Disallow Schema.optional; write an optional field with Schema.optionalKey, or Schema.OptionFromOptionalKey for an Option.',
    members: ['Schema.optional'],
    message: 'An optional field is an absent key, never an explicit `undefined`. Use `Schema.optionalKey` (or `Schema.OptionFromOptionalKey` for an `Option`); a foreign shape the code only reads is exempt in the lint configuration, with its reason.',
  },
  /**
   * Bans `Stream.mkUint8Array`, `Stream.mkArrayBuffer` and `Stream.mkString`, which hold a whole
   * stream in memory whatever its length; a package that bounds its reads reads a body into memory
   * only through the bounded readers of `src/shared/api/byte-stream.ts`, which cut the transfer off
   * at a size limit. Such a package enables the rule and exempts the bounded readers themselves.
   */
  'no-unbounded-byte-buffer': {
    description: 'Disallow buffering a whole stream without a size limit; read it with a bounded reader.',
    level: 'off',
    members: ['Stream.mkUint8Array', 'Stream.mkArrayBuffer', 'Stream.mkString'],
    message: 'Read a body into memory with `readBounded` or `readDownload` of `#src/shared/api/byte-stream.ts` and `#src/shared/api/bounded-download.ts`, which cut the transfer off at a size limit, not with an unbounded `Stream.mk…` buffer.',
    note: 'A package enables it where its rule applies: one that bounds its reads with readers of its own.',
  },
  /**
   * Bans `Router.subscription` outside the root component's module. It is the subscription that feeds route changes
   * into the root's `update`, holding the route from the root's Model; a page that uses it is a second route source,
   * fed from its props, whose order against the root's is an internal detail of `@effect/ui` (a non-root subscriber
   * also calls `engine.delivered`, and within one flush the first caller wins). A page keys a
   * `Subscription.make(name, deps, build)` on the prop instead. The root's module is exempt in the lint configuration,
   * with its reason.
   */
  'router-subscription-in-root': {
    description: 'Disallow Router.subscription outside the root component, which holds the route in its Model.',
    members: ['Router.subscription'],
    message:
      'Only the root component feeds route changes into its `update` with `Router.subscription`, holding the route in its Model; a second route source has no documented order against it. Key a `Subscription.make(name, deps, build)` on the prop that carries the route instead.',
    packages: ['@effect/ui'],
  },
} as const satisfies { readonly [Key in string]: BannedMembers };

/**
 * The banned-member rules, built from their rows.
 */
export const bannedMemberRules: RuleTable = Record.map(BANNED_MEMBERS, (row: BannedMembers): RuleEntry => {
  const level = row.level ?? 'error';
  const rule = bannedMembersRule(row);

  if (Predicate.isUndefined(row.note)) {
    return {
      level,
      rule,
    };
  }

  return {
    level,
    note: row.note,
    rule,
  };
});
