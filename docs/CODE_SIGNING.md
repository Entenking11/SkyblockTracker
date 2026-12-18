# Code signing (Windows)

**Status:** the installer is **not signed yet**. Windows SmartScreen may show
"Windows protected your PC" on first start (*More info → Run anyway*).

Everything is prepared so that signing only has to be switched on once a certificate is available.

## Why SmartScreen warns

According to Microsoft ([SmartScreen reputation](https://learn.microsoft.com/en-us/windows/apps/package-and-deploy/smartscreen-reputation), updated 2026-08):

- Unsigned files start with no reputation, and every new version starts from zero again.
- A signed file can still be flagged at first. Reputation then builds up for the certificate across versions, which "can take several weeks and hundreds of clean installs".
- EV certificates no longer skip SmartScreen.

So signing does not make the warning go away overnight. It does let reputation carry over from one release to the next instead of resetting each time.

## Chosen route: SignPath Foundation (free for open source)

[SignPath Foundation](https://signpath.org/) signs open-source projects for free, with a certificate issued to SignPath Foundation. The conditions are on [signpath.org/terms](https://signpath.org/terms). This is how the project compares:

| Condition | This project |
| --- | --- |
| OSI-approved license for all components, no commercial dual licensing | **Missing: the repository has no LICENSE file yet** |
| No proprietary code | OK (own code + open-source dependencies) |
| Actively maintained, already released in the form that will be signed | OK (GitHub releases with NSIS installer) |
| Functionality described on the download page | OK (README) |
| Built from source on CI (GitHub-hosted runners) | Prepared: `.github/workflows/release-build.yml` |
| Installer offers uninstall | OK (NSIS uninstaller) |
| MFA for everyone on SignPath and GitHub | To do by the maintainer |
| Roles (authors, reviewers, approvers); every release approved by hand | To do by the maintainer (one person can hold all roles in a solo project) |
| "Code signing policy" on the project page | Draft below; publish it once accepted |
| Privacy statement if data is sent anywhere | Draft below |

### Draft: code signing policy (publish in the README once accepted)

> Free code signing provided by [SignPath.io](https://about.signpath.io/), certificate by [SignPath Foundation](https://signpath.org/).
>
> - Committers and reviewers: [Entenking11](https://github.com/Entenking11)
> - Approvers: [Entenking11](https://github.com/Entenking11)
>
> Privacy: this program does not send any information to other networked systems unless the user asks for it, with these exceptions: it reads public SkyBlock profile data for the Minecraft name you enter from the Elite API (api.eliteskyblock.com), item pages and icons from the Hypixel SkyBlock Wiki (hypixelskyblock.minecraft.wiki), the current mayor from the public Hypixel API (api.hypixel.net), and checks GitHub Releases for app updates. All your goals and settings stay on your computer.

## How signing is wired

1. `release-build.yml` (started by hand under *Actions → Release build → Run workflow*) builds, type-checks, runs the tests and creates the installer on `windows-latest`.
2. If the repository variable `SIGNPATH_ENABLED` is `true`, the unsigned installer is uploaded as a workflow artifact and sent to SignPath (`signpath/github-action-submit-signing-request@v3`). The workflow waits for the signed file.
3. `electron/scripts/refresh-update-metadata.mjs` then rebuilds the `.blockmap` and the `sha512`/`size` in `latest.yml`. Signing changes the file's bytes, and without this step auto-update would reject the download.
4. The installer, blockmap and `latest.yml` are kept as a workflow artifact. Ticking *draft-release* also creates a draft GitHub release from them, which you review and publish yourself.

### Switching it on (after SignPath accepted the project)

In the GitHub repository, under *Settings → Secrets and variables → Actions*:

| Kind | Name | Value |
| --- | --- | --- |
| Secret | `SIGNPATH_API_TOKEN` | API token of a SignPath CI user that may submit signing requests |
| Variable | `SIGNPATH_ORGANIZATION_ID` | from SignPath |
| Variable | `SIGNPATH_PROJECT_SLUG` | e.g. `SkyblockTracker` |
| Variable | `SIGNPATH_SIGNING_POLICY_SLUG` | e.g. `release-signing` |
| Variable | `SIGNPATH_ENABLED` | `true` |

In SignPath, add GitHub.com as a trusted build system for the project. The artifact configuration has to expect a ZIP, because `actions/upload-artifact` zips the file:

```xml
<artifact-configuration xmlns="http://signpath.io/artifact-configuration/v1">
  <zip-file>
    <pe-file path="SkyBlock-Mining-Tracker-Setup-*.exe" product-name="SkyBlock Mining Tracker">
      <authenticode-sign />
    </pe-file>
  </zip-file>
</artifact-configuration>
```

Only the installer is signed for now; that is the file SmartScreen checks on download. The app executable inside could be signed too later, by uploading `win-unpacked` instead and building the installer from the signed folder.

### Auto-update and signatures

`electron-builder.yml` sets no `publisherName`, so the updater does not check signatures today. Leave it that way for the first signed release. Once every published version is signed, `publisherName: SignPath Foundation` could be added under `win:` so the updater only accepts installers signed with that certificate. Before adding it, check the certificate's subject name in a signed build.

## Alternative (costs money): Azure Artifact Signing

Microsoft's managed signing service (formerly *Trusted Signing*). Individuals can verify their identity with a government ID. It needs a paid Azure subscription and costs from $9.99 per month, billed for the full month from the day the account is created ([FAQ](https://learn.microsoft.com/en-us/azure/artifact-signing/faq)). electron-builder supports it through `win.azureSignOptions`. This is **not** set up, because it involves an account and recurring costs.
