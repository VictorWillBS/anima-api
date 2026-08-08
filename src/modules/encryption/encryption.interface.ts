export interface EncryptedPayload {
  ciphertext: string;    // base64(iv[12] || encrypted || authTag[16])
  encryptedDek: string;  // base64 of KMS CiphertextBlob
  algorithm: string;     // 'AES_256_GCM'
  keyArn: string;
}

export abstract class EncryptionProvider {
  abstract encrypt(plaintext: string): Promise<EncryptedPayload>;
  abstract decrypt(payload: EncryptedPayload): Promise<string>;
}
