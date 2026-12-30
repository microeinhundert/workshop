import { Context, type Effect, type Stream } from 'effect';

import type { OpeningNotKept } from '#src/features/opening/model/opening-failures.ts';

/**
 * Whether the Opening plays before a Show that is started.
 */
interface OpeningSettingPort {
  /**
   * Whether it plays, now and from now on. It does until the person turns it off.
   */
  readonly changes: Stream.Stream<boolean>;
  /**
   * Keeps the person's choice, which holds at once. One that cannot be kept holds until the Launcher is closed.
   */
  readonly choose: (isPlayed: boolean) => Effect.Effect<void, OpeningNotKept>;
}

/**
 * The setting of the Opening, which the Launcher remembers from one run to the next.
 */
export class OpeningSetting extends Context.Service<OpeningSetting, OpeningSettingPort>()('@microeinhundert/perihelion-launcher/features/opening/model/opening-setting/OpeningSetting') {}
