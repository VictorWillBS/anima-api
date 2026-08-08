import { Logger } from '@nestjs/common';
import { KMSClient, GenerateDataKeyCommand, DecryptCommand } from '@aws-sdk/client-kms';
import { createCipheriv, createDecipheriv, randomBytes } from 'node:crypto';
import { EncryptionProvider, EncryptedPayload } from '../encryption.interface';
import { ForbiddenException } from '../../../common/exceptions/forbidden.exception';
import { InternalException } from '../../../common/exceptions/internal.exception';

const GCM_ALGORITHM = 'aes-256-gcm';
const IV_BYTES = 12;
const AUTH_TAG_BYTES = 16;

/**
 * Envelope encryption (AES-256-GCM) backed by a KMS-issued data key.
 * The same logic serves both AWS and LocalStack — the only difference is how
 * the injected KMSClient is configured, which is decided in the EncryptionModule factory.
 */
export class KmsProvider extends EncryptionProvider {
  private readonly logger = new Logger(KmsProvider.name);

  constructor(
    private readonly client: KMSClient,
    private readonly keyArn: string,
  ) {
    super();
  }

  async encrypt(plaintext: string): Promise<EncryptedPayload> {
    const { Plaintext: dek, CiphertextBlob: encryptedDekBlob } = await this.client.send(
      new GenerateDataKeyCommand({ KeyId: this.keyArn, KeySpec: 'AES_256' }),
    );

    if (!dek || !encryptedDekBlob) {
      throw new InternalException('KMS returned empty key material');
    }

    try {
      const iv = randomBytes(IV_BYTES);
      const cipher = createCipheriv(GCM_ALGORITHM, Buffer.from(dek), iv);
      const encrypted = Buffer.concat([cipher.update(plaintext, 'utf8'), cipher.final()]);
      const authTag = cipher.getAuthTag();

      return {
        ciphertext: Buffer.concat([iv, encrypted, authTag]).toString('base64'),
        encryptedDek: Buffer.from(encryptedDekBlob).toString('base64'),
        algorithm: 'AES_256_GCM',
        keyArn: this.keyArn,
      };
    } finally {
      dek.fill(0);
    }
  }

  async decrypt(payload: EncryptedPayload): Promise<string> {
    let dek: Uint8Array | undefined;
    try {
      const result = await this.client.send(
        new DecryptCommand({
          CiphertextBlob: Buffer.from(payload.encryptedDek, 'base64'),
          KeyId: payload.keyArn,
        }),
      );
      dek = result.Plaintext;

      if (!dek) {
        throw new InternalException('KMS returned empty plaintext DEK');
      }

      const buf = Buffer.from(payload.ciphertext, 'base64');
      const iv = buf.subarray(0, IV_BYTES);
      const authTag = buf.subarray(buf.length - AUTH_TAG_BYTES);
      const encrypted = buf.subarray(IV_BYTES, buf.length - AUTH_TAG_BYTES);

      const decipher = createDecipheriv(GCM_ALGORITHM, Buffer.from(dek), iv);
      decipher.setAuthTag(authTag);
      return decipher.update(encrypted).toString('utf8') + decipher.final('utf8');
    } catch (err) {
      this.logger.error(
        { msg: 'Decryption failed', keyArn: payload.keyArn, algorithm: payload.algorithm },
        err,
      );
      throw new ForbiddenException('Unable to access this record');
    } finally {
      dek?.fill(0);
    }
  }
}
