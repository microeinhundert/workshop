// @public-surface: part of the kit's public surface, so a change here updates the kit's docs in the same change.

import { Array, Effect, Function, Option, Schema } from 'effect';
import { Argument, Command, Flag } from 'effect/cli';

import { ConfigFlag } from '#src/app/cli/config-flag.ts';
import { createIssueOnce } from '#src/features/tracker/lib/issue-create.ts';
import { printCount, printIssue } from '#src/features/tracker/lib/tracker-reads.ts';
import { TrackerSource } from '#src/features/tracker/lib/tracker-source.ts';
import { linkIssues, rankIssues, transitionIssue } from '#src/features/tracker/lib/tracker-writes.ts';
import { issueFieldValues } from '#src/features/tracker/model/issue-field-values.ts';
import type { TrackerSettings } from '#src/features/tracker/model/tracker-settings.ts';
import { Tracker } from '#src/features/tracker/model/tracker.ts';

/**
 * A flag value that names something on the tracker, such as an issue type or a parent key: not empty, and without
 * whitespace around it.
 */
const NamedValueSchema = Schema.NonEmptyString.check(Schema.isTrimmed());

/**
 * Runs a tracker command on the tracker of the configuration `--config` names, or the one at the repository root, in a
 * scope that keeps the tracker's adapter until the command is done.
 */
const onConfiguredTracker = Effect.fn('onConfiguredTracker')(function* <Value, Failure>(command: (settings: TrackerSettings) => Effect.Effect<Value, Failure, Tracker>) {
  const configFlag = yield* ConfigFlag;
  const trackerSource = yield* TrackerSource;

  const configured = yield* trackerSource.trackerFor(configFlag);

  return yield* Effect.provideService(command(configured.settings), Tracker, configured.tracker);
}, Effect.scoped);

/**
 * `tracker count QUERY`: how many issues match a query in the tracker's own query language.
 */
const countCommand = Command.make(
  'count',
  {
    query: Argument.String('query').pipe(Argument.withSchema(Schema.NonEmptyString), Argument.withDescription("The query, in the tracker's own query language, passed on as given")),
  },
  ({ query }) => {
    return onConfiguredTracker(() => {
      return printCount(query);
    });
  },
).pipe(Command.withDescription('Print how many issues match a query'));

/**
 * An issue key argument, such as `T-1` or `12`, which must not be empty.
 */
const issueKey = (name: string, description: string) => {
  return Argument.String(name).pipe(Argument.withSchema(Schema.NonEmptyString), Argument.withDescription(description));
};

/**
 * `tracker show KEY [--comments]`: an issue as Markdown, with its comments when asked for.
 */
const showCommand = Command.make(
  'show',
  {
    comments: Flag.Boolean('comments').pipe(Flag.withDefault(false), Flag.withDescription('Also print the comments on the issue, oldest first, each with its author and date')),
    key: issueKey('key', 'The key of the issue to show'),
  },
  ({ comments, key }) => {
    return onConfiguredTracker(() => {
      return printIssue(key, comments);
    });
  },
).pipe(Command.withDescription('Print an issue as Markdown: its fields as a table, then its description, and with --comments its comments'));

/**
 * `tracker create PROJECT TITLE [--type T] [--parent KEY] [--description MD] [--field name=value…]`: a new issue,
 * created once.
 */
const createCommand = Command.make(
  'create',
  {
    description: Flag.String('description').pipe(Flag.withDefault(''), Flag.withDescription("The issue's description, as Markdown")),
    fields: Flag.KeyValuePair('field').pipe(Flag.optional, Flag.withDescription('A field by its tracker-specific name, as name=value; a value that reads as JSON is sent as that JSON, any other as text; repeatable')),
    parent: Flag.String('parent').pipe(Flag.withSchema(NamedValueSchema), Flag.optional, Flag.withDescription('The key of the parent issue')),
    project: Argument.String('project').pipe(Argument.withSchema(Schema.NonEmptyString), Argument.withDescription('The project or board the issue belongs to, such as T')),
    title: Argument.String('title').pipe(Argument.withSchema(Schema.NonEmptyString), Argument.withDescription("The issue's title, which must keep the configured title rule")),
    type: Flag.String('type').pipe(Flag.withSchema(NamedValueSchema), Flag.withDefault('Task'), Flag.withDescription('The issue type, by its name on the tracker')),
  },
  ({ description, fields, parent, project, title, type }) => {
    return onConfiguredTracker((settings) => {
      return createIssueOnce(settings, {
        descriptionMd: description,
        fields: issueFieldValues(fields),
        parent,
        project,
        title,
        type,
      });
    });
  },
).pipe(Command.withDescription('Create an issue once: print the one the project already holds with the title, and search before any create is tried again'));

/**
 * `tracker link FROM TO TYPE`: a link between two issues.
 */
const linkCommand = Command.make(
  'link',
  {
    from: issueKey('from', 'The issue that stands in the relation, such as the one that blocks'),
    to: issueKey('to', 'The issue it stands in the relation to, such as the one that is blocked'),
    type: Argument.String('type').pipe(Argument.withSchema(Schema.NonEmptyString), Argument.withDescription("The link type, by the name the tracker's configuration gives it, such as blocks")),
  },
  (link) => {
    return onConfiguredTracker(() => {
      return linkIssues(link);
    });
  },
).pipe(Command.withDescription('Link two issues: FROM stands in the relation TYPE to TO, such as T-1 blocks T-2'));

/**
 * `tracker rank ANCHOR KEY…`: an order of issues on the board.
 */
const rankCommand = Command.make(
  'rank',
  {
    anchor: issueKey('anchor', 'The issue the others go right after'),
    keys: issueKey('keys', 'The issues to put after the anchor, in their order').pipe(Argument.atLeast(1), Argument.filterMap(Option.liftPredicate(Array.isReadonlyArrayNonEmpty), Function.constant('Name at least one issue to put after the anchor'))),
  },
  ({ anchor, keys }) => {
    return onConfiguredTracker(() => {
      return rankIssues(anchor, keys);
    });
  },
).pipe(Command.withDescription('Rank issues on the board: put KEYS, in their order, right after ANCHOR'));

/**
 * `tracker transition KEY STATUS`: an issue moved to another status.
 */
const transitionCommand = Command.make(
  'transition',
  {
    key: issueKey('key', 'The key of the issue to move'),
    to: Argument.String('status').pipe(Argument.withSchema(NamedValueSchema), Argument.withDescription('The status to move the issue to, by the name the tracker or its configuration gives it, such as "In Progress"')),
  },
  (move) => {
    return onConfiguredTracker(() => {
      return transitionIssue(move);
    });
  },
).pipe(Command.withDescription("Move an issue to a status through the tracker's transition, and print the status it then has"));

/**
 * `tracker`: reads and writes the configured issue tracker for an agent, with printed reports and the exit codes of a
 * script: 0 when done, 1 when the tracker refused or its answer cannot be trusted, 2 for a usage error or a failure on
 * this machine.
 */
export const trackerCommand = Command.make('tracker').pipe(
  Command.withDescription('Read and write the configured issue tracker: count, show, create, link, rank and transition issues'),
  Command.withSubcommands([countCommand, showCommand, createCommand, linkCommand, rankCommand, transitionCommand]),
);
