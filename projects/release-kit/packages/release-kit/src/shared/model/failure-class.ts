/**
 * How a failure of a platform is met: `transient` is retried inside the step on a
 * bounded schedule, `actionable` fails the job with an annotation naming the fix,
 * `final` stops for good (a rejection, a version on a registry from another commit).
 */
export type FailureClass = 'actionable' | 'final' | 'transient';
