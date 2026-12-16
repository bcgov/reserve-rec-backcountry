const { logger, StackPrimer } = require("../helpers/utils");
const { BaseStack } = require('../helpers/base-stack');
const { RemovalPolicy } = require('aws-cdk-lib');
const s3 = require('aws-cdk-lib/aws-s3');
const { Key } = require('aws-cdk-lib/aws-kms');
const iam = require('aws-cdk-lib/aws-iam');

// Bucket only: reserve-rec-public's front door serves it at /backcountry.
const defaults = {
  config: {
    logLevel: process.env.LOG_LEVEL || 'info',
    distBucketRemovalPolicyDestroy: true,
    kmsKeyAlias: null,
    kmsKeyRemovalPolicyDestroy: true,
  },
  constructs: {
    distBucket: {
      name: 'DistBucket',
    },
    kmsKey: {
      name: 'KmsKey',
    },
  },
};

async function createDistributionStack(scope, stackKey) {
  try {
    const primer = new StackPrimer(scope, stackKey, defaults);
    await primer.prime();
    return new DistributionStack(scope, primer);
  } catch (error) {
    throw new Error(`Error creating Distribution Stack: ${error}`);
  }
}

class DistributionStack extends BaseStack {
  constructor(scope, primer) {
    super(scope, primer, defaults);

    logger.info(`Creating Distribution Stack: ${this.stackId}`);

    // Create KMS Key
    if (this.getConfigValue('kmsKeyAlias')) {
      // A key already exists and we are just importing it.
      this.kmsKey = Key.fromLookup(this, this.getConstructId('kmsKey'), {
        aliasName: this.getConfigValue('kmsKeyAlias')  // Should be like 'alias/my-key'
      });
    } else {
      // Create a new key
      this.kmsKey = new Key(this, this.getConstructId('kmsKey'), {
        enableKeyRotation: true,
        alias: this.getConstructId('kmsKey'),
        description: `KMS Key for ${this.stackId}`,
        removalPolicy: this.getConfigValue('kmsKeyRemovalPolicyDestroy') === 'true' ? RemovalPolicy.DESTROY : RemovalPolicy.RETAIN,
      });
      // OAC reads of SSE-KMS objects need CloudFront in the key policy, not just the bucket policy.
      this.kmsKey.addToResourcePolicy(new iam.PolicyStatement({
        sid: 'AllowCloudFrontOACDecrypt',
        effect: iam.Effect.ALLOW,
        principals: [new iam.ServicePrincipal('cloudfront.amazonaws.com')],
        actions: ['kms:Decrypt'],
        resources: ['*'],
        conditions: {
          StringLike: {
            'AWS:SourceArn': `arn:aws:cloudfront::${this.account}:distribution/*`,
          },
        },
      }));
    }

    // Define S3 Distribution Bucket
    this.distBucket = new s3.Bucket(this, this.getConstructId('distBucket'), {
      bucketName: this.getConstructId('distBucket').toLowerCase(),
      accessControl: s3.BucketAccessControl.BUCKET_OWNER_PREFERRED,
      blockPublicAccess: s3.BlockPublicAccess.BLOCK_ACLS,
      encryptionKey: this.kmsKey,
      removalPolicy: this.getConfigValue('distBucketRemovalPolicyDestroy') === 'true' ? RemovalPolicy.DESTROY : RemovalPolicy.RETAIN,
      autoDeleteObjects: true,
      cors: [
        {
          allowedOrigins: ['*'],
          allowedMethods: [
            s3.HttpMethods.GET,
            s3.HttpMethods.PUT,
            s3.HttpMethods.POST,
            s3.HttpMethods.DELETE
          ],
          allowedHeaders: ['*'],
          maxAge: 3000,
        }
      ]
    });

    // Any distribution in the account (the front door is in another repo). Depending only on the
    // account id creates this with the bucket, before LZA adds its own policy and CloudFormation fails.
    this.distBucket.addToResourcePolicy(new iam.PolicyStatement({
      sid: 'AllowCloudFrontOACRead',
      effect: iam.Effect.ALLOW,
      principals: [new iam.ServicePrincipal('cloudfront.amazonaws.com')],
      actions: ['s3:GetObject'],
      resources: [this.distBucket.arnForObjects('*')],
      conditions: {
        StringLike: {
          'AWS:SourceArn': `arn:aws:cloudfront::${this.account}:distribution/*`,
        },
      },
    }));

    // Consumed by reserve-rec-public's frontDoorStack, which mounts this bucket as the /backcountry tenant origin.
    this.exportReference(this, 'distBucketName', this.distBucket.bucketName, `Name of the SPA dist bucket in ${this.stackId}`);
  }
}

module.exports = {
  createDistributionStack
};