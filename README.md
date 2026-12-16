# ReserveRecBackcountry

This project was generated with [Angular CLI](https://github.com/angular/angular-cli) version 18.0.3.

## Development server

Run `ng serve` for a dev server. Navigate to `http://localhost:4200/`. The application will automatically reload if you change any of the source files.

## Code scaffolding

Run `ng generate component component-name` to generate a new component. You can also use `ng generate directive|pipe|service|class|guard|interface|enum|module`.

## Build

Run `ng build` to build the project. The build artifacts will be stored in the `dist/` directory.

## Running unit tests

Run `ng test` to execute the unit tests via [Karma](https://karma-runner.github.io).

## Running end-to-end tests

Run `ng e2e` to execute the end-to-end tests via a platform of your choice. To use this command, you need to first add a package that implements end-to-end testing capabilities.

## Further help

To get more help on the Angular CLI use `ng help` or go check out the [Angular CLI Overview and Command Reference](https://angular.dev/tools/cli) page.

## 🧪 Sandbox Environments

Sandbox environments allow developers to deploy isolated personal environments for testing.

### Quick Start

```bash
# 1. Setup - copies config from dev
./scripts/sandbox-setup.sh <your-name>

# 2. Deploy the dist bucket, build and publish
./scripts/sandbox-publish.sh <your-name>

# 3. Teardown when done
./scripts/sandbox-teardown.sh <your-name>
```

### Full Stack Deployment

For a complete sandbox environment, you must also deploy `reserve-rec-api`, `reserve-rec-admin`, and a `reserve-rec-public` front door that mounts this sandbox's bucket at `/backcountry`. See the [reserve-rec-api README](https://github.com/bcgov/reserve-rec-api#-sandbox-environments) for full instructions.

### Available Scripts

| Script | Description |
|--------|-------------|
| `./scripts/sandbox-setup.sh <name> [base-env]` | Copy the distributionStack SSM config from the base environment |
| `./scripts/sandbox-publish.sh <name>` | Deploy the dist bucket, build, and publish to its `/backcountry` prefix |
| `./scripts/sandbox-teardown.sh <name>` | Destroy CDK stacks and delete the sandbox's SSM parameters |
