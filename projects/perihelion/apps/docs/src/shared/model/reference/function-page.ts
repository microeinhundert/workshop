import { frontMatter, type GeneratedPage, inlineCode, pageText, table } from '@microeinhundert/docs/generators';
import { LookupTable } from '@microeinhundert/effect-kit';
import { requireStageFields, type StageField, type StageFunctionReference } from '@microeinhundert/perihelion-remote-control/stage-reference';
import { Array, Effect, Option, pipe, Result, String } from 'effect';

import { channelBlocks } from '#src/shared/model/reference/channel-section.ts';
import { fieldBlocks, repeatedFields } from '#src/shared/model/reference/field-sections.ts';
import { valueBlocks } from '#src/shared/model/reference/field-values.ts';

/**
 * A guide a reference page sends a reader to who wants to learn: its page below the docs route and what its link says.
 */
interface Guide {
  readonly page: string;
  readonly says: string;
}

/**
 * The guide that moves the transport and the View.
 */
const TRANSPORT_GUIDE: Guide = {
  page: 'lights/transport-and-views',
  says: 'Move the Show and choose a View',
};

/**
 * The guide that starts the Show with its Opening and skips it.
 */
const OPENING_GUIDE: Guide = {
  page: 'lights/opening',
  says: 'Open the Show with an artist’s name',
};

/**
 * The guide that plays the Show to a Track and goes back to the built-in Show.
 */
const TRACKS_GUIDE: Guide = {
  page: 'lights/tracks',
  says: 'Play the Show to your own track',
};

/**
 * The guide that stores and removes the colour presets.
 */
const PRESETS_GUIDE: Guide = {
  page: 'lights/presets',
  says: 'Name your colours',
};

/**
 * The guide that stores and removes the pictures of the screens.
 */
const SCREEN_PRESETS_GUIDE: Guide = {
  page: 'visuals/screen-presets',
  says: 'Store a picture',
};

/**
 * The guide that stores, shows and removes the drawings of the screens.
 */
const DRAWINGS_GUIDE: Guide = {
  page: 'visuals/drawings',
  says: 'Show your own drawing',
};

/**
 * The guide that teaches each function, so a function the client adds fails the type check until it has one.
 */
const GUIDES = LookupTable.make<StageFunctionReference['name'], Guide>({
  GetApi: {
    page: 'remote-control/api-version',
    says: 'Check the API version',
  },
  GetFlashesLeftOut: {
    page: 'lights/flicker-limit',
    says: 'The limit on flicker',
  },
  GetState: {
    page: 'remote-control/state',
    says: 'Read and follow the state',
  },
  LoadShow: {
    page: 'lights/track-lists',
    says: 'Play several tracks in a row',
  },
  LoadTrack: TRACKS_GUIDE,
  NextAct: TRANSPORT_GUIDE,
  Release: {
    page: 'lights/playback-and-programmer',
    says: 'Playback and the Programmer',
  },
  RemoveColorPresets: PRESETS_GUIDE,
  RemoveScreenDrawings: DRAWINGS_GUIDE,
  RemoveScreenPresets: SCREEN_PRESETS_GUIDE,
  SetColorPresets: PRESETS_GUIDE,
  SetFixtures: {
    page: 'lights/heads',
    says: 'Program the moving heads',
  },
  SetFlashes: {
    page: 'lights/flash-warning',
    says: 'Warn a viewer of the flashes',
  },
  SetLasers: {
    page: 'lights/lasers',
    says: 'Program the lasers',
  },
  SetPixelLines: {
    page: 'lights/pixel-lines',
    says: 'Draw with the pixel lines',
  },
  SetScreenDrawings: DRAWINGS_GUIDE,
  SetScreenPresets: SCREEN_PRESETS_GUIDE,
  SetScreens: {
    page: 'visuals/pictures',
    says: 'Make your own pictures',
  },
  SetShow: {
    page: 'lights/show',
    says: 'Program the whole Stage',
  },
  SetStrobes: {
    page: 'lights/strobes',
    says: 'Flash the strobes',
  },
  SetTransport: TRANSPORT_GUIDE,
  SetTrusses: {
    page: 'lights/trusses',
    says: 'Fly the trusses',
  },
  SetView: TRANSPORT_GUIDE,
  SkipOpening: OPENING_GUIDE,
  StartShow: OPENING_GUIDE,
  UnloadTrack: TRACKS_GUIDE,
});

/**
 * A function's name as its page's file, its examples and the
 * command of `unreal:remote` have it: `SetView` as `set-view`.
 */
export const functionSlug = (name: string) => {
  return pipe(name, String.pascalToSnake, String.snakeToKebab);
};

/**
 * An example of a function embedded in its page, from `examples/`.
 */
const example = (folder: 'answers' | 'requests', slug: string, title: string) => {
  return `<include meta='title="${title}"'>../../../examples/${folder}/${slug}.json</include>`;
};

/**
 * A field that repeats its name, as a request writes it.
 */
const REPEATED_FORM = '"Field": {"Field": …}';

/**
 * How a request writes the fields that repeat their names, by the first
 * of a command's that does, after what becomes of one it leaves out.
 */
const repeatedNote = (wireName: string, leftOut: string, hasChannels: boolean) => {
  const plain = hasChannels ? 'Channels and the groups that hold fields are plain too.' : 'The groups that hold fields are plain too.';

  return `${leftOut} Write each field you set as an object that repeats its name, ${inlineCode(String.replaceAll(REPEATED_FORM, 'Field', wireName))}, unless its row says to write it plain. ${plain}`;
};

/**
 * What a command says of the fields it leaves out: what becomes of them, and how the answer shows them.
 */
interface LeftOut {
  readonly becomes: string;
  readonly echo: string;
}

/**
 * A command whose fields repeat their names changes what it names alone, and shows the others empty.
 */
const KEPT: LeftOut = {
  becomes: 'A field you leave out keeps the value it has.',
  echo: 'It answers 200 with the `Command` it read, every field in it: one you left out shows as `{}`, or as `[]` where it is a list.',
};

/**
 * A command that repeats names and still has a value for each field left out: what it sets is whole.
 */
const WHOLE: LeftOut = {
  becomes: 'A field you leave out takes the value its row gives.',
  echo: 'It answers 200 with the `Command` it read, every field in it. One you left out shows as `{}` where it repeats its name, as `[]` where it is a list, and otherwise as the value the Stage took for it.',
};

/**
 * What any other command answers: a field left out has the value the stage took for it.
 */
const PLAIN_ECHO = 'It answers 200 with the `Command` it read, every field in it: one you left out shows the value the Stage took for it.';

/**
 * What becomes of the fields a command leaves out, by its own fields and those in them that repeat their names: where
 * one of them has a value of its own to fall back on, the command is whole.
 */
const leftOutOf = (fields: readonly StageField[], repeated: readonly StageField[]) => {
  const isWhole = Array.some(Array.appendAll(fields, repeated), ({ fallback }) => {
    return Option.isSome(fallback);
  });

  if (isWhole) {
    return WHOLE;
  }

  return KEPT;
};

/**
 * What a command with anything wrong in it answers.
 */
const REFUSAL = 'A command with anything in it that the Stage does not take answers 403 and changes nothing, as [When a request is refused](/docs/remote-control/requests#when-a-request-is-refused) shows.';

/**
 * What a command takes and answers, as the blocks of its page: its fields, the values
 * their words may be, and what comes back, unless the answer leaves the command out.
 */
const commandBlocks = (fields: readonly StageField[], isAnswerAlone: boolean) => {
  if (Array.isReadonlyArrayEmpty(fields)) {
    return ['The `Command` is empty.', '## Answer', 'It answers 200 with the empty `Command`.'];
  }

  const channels = channelBlocks(fields, true);

  const repeated = repeatedFields(fields);
  const leftOut = leftOutOf(fields, repeated);

  const note = Option.map(Array.head(repeated), ({ wireName }) => {
    return repeatedNote(wireName, leftOut.becomes, Array.isReadonlyArrayNonEmpty(channels));
  });

  const echo = Option.isSome(note) ? leftOut.echo : PLAIN_ECHO;
  const answer = isAnswerAlone ? [REFUSAL] : [echo, REFUSAL];

  return ['## What Command takes', ...Option.toArray(note), ...fieldBlocks(fields, true), ...channels, ...valueBlocks(fields), '## Answer', ...answer];
};

/**
 * What a function that returns a value answers, as the blocks of its
 * page: an answer, its fields and the values their words may be.
 */
const answerBlocks = (slug: string, fields: readonly StageField[]) => {
  return ['It answers 200 with what it read as `ReturnValue`.', example('answers', slug, '200'), ...fieldBlocks(fields, false), ...channelBlocks(fields, false), ...valueBlocks(fields)];
};

/**
 * What a command answers beside the `Command` it read, or in its place, as
 * the blocks of its page: its fields and the values their words may be.
 */
const verdictBlocks = (fields: readonly StageField[], isAnswerAlone: boolean) => {
  const introduction = isAnswerAlone ? 'It answers 200 with a `ReturnValue` and without the `Command`:' : 'Beside the `Command` it answers a `ReturnValue`:';

  return [introduction, ...fieldBlocks(fields, false), ...valueBlocks(fields)];
};

/**
 * What a function takes and what it answers, as the blocks of its page.
 */
const requireBodyBlocks = ({ answers, name, takes }: StageFunctionReference) => {
  const isAnswerAlone = Option.exists(answers, ({ isAlone = false }) => {
    return isAlone;
  });

  const taken = Option.match(takes, {
    onNone: () => {
      return Result.succeed(['It takes no parameters.', '## Answer']);
    },
    onSome: (struct) => {
      return Result.map(requireStageFields(struct), (fields) => {
        return commandBlocks(fields, isAnswerAlone);
      });
    },
  });

  const answered = Option.match(answers, {
    onNone: () => {
      return Result.succeed(Array.empty<string>());
    },
    onSome: (struct) => {
      return Result.map(requireStageFields(struct), (fields) => {
        if (Option.isSome(takes)) {
          return verdictBlocks(fields, isAnswerAlone);
        }

        return answerBlocks(functionSlug(name), fields);
      });
    },
  });

  return Result.map(Result.all([taken, answered]), Array.flatten);
};

/**
 * The reference page of a function of the stage actor, generated from the schemas the client writes and reads it with:
 * how to call it, a request, every field of its command with its range and what it does, and what it answers.
 */
export const functionPage = Effect.fn('functionPage')(function* (stageFunction: StageFunctionReference) {
  const { description, name, operation } = stageFunction;
  const header = yield* frontMatter(name, description);
  const body = yield* Effect.fromResult(requireBodyBlocks(stageFunction));
  const slug = functionSlug(name);
  const guide = GUIDES.get(name);

  const calls = table(
    ['From', 'Call'],
    [
      ['HTTP or WebSocket', inlineCode(name)],
      ['The client', inlineCode(`stageRemote.${operation}`)],
      ['A shell', inlineCode(`npm run unreal:remote -- ${slug}`)],
    ],
  );

  const page: GeneratedPage = {
    file: `reference/${slug}.mdx`,
    text: pageText(header, [calls, `To learn it by doing, read [${guide.says}](/docs/${guide.page}).`, '## Request', example('requests', slug, 'PUT /remote/object/call'), ...body]),
  };

  return page;
});
