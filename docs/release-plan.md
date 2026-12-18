# Release Plan

This repository has two delivery channels that should remain separate:

1. npm packages for reusable library surfaces
2. A Firebase Hosting deploy for the documentation site

The editor application is **not** a delivery channel of this repository any more — it lives in its
own repository (`qti-editor-full-assessment`), consumes the npm packages, and deploys itself. The
shadcn-style component registry that used to be a third channel has been retired outright.

## npm Release Surface

The publishable packages are:

- `@citolab/prose-qti` — QTI core, interactions, integration surfaces
- `@citolab/prose-qti-node` — the same conversion API, re-bundled for plain Node with no browser or `@qti-components/*` dependencies
- `@citolab/prose-extensions` — generic ProseMirror/ProseKit extensions

Keep private:

- `apps/*` — not published

## Rationale

- `@citolab/prose-qti` is the main reusable authoring API: interaction descriptors, QTI composition, XML serialization, ProseKit integration.
- `@citolab/prose-qti-node` exists because installing `@citolab/prose-qti` for its Node-only conversion functions pulled in all 13 `@qti-components/*` browser packages and `lit` peer warnings a script never touches — the conversion code was fine, the manifest wasn't. See [node-api.md](node-api.md).
- `@citolab/prose-extensions` is the stable generic editor extension surface: attributes engine, block select, node-attrs sync, semantic paste.

## Workflow Split

### Packages

- Versioning is **Changesets**-driven, matching `qti-components`. A PR that changes published
  behaviour carries a changeset (`pnpm run changeset`) declaring the affected packages and bump
  level; those markdown files accumulate under `.changeset/` on its lane (`main` or `next`, see
  AGENTS.md → Lanes).
- **`next` publishes by itself.** It is in changesets pre mode (`.changeset/pre.json`, tag `next`):
  after every push to `next` whose CI passed, `release.yml` versions the pending changesets as
  prereleases (`2.0.0-next.N`), publishes them under the npm `next` dist-tag, and moves the consumed
  changesets into `.changeset/pre/`. `tools/changesets/check-release-lane.mjs` refuses a stable
  release from any branch but `main` and a prerelease from `main`; `tools/publish-if-needed.mjs`
  reads the tag from `pre.json` and refuses a prerelease version outside pre mode.
- **On `main`, nothing publishes on merge.** Releasing is a deliberate act: run the
  `Manual: release and publish packages (changesets)` workflow
  (`.github/workflows/release.yml`) from the Actions tab when the accumulated set is worth a
  release. It takes a `branch` (default `main`) and a `dry_run` flag; a dry run prints
  `changeset status` and a snapshot version preview, then reverts, without committing, tagging or
  publishing anything.
- The filename `release.yml` is load-bearing: npm trusted publishing binds each package to a
  repository plus a workflow filename, so renaming the file breaks publishing. The workflow's
  `name:` is cosmetic and matches `qti-components`.
- A real run applies `changeset version`, regenerates `custom-elements.json`, commits
  `chore(release): changesets version [skip ci]`, builds via `pnpm build:packages` (dependency
  order matters — prose-qti resolves prose-extensions through a project reference), publishes, tags
  each package as `<name>@<version>`, pushes commit and tags, and opens a GitHub release for
  `@citolab/prose-qti`.
- Publishing goes through `tools/publish-if-needed.mjs`, which is idempotent: it asks npm whether
  `<name>@<version>` exists and skips it if so. `changeset publish` is deliberately not used — see
  the comment in the workflow.
- No `NPM_TOKEN` is required: npm trusted publishing (OIDC) is configured, and
  `--provenance` uses the GitHub Actions OIDC token.
- Unlike the previous `multi-semantic-release` setup, the committed `package.json` `version` field
  **is** the source of truth and is committed back. Under semantic-release it deliberately was not,
  so the manifests drifted behind npm (prose-qti sat at 1.14.0 while npm had 1.21.0). The migration
  resynced all three to their published versions; keeping them accurate now matters, because
  Changesets computes the next version from the manifest and an already-published result is
  silently skipped rather than failing.
- CI fails a pull request that adds a file under `.changeset/pre/` that the release bot did not put
  there (`tools/changesets/check-changeset-pre-dir.mjs`): a changeset placed there counts as already
  released and never bumps a version.
- CI runs an **advisory** `changeset-check` job on pull requests. It reports whether a changeset is
  present but never fails: a PR touching no published behaviour legitimately has none, and blocking
  would only train people to add empty ones.

### Internal Package Dependencies

- Packages that depend on another publishable package in this repo (e.g. `@citolab/prose-qti` depends on `@citolab/prose-extensions`) declare that dependency with the pnpm `workspace:*` protocol, never a pinned version. Pinning it manually goes stale the moment the depended-on package's version bumps and breaks local installs/CI (see the `fix: workspace resolution` and `fix: try pinning pkg versions due to ci breakage` commits).
- `workspace:*` is only valid for local development; `pnpm publish` rewrites it to a real version range automatically at publish time, so consumers installing from npm never see the `workspace:*` specifier.

### One version for all three (from 2.0)

- From 2.0, `@citolab/prose-qti`, `@citolab/prose-extensions` and `@citolab/prose-qti-node` share one
  version: they are a Changesets `fixed` group (`.changeset/config.json`). Every release bumps all
  three to the same version, also a package without a changeset of its own, so a host installs
  "2.x.y of everything" and never has to work out which combination fits.
- Why: the three are one product in three pieces. `prose-qti` depends on `prose-extensions`, and
  `prose-qti-node` is a bundle of `prose-qti` that only lists it as a devDependency, which Changesets
  does not follow: without the group, a `prose-qti` change could ship without a matching
  `prose-qti-node`. Up to 1.x their numbers drifted (prose-qti 1.24.1, prose-extensions 1.8.1,
  prose-qti-node 1.1.13).
- Packages stay separate; only the numbers move together. 1.x on `main` keeps separate versions.

### Site Hosting

- Deploy Firebase target `hosting:site` on changes to `apps/site` and shared package/config paths.
- Site deploy includes:
  - Astro site
  - Storybook

## Operational Notes

- `apps/qti-example-editor` is a reference example and is not deployed to Firebase.
- There is only one hosting target left here (`hosting:site`). The `hosting:editor` target moved to
  the editor's own repository, which deploys to the same Firebase project and site
  (`qti-editor-playground`) so its URL did not change.

## Required Secrets

- `FIREBASE_TOKEN` for Firebase Hosting deploys
- `RELEASE_BOT_TOKEN` is optional; `GITHUB_TOKEN` is used as fallback for GitHub release metadata
- No `NPM_TOKEN` is required when npm trusted publishing is configured for this repository
