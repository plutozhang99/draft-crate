# Third-Party Notices

BoxToList is distributed under the MIT License. It uses third-party packages whose licenses remain with their respective authors. The installed lockfile and each package's included license file are authoritative for the exact dependency graph.

Direct runtime dependencies currently include:

| Package | Purpose | License |
|---|---|---|
| Next.js | Local app-server and React framework | MIT |
| React / React DOM | User interface runtime | MIT |
| HeroUI | Accessible UI components | MIT |
| OpenAI Codex SDK/CLI package | Experimental local OpenAI connection | Apache-2.0 |
| ExcelJS | Read and write the Facebook XLSX template | MIT |
| JSZip | Build local export ZIP files | MIT or GPL-3.0-or-later |
| Lucide React | Interface icons | ISC |
| Tailwind CSS and Tailwind Variants | Styling utilities | MIT |
| Zod | Runtime request validation | MIT |

Development dependencies include TypeScript, ESLint, Vitest, Testing Library, and their transitive dependencies under their respective licenses.

No trademark license is granted. Facebook Marketplace, Kijiji, Xiaohongshu, and WeChat are owned by their respective rights holders; BoxToList is not affiliated with or endorsed by them.

`public/templates/Marketplace_Bulk_Upload_Template.xlsx` is an unmodified Facebook Marketplace bulk-upload template supplied for interoperability. The BoxToList MIT License does not grant rights in that template, its taxonomy, or platform branding; those remain with their respective owner. Maintainers should verify redistribution permission before publishing a fork, and may instead require users to download the current template from their own Marketplace account.

Before redistributing a built copy, run a dependency-license inventory against the committed lockfile and preserve all notices required by the installed versions.
