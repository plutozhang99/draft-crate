# Changelog

All notable changes to DraftCrate are documented here. The project follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/) and intends to use [Semantic Versioning](https://semver.org/) after the experimental `0.x` phase.

## [Unreleased]

## [0.1.0] - 2026-08-03

### Added

- DraftCrate — Local listing studio brand and `draftcrate` package identity.
- Routed `/connection`, `/init`, `/review`, `/copy`, and `/export` workflow with actionable guards for new or refreshed sessions.
- Dynamic account-advertised Codex model catalog and supported reasoning-effort selection with safe default fallback.
- Human review gates, versioned platform copy, Facebook XLSX batches, Kijiji CSV drafts, Chinese Markdown drafts, manifest, upload guide, and ZIP export.
- CI, dependency update automation, pinned package manager and supported Node range.
- Workbook provenance record, security policy, community files, and third-party notices.

### Security

- Spreadsheet formula protection, filename/path sanitization, localhost-only defaults, and confirmation gates.

### Known limitations

- Workflow state is transient and survives client navigation only, not refresh or direct protected-route visits.
- The app-server/authentication bridge and public market evidence are experimental.
- DraftCrate does not publish listings or guarantee bulk import availability.
- Verified permission to redistribute the bundled Facebook workbook remains a release prerequisite.
