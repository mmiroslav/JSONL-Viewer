# JSONL Viewer for Mac

The Astro project builds the product website for [jsonlviewer.app](https://jsonlviewer.app). The Mac app is maintained separately. Only the files generated in `dist/` are served by Cloudflare.

## Edit the site

Open [Pages CMS](https://app.pagescms.org/) with the GitHub account that owns `mmiroslav/JSONL-Viewer`. Grant access to this repository. Select the branch you want to edit before saving. Each save becomes a Git commit. On a connected site, edits to the production branch can go live immediately.

For a preview, first create a branch from the latest published version in GitHub. Select that branch in Pages CMS. Edit a form and save. In GitHub, open a pull request and follow the Cloudflare preview link. Review the desktop and phone layouts. Merge when ready to publish.

| Pages CMS form | File | Update |
|---|---|---|
| Homepage and screenshots | `src/data/site.json` | Headline, intro, download link, support address and feature screenshots |
| What’s new | `src/data/releases.json` | Add one entry per published version. The newest date also controls the version on the homepage. |
| Guides | `src/data/guides.json` | Add a guide and ordered steps |
| Support and FAQ | `src/data/support.json` | Add or edit a question and answer |
| Privacy policy | `src/data/privacy.json` | Update the text and review date together |

You can also edit these files directly in GitHub. The form definitions live in `.pages.yml`. Use images from the app with synthetic data only. The homepage demo reads three small fictional fixtures from `src/samples` at build time. Visitors can search and expand those records locally.

## Run locally

Use Node.js 24 and npm. From this folder, run `npm ci`, then `npm run dev`. Run `npm run check` to build the static pages, check links and editable fields, and run a Wrangler deployment dry run. This command does not publish the site.

## Cloudflare Workers

Use the repository root. Keep the Worker name in sync with `wrangler.jsonc`.

| Setting | Value |
|---|---|
| Project name | `jsonl-viewer` |
| Build command | `npm run build` |
| Deploy command | `npx wrangler deploy` |
| Preview command | `npx wrangler preview` |
| Enable Preview builds | On |
| Production branch | `main` once the Astro project is present there |
| Root directory | Repository root |
| Static assets | `./dist` in `wrangler.jsonc` |

This static site requires no custom build secrets. The Cloudflare dashboard manages its GitHub integration. Treat preview URLs as public unless access protection has been configured.

For the first deployment, review the release notes, screenshots, support details and privacy text against the shipped app before merging. Check the Cloudflare-provided URL first. Then add `jsonlviewer.app` under **Settings → Domains & Routes → Add → Custom Domain**. Verify the homepage, support and privacy pages over HTTPS before updating any App Store or app links.

## GitHub Pages and existing app links

[GitHub Pages](https://mmiroslav.github.io/JSONL-Viewer/) publishes the root of `main`. To refresh it, run `npm run pages:sync` after editing the Astro source or CMS data. Commit the generated root HTML and `assets/astro/` together with your changes. The export reuses `public/images/` and keeps the existing `support.html` and `privacy.html` links working for installed apps. Make content edits in `src/`. The next export overwrites the generated pages.

Cloudflare builds directly from the source with `npm run build` and serves `dist/` at the site root. Its URLs do not include the GitHub project prefix. Once the custom domain is verified, the GitHub Pages URLs can redirect to the corresponding pages on that domain.

To undo a release, revert its commit in GitHub. For a quick recovery, use Cloudflare’s version history to roll back as well. A dashboard rollback leaves the Git history unchanged.
