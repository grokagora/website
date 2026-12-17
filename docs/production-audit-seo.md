# Grokagora search and link preview audit

17 December 2026 · [Grokagora](https://grokagora.com/) · baseline commit `342ca9e`

## Findings

The live crawler could reach all 20 HTML documents. Missing metadata, repeated social images and very large embedded media made some results difficult to share and slow to open. The most useful changes were to build each preview from the page itself and serve the two self-contained experiments as lighter web pages with separate offline downloads.

| Check | Live baseline | Verified release build |
| --- | ---: | ---: |
| HTML documents | 20 | 20 |
| Unique titles | 20 | 20 |
| Descriptions | 18 | 20 |
| Self-referencing canonical URLs | 18 | 20 |
| Sitemap entries | 19 | 20 |
| Pages with Open Graph images | 17 | 20 |
| Distinct image URLs | 13 | 20 |
| Image descriptions in Open Graph | 9 | 20 |
| Large X card declarations | 16 | 20 |
| Pages with JSON-LD | 0 | 20 |
| Mobile Lighthouse SEO on the replay | 83 | 100 |

## Priorities and actions

**P0 — crawl access.** No sitewide exclusion was found. The live robots file allowed crawling and linked to the sitemap. HTTP and www redirected to the HTTPS apex. A nonexistent path returned 404. The three public measurement endpoints answered successfully.

**P1 — incomplete previews and page discovery.** The offline study was missing from the sitemap. Neither it nor the replay had a description or canonical link. The clock study lacked an image and five pages shared a generic image. The build now discovers the pages, creates one share image per route, writes matching HTML metadata before scripts and large inline styles, and recreates the sitemap. Image URLs include a digest of the final JPEG. The generated Organization, WebSite, WebPage and breadcrumb records share identifiers. Study pages identify the lab as author and publisher. No publication dates, ratings or social statistics were inferred.

**P1 — oversized HTML.** The replay and video study originally served about 6.37 MB and 18.71 MB of raw HTML. The web versions now use less than 0.4 MB and 0.15 MB respectively. The full standalone documents remain available as ZIP downloads. The web study requests the selected clip. Tests reproduce all 24 original recordings and the results table byte for byte. The replay keeps the original script restrictions and permits only same-origin web assets and its local image blobs.

**P1 — alternate routes.** Some directory names with no trailing slash returned 200, which caused relative assets to resolve in the parent directory. Seven affected research pages now set the correct relative base. Directory, explicit index, query and fragment variants share canonical and social URLs. The host can still serve aliases. A permanent redirect would be a stronger signal if the host can distinguish them without loops. Keep testing these routes when moving hosts.

**P2 — performance and usability.** Narrow screens previously loaded 802 KB for the first two illustrations. The new versions use 275 KB combined, retaining the original artwork for larger screens. The home replay loads near the viewport. The research page uses darker labels on shaded panels. The four lab reports now include linked static summaries before the interactive controls run. The signed-in research tools remain outside the public site.

**P2 — links and content.** The audit found no missing local destinations. All 20 titles are distinct and 34–60 characters long. Descriptions span 139–158 characters. The documentation has one heading per selectable article. Each section retains its navigation anchors. The external check covered 137 targets excluding fragment variants. Repository paths were checked against the public project or pinned revisions. Two Wiley destinations rejected automated requests, although their DOIs resolved and Crossref confirmed the records. Their final page content remains unverified.

## Quality controls and security

The build uses a pinned Pillow wheel, local fonts, public artwork and study figures. It uses no remote image service or account credential. The public file and copy checks run before staging. The output directory is rebuilt from the public tree and checked for restricted terms. HTML attribute values are escaped and embedded JSON escapes the opening angle bracket. Malformed or duplicate page copy stops the release. Tests cover a nested new study, edits, removal, noindex pages, repeated generation, escaped strings and intact downloads. The shared footer and scientific data checks remain in place.

## Reproducing the audit

1. Run `sh tools/build.sh` with Python 3.12, then `output/build-env/bin/python -I -m unittest discover -s tools`. Serve `output/site` on loopback.
2. Use Lighthouse 13.9.0 with the default mobile profile and the SEO category on every URL in the generated sitemap. All 20 staged URLs scored 100/100. Check performance separately on the home page, research index, study and replay. The development server lacks production compression and API routing.
3. On 390 px and 1366 px viewports, play the replay, start a study excerpt and select a different narration. Verify that only the requested recording changes. Check the home illustrations at 390, 650 and 1366 px.
4. After release, request the live sitemap, all linked pages and their preview images without JavaScript. Check status, MIME type, dimensions, image version, canonical URLs, crawl directives and the JSON-LD graph. Verify that each generated ZIP opens offline and that unrecognized paths still return 404.

## Remaining measurement work

**P3 — search visibility.** Lighthouse measures a subset of technical checks. It cannot certify rankings, rich results, actual indexing or real-user Core Web Vitals. No Search Console or field performance dataset was used here. Inspect indexed versus submitted URLs, duplicate canonical selections, query clicks and mobile field data after recrawling. Review preview caches after material changes. Social platforms control when they refresh existing shares.

Reference documentation covers [canonical URLs](https://developers.google.com/search/docs/crawling-indexing/consolidate-duplicate-urls), [sitemaps](https://developers.google.com/search/docs/crawling-indexing/sitemaps/build-sitemap), [breadcrumb markup](https://developers.google.com/search/docs/appearance/structured-data/breadcrumb) and [Open Graph image properties](https://ogp.me/).
