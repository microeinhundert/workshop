import { requireBflKey } from './guards.js';

/** Credential lifecycle only; connection changes never submit generations. */
export class ConnectionService {
  constructor({ generator, credentials }) {
    this.generator = generator;
    this.credentials = credentials;
  }

  async connect(key) {
    const validatedKey = requireBflKey(key);
    await this.generator.verify(validatedKey);
    await this.credentials.save(validatedKey);
    return { connected: true };
  }

  async disconnect() {
    await this.credentials.remove();
    return { connected: false };
  }
}
