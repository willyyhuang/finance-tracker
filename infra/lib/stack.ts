import * as path from 'path';
import { CfnOutput, Duration, RemovalPolicy, Stack, StackProps } from 'aws-cdk-lib';
import * as acm from 'aws-cdk-lib/aws-certificatemanager';
import { Construct } from 'constructs';
import * as budgets from 'aws-cdk-lib/aws-budgets';
import * as cloudfront from 'aws-cdk-lib/aws-cloudfront';
import * as origins from 'aws-cdk-lib/aws-cloudfront-origins';
import * as cognito from 'aws-cdk-lib/aws-cognito';
import * as dynamodb from 'aws-cdk-lib/aws-dynamodb';
import * as apigw from 'aws-cdk-lib/aws-apigatewayv2';
import { HttpUserPoolAuthorizer } from 'aws-cdk-lib/aws-apigatewayv2-authorizers';
import { HttpLambdaIntegration } from 'aws-cdk-lib/aws-apigatewayv2-integrations';
import { Runtime } from 'aws-cdk-lib/aws-lambda';
import { NodejsFunction } from 'aws-cdk-lib/aws-lambda-nodejs';
import * as logs from 'aws-cdk-lib/aws-logs';
import * as s3 from 'aws-cdk-lib/aws-s3';
import { BucketDeployment, Source } from 'aws-cdk-lib/aws-s3-deployment';
import { config } from '../config';

export class FinanceStack extends Stack {
  constructor(scope: Construct, id: string, props: StackProps) {
    super(scope, id, props);

    const table = new dynamodb.TableV2(this, 'Table', {
      partitionKey: { name: 'PK', type: dynamodb.AttributeType.STRING },
      sortKey: { name: 'SK', type: dynamodb.AttributeType.STRING },
      billing: dynamodb.Billing.onDemand(),
      pointInTimeRecoverySpecification: { pointInTimeRecoveryEnabled: true },
      deletionProtection: true,
      removalPolicy: RemovalPolicy.RETAIN,
    });

    const site = new s3.Bucket(this, 'Site', { blockPublicAccess: s3.BlockPublicAccess.BLOCK_ALL, enforceSSL: true });
    const headers = new cloudfront.ResponseHeadersPolicy(this, 'SecurityHeaders', {
      securityHeadersBehavior: {
        contentSecurityPolicy: {
          override: true,
          contentSecurityPolicy: [
            "default-src 'self'",
            "style-src 'self' 'unsafe-inline'",
            "img-src 'self' data:",
            `connect-src 'self' https://cognito-idp.${this.region}.amazonaws.com https://*.execute-api.${this.region}.amazonaws.com`,
            "object-src 'none'",
            "base-uri 'self'",
            "frame-ancestors 'none'",
          ].join('; '),
        },
        contentTypeOptions: { override: true },
        frameOptions: { frameOption: cloudfront.HeadersFrameOption.DENY, override: true },
        referrerPolicy: { referrerPolicy: cloudfront.HeadersReferrerPolicy.NO_REFERRER, override: true },
        strictTransportSecurity: { accessControlMaxAge: Duration.days(365), override: true },
      },
    });
    const cdn = new cloudfront.Distribution(this, 'Cdn', {
      defaultRootObject: 'index.html',
      ...(config.domain && {
        domainNames: [config.domain.name],
        certificate: acm.Certificate.fromCertificateArn(this, 'Cert', config.domain.certificateArn),
      }),
      defaultBehavior: {
        origin: origins.S3BucketOrigin.withOriginAccessControl(site),
        viewerProtocolPolicy: cloudfront.ViewerProtocolPolicy.REDIRECT_TO_HTTPS,
        responseHeadersPolicy: headers,
      },
    });
    const host = config.domain?.name ?? cdn.distributionDomainName;
    const url = `https://${host}`;

    const userPool = new cognito.UserPool(this, 'Users', {
      selfSignUpEnabled: false,
      signInAliases: { email: true },
      featurePlan: cognito.FeaturePlan.ESSENTIALS,
      mfa: cognito.Mfa.OFF,
      // Cognito requires password to stay enabled; the app sets it to a random value
      signInPolicy: { allowedFirstAuthFactors: { password: true, passkey: true } },
      passkeyRelyingPartyId: host,
      passkeyUserVerification: cognito.PasskeyUserVerification.REQUIRED,
      accountRecovery: cognito.AccountRecovery.NONE,
      deletionProtection: true,
      removalPolicy: RemovalPolicy.RETAIN,
    });
    const client = userPool.addClient('Web', { authFlows: { user: true, userSrp: true } });
    const admin = new cognito.CfnUserPoolUser(this, 'Admin', {
      userPoolId: userPool.userPoolId,
      username: config.adminEmail,
      userAttributes: [
        { name: 'email', value: config.adminEmail },
        { name: 'email_verified', value: 'true' },
      ],
    });

    const adminGroup = 'admins';
    const group = new cognito.CfnUserPoolGroup(this, 'Admins', { userPoolId: userPool.userPoolId, groupName: adminGroup });
    const membership = new cognito.CfnUserPoolUserToGroupAttachment(this, 'AdminMembership', {
      userPoolId: userPool.userPoolId, groupName: adminGroup, username: config.adminEmail,
    });
    membership.addDependency(group);
    membership.addDependency(admin);

    const fn = new NodejsFunction(this, 'ApiFn', {
      entry: path.join(__dirname, '../lambda/handler.ts'),
      runtime: Runtime.NODEJS_24_X,
      environment: { TABLE: table.tableName },
      timeout: Duration.seconds(29),
      memorySize: 512,
      logGroup: new logs.LogGroup(this, 'ApiLogs', { retention: logs.RetentionDays.ONE_MONTH }),
    });
    table.grantReadWriteData(fn);

    const api = new apigw.HttpApi(this, 'Api', {
      corsPreflight: {
        allowOrigins: [url, 'http://localhost:5173'],
        allowMethods: [apigw.CorsHttpMethod.ANY],
        allowHeaders: ['authorization', 'content-type'],
      },
    });
    const integration = new HttpLambdaIntegration('Int', fn);
    const authorizer = new HttpUserPoolAuthorizer('Auth', userPool, { userPoolClients: [client] });
    const { GET, POST, PUT, DELETE } = apigw.HttpMethod;
    api.addRoutes({ path: '/items', methods: [GET], integration, authorizer });
    api.addRoutes({ path: '/items/{kind}/{id}', methods: [PUT, DELETE], integration, authorizer });
    api.addRoutes({ path: '/import', methods: [POST], integration, authorizer });

    const adminFn = new NodejsFunction(this, 'AdminFn', {
      entry: path.join(__dirname, '../lambda/admin.ts'),
      runtime: Runtime.NODEJS_24_X,
      environment: { USER_POOL_ID: userPool.userPoolId, ADMIN_GROUP: adminGroup },
      timeout: Duration.seconds(15),
      logGroup: new logs.LogGroup(this, 'AdminLogs', { retention: logs.RetentionDays.ONE_MONTH }),
    });
    userPool.grant(adminFn, 'cognito-idp:ListUsers', 'cognito-idp:AdminCreateUser');
    api.addRoutes({
      path: '/admin/users', methods: [GET, POST], authorizer,
      integration: new HttpLambdaIntegration('AdminInt', adminFn),
    });
    const stage = api.defaultStage!.node.defaultChild as apigw.CfnStage;
    stage.defaultRouteSettings = { throttlingRateLimit: 20, throttlingBurstLimit: 60 };

    new BucketDeployment(this, 'Deploy', {
      destinationBucket: site,
      distribution: cdn,
      sources: [
        Source.asset(path.join(__dirname, '../../client/dist')),
        Source.jsonData('config.json', {
          userPoolId: userPool.userPoolId,
          userPoolClientId: client.userPoolClientId,
          apiUrl: api.apiEndpoint,
        }),
      ],
    });

    new budgets.CfnBudget(this, 'Budget', {
      budget: { budgetType: 'COST', timeUnit: 'MONTHLY', budgetLimit: { amount: config.monthlyBudgetUsd, unit: 'USD' } },
      notificationsWithSubscribers: [{
        notification: { notificationType: 'ACTUAL', comparisonOperator: 'GREATER_THAN', threshold: 80 },
        subscribers: [{ subscriptionType: 'EMAIL', address: config.adminEmail }],
      }],
    });

    new CfnOutput(this, 'AppUrl', { value: url });
    new CfnOutput(this, 'CloudFrontDomain', { value: cdn.distributionDomainName });
    new CfnOutput(this, 'UserPoolId', { value: userPool.userPoolId });
  }
}
