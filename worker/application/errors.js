import { StudioError } from '../domain/errors.js';

export class NotFoundError extends StudioError {}
export class ConnectionRequiredError extends StudioError {}
export class ResultUnavailableError extends StudioError {}
