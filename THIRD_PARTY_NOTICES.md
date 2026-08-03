# Third-Party Notices

DraftCrate is distributed under the MIT License. Third-party packages and assets remain under their own terms. The committed lockfile and each installed package's license are authoritative for the exact graph.

## Direct runtime dependencies

| Package | Purpose | License |
|---|---|---|
| Next.js | Local application server and React framework | MIT |
| React / React DOM | UI runtime | MIT |
| HeroUI (`@heroui/react`, `@heroui/styles`) | UI components and styles | MIT |
| OpenAI Codex (`@openai/codex`) | Experimental local OpenAI connection | Apache-2.0 |
| ExcelJS | Read/write XLSX workbooks | MIT |
| JSZip | Create export ZIP files | MIT OR GPL-3.0-or-later |
| Lucide React | Interface icons | ISC |
| Motion (`motion`) | React animation primitives used by the adapted React Bits components | MIT |
| Tailwind Variants | Styling variants | MIT |
| Zod | Runtime validation | MIT |
| `server-only` | Server-module marker | MIT |

Development dependencies include Tailwind CSS/PostCSS, TypeScript, ESLint, Vitest, Testing Library, and type packages under their respective licenses. Transitive dependencies are enumerated in `package-lock.json`; run a lockfile-based license inventory before distributing a release.

## Transitive `buffers@0.1.1` provenance notice

The committed dependency path is `draftcrate@0.1.0` → `exceljs@4.4.0` → `unzipper@0.10.14` → `binary@0.3.0` → `buffers@0.1.1`.

- Original npm artifact: <https://registry.npmjs.org/buffers/-/buffers-0.1.1.tgz>
- Matching upstream source revision: `51ac8d0324008b0d0ed5759b1466402a77ff8dc8`
- Software Heritage source archive: <https://archive.softwareheritage.org/swh:1:rev:51ac8d0324008b0d0ed5759b1466402a77ff8dc8/>

The files in the npm tarball match that archived source revision. The original `buffers@0.1.1` tarball contains no license field, license file, copyright statement, or full license text.

The Software Heritage archived [direct child revision `1b745ee35d33eb166e15ef1866073a07c6d7de87`](https://archive.softwareheritage.org/swh:1:rev:1b745ee35d33eb166e15ef1866073a07c6d7de87/), committed by James Halliday, retained package version `0.1.1`, left the source unchanged, and changed only README/package metadata to declare the license using the exact wording `MIT/X11`. That later declaration is relevant provenance, but this notice does not assert that it retroactively supplies terms missing from the original npm artifact or otherwise resolves the artifact's licensing status with legal certainty.

Because the exact distributed tarball lacks its own license and copyright notice, release policies requiring an exact-artifact license should treat this as unresolved and may require replacing the dependency or obtaining legal review.

## Bundled Facebook workbook

File: `public/templates/Marketplace_Bulk_Upload_Template.xlsx`

- Purpose: interoperability with Facebook Marketplace bulk upload.
- SHA-256: `c0c287821a419545b1619ec062eacf25e71e3173044c5161db84d77971db8cd7`.
- Modification status: retained unchanged by the DraftCrate OSS documentation refresh.
- Recorded provenance: the file was already present in the source checkout and is described as a Facebook Marketplace bulk-upload template. Embedded OOXML metadata names `Unknown Creator`, gives the subject `Bulk Upload Template`, and contains no source URL.
- Source URL: no verifiable original download URL is recorded in the repository or workbook metadata. A URL must not be invented; release maintainers should record the exact official account/download URL and acquisition date when independently verified.
- Rights caveat: public availability or download access does not itself prove permission to redistribute. The DraftCrate MIT License grants no rights in this workbook, its taxonomy, or platform branding. **Verifying provenance and redistribution permission is a release/legal prerequisite.** If permission cannot be established, a release should omit the workbook and document how users obtain the current template through an authorized Facebook Marketplace account.

## React Bits copied components

DraftCrate contains adapted source for the React Bits CountUp and BlurText components in `src/components/react-bits/`.

- Upstream project: React Bits by David Haz
- Pinned revision: `d26ed7a476148f1253cca3f5bc9f679fda53e1f5`
- CountUp source: <https://github.com/DavidHDev/react-bits/blob/d26ed7a476148f1253cca3f5bc9f679fda53e1f5/src/ts-tailwind/TextAnimations/CountUp/CountUp.tsx>
- BlurText source: <https://github.com/DavidHDev/react-bits/blob/d26ed7a476148f1253cca3f5bc9f679fda53e1f5/src/ts-tailwind/TextAnimations/BlurText/BlurText.tsx>
- Modification status: adapted for static server output, accessibility, reduced-motion preferences, restrained timing, and DraftCrate styling/integration.

The complete upstream license notice follows:

> MIT + Commons Clause License Condition v1.0
>
> Copyright (c) 2026 David Haz
>
> Permission is hereby granted, free of charge, to any person obtaining a copy
> of this software and associated documentation files (the "Software"), to deal
> in the Software without restriction, including without limitation the rights
> to use, copy, modify, merge, publish, and distribute the Software **as part of an application, website, or product**, subject to the following conditions:
>
> The above copyright notice and this permission notice shall be included in all
> copies or substantial portions of the Software.
>
> ## Commons Clause Restriction
>
> You may use this Software, including for any commercial purpose, **so long as you do not sell, sublicense, or redistribute the components themselves-whether alone, in a bundle, or as a ported version.**
>
> ## No Warranty
>
> THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
> IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
> FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
> AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
> LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
> OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
> SOFTWARE.

## UI assets and future notices

No trademark license is granted. Facebook Marketplace, Kijiji, Xiaohongshu, and WeChat belong to their respective owners; DraftCrate is not affiliated with or endorsed by them.

Additional imported UI/component notices should be appended as separate subsections here.
