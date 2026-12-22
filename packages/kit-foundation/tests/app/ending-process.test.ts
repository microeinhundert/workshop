import { assert, describe, it } from '@effect/vitest';
import { Array, HashMap, MutableRef, Option, pipe, Predicate, String } from 'effect';

import { endingProcess } from '#src/app/ending-process.ts';

/**
 * A process that ends nothing and records what is done to it, in order: the code it is given, each output it is asked
 * to flush, what is reported on standard error and each exit, the first of which throws what is given for it. An output
 * has flushed once `flush` is called, and `emit` tells the listener of an event, or throws where
 * there is none.
 */
const recordedProcess = (exitDefect: Option.Option<Error> = Option.none()) => {
  const defect = MutableRef.make(exitDefect);
  const events = MutableRef.make<readonly string[]>([]);
  const taken = MutableRef.make(0);
  const flushes = MutableRef.make<readonly (() => void)[]>([]);
  const listeners = MutableRef.make(HashMap.empty<string, (error: Error) => void>());

  /**
   * Records an event.
   */
  const record = (event: string) => {
    MutableRef.update(events, Array.append(event));
  };

  /**
   * Keeps the listener of an event.
   */
  const listen = (name: string, listener: (error: Error) => void) => {
    MutableRef.update(listeners, HashMap.set(name, listener));
  };

  /**
   * An output that records what is written to it, and keeps what waits for it to flush.
   */
  const output = (name: string) => {
    return {
      write: (text: string, flushed?: () => void) => {
        if (Predicate.isUndefined(flushed)) {
          record(`${name}: ${pipe(text, String.split('\n'), Array.headNonEmpty)}`);
        } else {
          record(`flushes ${name}`);
          MutableRef.update(flushes, Array.append(flushed));
        }
      },
    };
  };

  const ended = {
    exit: (code: number) => {
      record(`exits with ${code}`);

      const thrown = MutableRef.getAndSet(defect, Option.none());

      if (Option.isSome(thrown)) {
        throw thrown.value;
      }
    },
    get exitCode() {
      return MutableRef.get(taken);
    },
    set exitCode(code: number) {
      record(`takes the code ${code}`);
      MutableRef.set(taken, code);
    },
    on: listen,
    stderr: {
      ...output('stderr'),
      on: (name: string, listener: () => void) => {
        listen(`stderr ${name}`, listener);
      },
    },
    stdout: output('stdout'),
  };

  return {
    emit: (name: string, error = new Error(name)) => {
      Option.match(HashMap.get(MutableRef.get(listeners), name), {
        onNone: () => {
          throw error;
        },
        onSome: (listener) => {
          listener(error);
        },
      });
    },
    ended,
    events: () => {
      return MutableRef.get(events);
    },
    flush: () => {
      Array.forEach(MutableRef.getAndSet(flushes, []), (flushed) => {
        flushed();
      });
    },
  };
};

describe('Ending process', () => {
  it('takes its code first, flushes standard output, then standard error, and ends after its last step', () => {
    const { ended, events, flush } = recordedProcess();

    endingProcess(ended)(2, () => {
      ended.stderr.write('last step');
    });

    assert.deepStrictEqual(events(), ['takes the code 2', 'flushes stdout']);
    flush();
    assert.deepStrictEqual(Array.drop(events(), 2), ['flushes stderr']);
    flush();
    assert.deepStrictEqual(Array.drop(events(), 3), ['stderr: last step', 'exits with 2']);
  });

  it('reports what its last step throws, and ends with its code', () => {
    const { ended, events, flush } = recordedProcess();

    endingProcess(ended)(2, () => {
      throw new Error('no last step');
    });
    flush();
    flush();

    assert.deepStrictEqual(Array.drop(events(), 3), ['stderr: Error: no last step', 'exits with 2']);
  });

  it('reports what the exit throws, and exits again', () => {
    const { ended, events, flush } = recordedProcess(Option.some(new Error('no exit')));

    endingProcess(ended)(0);
    flush();
    flush();

    assert.deepStrictEqual(Array.drop(events(), 3), ['exits with 0', 'stderr: Error: no exit', 'exits with 0']);
  });

  it.each([
    {
      error: new Error('too late'),
      reported: 'stderr: Error: too late',
    },
    {
      error: Object.defineProperty(new Error('untold'), 'stack', {
        get: () => {
          throw new Error('no stack');
        },
      }),
      reported: 'stderr: An exception that cannot be read came while the process ended.',
    },
  ])('reports an exception that comes while it waits, and waits on: $reported', ({ error, reported }) => {
    const { emit, ended, events } = recordedProcess();

    endingProcess(ended)(2);
    emit('uncaughtException', error);

    assert.deepStrictEqual(Array.drop(events(), 2), [reported]);
  });

  it('waits on where standard error fails, whose reader has gone', () => {
    const { emit, ended, events } = recordedProcess();

    endingProcess(ended)(2);
    emit('stderr error');

    assert.deepStrictEqual(events(), ['takes the code 2', 'flushes stdout']);
  });

  it.each([
    {
      signal: 'SIGHUP',
    },
    {
      signal: 'SIGINT',
    },
    {
      signal: 'SIGTERM',
    },
  ])('ends with its code at once on $signal', ({ signal }) => {
    const { emit, ended, events } = recordedProcess();

    endingProcess(ended)(2);
    emit(signal);

    assert.deepStrictEqual(Array.drop(events(), 2), ['exits with 2']);
  });
});
