#!/bin/bash
set -e

# Sandbox Setup Script for reserve-rec-backcountry

SANDBOX_NAME="${1:?Usage: ./sandbox-setup.sh <sandbox-name> [base-env]}"
BASE_ENV="${2:-dev}"
DEPLOYMENT_NAME="${SANDBOX_NAME}"
APP_NAME="reserveRecBackcountry"
REGION="ca-central-1"

echo "========================================="
echo "Setting up sandbox: ${DEPLOYMENT_NAME}"
echo "Base environment: ${BASE_ENV}"
echo "========================================="
echo ""

SOURCE_PATH="/${APP_NAME}/${BASE_ENV}/distributionStack/config"
TARGET_PATH="/${APP_NAME}/${DEPLOYMENT_NAME}/distributionStack/config"

echo "Copying SSM config: ${SOURCE_PATH} -> ${TARGET_PATH}"

CONFIG=$(aws ssm get-parameter --region ${REGION} --name "${SOURCE_PATH}" --query 'Parameter.Value' --output text 2>/dev/null || echo "")

if [ -z "${CONFIG}" ]; then
  echo "ERROR: Source config not found at ${SOURCE_PATH}"
  exit 1
fi

aws ssm put-parameter --region ${REGION} \
  --name "${TARGET_PATH}" \
  --type String \
  --value "${CONFIG}" \
  --overwrite \
  --description "Sandbox config for ${SANDBOX_NAME}" >/dev/null
echo "  ✓ Copied"

echo ""
echo "========================================="
echo "Sandbox setup complete: ${DEPLOYMENT_NAME}"
echo "========================================="
echo ""
echo "Next steps:"
echo "  1. Deploy and publish the sandbox:"
echo "     ./scripts/sandbox-publish.sh ${SANDBOX_NAME}"
echo ""
echo "  2. When done, tear down:"
echo "     ./scripts/sandbox-teardown.sh ${SANDBOX_NAME}"
echo ""
