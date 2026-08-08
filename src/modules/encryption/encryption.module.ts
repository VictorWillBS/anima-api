import { Global, Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { KMSClient } from '@aws-sdk/client-kms';
import { Env } from '../../config/env.schema';
import { EncryptionProvider } from './encryption.interface';
import { KmsProvider } from './providers/kms.provider';
import { InternalException } from '../../common/exceptions/internal.exception';

@Global()
@Module({
  providers: [
    {
      provide: EncryptionProvider,
      inject: [ConfigService],
      useFactory: (config: ConfigService<Env, true>): EncryptionProvider => {
        const kmsProvider = config.get('KMS_PROVIDER', { infer: true });
        const keyArn = config.get('KMS_KEY_ARN', { infer: true });

        if (!keyArn) {
          throw new InternalException('KMS_KEY_ARN is required when KMS_PROVIDER is set');
        }

        if (kmsProvider === 'localstack') {
          const region = config.get('KMS_REGION', { infer: true }) ?? 'us-east-1';
          const endpoint = config.get('KMS_ENDPOINT', { infer: true }) ?? 'http://localhost:4566';
          const client = new KMSClient({
            endpoint,
            region,
            credentials: { accessKeyId: 'test', secretAccessKey: 'test' },
          });
          return new KmsProvider(client, keyArn);
        }

        if (kmsProvider === 'aws') {
          const region = config.get('KMS_REGION', { infer: true });
          if (!region) {
            throw new InternalException('KMS_REGION is required when KMS_PROVIDER is aws');
          }
          const client = new KMSClient({ region });
          return new KmsProvider(client, keyArn);
        }

        throw new InternalException(`Unknown KMS_PROVIDER: ${kmsProvider}`);
      },
    },
  ],
  exports: [EncryptionProvider],
})
export class EncryptionModule {}
