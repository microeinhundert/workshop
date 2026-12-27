/**
 * What says whose machine this is, and so never leaves it with a report. Each is empty where the system names none.
 */
export interface PrivateNames {
  /**
   * The name of the machine as its owner reads and writes it, such as `Ada’s MacBook Pro`.
   */
  readonly computer: string;
  /**
   * The path of the person's home folder.
   */
  readonly home: string;
  /**
   * The name of the machine on its network.
   */
  readonly machine: string;
  /**
   * The whole name of the person, as the account holds it.
   */
  readonly person: string;
  /**
   * The name the person signs in with.
   */
  readonly user: string;
}
