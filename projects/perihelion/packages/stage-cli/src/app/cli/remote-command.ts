// @public-surface: part of Perihelion's public surface, so a change here updates its docs in the same change.

import { Command } from 'effect/cli';

import { getApiCommand } from '#src/app/cli/get-api-command.ts';
import { getFlashesLeftOutCommand } from '#src/app/cli/get-flashes-left-out-command.ts';
import { getPropertyCommand } from '#src/app/cli/get-property-command.ts';
import { getStateCommand } from '#src/app/cli/get-state-command.ts';
import { infoCommand } from '#src/app/cli/info-command.ts';
import { loadShowCommand } from '#src/app/cli/load-show-command.ts';
import { loadTrackCommand } from '#src/app/cli/load-track-command.ts';
import { nextActCommand } from '#src/app/cli/next-act-command.ts';
import { releaseCommand } from '#src/app/cli/release-command.ts';
import { removeColourPresetsCommand } from '#src/app/cli/remove-color-presets-command.ts';
import { removeScreenDrawingsCommand } from '#src/app/cli/remove-screen-drawings-command.ts';
import { removeScreenPresetsCommand } from '#src/app/cli/remove-screen-presets-command.ts';
import { setColourPresetsCommand } from '#src/app/cli/set-color-presets-command.ts';
import { setFixturesCommand } from '#src/app/cli/set-fixtures-command.ts';
import { setFlashesCommand } from '#src/app/cli/set-flashes-command.ts';
import { setLasersCommand } from '#src/app/cli/set-lasers-command.ts';
import { setPixelLinesCommand } from '#src/app/cli/set-pixel-lines-command.ts';
import { setScreenDrawingsCommand } from '#src/app/cli/set-screen-drawings-command.ts';
import { setScreenPresetsCommand } from '#src/app/cli/set-screen-presets-command.ts';
import { setScreensCommand } from '#src/app/cli/set-screens-command.ts';
import { setShowCommand } from '#src/app/cli/set-show-command.ts';
import { setStrobesCommand } from '#src/app/cli/set-strobes-command.ts';
import { setTransportCommand } from '#src/app/cli/set-transport-command.ts';
import { setTrussesCommand } from '#src/app/cli/set-trusses-command.ts';
import { setViewCommand } from '#src/app/cli/set-view-command.ts';
import { skipOpeningCommand } from '#src/app/cli/skip-opening-command.ts';
import { startShowCommand } from '#src/app/cli/start-show-command.ts';
import { unloadTrackCommand } from '#src/app/cli/unload-track-command.ts';
import { watchCommand } from '#src/app/cli/watch-command.ts';

/**
 * `remote`: changes and reads the running stage over Remote Control, in a lighting desk's words and units.
 */
export const remoteCommand = Command.make('remote').pipe(
  Command.withSubcommands([
    infoCommand,
    getApiCommand,
    getStateCommand,
    getFlashesLeftOutCommand,
    watchCommand,
    setViewCommand,
    setTransportCommand,
    nextActCommand,
    loadShowCommand,
    loadTrackCommand,
    unloadTrackCommand,
    startShowCommand,
    skipOpeningCommand,
    setShowCommand,
    setFixturesCommand,
    setTrussesCommand,
    setLasersCommand,
    setStrobesCommand,
    setPixelLinesCommand,
    setScreensCommand,
    setColourPresetsCommand,
    removeColourPresetsCommand,
    setScreenPresetsCommand,
    removeScreenPresetsCommand,
    setScreenDrawingsCommand,
    removeScreenDrawingsCommand,
    setFlashesCommand,
    releaseCommand,
    getPropertyCommand,
  ]),
  Command.withDescription('Change and read the running stage (npm run unreal:game) over Remote Control'),
);
