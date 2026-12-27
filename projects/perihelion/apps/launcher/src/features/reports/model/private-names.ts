/**
 * What says whose machine this is, and so never leaves it with a report. Each is empty where the system names none.
 */
export interface PrivateNames {
  /**
   * The path of the person's home folder.
   */
  readonly home: string;
  /**
   * The name of the machine on its network.
   */
  readonly machine: string;
  /**
   * The name the person signs in with.
   */
  readonly user: string;
}
