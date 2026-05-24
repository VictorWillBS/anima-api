#!/bin/sh
# Creates the KMS key in LocalStack and prints the ARN.
# Output is visible in `docker compose logs localstack`.
set -e

KEY_ID=$(awslocal kms create-key \
  --region sa-east-1 \
  --description "anima-dev-kms-key" \
  --query "KeyMetadata.KeyId" \
  --output text)

ALIAS="alias/anima-dev"
awslocal kms create-alias \
  --region sa-east-1 \
  --alias-name "$ALIAS" \
  --target-key-id "$KEY_ID"

ARN="arn:aws:kms:sa-east-1:000000000000:key/$KEY_ID"
echo ""
echo "============================================================"
echo "LocalStack KMS key ready."
echo "Copy the line below into your .env as KMS_KEY_ARN:"
echo ""
echo "KMS_KEY_ARN=$ARN"
echo "============================================================"
