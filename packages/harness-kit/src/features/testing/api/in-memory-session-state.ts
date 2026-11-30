import { Array, Effect, HashMap, Layer, Option, Order, pipe, Ref, String } from 'effect';
import { Digest } from 'effect/crypto';

import type { Checkout } from '#src/features/session/api/git-checkout.ts';
import { SessionState } from '#src/features/session/api/session-state.ts';
import type { SessionCall } from '#src/features/session/api/state-entry.ts';
import { stateName } from '#src/features/session/model/state-name.ts';

/**
 * Where the in-memory session state says a session's folder is; nothing is written there.
 */
const MEMORY_FOLDER = '/memory/harness-kit';

/**
 * The key of a state entry of the call's session.
 */
const entryKey = (call: SessionCall, name: string) => {
  return `${stateName(call.sessionId)}/${name}`;
};

/**
 * Whether a folder is the root of a working copy or lies inside it.
 */
const liesIn = (folder: string) => {
  return (checkout: Checkout) => {
    return folder === checkout.root || pipe(folder, String.startsWith(`${checkout.root}/`));
  };
};

/**
 * The working copy of the given ones that a folder lies in, the innermost when they nest.
 */
const checkoutOf = (checkouts: readonly Checkout[], folder: string) => {
  return pipe(
    Array.filter(checkouts, liesIn(folder)),
    Array.sort(
      Order.mapInput(Order.Number, (checkout: Checkout) => {
        return -checkout.root.length;
      }),
    ),
    Array.head,
  );
};

/**
 * The texts of the entries whose keys lie below the given folder key.
 */
const entriesBelow = (entries: HashMap.HashMap<string, string>, folder: string) => {
  return pipe(
    HashMap.filter(entries, (_text, key) => {
      return pipe(key, String.startsWith(`${folder}/`));
    }),
    HashMap.values,
    Array.fromIterable,
  );
};

/**
 * The entries of every session, held in memory: read, written, listed and removed by name.
 */
const memoryEntries = (entries: Ref.Ref<HashMap.HashMap<string, string>>) => {
  return {
    list: (call: SessionCall, folder: string) => {
      return Effect.map(Ref.get(entries), (held) => {
        return entriesBelow(held, entryKey(call, folder));
      });
    },
    read: (call: SessionCall, name: string) => {
      return Effect.map(Ref.get(entries), HashMap.get(entryKey(call, name)));
    },
    remove: (call: SessionCall, name: string) => {
      return Ref.update(entries, HashMap.remove(entryKey(call, name)));
    },
    write: (call: SessionCall, name: string, text: string) => {
      return Ref.update(entries, HashMap.set(entryKey(call, name), text));
    },
  };
};

/**
 * A session state held in memory, empty at first, whose working copies are the given ones.
 */
const make = Effect.fnUntraced(function* (checkouts: readonly Checkout[]) {
  const entries = yield* Ref.make(HashMap.empty<string, string>());
  const digest = yield* Digest.Digest;

  return SessionState.of({
    ...memoryEntries(entries),
    checkout: (folder: string) => {
      return Effect.succeed(checkoutOf(checkouts, folder));
    },
    fingerprint: (text: string) => {
      return digest.digestHex(Digest.sha256, new TextEncoder().encode(text));
    },
    folder: (call: SessionCall) => {
      return Effect.succeed(`${MEMORY_FOLDER}/${stateName(call.sessionId)}`);
    },
  });
});

/**
 * A fake `SessionState` for tests: the state of every session in memory, empty at first, so a test of a Policy that
 * keeps state (a stop check, Touches) touches no file. `checkout` finds a folder's working copy among the given ones
 * (the innermost that holds it, none outside them) instead of reading `.git`.
 */
export const inMemorySessionState = (checkouts: readonly Checkout[]) => {
  return Layer.effect(SessionState, make(checkouts)).pipe(Layer.provide(Digest.layerWebCrypto));
};

/**
 * The working copy at the given root on the given branch, as `inMemorySessionState` takes it; its git dir is the
 * root's `.git`.
 */
export const checkoutAt = (root: string, branch: string): Checkout => {
  return {
    branch: Option.some(branch),
    gitDir: `${root}/.git`,
    root,
  };
};
