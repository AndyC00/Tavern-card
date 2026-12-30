# 星陨之后 · Tavern Helper development workspace

The editable card lives in [`src/星陨之后/`](src/星陨之后/README.md). From this repository root, use Node.js 26 and pnpm
10:

```sh
pnpm install --frozen-lockfile
pnpm check        # harness, card build, logic and PNG tests, QA self-tests, assets and diff
# To rebuild only the distributable later: pnpm build:card
```

Import `src/星陨之后/导出/星陨之后.png` into SillyTavern. The optional database template is written beside it in
`导出/插件/`. Edit the sources, not the exports; rebuild and re-import to try changes.

The card uses its original packer for the worldbook, inline scripts, HTML and plugin files. `pnpm sync` and the
template's webpack watcher do not rebuild this card. `pnpm build` runs the card packer and the template's production
webpack build. For new standalone webpack projects, create a sibling directory under `src/`.

## Development and acceptance

Start with [AGENTS.md](AGENTS.md). The [verification matrix](docs/harness.md) maps changes to extra tests.
For development checks and focused TauriTavern verification, use the [QA entry point](qa/星陨之后/README.md).
Sign-off requires observed results for the same PNG in a dedicated TauriTavern profile.

## Upstream template

The development environment is based on
[StageDog/tavern_helper_template](https://github.com/StageDog/tavern_helper_template/tree/c264c1a620cdf0169281cbcc1ead53e3dcc7f4dc),
under the [PolyForm Noncommercial License 1.0.0](LICENSE). See the
[upstream guide](https://github.com/StageDog/tavern_helper_template#使用方法) for the template's standalone script and
interface tooling. Tavern-card does not enable the template's automatic release, dependency-update or sync workflows.
