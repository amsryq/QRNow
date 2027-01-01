# Charity

The Charity tab uses the internal route `Discover`. A bookmark stores public listing details so QRNow can look up the institution again. Keep bookmarks separate from private saved QRs. Sharing a listing sends its source URL.

## What leaves the device

[Directory search](../src/features/discover/useDirectorySearch.ts) sends the submitted search and filters to [sedekah.je](https://sedekah.je/docs). Opening Charity loads the first page of both mosques and surau with All selected. Switching back to the tab preserves the current results. Changing a filter refreshes the list immediately unless there is unsubmitted search text. Keep Saved search independent. Never send private payee names, contact lists, QR history or device coordinates. Keep queries and response bodies out of logs.

- [Page requests](../src/features/discover/directory.ts) use `/api/institutions` with `mode=page`, a category, page number and limit of 30. The client omits blank search and state values and sends no credentials.
- Near me requests approximate foreground location. It uses `mode=markers` with the same public filters. The device ranks public coordinates and retains up to 30 nearest matches. Listings without coordinates cannot appear in this list.
- The search timeout is 10 seconds for pages and 20 seconds for markers after location lookup. Ignore results from cancelled requests. On HTTP 429 the client uses `Retry-After` or defaults to 60 seconds.

## Web requests

The [web server](../web/build.ts) accepts GET requests at `/api/institutions` and forwards only category, mode, page, limit, search and state to the fixed sedekah.je endpoint. The hosting server can see those public search terms. Disable query logging and caching for this route at any reverse proxy. Forward HTTP status and Retry-After, omit cookies and credentials, and reject redirects. The service worker caches only the app shell. Browser and Android clients share response validation, local distance ranking and listing refresh checks. Web users can view a verified listing QR, bookmark it or share its source URL.

## Opening a listing

[Response parsing](../src/features/discover/directoryResponse.ts) accepts only `masjid` and `surau` listings. Build the URL on `https://sedekah.je` with the category and one slug of at most 240 lowercase ASCII letters, digits or hyphens. Reject duplicate valid IDs within a page. Never open a URL supplied as an arbitrary response field.

The [listing sheet](../src/features/discover/ListingSheet.tsx) refreshes the original page for a search result. For a nearby result or a reopened bookmark, it searches page one by public name, category and state. Check the ID, URL, name, state and city. Compare the exact payload when the original result remains in memory. A stored bookmark has no previous payload to compare.

Hide the QR when the listing changes or disappears. A listing can move between pages. Hide the preview on background and refresh on return. A matching response may still come from a stale cache.

## Payment actions

[donationQr](../src/features/discover/listings.ts) checks the returned content independently of the provider's payment label. Missing or unrecognized content leaves the source link available.

- Only [eligible DuitNow codes](duitnow.md) get the general bank picker.
- Fixed, dynamic and some partially supported DuitNow codes can appear for scanning. ToyyibPay codes can also appear for scanning.
- Boost and Touch 'n Go codes can open only the matching wallet.

Run `bun test tests/features/discover/directory.test.ts` after changing search, parsing or refresh behavior. The [release checklist](release.md#public-donation-codes) covers withdrawal and stale responses before public distribution.
