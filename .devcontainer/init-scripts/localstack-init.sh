#!/bin/bash
set -e

echo "Initializing LocalStack KMS..."

# Create the master key (KEK) for dev environment
KEY_ID=$(awslocal kms create-key \
  --description "Anima dev KEK" \
  --key-usage ENCRYPT_DECRYPT \
  --region sa-east-1 \
  --query 'KeyMetadata.KeyId' \
  --output text)

# Create an alias for easy reference
awslocal kms create-alias \
  --alias-name alias/anima-dev-kek \
  --target-key-id "$KEY_ID" \
  --region sa-east-1

echo "LocalStack KMS key created: $KEY_ID"
echo "Alias: alias/anima-dev-kek"
echo "Set KMS_KEY_ARN=arn:aws:kms:sa-east-1:000000000000:key/$KEY_ID in .env"
