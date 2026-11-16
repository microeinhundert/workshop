/** Request-local bounded polling uses awaited timers, never detached work. */
export class PollingClock {
  now() {
    return Date.now();
  }
  sleep(milliseconds) {
    return new Promise((resolve) => setTimeout(resolve, milliseconds));
  }
}
