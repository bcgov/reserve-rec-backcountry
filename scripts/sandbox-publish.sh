#!/usr/bin/env bash
set -e

# sandbox-publish.sh for reserve-rec-backcountry
# Deploys the sandbox dist bucket, builds the SPA and publishes it to the bucket's /backcountry
# prefix. A reserve-rec-public sandbox front door serves it once it reads
# /reserveRecBackcountry/<sandbox>/distributionStack/distBucketName.
#
# Usage: SANDBOX_NAME=<name> ./scripts/sandbox-publish.sh
#    or: ./scripts/sandbox-publish.sh <sandbox-name>

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
PROJECT_DIR="$(dirname "$SCRIPT_DIR")"

SANDBOX_NAME="${1:-$SANDBOX_NAME}"
if [ -z "${SANDBOX_NAME}" ]; then
  echo "ERROR: SANDBOX_NAME is required"
  echo ""
  echo "Usage: SANDBOX_NAME=<name> ./scripts/sandbox-publish.sh"
  echo "   or: ./scripts/sandbox-publish.sh <sandbox-name>"
  exit 1
fi

REGION="${AWS_REGION:-ca-central-1}"

cd "$PROJECT_DIR"

echo "STEP 1/3: Deploying the dist bucket stack..."
AWS_REGION="${REGION}" npx cdk deploy -c @context=dev -c sandboxName="${SANDBOX_NAME}" ReserveRecBackcountry-"${SANDBOX_NAME^}"-DistributionStack --exclusively --require-approval never
echo ""

echo "STEP 2/3: Building Angular application..."
# configEndpoint = true makes the app fetch config from the API instead of hardcoded localhost values
GH_HASH="${GH_HASH:-sandbox-$(date +%Y%m%d%H%M%S)}"
sed 's@localConfigEndpoint@'true'@g' src/env.js.template | sed 's@localGHHash@'"$GH_HASH"'@g' > src/env.js
yarn build
echo ""

echo "STEP 3/3: Publishing to S3..."
BUCKET_NAME=$(aws ssm get-parameter \
  --region "${REGION}" \
  --name "/reserveRecBackcountry/${SANDBOX_NAME}/distributionStack/distBucketName" \
  --query 'Parameter.Value' --output text)
AWS_REGION="${REGION}" ./scripts/publish-backcountry.sh "${BUCKET_NAME}"

echo ""
echo "Published to s3://${BUCKET_NAME}/backcountry"
