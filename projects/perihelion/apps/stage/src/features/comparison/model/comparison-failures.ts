import { ServerOnlyCause } from '@microeinhundert/effect-kit';
import { Schema } from 'effect';
import { CliError } from 'effect/cli';

/**
 * An image to compare could not be read: no image sharp reads.
 */
export class ImageUnreadable extends Schema.TaggedError<
  ImageUnreadable,
  {
    readonly brand: unique symbol;
  }
>()('ImageUnreadable', {
  cause: ServerOnlyCause,
  message: Schema.String,
}) {
  /**
   * What a person reads when the command stops: the message, which names the file and sharp's reason.
   */
  override get [CliError.userMessage]() {
    return this.message;
  }
}

/**
 * Two images to compare are not of one size, so no pixel of one stands for a pixel of the other.
 */
export class ImagesUnlike extends Schema.TaggedError<
  ImagesUnlike,
  {
    readonly brand: unique symbol;
  }
>()('ImagesUnlike', {
  message: Schema.String,
}) {
  /**
   * What a person reads when the command stops: the message, which names both files and their sizes.
   */
  override get [CliError.userMessage]() {
    return this.message;
  }
}

/**
 * A folder to measure as a sequence holds fewer than two frames, so none changes into another.
 */
export class SequenceTooShort extends Schema.TaggedError<
  SequenceTooShort,
  {
    readonly brand: unique symbol;
  }
>()('SequenceTooShort', {
  message: Schema.String,
}) {
  /**
   * What a person reads when the command stops: the message, which names the folder and the command that fills one.
   */
  override get [CliError.userMessage]() {
    return this.message;
  }
}

/**
 * The open shaft does not stand out in the middle of its picture, so what is measured there is not it alone.
 */
export class OpenShaftOffCentre extends Schema.TaggedError<
  OpenShaftOffCentre,
  {
    readonly brand: unique symbol;
  }
>()('OpenShaftOffCentre', {
  message: Schema.String,
}) {
  /**
   * What a person reads when the command stops: the message, which names the file, the place and how to aim the camera.
   */
  override get [CliError.userMessage]() {
    return this.message;
  }
}

/**
 * A shaft through an image is brighter than the open one, which no image makes it: the pictures are swapped, or not of
 * one head at one level.
 */
export class ShaftBrighterThanOpen extends Schema.TaggedError<
  ShaftBrighterThanOpen,
  {
    readonly brand: unique symbol;
  }
>()('ShaftBrighterThanOpen', {
  message: Schema.String,
}) {
  /**
   * What a person reads when the command stops: the message, which names both files, the place and their order.
   */
  override get [CliError.userMessage]() {
    return this.message;
  }
}

/**
 * The pictures have fewer pixels a side than the places a shaft is measured in.
 */
export class ShaftPictureTooSmall extends Schema.TaggedError<
  ShaftPictureTooSmall,
  {
    readonly brand: unique symbol;
  }
>()('ShaftPictureTooSmall', {
  message: Schema.String,
}) {
  /**
   * What a person reads when the command stops: the message, which names the file, its size and the least one.
   */
  override get [CliError.userMessage]() {
    return this.message;
  }
}

/**
 * The picture of the open shaft shows too little light in its middle to measure a shaft through an image against it.
 */
export class OpenShaftDark extends Schema.TaggedError<
  OpenShaftDark,
  {
    readonly brand: unique symbol;
  }
>()('OpenShaftDark', {
  message: Schema.String,
}) {
  /**
   * What a person reads when the command stops: the message, which names the file and where to place the camera.
   */
  override get [CliError.userMessage]() {
    return this.message;
  }
}

/**
 * A run that was to compare how far the lights' rays reach did not log one comparison for each of its moments.
 */
export class ReachesIncomplete extends Schema.TaggedError<
  ReachesIncomplete,
  {
    readonly brand: unique symbol;
  }
>()('ReachesIncomplete', {
  message: Schema.String,
}) {
  /**
   * What a person reads when the command stops: the message, which says how many moments of how many were compared.
   */
  override get [CliError.userMessage]() {
    return this.message;
  }
}

/**
 * A run that was to compare how far the lights' rays reach compared none.
 */
export class ReachesUncompared extends Schema.TaggedError<
  ReachesUncompared,
  {
    readonly brand: unique symbol;
  }
>()('ReachesUncompared', {
  message: Schema.String,
}) {
  /**
   * What a person reads when the command stops: the message, which says what the run's log holds.
   */
  override get [CliError.userMessage]() {
    return this.message;
  }
}

/**
 * The haze does not show a head's beam through one of its images, while it shows the open one.
 */
export class ShaftsDark extends Schema.TaggedError<
  ShaftsDark,
  {
    readonly brand: unique symbol;
  }
>()('ShaftsDark', {
  message: Schema.String,
}) {
  /**
   * What a person reads when the command stops: the message, which names each dark picture and its share.
   */
  override get [CliError.userMessage]() {
    return this.message;
  }
}
