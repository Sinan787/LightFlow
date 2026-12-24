# Contributing to LightFlow

Use Node.js 24 or newer. Install with `npm ci`. Start the web interface with `npm run dev` or the standalone desktop app with `npm run desktop`.

Keep changes focused. Update interface strings in all five languages and keep English requirements and documentation in sync. Use synthetic data for screenshots, test boards and AI examples. Never include personal boards, chat transcripts, credentials or signing keys in a pull request.

## Checks

- Run `npm test` and `npm run build`.
- Install Chromium with `npx playwright install chromium` and run `npm run e2e`.
- Run `npm run test:desktop` in a graphical session. The smoke test uses a temporary profile. Set `LIGHTFLOW_TEST_MODEL=1` for the optional local Ollama connection check when running the desktop test.

## Maintainers

The Desktop workflow tests changes to main and pull requests. A manual run builds downloadable artifacts for each runner without publishing them. To prepare a release, update the version in package.json and package-lock.json and push a matching version tag such as `v0.1.0`. The workflow creates a draft GitHub Release after all three packages pass their build jobs. Check the installers, hashes, license notices and release notes before making the draft public.
