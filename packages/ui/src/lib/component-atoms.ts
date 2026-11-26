import { Array, Function, MutableRef, Option, Schema } from 'effect';
import { AsyncResult, Atom, Hydration } from 'effect/reactivity';
import type { Handle } from 'remix/component';

import { pageRegistry } from '#src/lib/page-registry.ts';

/**
 * The parts of a component's handle the bindings use, so any component can bind atoms and programs, whatever context
 * it provides to its descendants.
 */
export type ComponentHandle<Props> = Pick<Handle<Props>, 'props' | 'queueTask' | 'signal' | 'update'>;

/**
 * How a component reads one atom: which atom its current props select, the value it renders before the browser
 * has subscribed (on the server and in the first client render), and what to prepare in the page registry before
 * subscribing.
 */
interface AtomSource<Props, Value> {
  readonly atom: (props: Props) => Atom.Atom<Value>;
  readonly initial: (props: Props) => Value;
  readonly prepare?: (props: Props) => void;
}

/**
 * A query atom whose result the server dehydrates into the page.
 */
type SeededQuery<Success, Failure> = Atom.Atom<AsyncResult.AsyncResult<Success, Failure>> & Atom.Serializable<Schema.ConstraintCodec<AsyncResult.AsyncResult<Success, Failure>, unknown>>;

/**
 * The value a component last received from the atom it is subscribed to.
 */
interface Received<Value> {
  readonly atom: Atom.Atom<Value>;
  readonly value: Value;
}

/**
 * The latest value a component received, kept across renders.
 */
type ReceivedRef<Value> = MutableRef.MutableRef<Option.Option<Received<Value>>>;

/**
 * Reads a dehydrated value as JSON, or none when it is not JSON.
 */
const decodeJson = Schema.decodeUnknownOption(Schema.Json);

/**
 * Decodes the value the server dehydrated for an atom, when the page carries one that still matches its schema.
 */
const dehydratedValue = <Value>(atom: Atom.Atom<Value> & Atom.Serializable<Schema.ConstraintCodec<Value, unknown>>, hydration: readonly Hydration.DehydratedAtom[]) => {
  const { decode, key } = atom[Atom.SerializableTypeId];

  const entry = Array.findFirst(Hydration.toValues(hydration), (candidate) => {
    return candidate.key === key;
  });

  return entry.pipe(
    Option.flatMap((found) => {
      return decodeJson(found.value);
    }),
    Option.flatMap(Option.liftThrowable(decode)),
  );
};

/**
 * The value the component received from the atom, if it is subscribed to that atom.
 */
const receivedFrom = <Value>(received: ReceivedRef<Value>, atom: Atom.Atom<Value>) => {
  return Option.filter(MutableRef.get(received), (value) => {
    return value.atom === atom;
  });
};

/**
 * The release of a component's current subscription, none before its first one.
 */
type ReleaseRef = MutableRef.MutableRef<Option.Option<() => void>>;

/**
 * Releases the component's previous subscription, if it has one.
 */
const releasePrevious = (release: ReleaseRef) => {
  Option.match(MutableRef.get(release), {
    onNone: Function.constVoid,
    onSome: (previous) => {
      previous();
    },
  });
};

/**
 * Subscribes to an atom of the page registry, recording every value as received from that atom and re-rendering the
 * component, and returns the function that ends the subscription.
 */
const listen = <Props, Value>(handle: ComponentHandle<Props>, received: ReceivedRef<Value>, atom: Atom.Atom<Value>) => {
  return pageRegistry.subscribe(
    atom,
    (value) => {
      MutableRef.set(
        received,
        Option.some({
          atom,
          value,
        }),
      );
      void handle.update();
    },
    {
      immediate: true,
    },
  );
};

/**
 * Creates the step that subscribes a component to an atom of the page registry: it releases the previous
 * subscription, prepares the registry, records every value and re-renders the component, and ends with the
 * component. Subscribing again to the current atom, or after the component is gone, does nothing.
 */
const subscriber = <Props, Value>(handle: ComponentHandle<Props>, source: AtomSource<Props, Value>, received: ReceivedRef<Value>) => {
  const release: ReleaseRef = MutableRef.make(Option.none());

  handle.signal.addEventListener(
    'abort',
    () => {
      releasePrevious(release);
    },
    {
      once: true,
    },
  );

  return (atom: Atom.Atom<Value>) => {
    if (handle.signal.aborted || Option.isSome(receivedFrom(received, atom))) {
      return;
    }

    releasePrevious(release);
    source.prepare?.(handle.props);

    MutableRef.set(release, Option.some(listen(handle, received, atom)));
  };
};

/**
 * Subscribes a component to atoms of the page registry and returns the reader its render function calls. The reader
 * returns the latest value of the atom the current props select; until the browser has subscribed to that atom, it
 * returns the source's initial value. Subscriptions start after commit, switch when the props select another atom,
 * re-render the component on every change and end with the component.
 */
export const useAtom = <Props, Value>(handle: ComponentHandle<Props>, source: AtomSource<Props, Value>) => {
  const received = MutableRef.make(Option.none<Received<Value>>());
  const subscribe = subscriber(handle, source, received);

  return () => {
    const atom = source.atom(handle.props);
    const current = receivedFrom(received, atom);

    if (Option.isSome(current)) {
      return current.value.value;
    }

    handle.queueTask(() => {
      subscribe(atom);
    });

    return source.initial(handle.props);
  };
};

/**
 * Subscribes a component to a query the server seeded: the page's dehydrated results are hydrated into the
 * registry before subscribing, so the query starts from the server's result instead of fetching it again, and both
 * renders before the subscription show that result.
 */
export const useQuery = <Props, Success, Failure>(handle: ComponentHandle<Props>, query: (props: Props) => SeededQuery<Success, Failure>, hydration: (props: Props) => readonly Hydration.DehydratedAtom[]) => {
  return useAtom(handle, {
    atom: query,
    initial: (props) => {
      return Option.getOrElse(dehydratedValue(query(props), hydration(props)), AsyncResult.initial);
    },
    prepare: (props) => {
      Hydration.hydrate(pageRegistry, hydration(props));
    },
  });
};

/**
 * Gives a component its own state atom, starting from the given value, and returns the atom with its reader.
 * Event handlers change the state with `Atom.set` or `Atom.update`.
 */
export const useState = <Props, Value>(handle: ComponentHandle<Props>, initial: Value) => {
  const atom = Atom.make(initial);

  const read = useAtom(handle, {
    atom: Function.constant(atom),
    initial: Function.constant(initial),
  });

  return {
    atom,
    read,
  };
};
