# GuideMeFast: releasing and publishing

How changes get from a feature branch to npm and the CDNs, and what to do when a release fails.

## How a release works

Releases are automatic. Nobody runs `npm version` or `npm publish` by hand in the normal flow.

1. Work on a `feature/DEV-NN` branch with [Conventional Commits](https://www.conventionalcommits.org/).
2. Open a pull request to `main`. The **test-only** job runs on every push to it: unit tests, type check, lint, build, size budgets and the ES5 check of the legacy bundle. The **e2e** jobs then run the Playwright tests on that build: Chromium, Firefox and an emulated Pixel on Linux, WebKit, an emulated iPhone and Firefox on macOS, Edge and Chrome on Windows.
3. Merge the pull request. The push to `main` starts the **version-and-release** job in `.github/workflows/version-and-release.yml`, which:
   1. runs tests, type check, lint and build again;
   2. picks the version bump from the commits since the last `v*` tag (see below);
   3. bumps `package.json`, rebuilds and commits `chore: release vX.Y.Z` with tag `vX.Y.Z` locally;
   4. **stages** the version on npm (trusted publishing with provenance);
   5. pushes the release commit and the tag;
   6. creates the GitHub release and asks for approval in the job summary.
4. **Approve the staged version on npm** with 2FA (see below). Only then does it become public on npm, unpkg and jsDelivr.

After a release, run `git pull` on `main` before starting the next branch: the release commit only exists on GitHub.

### Approving a staged version

CI never publishes on its own: it stages the version, and a maintainer approves it. A compromised workflow or token therefore cannot ship a release without someone's 2FA.

- On [npmjs.com](https://www.npmjs.com/package/guidemefast): open the package's staged versions and approve the new one, or
- in a terminal (logged in with `npm login`):

  ```bash
  npm stage list guidemefast        # shows the stage id
  npm stage view <stage-id>         # optional: inspect it
  npm stage approve <stage-id>      # 2FA prompt, then the version is public
  ```

If approval fails with `409 Conflict … automated review hasn't finished`, npm is still scanning the staged package. Wait a few minutes and run `npm stage approve` again.

After approval, the version is on npm and jsDelivr within a minute; unpkg can keep answering `Package version not found` for up to about 15 minutes while its cache refreshes. If a local `npm install guidemefast@<new version>` fails with `ETARGET` right after the release, add `--prefer-online`.

To drop a bad build instead, run `npm stage reject <stage-id>`. Staged versions take up their version number, so fix forward with a new version.

### Version bump rules

| Commits since the last tag | Release |
| --- | --- |
| any `feat!:` (or `feat(scope)!:`) | major (4.0.0 → 5.0.0) |
| any `feat:` | minor (5.0.0 → 5.1.0) |
| any `fix:` | patch (5.0.0 → 5.0.1) |
| any `docs(readme):` (README.md is part of the npm package) | patch |
| only `docs:`, `chore:`, `style:`, `refactor:`, `test:`, `ci:` | no release |

Only commit subjects are analysed: mark breaking changes with `feat!:` in the subject line. A `BREAKING CHANGE:` footer in the body alone does not trigger a major release.

Pre-release versions (`alpha`, `beta`, `rc` in the version) are published with the `next` dist-tag instead of `latest`.

## npm authentication

The workflow authenticates with **npm trusted publishing** (OIDC): GitHub Actions proves its identity to npm, so no long-lived token is stored. Configure it once on npmjs.com:

1. Open [guidemefast → Settings](https://www.npmjs.com/package/guidemefast/access) → **Trusted Publisher** → **GitHub Actions**.
2. Enter organization/user `eckopage`, repository `GuideMeFast`, workflow filename `version-and-release.yml`, no environment.
3. Allow **`npm stage publish`** only. The workflow runs `npm stage publish`; allowing direct `npm publish` is not needed and would skip the approval.

The `NPM_TOKEN` repository secret is only a fallback. npm write tokens now expire after at most 90 days, so if you rely on it, put a new **granular access token** with read-and-write access to `guidemefast` in **Settings → Secrets and variables → Actions → `NPM_TOKEN`** before it expires.

Errors during the npm step:

- `404 Not Found - PUT https://registry.npmjs.org/guidemefast`: npm did not accept the credentials. Trusted publishing is not configured for this workflow and the token is missing or expired.
- `403 Forbidden … OIDC permission denied for this action`: the trusted publisher does not allow the command that was run (for example `npm publish` when only `npm stage publish` is allowed).

## When a publish fails

The package is staged before the tag is pushed, so a failed publish leaves no tag behind: fix the cause (usually authentication) and re-run the failed job.

If a tag already exists but its version is not on npm (for example `v5.0.0`, whose publish failed before this order was introduced), stage it manually from GitHub:

1. **Actions → Version and Release → Run workflow**, branch `main`, tag e.g. `v5.0.0`.
2. The **publish-tag** job checks out the tag, checks that it matches `package.json`, tests, builds, stages it if npm does not have it yet and creates the GitHub release. Then approve it as described above.

### Publishing from your machine (last resort)

Only when GitHub Actions cannot publish at all. The package will not carry a provenance attestation.

```bash
git fetch --tags
git checkout v5.0.0          # the tag to publish; do not run `npm version`
npm ci
npm login                    # browser + 2FA
npm publish                  # prepublishOnly runs lint, type-check, tests and build
git checkout main
gh release create v5.0.0 --verify-tag --generate-notes --title "GuideMeFast v5.0.0"
```

## Build output

`npm run build` creates:

| File | Contents |
| --- | --- |
| `dist/index.cjs` / `index.esm.js` / `index.d.ts` | Engine and React bindings (`guidemefast`) |
| `dist/vanilla.cjs` / `vanilla.esm.js` / `vanilla.d.ts` | Engine only (`guidemefast/vanilla`) |
| `dist/material-ui.cjs` / `material-ui.esm.js` / `material-ui.d.ts` | Material-UI bindings (`guidemefast/material-ui`) |
| `dist/vue.*`, `svelte.*`, `angular.*` | Framework bindings |
| `dist/hints.*`, `checklist.*`, `analytics.*`, `testing.*`, `builder.*` | Optional modules |
| `dist/shared/` | Code and types shared by the entry points |
| `dist/guidemefast.min.js` | CDN bundle, styles included |
| `dist/guidemefast-extras.min.js` | CDN add-on: hints and checklist |
| `dist/guidemefast-builder.min.js` | CDN add-on: visual builder |
| `dist/guidemefast.legacy.min.js` | ES5 CDN bundle for Internet Explorer 11 |
| `dist/styles.css`, `hints.css`, `checklist.css` | Stylesheets, each also as `*.min.css` |
| `bin/guidemefast.mjs` | The `guidemefast` command (not built) |

Only `dist`, `bin`, `README.md` and `LICENSE` are published (the `files` field in `package.json`). Check the contents with `npm pack --dry-run`.

### Checking a build locally

```bash
npm run build
npm run size                                            # gzip budgets of the CDN files
npm run check:es5                                       # the legacy bundle runs in ES5 browsers
node -e "console.log(Object.keys(require('./dist/index.cjs')))"
node --input-type=module -e "import('guidemefast/vanilla').then((m) => console.log(Object.keys(m)))"
npm run dev                                             # demo at http://localhost:5173/examples/
```

## Website

The website (demo, playground and the rendered `docs/`) is built by `npm run site:build` into `site-dist/` and deployed to <https://eckopage.github.io/GuideMeFast/> by `.github/workflows/pages.yml` on every relevant push to `main`. It uses the library built from the same commit, not the version on npm.

One-time setup: **Settings → Pages → Build and deployment → Source: GitHub Actions**. Until then the workflow fails at the deploy step, without affecting releases.

`npm run site` builds and serves it at <http://localhost:5173/site-dist/>.

## CDN

Every npm version is available on unpkg and jsDelivr within minutes, with no extra steps:

```html
<script src="https://unpkg.com/guidemefast@5/dist/guidemefast.min.js"></script>
<script src="https://cdn.jsdelivr.net/npm/guidemefast@5/dist/guidemefast.min.js"></script>
```

Recommend a major version (`@5`) or an exact version in documentation rather than `@latest`, so a future major release does not change existing sites.

## Rolling back

```bash
# Warn everyone who installs a broken version
npm deprecate guidemefast@5.0.1 "Broken focus trap, use 5.0.2"

# Point `latest` back at a good version while a fix is prepared
npm dist-tag add guidemefast@5.0.0 latest

# Unpublish: only within 72 hours and if no other package depends on it.
# The version number can never be reused.
npm unpublish guidemefast@5.0.1
```

A fix is released like any other change: a `fix:` commit on a `feature/DEV-NN` branch, a pull request, a merge. The workflow publishes the patch version.

## Security

- Use 2FA on the npm account and keep the list of package maintainers short.
- Prefer trusted publishing over tokens; if a token is used, make it granular and scoped to `guidemefast`.
- Run `npm audit` regularly. The published package has no runtime dependencies.
- For CDN use, recommend pinning an exact version together with a Subresource Integrity hash.
