<p align="center">
	<img src="./website/public/logo-bw.png" width="300"> 
</p>

# Welcome to AWS DeepRacer Event Manager (DREM)

> [!WARNING]
> **DREM is deprecated.** v3.4.0 is the final release. It still deploys and this
> repository stays available for reference, but it only receives occasional security
> fixes until it is archived. New features and pull requests are no longer accepted.
>
> **Use [DeepRacer on AWS](https://docs.aws.amazon.com/solutions/deepracer-on-aws/)
> instead** ([source on GitHub](https://github.com/aws-solutions/deepracer-on-aws)).
> Since v1.3.0 it includes race management for in-person events: multiple tracks,
> timekeeping, combined leaderboards, fleet and car management, model upload to cars,
> a commentator view, a public leaderboard and a streaming overlay.
>
> If you run DREM today, see [Moving to DeepRacer on AWS](#moving-to-deepracer-on-aws).

## Moving to DeepRacer on AWS

1. **Export your data before you tear anything down.** `scripts/drem_export.py` writes
   your events, races, leaderboards, fleets, racer profiles and users to local JSON.
   See [scripts/README.md](./scripts/README.md). Models, car logs and videos are not
   included, so download any you want to keep from the S3 buckets.
2. **Deploy DRonAWS** by following its
   [deployment guide](https://docs.aws.amazon.com/solutions/latest/deepracer-on-aws/prerequisites.html).
3. **Keep your history.** There is no automated importer. Your export is the record of
   past events. [docs/migrating-to-dronaws.md](./docs/migrating-to-dronaws.md) describes
   how DREM data maps onto DRonAWS, if you want to recreate anything there.
4. **Re-register your cars and timers** with DRonAWS. Cars and timers are registered as
   SSM hybrid activations, so their registrations cannot be copied from DREM.
5. **Remove DREM** when you no longer need it. Follow the [Cleanup](#cleanup) steps,
   including the manual removal of retained S3 buckets and DynamoDB tables.

At the time of writing, some DREM features are not available in DRonAWS:

- Label printing for cars and racers (Brother QL)
- PDF race results, podium sheets and racer certificates
- Car log and video processing
- Per-event landing pages, and QR codes on the leaderboard
- Languages other than English (DREM ships de, en, es, fr, jp and se)

Check the [DRonAWS changelog](https://github.com/aws-solutions/deepracer-on-aws/blob/main/CHANGELOG.md)
for the current feature set. If you rely on one of these features, you can raise a
feature request with the DRonAWS project.

## Overview

The AWS DeepRacer Event Manager (DREM) is used to run and manage all aspects of in-person events for AWS DeepRacer, an autonomous 1/18th scale race car designed to test reinforcement learning (RL) models by racing on a physical track.

DREM offers event organizers tools for managing users, models, cars and fleets, events, as well as time recording and leaderboards. Race participants also use DREM to upload their RL models.

### Architectural overview

<p align="center">
	<img src="./docs/images/DREM-aws-reference-architecture-overview.png"> 
</p>

**Note:** DREM is designed for use with AWS DeepRacer cars running firmware version 20.04 and above. Earlier firmware versions are not supported. If you need to update your device, see [Update and restore your AWS DeepRacer device](https://docs.aws.amazon.com/deepracer/"latest/developerguide/deepracer-ubuntu-update.html) for information on how to do this.

## Automated timer

Instructions for the automated timer can be found [here](./leaderboard-timer/README.md)

## Testing

DREM uses a layered test pipeline covering CDK assertions, pre-deploy unit tests, and post-deploy live validation against the deployed stack. See the [testing strategy](./docs/testing-strategy.md) for full details.

Please note that the most recent release of Raspberry Pi OS "Bookworm" is currently not supported, please use "Bullseye" (Legacy) for the RPi operating system.

## Deployment

### Deployment prerequisites

The deployment requires the following tools:

- [Docker](https://www.docker.com/) with ARM build support
- [AWS CLI](https://aws.amazon.com/cli) <span style="color:orange">\*</span>
- [AWS CDK](https://aws.amazon.com/cdk/) with Typescript support (Tested with 2.6.0) <span style="color:orange">\*</span>
- [Node.js](https://nodejs.org) version 18.x <span style="color:orange">\*</span>
- (Optional) [Make](https://www.gnu.org/software/make/) buildtool. We provide a Makefile with all required targets for easy use. We recommend installing Make. Run `make help` to see grouped, colourised help for every target. <span style="color:orange">\*</span>

<span style="color:orange">\* Included if you use docker compose</span>

### Supported regions

The deployment is currently supported in theses regions:

    US East (N. Virginia)
    US East (Ohio)
    US West (Oregon)
    Europe (Frankfurt)
    Europe (Stockholm)
    Europe (Ireland)
    Europe (London)
    Asia Pacific (Tokyo)
    Asia Pacific (Singapore)
    Asia Pacific (Sydney)

### Deployment overview

Please note: It takes approximately an hour for all of the DREM resources to be deployed.

1. [Setup environment](#step-1-setup-environment)
2. [Create a GitHub personal access token](#step-2-create-a-github-personal-access-token)
3. [Store Token in Secrets Manager](#step-3-store-token-in-secrets-manager)
4. [Install build dependencies](#step-4-install-build-dependencies)
5. [Create required build.config (if using Make)](#step-5-create-the-build-config-for-make)
6. [Bootstrap AWS CDK](#step-6-bootstrap-aws-cdk)
7. [Install DREM](#step-7-install-drem)
8. [Accessing DREM](#step-8-accessing-drem)
9. [Setup Amazon Cognito to use Amazon SES for email sending (optional)](#step-9-setup-amazon-cognito-to-use-amazon-ses-for-email-sending-optional)

### Option 1. Deploy DREM for use at an event

If you are deploying DREM for use to support your AWS DeepRacer event(s)

#### Step 1: Setup environment

In your terminal of command line, enter the following commands:

```sh
# Region where you wish to deploy
export REGION=<your-region>
# Your e-mail
export EMAIL=<your-email>
# Version to deploy, release/stable is the default, but you can pin to a version e.g. release/2.6
# Release list is available https://github.com/aws-solutions-library-samples/guidance-for-aws-deepracer-event-management/releases
export SOURCE_BRANCH=release/stable
# If you are not using the default label 'main', change this to match your environment
export LABEL=main

# Setting variables we can do programmatically.
export ACCOUNT=$(aws sts get-caller-identity --query Account --output text)

# Optional (if you have AWS CLI configured with you credentials already)
export AWS_ACCESS_KEY_ID=<key>
export AWS_SECRET_ACCESS_KEY=<secret>
export AWS_SESSION_TOKEN=<token>
```

#### Step 2: Create a GitHub personal access token

Follow the instructions on [GitHub Docs](https://docs.github.com/en/authentication/keeping-your-account-and-data-secure/creating-a-personal-access-token#creating-a-personal-access-token-classic) to create a personal access token (Classic).

When creating the token select `public_repo` for the selected scope.

#### Step 3: Store Token in Secrets Manager

Store the personal access token in Secrets Manager.

1. In the AWS Management Console, navigate to Secrets Manager
2. Click Store a new secret
3. On the Choose secret type step select Other type of secret
4. Select the Plaintext tab
5. Completely remove the example text and paste your secret with no formatting no leading or trailing spaces
6. Select the aws/secretsmanager encryption key
7. Click Next
8. On the Configure secret step set the Secret name to `drem/github-token`
9. On the Configure rotation step click Next
10. On the Review step click Store

#### Step 4: Install build dependencies

```sh
npm install
```

#### Step 5: Create the build config for Make

Note. This step is only required if Make is used for the later steps.

Build your `build.config` file

```sh
echo "region=$REGION" >> build.config
echo "email=$EMAIL" >> build.config
echo "account_id=$ACCOUNT" >> build.config
echo "label=$LABEL" >> build.config
echo "source_branch=$SOURCE_BRANCH" >> build.config
```

#### Step 6: Bootstrap AWS CDK

In this step, you bootstrap the CDK. Two options are listed below.

##### Using make

```sh
make bootstrap
```

##### Manually

```sh
cdk bootstrap -c email=$EMAIL -c account=$ACCOUNT -c region=$REGION -c source_branch=$SOURCE_BRANCH -c label=$LABEL
```

#### Step 7: Install DREM

This command creates a CodePipeline pipeline, this pipeline coordinates the build and deployment of all required DREM services.

Note - when deploying DREM in an account for the first time it may fail when creating AWS CodeStar Notifications, as the service-linked role for AWS CodeStar Notifications might not yet exist. Wait a few minutes, and then try again.

```sh
make install
```

#### Step 8: Accessing DREM

The deployment of DREM through the pipeline will take approximately 1 hour. You can monitor the progress of the deployment by accessing the AWS Account you are deploying DREM into and going into AWS CodePipeline and reviewing the pipeline. As part of the deployment, the email address provided will become the admin user for DREM. An email with temporary credentials to access DREM as well as the a link will be sent to the email address provided. **Note:** The link won't work until the codepipeline has fully finished. When logging in for first time, the username is `admin` and the user will be prompted to change the temporary password.

#### Step 9: Setup Amazon Cognito to use Amazon SES for email sending (optional)

In the default configuration Amazon Cognito only supports 50 signups a day due to a hard limit on the number of signup emails it is allowed to send. To resolve this you must enable the [integration with Amazon SES](https://docs.aws.amazon.com/cognito/latest/developerguide/user-pool-email.html).

To manually enable this integration, you can follow these steps:

1. `Purchase/Register` your domain in `Route 53 `
   - you can use other DNS providers but those steps are not detailed here
2. `Add the domain` to the verified identities in `Amazon SES`
3. Take the SES account out of [sandbox mode](https://docs.aws.amazon.com/ses/latest/dg/request-production-access.html)
4. Navigate to your `Amazon Cognito User Pool`
5. Click `Edit` in `Messaging, Email`
6. Switch the configuration to `Send email with Amazon SES` and complete the rest of the email configuration appropriately
7. Click `Save changes`

#### Optional: Custom URL

To have a custom URL, rather than the default URL in `cloudfront.net`, add `domain_name` to `build.config`. Note; this domain name must be registered as a hosted zone in Route 53 in advance.

DREM will be available on `drem.your_domain`. It is possible to configure this retrospectively for already deployed DREM instances.

#### Optional: Disable the model optimizer

After a model passes the virus scan, DREM converts it to OpenVINO IR (`model.xml` / `model.bin`)
so stock cars can load it straight away, and marks it `OPTIMIZED`. This uses a Docker image built
on Ubuntu 20.04 with Intel's OpenVINO 2021 packages, which is rebuilt on every deploy.

To skip it, add this line to `build.config` and redeploy:

```sh
echo "model_optimizer=false" >> build.config
```

With the optimizer off, uploaded models stay `AVAILABLE` and cars convert `model.pb` themselves the
first time it is loaded, so that load is slower. Models that are already `OPTIMIZED` keep working.
The optimizer only holds stateless resources, so turning it off or back on loses no data, but
models uploaded while it was off are not optimized later.

### Option 2. Deploy DREM as a developer / contributor

#### Prerequisites

Complete all steps in [Option 1. Deploy DREM for use at an event](#option-1-deploy-drem-for-use-at-an-event)

#### Fork the DREM Repo

Make sure you have a GitHub account setup, then make a [fork](https://docs.github.com/en/pull-requests/collaborating-with-pull-requests/working-with-forks/fork-a-repo) of the [DREM repo](https://github.com/aws-solutions-library-samples/guidance-for-aws-deepracer-event-management). Forking can be done by logging into GitHub and then clicking "Fork" on the top right of the DREM repo home page.

Check the git URL for your local repo

```sh
git remote get-url origin
```

Switch the repo to your fork

```sh
git remote set-url origin <your-github-username>/guidance-for-aws-deepracer-event-management
```

#### Update build.config

Edit the build.config you created earlier add the following line, substituting the name of your repo:

```sh
source_repo=<your-github-username>/guidance-for-aws-deepracer-event-management
```

and edit the source_branch to match a branch in your fork, probably `main` to start with

```sh
source_branch=main
```

#### Deploy the updated pipeline

This command deploys the updated CodePipeline pipeline, pointing at your new fork and branch.

```sh
make install
```

#### Development prerequisites

As per the deployment prerequisites with the following additional tools

- [GIT](https://git-scm.com/)
- [Visual Studio Code](https://code.visualstudio.com/)
- Python3

A number of plugins are recommended when contributing code to DREM. VSCode will prompt you to install these plugins when you open the source code for the first time.

We recommend that you use the Makefile based commands to simplify the steps required when developing code for DREM. The Makefile groups its targets into sections — run `make help` at any time to see what's available.

If you plan to help develop DREM and contribute code, the initial deployment of DREM is the same as above. Once DREM has deployed, to make the deployed DREM stack available for local development, run the following commands, alternatively the stack can be run using docker compose:

In Visual Studio Code add the following extensions for the best experience:

- Prettier - `esbenp.prettier-vscode`
- Black Formatter - `ms-python.black-formatter`

### Local frontend development

Running all resources and installing all dependencies on the local machine

#### Install local dependencies

```sh
make local.install
```

#### Configure the local development environment

**Note:** You will need to have your local development environment setup/authenticated with AWS

```sh
make local.config
```

#### Run the frontend locally

Build the leaderboard and overlays sub-apps first, then start the dev server:

```sh
make local.build
make local.run
```

All three apps are then accessible from a single server at `localhost:3000`:

- `localhost:3000/` — authenticated portal
- `localhost:3000/leaderboard/` — public leaderboard
- `localhost:3000/overlays/<eventId>` — public stream overlays

### Docker compose based local development

Using docker compose to build and run the DREM website container. The leaderboard and overlays sub-apps are pre-built locally and served by the single website container.

#### Configure the local development environment

**Note:** You will need to have your local development environment setup/authenticated with AWS

```sh
make local.config
```

#### Start Docker

Build the leaderboard and overlays sub-apps, build the Docker image, and start the container:

```sh
make local.docker.build
docker compose up -d
```

All three apps are then accessible at `localhost:3000`:

- `localhost:3000/` — authenticated portal
- `localhost:3000/leaderboard/` — public leaderboard
- `localhost:3000/overlays/<eventId>` — public stream overlays

To access the logs as the containers are running

```sh
docker compose logs -f
```

To stop the containers

```sh
docker compose down
```

To rebuild a container

```sh
docker compose build --no-cache <container name>
```

To restart a container

```sh
docker compose restart <container name>
```

To run a command in a new container instance

```sh
docker compose run <container name> /bin/sh
```

To execute a command in a running container

```sh
docker compose run <container name> <command>
```

#### Backend deployment

To deploy changes to your backend (Cognito, Lambda, DynamoDB, etc.), make the updates to CDK and then commit the changes to your fork and branch that you have pointed the pipeline at and the pipeline will automatically detect and deploy the changes.

### Cleanup

When you have finished using DREM for your event, the application can be removed using either Makefile based commands or manually.

#### Step 1: Remove the pipeline

##### Using make

```sh
make clean
```

##### Manually

```sh
npx cdk destroy -c email=$EMAIL -c account=$ACCOUNT -c region=$REGION -c branch=$BRANCH
```

#### Step 2: Remove the infrastructure stack

##### Using make

```sh
make drem.clean-infrastructure
```

##### Manually

```sh
aws cloudformation delete-stack --stack-name drem-backend-$BRANCH-infrastructure --REGION $REGION
```

#### Manual clean up

Not all of the elements from the stack are able to be deleted in an automated manner and so once the initial attempt at deleting the stack has failed with `DELETE_FAILED` status you need to manually delete the stack using the console and retain the resources that can't be automatically delete. Once the stack has been deleted the retained resources can be manually deleted

`ModelsManagerClamScanVirusDefsBucketPolicy*`

(Known issue - we are looking to resolve this with an updated version of how we use ClamScanAV within DREM)

### Step 3: Remove the base stack

#### Using make

```sh
make drem.clean-base
```

#### Manually

```sh
aws cloudformation delete-stack --stack-name drem-backend-<branch-name>-base
```

#### Manual clean up

Not all of the elements from the stack are able to be deleted in an automated manner and so once the initial attempt at deleting the stack has failed with `DELETE_FAILED` status you need to manually delete the stack using the console and retain the resources that can't be automatically delete. Once the stack has been deleted the retained resources can be manually deleted

`logsBucket*`

### Step 4: Remove S3 deployment bucket

Using the console remove the S3 bucket created in step 1 of deploying DREM.

### Step 5: Remove SSM parameter

```sh
aws ssm delete-parameter --name /drem/S3RepoBucket --region $REGION
```

## Known issues

### Deploy fails building the ModelOptimizer image

If the pipeline's `Assets` stage, or `make manual.deploy`, fails building the `ModelsOptimizerFunction`
image (for example `apt-get` can't reach `apt.repos.intel.com/openvino/2021`, or the
`ubuntu:20.04` base image can't be pulled), the legacy OpenVINO 2021 packages it depends on are no
longer available. Set `model_optimizer=false` in `build.config` and redeploy. See
[Optional: Disable the model optimizer](#optional-disable-the-model-optimizer). If you use the
pipeline, run `make pipeline.deploy` once after changing `build.config` so the pipeline picks up
the setting.

### Upgrade to v3.4.0 through v3.3.1

v3.4.0 needs a newer CDK CLI than the one the v3.3.0 pipeline uses, and a pipeline can only update
its own CLI after a successful build. v3.3.1 changes nothing except that CLI version, so upgrade in
sequence: **v3.3.0 → v3.3.1 → v3.4.0**. Let the v3.3.1 pipeline run finish (it updates itself, then
redeploys) before you move to v3.4.0. If you follow `release/stable`, this happens automatically as
each release is published.

If you skipped v3.3.1, the first v3.4.0 pipeline run fails in the `Build` stage (`SynthAndDeployBackend`) with:

> `This CDK CLI is not compatible with the CDK library used by your application ... You need at least CLI version 2.1149.0 to read this manifest.`

**Fix:** update the pipeline once from your machine. This updates only the pipeline stack and starts a new
pipeline run, which then completes normally:

```sh
make pipeline.deploy
```

### `make install` fails with Lambda `MemorySize` constraint on fresh AWS accounts (rare)

If `make install` aborts in CloudFormation on `ModelOptimizerModelsOptimizerFunction` (or another Lambda function) with an error similar to:

> `Resource handler returned message: "'MemorySize' value failed to satisfy constraint: Member must have value less than or equal to 3008"`

your account is hitting AWS's [reduced initial Lambda limits](https://stackoverflow.com/questions/70943739/aws-lambda-memorysize-value-failed-to-satisfy-constraint) on new accounts. The Model Optimizer Lambda is provisioned above the new-account memory cap and the deploy aborts.

**Workaround:** launch a medium-sized EC2 instance in the target region, leave it running for a few minutes, then terminate it. The activity prompts AWS to lift the account's Lambda memory cap. Retry `make install` once that's done.

This is rare — typically only seen on freshly created AWS accounts that have had no significant prior workload in the target region. See [#71](https://github.com/aws-solutions-library-samples/guidance-for-aws-deepracer-event-management/issues/71).

## Sample models

DREM has sample models trained used the reward functions in the AWS DeepRacer console that are available to load on to cars at events.

- AtoZ Speedway clockwise
  - AtoZ-CW-Centerline-tracking.tar.gz
  - AtoZ-CW-Steering-penalty.tar.gz
  - AtoZ-CW-Throttle-penalty.tar.gz
- AtoZ Speedway counter clockwise
  - AtoZ-CCW-Centerline-tracking.tar.gz
  - AtoZ-CCW-Steering-penalty.tar.gz
  - AtoZ-CCW-Throttle-penalty.tar.gz

They were trained for 12 hours using the PPO training algorithm, default discrete action space and the Hyperparameters:

- Gradient descent batch size: 64
- Number of epochs: 10
- Learning rate: 0.0003
- Entropy: 0.01
- Discount factor: 0.95
- Loss type: Huber
- Number of experience episodes between each policy-updating iteration: 20

Additionally three calibration models are included:

- Calibrate-Center.tar.gz will go straight
- Calibrate-Left-100pct.tar.gz will turn 100% to the left
- Calibrate-Right-100pct.tar.gz will turn 100% to the right

These models can be found in `lib/default_models`. They are automatically deployed if you deploy using the pipeline approach. If you do a manual
deploy can choose to deploy the models using `make manual.deploy.model`.

## Leaderboard Switches

There are a few display options for the leaderboard URL as detailed below:

| Key    | Values                 | Default value | Notes                                                                             |
| ------ | ---------------------- | ------------- | --------------------------------------------------------------------------------- |
| lang   | de, en, es, fr, jp, se | en            | Translation files located in `website/leaderboard/public/locales/`                |
| qr     | header, footer         | off           | Show the QR code in the header or footer                                          |
| scroll | true, false            | true          | Automatically scrolls to the bottom of the leaderboard on a time interval         |
| track  | track id               | combined      | Used to show a specific event track or a combined leaderboard of all event tracks |
| format | fastest, average       | fastest       |
| flag   | true, false            | true          | Can be used to show the racers country flag                                       |

## Overlay Switches

There are a nunber of display options for the streaming overlay URL:

| Key             | Values           | Default value | Notes                                                                             |
| --------------- | ---------------- | ------------- | --------------------------------------------------------------------------------- |
| lang            | de, en, jp       | en            | Translation files located in `website/overlays/public/locales/`                   |
| track           | track id         | 1             | Used to show a specific event track or a combined leaderboard of all event tracks |
| showLeaderboard |                  | 1             | Show the top 4 leaderboard in between races                                       |
| format          | fastest, average | fastest       |
| chrome          | 1, 0             | 1             | Add a chroma colour to the overlay                                                |
| chromaColor     | hex value        | 00ff00        | Change the colour of the background chroma                                        |

## Security

See [CONTRIBUTING](CONTRIBUTING.md#security-issue-notifications) for more information.

## License

This library is licensed under the MIT-0 License. See the [LICENSE](LICENSE.md) file.

## Thank you

DREM grew from a tool for timing AWS DeepRacer races into the platform behind in-person
events around the world, from AWS Summits and re:Invent to community meetups,
universities and corporate leagues. That happened because of the people who built it,
tested it at trackside, filed issues, translated it and kept it running.

Thank you to everyone who contributed code:
[@StevenAskwith](https://github.com/StevenAskwith),
[@davidfsmith](https://github.com/davidfsmith),
[@esbjj](https://github.com/esbjj),
[@larsll](https://github.com/larsll),
[@daniellindner](https://github.com/daniellindner),
[@marcobuss](https://github.com/marcobuss),
[@chrisscudder](https://github.com/chrisscudder),
[@franky920920](https://github.com/franky920920),
[@yasaws](https://github.com/yasaws),
[@anindith123](https://github.com/anindith123),
[@MarkitectRoss](https://github.com/MarkitectRoss),
[@mattcamp](https://github.com/mattcamp),
Mike Glover, David Hache and Askar Serikov.

And thank you to everyone else who has contributed to DREM over the years: the event
organisers, pit crews, timekeepers, commentators, translators, testers and supporters
who helped make it happen, and every racer who lined up on the grid. Much of what you
asked for lives on in DeepRacer on AWS.
