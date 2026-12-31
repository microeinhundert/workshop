import type { AnnouncementId } from '@microeinhundert/perihelion-remote-control';
import { type AnnouncementPart, AskedFile, servedBytes, serveStageFiles } from '@microeinhundert/perihelion-stage-files';
import { Effect, Function, Option } from 'effect';

/**
 * Finds a part of an announcement, none where there is none.
 */
type FindPart = (id: AnnouncementId, part: AnnouncementPart) => Effect.Effect<Option.Option<Uint8Array>>;

/**
 * The Launcher has no Tracks and no Scores.
 */
const nothing = Function.constant(Effect.succeedNone);

/**
 * Serves the parts of announcements, and nothing else, to the Stage for the scope: gives the port.
 */
export const serveAnnouncements = (find: FindPart) => {
  return serveStageFiles(
    AskedFile.match({
      AnnouncementSound: ({ id, part }) => {
        return Effect.map(find(id, part), Option.map(servedBytes));
      },
      Score: nothing,
      TrackMusic: nothing,
      TrackSound: nothing,
    }),
  );
};
