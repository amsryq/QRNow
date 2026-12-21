# Charity · integrating sedekah.je

[Back to the plan](../PLAN.md) · [Shared QR checks](03_duitnow.md)

The Charity tab uses the internal Discover route. Browse or search explicitly, then tap a result to refresh its page. The app shows eligible DuitNow codes with the same preview and bank picker as saved QRs. Website-only entries keep the source link. Sharing sends the listing URL. Bookmarks store listing metadata and reopen by searching for the public name, type and state.

The MVP checks listing identity and exact payload on refresh. It hides the QR on background and refreshes on return. A matching response is not proof of ownership or freshness. The provider arrangements, incident controls and release drill below remain open before public rollout.

## What was verified

The [public API](https://sedekah.je/docs) and its [OpenAPI description](https://sedekah.je/openapi.yaml) describe unauthenticated paged access to approved institutions. During planning on 12 December 2026 a read-only [first page of 100 masjid and surau](https://sedekah.je/api/institutions?category=masjid%2Csurau&page=1&limit=100) returned the following. These are observations about a single page, not an estimate for Malaysia. No raw listings are included in the test pack.

| Observation | Product consequence |
| --- | --- |
| 93 advertised DuitNow. 92 had a candidate payload with the expected Malaysian identifier, static method, currency, country and matching CRC. One advertised DuitNow without that recognizable content. | A payment-method label can guide filtering. It cannot authorize rendering. |
| Only 58 had an image URL. | Avoid depending on hosted images. Use validated raw content for any future native view. Never display one image while sharing a different payload. |
| Among the 92, only 34 had a field 59 matching the listing name after trimming outer spaces and lowercasing. 33 reached 25 characters. | Long institution names and short payment labels can differ. Neither equality nor inequality authenticates the account. |
| 5 used the P2P category, 33 had a reference label, 1 had a bill number, 4 had an integrity field. | Treat these as distinct cases. Reference alone does not mean dynamic. These fields do not prevent display. Keep sensitive values out of listing metadata. |
| Response header included `s-maxage=300, stale-while-revalidate=86400`. | A new HTTP response may still be stale. A five-minute client timer cannot guarantee withdrawal. |

Checks were exploratory field and checksum checks, not a full conformance test. The API doesn't document a stable lookup by institution ID, signed payment ownership, a withdrawal feed or a revision timestamp. The listing URL pattern [works for an example mosque](https://sedekah.je/masjid/masjid-darul-ehsan-ss15-subang-jaya) and a sampled live row. Treat that pattern as a website convention and retest before shipping.

## Near me

Only tapping Near me requests approximate foreground location. Android may reuse a fix from the last five minutes. The markers request includes only the active category, state and search term. The device computes straight-line distances to public coordinates and keeps up to 30 nearest matches in memory. No user coordinates are attached to requests, bookmarks or saved QRs. On selection the app refreshes by institution name, type and state and checks the original destination. Coverage depends on listings having coordinates.

## Search contract

- Start with an explicit user action in Charity. Explain “Search terms and filters go to sedekah.je.” No search-as-you-type by default. Do not copy private names across tabs. Never send the library, payment data, contact lists or coordinates. Use a credential-free HTTPS request. Avoid logging request URLs with queries or full response bodies.
- Example request is `GET https://sedekah.je/api/institutions?mode=page&category=masjid%2Csurau&state=Selangor&search=alam&page=1&limit=15`. Use URLSearchParams. Omit unset search and state. State values must match the API, including W.P. Kuala Lumpur. The search covers name, description and city. Don't fake a radius search or assume the REST endpoint has the MCP payment filter.
- Decode `institutions` and `pagination` with runtime checks, ignore unknown fields and optional facets. Require positive safe integer IDs, bounded nonblank names, expected categories, valid slug segments and sensible location strings for tappable rows. Show provider strings as plain text. Ignore markup, links, descriptions, coordinates and remote image URLs. Drop unexpected fields including raw content in source-only mode.
- Use one request per page, 10 s timeout, cancellation and a monotonically increasing search revision. Reset to page 1 when criteria change. Ignore late results even if cancellation races. Append by stable ID using `hasMore`, stop on non-advancing pages. Distinct IDs can have identical names. Conflicting destinations for one ID disable native display. Provide Load more, Retry and Clear filters. On 429 honor Retry-After when present. Avoid automatic polling or bulk imports.
- Keep only current results in memory. Audit the platform HTTP cache before claiming zero disk retention. Distinguish no matches, offline, rate limiting and malformed responses. An unavailable directory must never block Saved. If the service returns only invalid rows, report “Directory unavailable”, not “No mosques found”.
- Open only a fixed `https://sedekah.je` origin with a category from the two-value allowlist and a single validated slug, initially lowercase ASCII letters, digits and hyphens. No slash, dot segments, percent escapes or arbitrary URL from an API field. If a slug is unavailable offer the [directory home](https://sedekah.je/). Report opens the [provider's help page](https://sedekah.je/faq) with no automatic submission or attached personal details.

## Public release requirements for native donation QRs

**An institution is a pointer. A saved private payment code is a snapshot.** Do not silently turn one into the other. A directory selection must not write to the private library, override a private code or inherit trust from a matching private nickname.

1. Confirm the provider's intended use, attribution and redistribution expectations before republishing codes. Document how its operators notify QRNow of changes. Open API access alone doesn't establish those arrangements. Define a QRNow owner for incident reports and a way to disable native display or individual listings without a store update. Until ready, keep search and source links.
2. When the user selects a row, refresh its originating query and compare stable ID, slug, category, name and exact payload. If missing, changed or ambiguous, hide the previous symbol. Explain “The listing changed. Review it again on sedekah.je.” Page drift is possible and does not prove removal. Never swap in a new destination under an old confirmation. Bookmarks can store source ID, slug and display label, reopen the source when a fresh identity match is unavailable.
3. Require fresh permission from the incident control, valid source data and the same local parser as private imports. Display recognizable payment codes including P2P, references, bills and optional sensitive fields. Only eligible static DuitNow codes get bank shortcuts. Fixed, dynamic and partially supported codes are scan-only. Boost and Touch ’n Go codes can launch only the matching installed wallet with a temporary gallery image. An unavailable or expired control falls back to source-only. Any review exceptions need explicit evidence, an owner and expiry. Do not reuse a previous check while offline.
4. Put the full institution, location, QR name, source and retrieval time above the action. Name the time “Fetched”, never “Verified”. Ask the donor to compare the bank's recipient with the intended institution, and to stop and check directly if unsure. No trust badge or automatic name-match verdict. Clear sensitive views on background and recheck on return. A server cache can still delay corrections.
5. **Share listing** sends the source URL so later corrections can be seen. Default to this for public results. Direct image export, including “Save for bank app”, creates an irrevocable copy. Enable it only after a separate decision about stale images, required attribution, destination review and provider terms. Explain that a screenshot or reimport from Photos can lose provenance. QRNow cannot recall copies outside the app.

## Incident drill before enabling native display

Simulate a legitimate listing with code A being replaced by a valid-CRC code B while a donor has A open. Also simulate a stale API returning A after removal. The incident owner must be able to block the ID and affected content, suppress old previews and pending exports on the next check, and keep private search working. A user report should immediately hide the row locally and offer a manual provider report. Never claim that submitting a report confirms fraud.

Exercise missing qrContent, unsupported payment despite label, a valid image URL with conflicting data, malicious slug, timeout, stale page race, duplicate IDs, unseen schema and loss of network mid-review. If any path exposes a previously hidden public QR, keep native public display off. Re-enable only after reviewing the source correction and repeating the drill.
