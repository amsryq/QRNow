# QRNow · Find the right DuitNow QR again

Product and delivery plan · 14 December 2026

QRNow helps people in Malaysia open a received DuitNow QR in their banking app and find it again months later. The first use should work even if the person never saves a recipient. The bank handles recipient confirmation, authorization and payment. QRNow never infers a payment outcome.

## MVP

**Scan or choose a photo → check the name → tap a bank.** Saving and organizing the QR are optional. Someone in a checkout queue can leave QRNow immediately and come back days later.

| MVP release scope | Post-MVP scope |
| --- | --- |
| Camera, single-photo picker, validation, bank chooser, temporary gallery handoff and cleanup | Additional banks and iOS as each passes device checks |
| Offline Saved library, nicknames, search, edit, delete, duplicate detection and clean image sharing | Favorites, richer tags and categories, sorting, themes and captions |
| Recent scans, a dismissible review prompt and optional phone contact links for multiple QRs | Discover, public bookmarks, additional providers and optional encrypted transfer |

This table defines release scope, not implementation status. The repository already contains an Android-first experiment with a saved library, Recent scans, camera and photo import, MAE handoff, QR image export, contact linking, favorites, themes, and source-link Discover search/bookmarks. These code paths still need the release checks in [docs/05_phase_1.md](docs/05_phase_1.md). iOS native functionality and public QR display/export are not implemented.

Keep the first release free, without ads, accounts or subscriptions. Personal features work on-device without a QRNow server. Opening a bank or public listing can require connectivity. Explain that losing the device or uninstalling the app can lose local data.

## 1 · Prove the handoff first

Start with a physical Android phone and MAE. Compare a consented original QR with its regenerated PNG at the bank's recipient review screen. Stop before payment. Then try CIMB OCTO and RHB. These are test targets. Only advertise combinations validated on a real device. Keep platform-specific work isolated and test iOS on a Mac and physical device before promising parity.

1. Decode the selected code, validate it and render the exact payload on white. Decode the final PNG again and require an exact match.
2. Show the encoded name and QR provider alongside the user's bank choices. Explain before handoff that QRNow creates a temporary gallery copy, which may sync to a photo service. Keep bank selection one tap from review in the normal path.
3. When the user selects a bank, record an eligible unsaved scan locally before leaving QRNow. Create a new gallery image, track its exact identifier for cleanup, wait until it is available, then open the selected banking app. Never alter the source photo.
4. The user opens the bank's gallery scanner and selects the QR. Aim for the newest position. The bank controls its picker, ordering and review. Verify the recipient and amount there.
5. Clean up only QRNow's temporary copy, independently of whether the user returns or organizes the scan. Give the user time to select it. Test a bounded cleanup delay and retry outstanding work at the next opportunity. Never delete an explicit export, original photo or unrelated file.

**Release gate.** Test indexing delays, gallery ordering, unavailable banks, denied permissions, storage failures, slow selection, cancellation, background restrictions, process death and a user who never returns. Measure the actual cleanup window per platform. If reliable temporary handling is unavailable, explain the limitation and offer an explicit **Save image** fallback with manual removal guidance. Never silently leave a permanent copy. A failed launch must offer retry and cleanup. Record device, OS, bank and outcome only.

## 2 · Scan, save or share

Use a favorites-first layout without a layout switcher. See [01_design.md](docs/01_design.md) for the visual hierarchy. Open on Saved without permission prompts. Keep **Add QR** centered at the bottom and **Recent scans** with a pending count in the header. Reserve public QR display for a later release. Use bottom sheets for review and actions, short transitions and reduced-motion support.

**Add QR** offers **Scan QR** and **Choose photo**. A denied camera still leaves the system photo picker available. Never scan the gallery in the background. Discard the source image after decoding without deleting the user's original.

| Scan result | Behavior |
| --- | --- |
| New reusable QR | Show a compact QR preview, name in QR, meaningful city and provider. Put **Open your bank app** immediately below. Offer **Save to library**, **Link contact or add details**, **Keep in recent scans** and **Share** independently. |
| Exact saved payload | Show **Already saved**, the current nickname and encoded name. Offer bank handoff, edit or share. Preserve the existing record, notes and contact. A changed photo or nickname makes no difference. |
| Exact pending payload | Open the existing recent scan. Keep one entry per exact payload. |
| Same name, different payload | Keep separate codes. Show provider, city and distinguishing labels. Never merge or overwrite by name. |
| Multiple codes | Freeze the frame and show numbered regions, including unsupported ones. Require selection or a closer crop. |
| Dynamic QR | Show the read-only temporary QR sheet described below. |
| Amount-bearing static QR | Exclude from MVP reuse and bank handoff following the reported device test. Direct the user to the original. Never remove or modify an embedded amount. |
| Bill, unsupported format, damage or failed read | Give a specific reason and a next step. A bad checksum blocks recipient previews. Offer retry or another photo. No OCR reconstruction or upload. |
| Cancel or failed write | Closing an ordinary draft discards it. Keep a failed write available for retry and preserve the previous library. Confirm success only after commit. |

### QR eligibility and provider

Use the [PayNet field guide](docs/02_paynet_fields.md), [QR acceptance contract](docs/03_duitnow.md), [40 synthetic cases](docs/qr-cases.json) and [12 variations](docs/qr-variations.json). Validate structure and checksum before inspection. Preserve the exact decoded string, normalize only the search index and revalidate saved codes before use. Keep invalidated records deletable. Preserve the existing reference and sensitive-field warnings.

Determine static or dynamic from the initiation method independently of the amount. The MVP supports reusable domestic DuitNow codes without a payment amount. Omit amount placeholders on ordinary saved cards. The narrower product rule above supersedes earlier reuse recommendations for amount-bearing static codes. Keep parser recognition separate from product eligibility and add regression coverage for this distinction before native release.

Map the encoded acquirer ID to a known participant locally. Label it **QR provider** because it may be a bank, wallet or intermediary. Show **Unknown** for an unmapped ID. Never use the provider to select the user's paying bank, infer account ownership or link a contact automatically.

### Temporary QR

For an otherwise valid dynamic QR, show available fields only. Lead with the amount when present, then name in QR, QR provider and city. Explain that QRNow cannot check current validity. Advise using the original in the banking app or requesting a fresh code. Offer **Try another QR** and suggest requesting a reusable QR for future use.

No countdown, conversion to static, regeneration, gallery handoff, saving, contact linking, sharing or Recent scans entry for dynamic codes.

## 3 · Recent scans

Recent scans is a local inbox for reusable codes the user has yet to organize. It contains no payment status or transaction history.

| Event | Result |
| --- | --- |
| Choose **Keep in recent scans** or hand an unsaved QR to a bank | Store the exact payload and scan time before leaving. Explain this behavior on review. A repeated scan must not create another row. |
| Close a draft, share once, or open a saved QR | No automatic inbox entry. Sharing alone leaves no scan history. |
| Reopen or resume QRNow with one newly pending scan | Show **Save this scan?** with recipient details, **Save to library**, **Link contact or add details** and **Not now**. |
| Reopen with several pending scans and at least one new one | Show one **Review recent scans?** sheet with a count, **Review scans** and **Not now**. |
| Dismiss or choose **Not now** | Keep entries accessible from the header. Suppress repeat prompts until another new scan is pending. Never interrupt an active sheet. |
| Save or discard | Remove the pending entry after a successful save or explicit discard. A failed save keeps it recoverable. |

Persist pending entries and prompt state across restarts. Retain entries until saved or discarded. The queue must work without a bank callback. Its lifetime is independent of the temporary gallery copy. Never label a scan paid or assume why someone reopened QRNow.

## 4 · Find and organize a recipient

Save with one tap using the encoded name by default. A private nickname never replaces **Name in QR**. Keep private notes, keywords and categories optional and editable after saving. Search locally over these fields, contact name, provider and city. Normalize case, whitespace and punctuation for matching. Require every query token. Rank exact nickname, exact QR name, prefixes and other matches, then newest saved and stable ID. Preserve original scripts and diacritics. Test Malay names, apostrophes, A/L, A/P, Chinese and Tamil aliases.

Use the native phone contact picker only on request. Link the selected contact to one or more QRs without importing the address book or creating a separate QRNow contacts directory. Keep an independent record per code. Show the linked person's available QRs by provider and distinguishing label above the paying bank chooser. Switching must update the exact payload and displayed details together. If access disappears, retain the QR and allow relinking. Unlinking or deleting a QR never changes phone contacts.

Preserve search and scroll position on return. Offer clear search on no matches. Support deletion with confirmation and brief Undo, without a long-lived trash folder. Explain that copies in Photos and chats remain. Avoid artificial library limits. When favorites ship, show them above the rest and provide a filter. Recently used sorting may reflect opening, sharing or exporting, never assumed payments.

### Share without saving

Preview the final image with the encoded name and a reminder to check the bank recipient. Keep quiet margins and a white symbol background. Never include private labels, contact details, notes or keywords automatically. Validate the final PNG by decoding it again. Test a received chat image on the target phone. Later decoration can add sizes, color outside the symbol and a one-time caption clearly distinguished from a bank reference. No logo overlays or editable payee.

## 5 · Discover after MVP

Start with donation listings from sedekah.je. Design the public directory to support other purposes, providers, categories, filters and eligibility rules. Start with direct provider queries. Keep search separate from Saved and never send private queries or contacts to a provider.

Offer submitted search, state and Masjid / Surau filters, source attribution and links to the original listing. No location prompt. A public bookmark points to the current listing and remains distinct from an offline personal QR. Public QR display and export require the [Discover release checks](docs/04_discovery.md), including source approval, freshness, reporting, withdrawal and incident handling. Fall back to source links whenever those checks fail. Keep public sharing separately gated.

## Release checks

1. **Bank handoff.** Pass the device checks above before committing to a temporary gallery promise.
2. **Offline library.** In airplane mode, import a screenshot, name it Kak Long, delete the source manually, restart, search “kak” and export. Check camera denial, duplicates, lookalikes, contact loss, corruption, deletion and failed writes.
3. **Interrupted use.** Leave for a bank, kill QRNow and reopen days later. Verify one review prompt, no repeat after dismissal, correct multi-scan behavior and cleanup independent of review. Confirm that sharing once and inspecting dynamic codes leave no pending entries.
4. **Privacy and accessibility.** Verify exported pixels, private metadata exclusion, local-only search, translations and accessibility. Keep personal payloads, names, screenshots and bank details out of logs.

The [Android status and checklists](docs/05_phase_1.md) provide implementation background. Where older documents differ on scope, history, contacts, amounts or cleanup, follow this plan and reconcile the corresponding contracts and fixtures before implementation.

### Language and access

Prepare English and Bahasa Melayu strings from day one. Follow device language with English fallback. Have a Malaysian speaker review payment wording before release. Example pairs include “Name in QR” / “Nama dalam kod QR”, “Only visible to you” / “Hanya anda boleh lihat”, and “Check the recipient and amount in your bank app” / “Semak nama penerima dan jumlah dalam aplikasi bank anda”. Test large text, high contrast and spoken labels for name, amount and actions. Never read the raw payload to a screen reader.
