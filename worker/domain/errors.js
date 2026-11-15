/** Platform-independent failures shared by the domain and its adapters. */
export class StudioError extends Error {
  constructor(message, options) {
    super(message, options);
    this.name = new.target.name;
  }
}
export class ValidationError extends StudioError {}
export class MissingReferenceError extends StudioError {}
export class GenerationNotReadyError extends StudioError {}
