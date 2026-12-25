# Contributing to Filename Sanitizer

Thanks for your interest in improving **Filename Sanitizer**, an Obsidian plugin that repairs file names that sync or links may reject, logs its changes and offers writing plugins a name API.

Contributions of all sizes are welcome: bug reports, fixes, docs and features. Before you start, please skim [`AGENTS.md`](AGENTS.md) in the repo root; it holds the architecture, module layout and the engineering conventions. This document is the contributor-facing summary. The conventions follow the workspace's **comply-or-explain** rule: deviate when you have a good reason, and say why in the PR.

## Branch model

- `main` is always green: it must build, pass tests and typecheck at every commit.
- Do feature work on a `feat/<name>` branch and merge into `main` with `--no-ff`.

## Commits

- Follow [Conventional Commits](https://www.conventionalcommits.org/): `feat|fix|docs|chore|refactor|test(scope): …`. The description may be written in German.
- Stage **only the files you touched**. Never use `git add -A`.
- When an AI tool made a substantial contribution, add a `Co-Authored-By:` trailer naming it.

## Tags and remotes

- Releases are tagged with [SemVer](https://semver.org/) **without** a `v` prefix, for example `0.1.0`.
- [Forgejo](https://git.jkaindl.de/jkaindl/filename-sanitizer) is the canonical remote (`origin`); GitHub is the mirror that carries the releases the community store reads. Open issues and pull requests on GitHub.

## Quality gate

Run `npm run gate` before you commit. It runs lint (the same ESLint rules as the Obsidian community review, zero warnings), typecheck for source, tests and scripts, the Vitest suite and the build. New behaviour arrives with tests; the project is test-driven.

For changes that touch the file explorer, run the GUI smoke as well (`docs/SMOKE.md`).

## Architecture constraint

The code of this plugin lives in [obsidian-kit](https://git.jkaindl.de/jkaindl/obsidian-kit) as the app `src/apps/filename-sanitizer/` (logic, settings tab, view, strings, styles and their tests) and is vendored into `src/vendor/kit-app/filename-sanitizer/`. Change behaviour there, never in the vendored copy; this repository keeps the manifest, `src/main.ts`, `styles.css`, docs, the GUI smoke and the release setup.

## License of contributions

- **Code** is licensed under **AGPL-3.0-or-later** ([`LICENSE`](LICENSE)). By contributing code you agree that your contribution is licensed the same way.
- **Documentation and other text** is licensed under **CC BY-SA 4.0** ([`LICENSE-DOCS`](LICENSE-DOCS)).

A commercial dual license is available on request; see [`LICENSING.md`](LICENSING.md).
