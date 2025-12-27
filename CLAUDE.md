# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Development Commands

### Core Development

- `pnpm dev` - Starts all development servers in parallel:
  - localhost:3002 (Next.js example)
  - localhost:5174 (Svelte example)
  - localhost:3001 (Keychain)
  - localhost:3003 (Profile)
- `pnpm build` - Builds all packages and dependencies
- `pnpm storybook` - Launches Storybook at localhost:6001

### Testing

- `pnpm test` - Runs keychain test suite (vitest)
- `pnpm test:ci` - Runs tests in CI mode
- `pnpm test:storybook` - Runs Storybook visual regression tests
- `pnpm test:storybook:update` - Updates Storybook snapshots
- `pnpm e2e` - Runs end-to-end tests with Playwright
- `pnpm e2e:ui` - Runs E2E tests with interactive UI

### Code Quality

- `pnpm lint` - Runs linting and format fixes
- `pnpm lint:check` - Checks linting and formatting without fixing
- `pnpm format` - Runs formatting and lint fixes

### Package-Specific Commands

- `pnpm keychain <cmd>` - Run command in @cartridge/keychain
- `pnpm controller <cmd>` - Run command in @cartridge/controller
- `pnpm connector <cmd>` - Run command in @cartridge/connector
- `pnpm --filter <package-name> <cmd>` - Run command in specific package

### GraphQL

- `pnpm graphql:gen` - Regenerate GraphQL types (run after modifying queries in `packages/keychain/src/utils/api/`)

## Architecture Overview

### Project Structure

This is a **monorepo** using **pnpm workspaces** and **Turbo** for build orchestration. The project implements a gaming-specific smart contract wallet ecosystem for StarkNet.

### Core Packages (`/packages/`)

- **`controller/`** - Main SDK (`@cartridge/controller`). Implements StarkNet account interfaces and communicates with the keychain iframe via penpal for secure operations. Exports both browser and Node.js builds.

- **`keychain/`** - Sandboxed React app (`@cartridge/keychain`) hosted at https://x.cartridge.gg/. Handles sensitive operations: transaction signing, user authentication (WebAuthn/Passkeys), key management. Also contains the Profile UI for displaying account state, balances, activities, and achievements.

- **`connector/`** - Lightweight connector (`@cartridge/connector`) for integration with `@starknet-react/core`. Wraps the controller SDK.

- **`eslint/`**, **`tsconfig/`** - Shared configurations

### Security Architecture: Controller ↔ Keychain Communication

The project uses an **iframe-based security model** with **penpal** for cross-origin communication:

1. **Controller SDK** (runs in game/app context) creates a sandboxed iframe pointing to keychain
2. **Keychain iframe** (runs at x.cartridge.gg) holds sensitive data and signing keys
3. Communication happens via `postMessage` with penpal's RPC abstraction
4. Key files:
   - `packages/controller/src/iframe/base.ts` - IFrame class with penpal connection
   - `packages/controller/src/controller.ts` - ControllerProvider orchestrates iframe communication
   - `packages/keychain/src/components/app.tsx` - Keychain app entry point

### Multi-Wallet Support (`/packages/controller/src/wallets/`)

Supports bridging from external wallets:
- `ethereum-base.ts` - Base class for EVM wallet bridging
- `metamask/`, `phantom/`, `phantom-evm/`, `rabby/`, `argent/`, `braavos/` - Wallet-specific implementations
- `bridge.ts` - Wallet bridging logic

### Session Management (`/packages/controller/src/session/`)

Gaming-optimized session tokens for reduced signing friction:
- `provider.ts` - Session-based provider implementation
- `account.ts` - Session account abstraction
- `backend.ts` - Backend session validation

### Integration Examples (`/examples/`)

- **`next/`** - Next.js integration with full transaction signing
- **`svelte/`** - Svelte integration
- **`node/`** - Node.js server-side usage

## Development Workflow

### Local Account Import

For local development, port your account from production:
1. Login at https://x.cartridge.gg/login
2. In console: `window.cartridge.exportAccount()` and copy result
3. Visit http://localhost:3001/
4. In console: `window.cartridge.importAccount("EXPORTED ACCOUNT")`

### Working with Components

Keychain UI components are in `packages/keychain/src/components/`. After modifying:
1. Run `pnpm storybook` to verify visually
2. Run `pnpm test:storybook` to check visual regression
3. Run `pnpm test:storybook:update` if intentional visual changes

### Build Dependencies

Turbo handles build ordering via `build:deps`. When adding new workspace dependencies, ensure `turbo.json` tasks have correct `dependsOn` configuration.

## Key Files Reference

- `packages/controller/src/index.ts` - Main SDK exports
- `packages/controller/src/controller.ts` - ControllerProvider class
- `packages/controller/src/types.ts` - Core type definitions
- `packages/keychain/src/components/` - UI components
- `packages/keychain/src/utils/api/` - GraphQL queries and API utilities
- `turbo.json` - Build task dependencies and caching
- `pnpm-workspace.yaml` - Workspace package definitions and dependency catalog
