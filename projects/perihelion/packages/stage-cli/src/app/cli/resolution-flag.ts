import { Flag, Primitive } from 'effect/cli';

import { schemaFlag } from '#src/app/cli/schema-flag.ts';
import { DEFAULT_RESOLUTION, ResolutionText } from '#src/features/placement/model/resolution.ts';

/**
 * `--resolution <width>x<height>`: the size of the game's window and frames, 1920x1080 where it is not given.
 */
export const resolutionFlag = schemaFlag(Primitive.String, 'resolution', ResolutionText).pipe(Flag.withDefault(DEFAULT_RESOLUTION), Flag.withMetavar('WIDTHxHEIGHT'), Flag.withDescription('The size of the window and its frames, as <width>x<height>'));
