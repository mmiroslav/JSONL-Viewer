# JSONL Viewer for Mac

[JSONL Viewer](https://jsonlviewer.app/) is a free, native Mac app for reading JSON Lines (`.jsonl`, `.jsonlines`) and NDJSON (`.ndjson`) files. Open a file from Finder, search nested fields and follow new entries as they arrive.

**[Download on the Mac App Store](https://apps.apple.com/app/id6825844945)** · [Try a sample log](https://jsonlviewer.app/#demo) · [Guides](https://jsonlviewer.app/guides) · [Support](https://jsonlviewer.app/support) · [What’s new](https://jsonlviewer.app/changelog)

Requires macOS 14 or later. No account needed.

![JSONL Viewer for Mac showing a failed checkout with its HTTP 503 status and retry flag in the expanded JSON](.github/images/checkout.png)

## Try it with a sample sync log

1. Open the [interactive demo](https://jsonlviewer.app/#demo) and select `application.jsonl`.
2. Search for `service_unavailable`. The app finds the code inside a nested field even though it’s missing from the message.
3. Expand **line 5**. The server returned HTTP 503 and `error.retryable` is `true`.

To try the same example in the Mac app, choose **Help → Open Sample Logs** and open `application.jsonl` under **Debug logs**.

## Working with your own files

- **Compare requests.** Turn a nested value into a column, then sort by service and response time. Original line numbers stay visible.
- **Share a finding.** Filter by log level or search for a request ID. Copy matching lines in file order or copy a single value or field path.
- **Follow a live log.** Turn on Auto-scroll to see new matches. Scroll up to pause following while the file keeps refreshing.
- **Inspect malformed lines.** Expand a row to read the original text at its line number.

The app opens files read-only and processes their contents on your Mac. You can read and search offline. Usage analytics and crash reports are on by default and can be turned off separately in **Settings**. [Privacy details](https://jsonlviewer.app/privacy)

## About this repository

This repository contains the Astro website for [jsonlviewer.app](https://jsonlviewer.app/). Miroslav Milivojevic maintains the Mac app separately.

<details>
<summary>Website development, deployment and analytics</summary>

## Edit the site

Open [Pages CMS](https://app.pagescms.org/) with the GitHub account that owns `mmiroslav/JSONL-Viewer`. Grant access to this repository. Select the branch you want to edit before saving. Each save becomes a Git commit. On a connected site, edits to the production branch can go live immediately.

For a preview, first create a branch from the latest published version in GitHub. Select that branch in Pages CMS. Edit a form and save. In GitHub, open a pull request and follow the Cloudflare preview link. Review the desktop and phone layouts. Merge when ready to publish.

| Pages CMS form | File | Update |
|---|---|---|
| Homepage and screenshots | `src/data/site.json` | Headline, intro, download link, support address and feature screenshots |
| What’s new | `src/data/releases.json` | Add one entry per published version. The newest date also controls the version on the homepage. |
| Guides | `src/data/guides.json` | Edit the guide hub and its stable section anchors |
| Support and FAQ | `src/data/support.json` | Add or edit a question and answer |
| Privacy policy | `src/data/privacy.json` | Update the text and review date together |

You can also edit these files directly in GitHub. The form definitions live in `.pages.yml`. Use images from the app with synthetic data only. The homepage demo reads three small fictional fixtures from `src/samples` at build time. Visitors can search and expand those records locally.

Register each worked guide in [src/routes.js](src/routes.js), add its Astro page under `src/pages/guides/` and put its synthetic download in `public/samples/`. The guide entry supplies the sitemap, navigation, analytics label, related feature link and breadcrumbs. Keep feature IDs stable. Provide full 2280 × 1280 and 960-pixel-wide versions of the same capture. The dialog uses the full image for zoom.

## Run locally

Use Node.js 24 and npm. From this folder, run `npm ci`, then `npm run dev`. After editing the site, run `npm run pages:sync` with the PostHog token unset to refresh the GitHub Pages export. Run `npm run check` to build the static pages, test both outputs and run a Wrangler deployment dry run. Neither command publishes the site.

## Cloudflare Workers

Use the repository root. Keep the Worker name in sync with `wrangler.jsonc`.

| Setting | Value |
|---|---|
| Project name | `jsonl-viewer` |
| Build command | `npm run build` |
| Deploy command | `npx wrangler deploy` |
| Preview command | `npx wrangler preview` |
| Enable Preview builds | On |
| Production branch | `main` |
| Root directory | Repository root |
| Static assets | `./dist` in `wrangler.jsonc` |

This static site requires no custom build secrets. The Cloudflare dashboard manages its GitHub integration. Treat preview URLs as public unless access protection has been configured.

Review the release notes, screenshots, support details and privacy text against the shipped app before merging. After deployment, verify the homepage, support and privacy pages on both hosts.

## GitHub Pages and existing app links

[GitHub Pages](https://mmiroslav.github.io/JSONL-Viewer/) publishes the root of `main`. To refresh it, run `npm run pages:sync` after editing the Astro source or CMS data. Commit the generated root HTML, `guides/*.html` and `assets/astro/` together with your changes. The export reuses `public/images/` and `public/samples/` and keeps the existing `support.html` and `privacy.html` links working for installed apps. Make content edits in `src/`. The next export overwrites the generated pages.

Cloudflare builds the source with `npm run build` and serves `dist/` at [jsonlviewer.app](https://jsonlviewer.app/). The GitHub Pages export adds the project prefix to local navigation and assets. Both builds use the same canonical and Open Graph URLs. For example, `/JSONL-Viewer/guides.html` points search engines to `https://jsonlviewer.app/guides`.

To undo a release, revert its commit in GitHub. For a quick recovery, use Cloudflare’s version history to roll back as well. A dashboard rollback leaves the Git history unchanged.

## Website interaction analytics

The Mac App Store listing links to the homepage and support page with `?ref=appstore`. Both visits use the fixed source `appstore`. The app’s Compare Runs help links still use `?ref=mac_app`. Neither tag identifies an individual visitor or the language of their listing.

The download buttons on jsonlviewer.app use the same Apple-generated `website15` campaign URL from `src/data/site.json`. Keep `listing` free of campaign parameters for structured data and the GitHub Pages mirror. The README also uses the plain link. Compare click counts with aggregate results in [App Store Connect Campaigns](https://developer.apple.com/help/app-store-connect-analytics/acquisition/campaign-links/). Apple may withhold low-volume results. A click alone does not establish a download or identify an app installation.

The static site uses the [PostHog Capture API](https://posthog.com/docs/api/capture) for page views and explicit actions on https://jsonlviewer.app only. Cloudflare Web Analytics handles traffic separately. Localhost, Workers preview domains and the GitHub Pages mirror are excluded.

Before the first cookieless deployment, enable **Settings → Project → Web analytics → Enable cookieless tracking** in the JSONL Viewer EU project. With this disabled, [PostHog discards cookieless events](https://posthog.com/docs/data/ingestion-warnings#discarded-cookieless-event-because-cookieless-tracking-is-disabled) even if they appear in Live events. Keep Discard client IP data on. Check stored events and the Web Analytics report after publishing. For rollback, restore the previous build before turning off cookieless processing.

For a production release, supply the two variables in `.env.example` to the Cloudflare **build** environment and rebuild. Use only the public project token for JSONL Viewer and the EU ingestion origin. Never supply a personal API key. Both values are public in the generated JavaScript. Keep the token unset when exporting GitHub Pages. To turn collection off, remove the build token and rebuild.

| Event | When it fires | Properties |
| --- | --- | --- |
| `$pageview` | Once per document load, including a reload. Prerendered pages count only on activation. | Common properties only |
| `$pageleave` | First pagehide after activation, if the browser reports it | Previous page ID, normalized path and elapsed seconds |
| `website.app_store_clicked` | Each App Store link click | `placement` (header, hero, footer, changelog, guide), `demo_used` on this page |
| `website.demo_clicked` | The visitor follows Try a sample log | No additional properties |
| `website.demo_used` | First use of each action per page | `action` (search, example, filter, switch_file, expand_row) |

All events carry `environment=website`, a fixed page label and a source for the current page load. For home page referrals, filter `$pageview` to `page=home` and break down by `source`.

| Directory | Listing tag | Referrer domain (including subdomains) | PostHog `source` |
| --- | --- | --- | --- |
| Product Hunt | `?ref=producthunt` | `producthunt.com` | `product_hunt` |
| NextGen Tools | `?ref=nxgntools` | `nxgntools.com` | `nextgen_tools` |
| Hacker News | `?ref=hackernews` | `news.ycombinator.com` | `hacker_news` |
| FileInfo | Untagged homepage, optional `?ref=fileinfo` | `fileinfo.com` | `fileinfo` |
| SaaSearch | `?ref=saasearch.io` | `saasearch.io` | `saasearch` |
| Dockyard by FavTray | Untagged homepage, optional `?ref=dockyard` | `favtray.com` | `dockyard` |
| toolgrep | Untagged homepage, optional `?ref=toolgrep` | `toolgrep.com` | `toolgrep` |
| Mac App Directory | `?ref=macapp.directory` or untagged homepage | `macapp.directory` | `mac_app_directory` |
| Ignlab Launch | Optional `?ref=ignlab` | `launch.ignlab.net` | `ignlab` |
| AppRater | Optional `?ref=apprater` | `apprater.net` | `apprater` |
| DevElif | Untagged homepage, supports `?ref=develif` | `develif.com` | `develif` |
| CurlShip | `?ref=curlship` | `curlship.com` | `curlship` |
| Unloc | `?utm_source=unloc` | `unloc.tools` | `unloc` |
| LaunchFree | Optional `?ref=launchfree` | `launchfree.io` | `launchfree` |
| TechLogHub | `?ref=techloghub` or `?utm_source=techloghub` | `techloghub.com` | `techloghub` |
| SpotMy | `?utm_source=spotmy.app` | `spotmy.app` | `spotmy` |

These are supported attribution rules. A directory can be on the list before it publishes the app. Each source label and domain works as either `ref` or `utm_source`. Ignlab is limited to the Launch site and its subdomains.

[CurlShip](https://curlship.com/l/18727) supplies its tag on both website links. [DevElif](https://develif.com/s/jsonl-viewer) currently uses plain links with `rel="noopener noreferrer"`. Those clicks arrive as `direct_or_unknown` unless the directory adds a tag or passes a referrer. A redirect can have the same limitation.

[Dockyard](https://favtray.com/mac-apps/app/jsonl-viewer) and [toolgrep](https://toolgrep.com/p/jsonl-viewer) rely on the referring host. Dockyard shares the FavTray domain, so this label covers all website referrals from FavTray. Clicks straight from a directory to the App Store bypass this website.

[Mac App Directory](https://macapp.directory/apps/jsonl-viewer) uses both a plain link and a link with `ref=macapp.directory&utm_source=macapp.directory&utm_medium=referral`. Either recognized tag works without a referrer. Both links share one source.

The [SaaSearch listing](https://saasearch.io/product/jsonlviewer) uses `?ref=saasearch.io`. The tag identifies the source even when the browser omits the referrer.

FileInfo’s [JSONL](https://fileinfo.com/extension/jsonl) and [NDJSON](https://fileinfo.com/extension/ndjson) Mac listings both link to `https://jsonlviewer.app/`. The browser must pass the referring host for an untagged visit to count as FileInfo. If it suppresses the referrer, the visit stays `direct_or_unknown`. We group both pages under one source and discard the referring path.

Search and assistant referrals use exact host matches, with an optional `www.` prefix. Recognized sources are Google (`google.com`, `google.co.uk`, `google.at`, `google.de`), Bing (`bing.com`), ChatGPT (`chatgpt.com`, `chat.openai.com`), Claude (`claude.ai`), Perplexity (`perplexity.ai`) and Copilot (`copilot.microsoft.com`). Each yields a lowercase source label. Only `chatgpt.com`, `chatgpt` and `chat.openai.com` are also recognized as assistant `utm_source` values. Tags are case-insensitive. A Google referral cannot distinguish a search result from an AI answer.

Recognized `ref` tags take precedence over `utm_source` tags, then the referring host. Only the domains above and `jsonlviewer.app` can appear in `$referring_domain`. A tag without a matching referrer sets `$utm_source` to the fixed source label. Remaining visits use `internal`, `other` or `direct_or_unknown`. Earlier unclassified referrals cannot be separated retrospectively.

The current page address is reconstructed from [registered paths](src/routes.js) or `/404`, with no search string or fragment. Use `$pageview_id` or `demo_used` for same-page demo-to-store reports. The two example buttons share one first-use action. Only a user opening a closed row counts as `expand_row`. For multi-page visits, use the session’s first page view to identify the landing page and source. For actual downloads use App Store Connect.

Historical views remain under `website.page_viewed` and do not populate native Web Analytics. For a trend spanning the change use both event names. Each build sends only one of them. These counts include reloads. Following a fragment link such as `#demo` on the same page does not create another page view.

The [cookieless](https://posthog.com/docs/privacy/data-collection#cookieless-tracking) Capture API requests mirror the web SDK's `always` mode with the reserved `$posthog_cookieless` distinct ID and `$cookieless_mode=true`. PostHog assigns visitor and session IDs at ingestion. The daily visitor estimate uses the IP address, user agent, date and host. It cannot reliably identify returning visitors across days. The client skips PostHog for Do Not Track and Global Privacy Control, disables person processing and location enrichment, and omits credentials and the HTTP referrer. No general autocapture, web vitals or replay scripts run. Interpret bounce rates accordingly. Update the privacy notice if these practices change.

</details>
