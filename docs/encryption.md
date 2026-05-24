# Encryption Strategy

## Overview

Anima uses **envelope encryption** for `clinical_notes.content`:

1. A **Data Encryption Key (DEK)** is generated per note.
2. The note content is encrypted with the DEK (AES-256-GCM).
3. The DEK is encrypted with the **Key Encryption Key (KEK)** stored in AWS KMS.
4. Both `content` (ciphertext) and `encrypted_dek` are stored in the DB.

## EncryptionProvider Interface

```typescript
interface EncryptionProvider {
  encrypt(plaintext: string): Promise<EncryptedPayload>
  decrypt(payload: EncryptedPayload): Promise<string>
}

interface EncryptedPayload {
  ciphertext: string
  encryptedDek: string
  iv: string
  algorithm: string
}
```

## Implementations

| Environment | Implementation | KMS endpoint |
|---|---|---|
| Dev (local) | `LocalStackKmsProvider` | `http://localstack:4566` |
| Staging | `AwsKmsProvider` | AWS KMS (`sa-east-1`, staging account) |
| Production | `AwsKmsProvider` | AWS KMS (`sa-east-1`, prod account) |

Selected via `KMS_PROVIDER` env var. Key ARN via `KMS_KEY_ARN`.

## Rules

- Decrypted content **never** appears in logs, traces, metrics, or error messages.
- Errors during decryption return a generic message to the user; details go to internal logs only.
- No unencrypted backups.
- Full-text search on `clinical_notes.content` is architecturally impossible by design.
  If search becomes a requirement, discuss before implementing (options: searchable
  encrypted tokens, client-side search).
- Each environment uses its own KEK. Keys are never shared between dev/staging/prod.

## LocalStack Setup

Run the init script to create the dev KEK:

```bash
# After docker-compose up
docker exec -it localstack bash /etc/localstack/init/ready.d/init.sh
# Copy the printed key ARN into .env KMS_KEY_ARN
```
