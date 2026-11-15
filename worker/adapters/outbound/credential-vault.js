import { requireEncryptionKey } from './credential-guards.js';
import { encodeBase64, decodeBase64 } from '../../shared/encoding.js';

export class EncryptedCredentialVault {
  constructor(storage, { userId, encryptionKey }) {
    this.storage = storage;
    this.userId = userId;
    this.encryptionKey = encryptionKey;
  }
  async key() {
    requireEncryptionKey(this.encryptionKey);
    return crypto.subtle.importKey(
      'raw',
      Uint8Array.from(this.encryptionKey.match(/../g), (value) => parseInt(value, 16)),
      'AES-GCM',
      false,
      ['encrypt', 'decrypt'],
    );
  }
  additionalData() {
    return new TextEncoder().encode(this.userId);
  }
  async configured() {
    return !!(await this.storage.read('credential'));
  }
  async get() {
    const credential = await this.storage.read('credential');
    if (!credential) return null;
    const raw = await crypto.subtle.decrypt(
      {
        name: 'AES-GCM',
        iv: decodeBase64(credential.iv),
        additionalData: this.additionalData(),
      },
      await this.key(),
      decodeBase64(credential.data),
    );
    return new TextDecoder().decode(raw);
  }
  async save(value) {
    const iv = crypto.getRandomValues(new Uint8Array(12));
    const encrypted = await crypto.subtle.encrypt(
      { name: 'AES-GCM', iv, additionalData: this.additionalData() },
      await this.key(),
      new TextEncoder().encode(value),
    );
    await this.storage.write('credential', {
      iv: encodeBase64(iv),
      data: encodeBase64(new Uint8Array(encrypted)),
    });
  }
  async remove() {
    await this.storage.remove('credential');
  }
}
