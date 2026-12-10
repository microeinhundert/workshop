import { allPipelines, type Command, commandWords, type Invocation, type Pipeline, type Script, type Span, wordScripts } from '@microeinhundert/harness-kit-shell-syntax';
import { Array, Boolean, Function, Option, Predicate, Result } from 'effect';

import { feedingSubstitutions } from '#src/features/protection/model/substituted-input.ts';

/**
 * Every command of the given scripts, at any depth: those of groups, branches, loops, function bodies and
 * substitutions.
 */
export const lineCommands = (scripts: readonly Script[]) => {
  return Array.flatMap(scripts, (script) => {
    return Array.flatMap(allPipelines(script), ({ commands }) => {
      return commands;
    });
  });
};

/**
 * Whether two spans are the same.
 */
const sameSpan = (left: Span, right: Span) => {
  return left.start === right.start && left.end === right.end;
};

/**
 * Whether a span lies inside another.
 */
const within = (inner: Span, outer: Span) => {
  return outer.start <= inner.start && inner.end <= outer.end;
};

/**
 * Whether a span lies inside one of the others.
 */
const withinAny = (inner: Span, outers: readonly Span[]) => {
  return Array.some(outers, (outer) => {
    return within(inner, outer);
  });
};

/**
 * Whether a span holds one of the others.
 */
const holds = (outer: Span, inners: readonly Span[]) => {
  return Array.some(inners, (inner) => {
    return within(inner, outer);
  });
};

/**
 * Where commands may feed an interpreter that reads its code from its input.
 */
export interface FeedingPlaces {
  /**
   * The substitutions of a `for` loop's items, whose output the loop body takes apart and which reach an interpreter
   * only through the files they name.
   */
  readonly listed: readonly Span[];
  readonly piped: readonly Span[];
  /**
   * The spans of the pipelines that hold one.
   */
  readonly pipelines: readonly Span[];
  /**
   * The regions of the text they lie in.
   */
  readonly regions: readonly Span[];
  /**
   * The substitutions whose output becomes the text or the file of an input redirection, or a variable such text reads.
   */
  readonly substituted: readonly Span[];
}

/**
 * The spans of the bodies of the functions a line defines, whose commands run wherever the line calls the function.
 */
const functionSpans = (commands: readonly Command[]) => {
  return Array.filterMap(commands, (command) => {
    if (!Predicate.isTagged(command, 'FunctionDefinition')) {
      return Result.failVoid;
    }

    return Result.succeed(command.span);
  });
};

/**
 * Whether a command is a `for` loop.
 */
const isLoop = (command: Command) => {
  return Predicate.isTagged(command, 'For');
};

/**
 * The spans of the scripts of the substitutions in the words of the given commands.
 */
const spansOf = (held: readonly Command[]) => {
  return Array.flatMap(held, (command) => {
    return Array.map(Array.flatMap(commandWords(command), wordScripts), ({ span }) => {
      return span;
    });
  });
};

/**
 * The spans of the scripts of the substitutions of a line's commands (`$(…)`, a backtick, `<(…)`), those of the items
 * of a `for` loop (`for f in $(ls *.json)`) apart from the others.
 */
const substitutionSpans = (commands: readonly Command[]) => {
  return {
    listed: spansOf(Array.filter(commands, isLoop)),
    others: spansOf(Array.filter(commands, Predicate.not(isLoop))),
  };
};

/**
 * The spans of the stages of a pipeline that may feed an interpreter of it (`readers` are the segments of the commands
 * that run one): all of them when an interpreter is a simple command of the pipeline, which the walk gives the segment
 * of the whole pipeline, else those before the last stage that holds one.
 */
const stageSpans = ({ commands: stages, span: pipeline }: Pipeline, readers: readonly Span[]) => {
  const spans = Array.map(stages, ({ span }) => {
    return span;
  });

  if (
    Array.some(readers, (reader) => {
      return sameSpan(reader, pipeline);
    })
  ) {
    return spans;
  }

  return Option.match(
    Array.findLastIndex(spans, (span) => {
      return holds(span, readers);
    }),
    {
      onNone: Function.constant([]),
      onSome: (index) => {
        return Array.take(spans, index);
      },
    },
  );
};

/**
 * Where in the text of the top-level script a command may feed an interpreter that reads its code from its input,
 * though the tree does not say it does: the stages before a stage that holds such an interpreter (`readers` are the
 * segments of the commands that run one), at any depth (`{ cat x.py; } | (python3)`), the substitutions of the line
 * (`python3 <<< "$(cat x.py)"`, `< <(cat x.py)`, `X=$(cat x.py)`) and the bodies of the functions it defines.
 */
export const feedingPlaces = (script: Script, readers: readonly Span[]): FeedingPlaces => {
  const commands = lineCommands([script]);
  const pipelines = allPipelines(script);
  const substitutions = substitutionSpans(commands);

  const piped = Array.flatMap(pipelines, (pipeline) => {
    return stageSpans(pipeline, readers);
  });

  return {
    listed: substitutions.listed,
    piped,
    pipelines: Array.filterMap(pipelines, ({ span }) => {
      if (!holds(span, readers)) {
        return Result.failVoid;
      }

      return Result.succeed(span);
    }),
    regions: [...functionSpans(commands), ...substitutions.others, ...piped],
    substituted: feedingSubstitutions(commands),
  };
};

/**
 * Whether a command of the walk runs in a script a wrapper derives from text (`sh -c`, `eval`, a heredoc into a shell),
 * whose place in the line the walk does not keep.
 */
const isDerived = ({ wrappers }: Invocation) => {
  return Array.some(wrappers, ({ runs }) => {
    return runs !== 'command';
  });
};

/**
 * Whether a command of the walk is a stage of a pipeline before an interpreter that reads its code from its input, at
 * any depth (`{ cat x.py; } | (python3)`), or a stage beside a compound one in a pipeline that holds such an
 * interpreter: its output is that interpreter's input, which a substitution or a function body only may be.
 */
export const feedsByPipe = ({ piped, pipelines }: FeedingPlaces, invocation: Invocation) => {
  return Boolean.some([
    withinAny(invocation.segment, piped),
    Array.some(pipelines, (pipeline) => {
      return sameSpan(invocation.segment, pipeline);
    }),
  ]);
};

/**
 * Whether a command of the walk lies in a substitution whose output becomes the input of an interpreter that reads its
 * code from its input (`python3 <<< "$(rev x)"`, `X=$(base64 -d p); echo "$X" | python3`).
 */
export const feedsBySubstitution = ({ substituted }: FeedingPlaces, invocation: Invocation) => {
  return withinAny(invocation.segment, substituted);
};

/**
 * Whether a command of the walk may feed an interpreter an argument the guards cannot name (`mayFeed`, but a command in
 * the items of a `for` loop is left out: the loop takes its output apart).
 */
export const mayFeedUnnamed = ({ pipelines, regions }: FeedingPlaces, invocation: Invocation) => {
  return Boolean.some([
    isDerived(invocation),
    withinAny(invocation.segment, regions),
    Array.some(pipelines, (pipeline) => {
      return sameSpan(invocation.segment, pipeline);
    }),
  ]);
};

/**
 * Whether a command of the walk may feed an interpreter that reads its code from its input: it is derived from text, it
 * lies in a place that may (`feedingPlaces`), or it is a stage of a pipeline that holds such an interpreter, which the
 * walk gives the segment of the whole pipeline when the stage is a simple command beside a compound one.
 */
export const mayFeed = ({ listed, pipelines, regions }: FeedingPlaces, invocation: Invocation) => {
  return Boolean.some([
    isDerived(invocation),
    withinAny(invocation.segment, regions),
    withinAny(invocation.segment, listed),
    Array.some(pipelines, (pipeline) => {
      return sameSpan(invocation.segment, pipeline);
    }),
  ]);
};
