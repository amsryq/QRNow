# Interface

## Browser interface

[Web controls](../web/screens/LibraryScreen.tsx) use React DOM and a centered mobile layout up to 480 CSS pixels wide. Share the palette, spring tokens, icons, avatars and translations with Android. Respect reduced motion and safe areas. On web, saving an image or sharing a saved card counts as use for sorting. The browser file picker accepts one photo at a time. Keep contacts, payment shortcuts and gallery cleanup out of browser actions.

## Saved and Charity

[App.tsx](../src/app/App.tsx) opens on Saved. Keep the private search and Charity query separate. Saved filters local records. Submitting a [Charity search](charity.md) sends the query to sedekah.je.

Build filter controls with [FilterChip](../src/ui/components/FilterChip.tsx) on top of the shared [Chip](../src/ui/components/Chip.tsx). Saved combines search and sorting with Personal and Business filters. Select one to show matching payees, or tap it again to show all payees and bookmarks. Charity uses Type and State dropdown chips and a Near me toggle. Keep the sedekah.je credit and its privacy dialog below the chips. Recent scans uses [ConnectedTabs](../src/ui/components/ConnectedTabs.tsx). Start fresh results at the top and preserve the scroll position when loading more. Saved and Charity scroll behind the [floating dock](../src/features/library/LibraryDock.tsx). Leave enough bottom padding inside the list for the last row to scroll clear of the fade.

Save payee on an unsaved scan and Save in Recent scans save directly with the encoded name and suggested category, or add directly to an existing payee when the encoded QR name strongly matches one of its saved QRs, then open the saved card on the payee page. The split menu on Save exposes Save as new payee, adding to another existing payee via [PayeePickerSheet](../src/features/payees/PayeePickerSheet.tsx), saving directly to a phone contact (creating and linking a new payee, or adding to the payee already linked to that contact), and Edit details first ([Save payee](../src/features/payees/PayeeSheet.tsx)). When adding a QR from an existing payee page, Save payee saves directly to that payee. Use Edit payee to change the category for all of a payee’s QRs. Edit QR remains available for bank and display name changes.

Keep favorites easy to reach. When two QRs belong to one payee, show enough detail to distinguish them. Switching QRs must update the preview, provider, warnings and actions together. A nickname helps users find a payee. Keep the encoded name visible during review.

Open the [payee page](../src/features/payees/PayeePage.tsx) from Saved or Contacts. Keep payee metadata still when switching cards. Show a connected bank selector for multiple QRs and Add another QR for one. Use the display name or encoded name to distinguish repeated or unknown providers. Avoid numbered labels and checksum tags. Keep the bank shortcuts and temporary gallery notice together above management actions. Edit changes the owner. Move QR transfers only the front code. Confirm deletion of a payee separately from deleting one QR.

Review unsaved eligible scans in a compact sheet. Dismiss leaves the scan out of Saved. Save payee uses a split button to save in one tap (creating a new payee, or adding directly to a matched existing payee) and lets users override via the menu to pick another payee, save directly to a phone contact, or edit details first, then opens the saved card in the deck. Keep fixed and temporary codes on the restricted review path.

## Sheets and pickers

Use the [shared bottom sheet](../src/ui/components/BottomSheet.tsx) for review and actions. Request camera, photo or contact access when the user chooses that source. Keep the editor mounted while the contact picker is open so cancellation preserves unsaved edits. Hide covered sheets from accessibility traversal and expose the `close-sheet` ID only on the top sheet.

The photo grid shows accessible images newest first and refreshes when QRNow returns to the foreground. The **Browse all photos** chip lets users choose an image outside the grid. If gallery access is denied, QRNow opens the Android picker directly.

Use `SheetScrollView` for the primary vertical list in a sheet or picker. A downward drag scrolls the list to the top, then pulls the sheet down in the same gesture. Only the distance past the top counts toward dismissal. Dragging down on the header or backdrop works at any scroll position. Tapping the backdrop also dismisses the sheet.

Keep the QR background white in both themes. Use [useRenderedQr](../src/features/qr/useRenderedQr.ts) for preview ownership. Release the previous preview when replacing it or closing the view. Never expose the raw payload as a spoken label.

Distinguish the recipient's provider badge from the payer app icon. Show a label with each icon. Follow the [bank app guide](bank-apps.md) when adding a shortcut.

## Appearance and language

Use [MenuListRow](../src/ui/components/MenuListRow.tsx) for rows with secondary actions. A tap opens the item. A long press centers the menu horizontally on the touch and keeps it inside the safe area. Keep equivalent actions available from the detail view. The [shared menu](../src/ui/components/AnchoredMenu.tsx) also handles split button actions, Back and outside taps.

Group related header shortcuts with `IconButtonGroup`. Give each icon a localized label and a separate target of at least 48 dp. Use the [motion tokens](../src/ui/theme/motion.ts) for native springs and timed exits. With reduced motion enabled, apply the final state immediately.

Build controls with NitroUI. Keep circular and pill controls round while pressed or held; use the state layer and scale for press feedback instead of morphing their corner radius. The [split button](../src/ui/components/SplitButton.tsx) places the menu in the overlay host and uses native spring interpolation. The [progress ring](../src/ui/components/ProgressRing.tsx) uses Android Material's retreat animation and switches to a static arc for reduced motion. Keep the language preference key `malay` in the existing appearance preferences so upgrades preserve the selection.

Android fragment transitions require animation resources. Edit [stack motion](../src/app/navigation/motion.ts) and run `bun scripts/sync/navigation.mjs` to regenerate them. Predictive back uses the stack transition callback.

Use [theme tokens](../src/ui/theme/tokens.ts) for colors, type and spacing. System follows device appearance. Check explicit Light and Dark overrides as well. Respect the [motion preference](../src/ui/components/MotionPreference.tsx) when adding transitions.

Add English and Bahasa Melayu copy together in the [message catalog](../src/i18n/messages.ts). Check long names, large text and TalkBack. Test picker cancellation and sheet dismissal as well as the successful path. Use [Maestro comparisons](android-testing.md#maestro-screenshots) for layout changes.

## Icon sources

The Charity credit follows the [sedekah.je header](https://sedekah.je/). It uses the site's [mosque](https://sedekah.je/masjid.svg) and Jakarta lettering at weight 800 with −0.035em tracking. The bundled wordmarks use the site's light and dark colors.

[Name avatars](../src/ui/avatars.ts) use the normalized display name to select the shape, color, gaze and tilt on device. Show the artwork on a transparent background. The shapes are adapted from [Winkfold](https://winkfold.dev/) Bauhaus (`@winkfold/avatars` 2.7.0, [MIT license](../src/assets/winkfold/LICENSE)). The [asset loader](../src/native/assets.tsx) decodes each body and eye layer once and shares it across names. Keep the display name visible because avatars can repeat.

The original bank icons came from the Malaysian App Store listings for [MAE](https://apps.apple.com/my/app/id1481028763),
[CIMB OCTO MY](https://apps.apple.com/my/app/id1591184221),
[RHB Mobile Banking](https://apps.apple.com/my/app/id1440953606),
[MyPB](https://apps.apple.com/my/app/id6446102283),
[HLB Connect](https://apps.apple.com/my/app/id1446719260),
[BIMB Mobile](https://apps.apple.com/my/app/id6670779902),
[AmOnline](https://apps.apple.com/my/app/id1514166708),
[UOB TMRW](https://apps.apple.com/my/app/id1239716055),
[GXBank](https://apps.apple.com/my/app/id6454673510) and
[Boost Bank](https://apps.apple.com/my/app/id6468943740).
