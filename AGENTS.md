# Repository Guidelines

## Project Structure & Module Organization

- `electron/` contains the main process, preload bridge, login window, NGA client, and local storage. Keep privileged operations here.
- `src/` contains the React renderer. Put screens in `views/`, reusable UI in `components/`, hooks in `hooks/`, CSS in `styles/`, and images in `assets/`.
- `shared/` holds TypeScript types and logic such as BBCode parsing and browsing history. Unit tests live in `tests/`.
- `scripts/` contains development and icon generation utilities. The app icon is `build/icon.png`. Avoid editing generated files in `dist/`, `dist-electron/`, or `release/`.

## Build, Test, and Development Commands

Use Node.js 20 or newer. Run commands from the repository root.

- `npm ci` installs locked dependencies as CI does.
- `npm run dev` starts Vite and launches Electron. Restart it after changing main or preload code so esbuild rebuilds the bundles.
- `npm run typecheck && npm test` runs strict TypeScript checks and the Vitest suite used by the release workflow.
- `npm run build` bundles Electron with esbuild and the renderer with Vite.
- `npm run dist:mac` packages Apple Silicon and Intel builds. `npm run dist:win` packages Windows x64.

## Coding Style & Naming Conventions

Use two-space indentation, single quotes, and semicolons. Match nearby formatting because the project has no dedicated lint or format script. Use PascalCase for components and types, camelCase for functions and variables, and a `use` prefix for hooks. Match filenames to exports, as in `ThreadView.tsx` and `useNavigation.ts`.

## Testing Guidelines

Vitest runs `tests/**/*.test.ts` in Node. Name files after the module under test and describe expected behavior in each `it` block. Run a focused suite with `npm test -- tests/bbcode.test.ts`. No coverage threshold is configured. Add regression tests for bug fixes and check UI changes in Electron.

## Commits & Pull Requests

This checkout lacks Git history, so the following conventions are recommendations.

Use short, imperative commit subjects such as `Preserve nested quotes in BBCode replies`. In pull requests, summarize the change, link related issues, and list checks run and platforms tested. Include screenshots for visible changes. Remove session cookies and account details from logs and screenshots.
