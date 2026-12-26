import { Effect } from 'effect';
import { FetchHttpClient } from 'effect/http';
import { useEffect, useState } from 'react';

import { followRoute } from '#src/shared/lib/follow-route.ts';
import type { RouteSchema } from '#src/shared/model/route-schema.ts';

/**
 * What a component knows of a live route.
 */
export interface Followed<Event> {
  /**
   * Whether the route still sends its values. While it does not, `latest` is the last one it sent.
   */
  readonly isLive: boolean;
  readonly latest: Event;
}

/**
 * Follows a live route while the component is mounted: starts with the value the page was rendered with, gives each one
 * the route sends, and asks the route again where it ends. `event` is the schema the route sends its values by, a
 * module constant, since another schema is another route.
 */
export const useFollowed = <Event extends RouteSchema>(event: Event, url: string, initial: Event['Type']): Followed<Event['Type']> => {
  const [latest, setLatest] = useState(initial);
  // The address that is live and no mere flag, so that another address is not taken for live before it sent a value.
  const [liveUrl, setLiveUrl] = useState<string | undefined>(url);

  useEffect(() => {
    const following = new AbortController();

    const followed = followRoute(event, url, {
      onLost: () => {
        // A follower this component gave up says nothing of the one that took its place.
        if (!following.signal.aborted) {
          setLiveUrl(undefined);
        }
      },
      onValue: (value) => {
        setLatest(value);
        setLiveUrl(url);
      },
    });

    Effect.runFork(Effect.provide(followed, FetchHttpClient.layer), {
      signal: following.signal,
    });

    return () => {
      following.abort();
    };
  }, [event, url]);

  return {
    isLive: liveUrl === url,
    latest,
  };
};
