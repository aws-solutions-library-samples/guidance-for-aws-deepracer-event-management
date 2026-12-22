import * as cdk from 'aws-cdk-lib';
import { Match, Template } from 'aws-cdk-lib/assertions';
import { CdkPipelineStack } from '../lib/cdk-pipeline-stack';
import { BaseStack } from '../lib/base-stack';
import { DeepracerEventManagerStack } from '../lib/drem-app-stack';

// Setting 'aws:cdk:bundling-stacks' to [] tells CDK not to invoke Docker for
// asset bundling. Lambda code assets get placeholder hashes instead of real
// bundles, but the CloudFormation template structure (resources, properties,
// cross-stack references) is identical to a real synth.
const makeApp = () =>
  new cdk.App({
    context: {
      'aws:cdk:bundling-stacks': [],
      // Match the cdk.json setting — CloudFormation's modern quota is 1000.
      // Without this the test uses CDK's hard-coded default of 500 even
      // though real synths (which load cdk.json) allow up to 1000.
      '@aws-cdk/core:stackResourceLimit': 1000,
    },
  });

const ENV = { account: '123456789012', region: 'eu-west-1' };

test('Pipeline stack synthesizes with a CodePipeline resource', () => {
  const app = makeApp();
  const stack = new CdkPipelineStack(app, 'TestPipelineStack', {
    labelName: 'test',
    sourceRepo: 'aws-solutions-library-samples/guidance-for-aws-deepracer-event-management',
    sourceBranchName: 'main',
    email: 'test@example.com',
    env: { account: '123456789012', region: 'eu-west-2' },
  });

  const template = Template.fromStack(stack);
  template.resourceCountIs('AWS::CodePipeline::Pipeline', 1);
});

// ---------------------------------------------------------------------------
// BaseStack
// ---------------------------------------------------------------------------

describe('BaseStack', () => {
  let template: Template;

  beforeAll(() => {
    const app = makeApp();
    const stack = new BaseStack(app, 'TestBase', {
      email: 'test@example.com',
      labelName: 'test',
      env: ENV,
    });
    template = Template.fromStack(stack);
  });

  test('creates all required SSM parameters for cross-stack sharing', () => {
    // These are the keys consumed by DeepracerEventManagerStack via
    // ssm.StringParameter.valueForStringParameter(). If any are missing or
    // renamed here they must also be updated in drem-app-stack.ts.
    const expectedKeys = [
      'cloudfrontDistributionId',
      'cloudfrontDistributionDomainName',
      'cloudfrontDomainName',
      'logsBucketName',
      'websiteBucketName',
      'eventBusArn',
      'userPoolId',
      'identityPoolId',
      'userPoolClientWebId',
      'adminGroupRoleArn',
      'operatorGroupRoleArn',
      'commentatorGroupRoleArn',
      'registrationGroupRoleArn',
      'authenticatedUserRoleArn',
    ];

    for (const key of expectedKeys) {
      template.hasResourceProperties('AWS::SSM::Parameter', {
        Name: Match.stringLikeRegexp(`/TestBase/${key}$`),
      });
    }
  });

  test('does not export any CloudFormation outputs for cross-stack consumption', () => {
    // All cross-stack sharing is via SSM, not CfnOutput/Fn::ImportValue.
    // If Outputs exist they should only be informational (e.g. printed by CDK)
    // and not consumed by DeepracerEventManagerStack via Fn::ImportValue.
    const templateJson = JSON.stringify(template.toJSON());
    expect(templateJson).not.toContain('Fn::ImportValue');
  });
});

// ---------------------------------------------------------------------------
// DeepracerEventManagerStack
// ---------------------------------------------------------------------------

describe('DeepracerEventManagerStack', () => {
  let templateJson: string;
  let template: Template;

  beforeAll(() => {
    const app = makeApp();
    const base = new BaseStack(app, 'TestBase', {
      email: 'test@example.com',
      labelName: 'test',
      env: ENV,
    });
    const infra = new DeepracerEventManagerStack(app, 'TestInfra', {
      baseStackName: base.stackName,
      env: ENV,
    });
    template = Template.fromStack(infra);
    templateJson = JSON.stringify(template.toJSON());
  });

  test('has no Fn::ImportValue references to the base stack', () => {
    // This is the critical regression test for the SSM cross-stack refactor.
    // Fn::ImportValue creates a hard CloudFormation dependency between stacks
    // that prevents either stack from being updated independently (you get
    // "cannot delete export ... as it is in use" errors).
    expect(templateJson).not.toContain('Fn::ImportValue');
  });

  test('resolves base stack values via CloudFormation SSM parameter types', () => {
    // ssm.StringParameter.valueForStringParameter() emits CloudFormation
    // Parameters of type AWS::SSM::Parameter::Value<String> (resolved by
    // CloudFormation at deploy time, not at synth time). This confirms the
    // infra stack is reading from SSM rather than via Fn::ImportValue.
    expect(templateJson).toContain('AWS::SSM::Parameter::Value<String>');
  });

  test('infrastructure stack stays clear of the 500-resource CloudFormation cap', () => {
    // CloudFormation hard-limits a stack to 500 resources. This is the LOCAL
    // aws-cdk-lib synth count; the pipeline synthesizes with a pinned CDK that
    // has emitted ~11 MORE resources (local 493 vs CloudFormation 504 seen in
    // May 2026 — see backlog #53/#70). So we assert a MARGIN below 500 and keep
    // the real (pipeline) number safely under the hard cap. The fix when this
    // trips is a NestedStack (see CLAUDE.md + backlog #70), not raising the number.
    const count = Object.keys(template.toJSON().Resources).length;
    // eslint-disable-next-line no-console
    console.log(`[cfn-cap] infrastructure parent stack: ${count} resources (local synth)`);
    if (count > 475) {
      // eslint-disable-next-line no-console
      console.warn(
        `[cfn-cap] WARNING: infrastructure stack at ${count} resources (local) — approaching the 500 cap; plan a NestedStack split (backlog #70).`
      );
    }
    expect(count).toBeLessThan(485);
  });

  // ---------------------------------------------------------------------------
  // Chassis-serial capture wiring
  //
  // These three assertions guard the end-to-end wiring for chassis-serial
  // capture introduced in feat/car-chassis-serial. A drift in any of the three
  // points silently disables serial capture in production — no runtime error,
  // the car status poller just stops recording chassis serials. Keep them
  // together so a future refactor (rename env var, tighten IAM, rename the
  // GraphQL field) breaks a test rather than a silent prod regression.
  // ---------------------------------------------------------------------------
  test('wires the chassis-serial capture: poller env + SSM perms + status field', () => {
    // 1. The status poller Lambda must carry both env vars that activate serial
    //    capture. If either is missing the poller silently skips serial
    //    recording without logging an error.
    template.hasResourceProperties('AWS::Lambda::Function', {
      Environment: {
        Variables: Match.objectLike({
          REGISTER_CAR_SERIAL_FUNCTION: Match.anyValue(),
          CARS_HISTORY_TABLE: Match.anyValue(),
        }),
      },
    });

    // 2. The register_car_serial Lambda's role must grant ssm:SendCommand and
    //    ssm:GetCommandInvocation. Without these the Lambda cannot run the
    //    on-car script that reads the chassis serial from the hardware.
    template.hasResourceProperties('AWS::IAM::Policy', {
      PolicyDocument: {
        Statement: Match.arrayWith([
          Match.objectLike({
            Action: Match.arrayWith(['ssm:SendCommand', 'ssm:GetCommandInvocation']),
          }),
        ]),
      },
    });

    // 3. The ChassisSerialStatus field must be present in the synthesised
    //    AppSync schema so the captured status flows through to the UI.
    //    If this field is removed from the ObjectType definition the cars
    //    list page loses the serial-capture status column with no other signal.
    expect(templateJson).toContain('ChassisSerialStatus');
  });

  test('deploys the ModelOptimizer nested stack by default', () => {
    expect(templateJson).toContain('ModelOptimizerNestedStack');
  });

  test('wires the cross-hostname race history: resolver + schema types (#66)', () => {
    // #66 — the cross-hostname race-history query + types must synthesise.
    template.hasResourceProperties('AWS::AppSync::Resolver', {
      FieldName: 'getCarRaceHistory',
      TypeName: 'Query',
    });
    expect(templateJson).toContain('CarRaceHistoryActivation');
    expect(templateJson).toContain('CarRaceHistorySummary');
  });
});

describe('DeepracerEventManagerStack with model_optimizer=false', () => {
  test('omits the ModelOptimizer nested stack and its image, but keeps the rest of the model pipeline', () => {
    const app = makeApp();
    const base = new BaseStack(app, 'TestBaseNoOpt', { email: 'test@example.com', labelName: 'test', env: ENV });
    const infra = new DeepracerEventManagerStack(app, 'TestInfraNoOpt', {
      baseStackName: base.stackName,
      enableModelOptimizer: false,
      env: ENV,
    });
    const json = JSON.stringify(Template.fromStack(infra).toJSON());
    expect(json).not.toContain('ModelOptimizerNestedStack');
    // The scan step that hands models to the optimizer still exists.
    expect(json).toContain('ClamscanServerless');
    // The optimizer's Docker image asset (lib/lambdas/models_optimize) is not referenced at all.
    const assembly = app.synth();
    const assets = JSON.stringify(assembly.getStackArtifact(infra.artifactId).assets);
    const nested = assembly.stacks.map((s) => s.stackName).join(',');
    expect(nested).not.toContain('ModelOptimizer');
    expect(assets).not.toContain('models_optimize');
  });
});

describe('CdkPipelineStack with model_optimizer=false', () => {
  test('carries the flag into the self-mutating synth command', () => {
    const app = makeApp();
    const stack = new CdkPipelineStack(app, 'TestPipelineNoOpt', {
      labelName: 'test',
      sourceRepo: 'aws-solutions-library-samples/guidance-for-aws-deepracer-event-management',
      sourceBranchName: 'main',
      email: 'test@example.com',
      enableModelOptimizer: false,
      env: { account: '123456789012', region: 'eu-west-2' },
    });
    expect(JSON.stringify(Template.fromStack(stack).toJSON())).toContain('-c model_optimizer=false');
  });

  test('does not add the flag by default', () => {
    const app = makeApp();
    const stack = new CdkPipelineStack(app, 'TestPipelineDefault', {
      labelName: 'test',
      sourceRepo: 'aws-solutions-library-samples/guidance-for-aws-deepracer-event-management',
      sourceBranchName: 'main',
      email: 'test@example.com',
      env: { account: '123456789012', region: 'eu-west-2' },
    });
    expect(JSON.stringify(Template.fromStack(stack).toJSON())).not.toContain('model_optimizer');
  });
});
