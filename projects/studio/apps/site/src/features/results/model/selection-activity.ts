import { Function, Schema } from 'effect';

/**
 * What the library's selection is doing with the images selected: nothing, downloading them, asking before it deletes
 * them, or deleting them. One value holds both whether the delete dialog is open and whether a run is in flight, so
 * the dialog never closes over a deletion in flight and no second run starts beside the first.
 */
export const SelectionActivitySchema = Schema.TaggedUnion({
  AskingDelete: {},
  Deleting: {},
  Downloading: {},
  Idle: {},
});

/**
 * What the library's selection is doing with the images selected.
 */
export type SelectionActivity = typeof SelectionActivitySchema.Type;

/**
 * The selection does nothing: before any action, once the person kept the images and after a run ended.
 */
export const IDLE_SELECTION: SelectionActivity = SelectionActivitySchema.cases.Idle.make({});

/**
 * The selection downloads the images.
 */
export const DOWNLOADING: SelectionActivity = SelectionActivitySchema.cases.Downloading.make({});

/**
 * The selection asks before it deletes the images.
 */
const ASKING_DELETE: SelectionActivity = SelectionActivitySchema.cases.AskingDelete.make({});

/**
 * The selection deletes the images.
 */
export const DELETING: SelectionActivity = SelectionActivitySchema.cases.Deleting.make({});

/**
 * Whether a download or a deletion is in flight.
 */
export const isSelectionRunning = (activity: SelectionActivity) => {
  return SelectionActivitySchema.guards.Downloading(activity) || SelectionActivitySchema.guards.Deleting(activity);
};

/**
 * Whether the delete dialog is open: while it asks and while the deletion it confirmed runs.
 */
export const isDeleteDialogOpen = (activity: SelectionActivity) => {
  return SelectionActivitySchema.guards.AskingDelete(activity) || SelectionActivitySchema.guards.Deleting(activity);
};

/**
 * Whether a confirm starts the deletion: only while the dialog asks.
 */
export const isAskingDelete = (activity: SelectionActivity) => {
  return SelectionActivitySchema.guards.AskingDelete(activity);
};

/**
 * The person asked to delete the images: the dialog asks; a run in flight stays.
 */
export const askedDelete = SelectionActivitySchema.match({
  AskingDelete: Function.constant(ASKING_DELETE),
  Deleting: Function.constant(DELETING),
  Downloading: Function.constant(DOWNLOADING),
  Idle: Function.constant(ASKING_DELETE),
});

/**
 * The person asked to download the images: the download runs where the selection did nothing; a dialog that asks
 * and a run in flight stay, so no download starts beside them.
 */
export const clickedDownload = SelectionActivitySchema.match({
  AskingDelete: Function.constant(ASKING_DELETE),
  Deleting: Function.constant(DELETING),
  Downloading: Function.constant(DOWNLOADING),
  Idle: Function.constant(DOWNLOADING),
});

/**
 * Whether the selection does nothing, so a download may start.
 */
export const isSelectionIdle = (activity: SelectionActivity) => {
  return SelectionActivitySchema.guards.Idle(activity);
};

/**
 * The person kept the images: the dialog closes; a run in flight stays.
 */
export const keptImages = SelectionActivitySchema.match({
  AskingDelete: Function.constant(IDLE_SELECTION),
  Deleting: Function.constant(DELETING),
  Downloading: Function.constant(DOWNLOADING),
  Idle: Function.constant(IDLE_SELECTION),
});
