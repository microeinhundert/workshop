import { LookupTable } from '@microeinhundert/effect-kit';
import { SENTRY_OP_ATTRIBUTE } from '@microeinhundert/sentry';
import { Effect } from 'effect';

/**
 * What the Launcher traces: that it opens, that it installs a Stage or gets a newer one or a newer
 * Launcher, that it starts a Stage until it answers, and each command the person gives. It is a
 * closed list, since only work that ends soon may be one: a trace is kept in memory until then.
 */
export type TraceName = 'launcher.move' | 'launcher.open' | 'launcher.restart' | 'launcher.update' | 'show.flash_warning' | 'show.skip_opening' | 'show.start' | 'show.transport' | 'stage.install' | 'stage.start' | 'stage.stop' | 'stage.update';

/**
 * What kind of work each trace is, as Sentry groups them.
 */
const OPERATIONS = LookupTable.make<TraceName, string>({
  'launcher.move': 'ui.action',
  'launcher.open': 'app.start',
  'launcher.restart': 'ui.action',
  'launcher.update': 'task',
  'show.flash_warning': 'ui.action',
  'show.skip_opening': 'ui.action',
  'show.start': 'ui.action',
  'show.transport': 'ui.action',
  'stage.install': 'task',
  'stage.start': 'app.start',
  'stage.stop': 'ui.action',
  'stage.update': 'task',
});

/**
 * Traces work of the Launcher under a name of its own. The rest of the Launcher is not traced
 * ({@link withoutTraces}), and what this work leaves running is no longer part of the trace once it has ended.
 */
export const traced = (name: TraceName) => {
  return <Success, Failure, Requirements>(effect: Effect.Effect<Success, Failure, Requirements>) => {
    return effect.pipe(
      Effect.withSpan(name, {
        attributes: {
          [SENTRY_OP_ATTRIBUTE]: OPERATIONS.get(name),
        },
        root: true,
      }),
      Effect.withTracerEnabled(true),
    );
  };
};

/**
 * Runs the Launcher without a trace of anything but what {@link traced} names: it
 * asks a running Stage for its state all the time, for hours, which nobody reads.
 */
export const withoutTraces = Effect.withTracerEnabled(false);
