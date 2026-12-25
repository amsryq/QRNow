# Interface

## Saved and Charity

[App.tsx](../src/App.tsx) opens on Saved. Keep the private search and Charity query separate. Saved filters local records. Submitting a [Charity search](charity.md) sends the query to sedekah.je.

Keep favorites easy to reach. When two QRs belong to one payee, show enough detail to distinguish them. Switching QRs must update the preview, provider, warnings and actions together. A nickname helps users find a payee. Keep the encoded name visible during review.

## Sheets and pickers

Use the [shared bottom sheet](../src/ui/primitives/BottomSheet.tsx) for review and actions. Request camera, photo or contact access when the user chooses that source. Keep the editor mounted while the contact picker is open so cancellation preserves unsaved edits.

Keep the QR background white in both themes. Use [useRenderedQr](../src/app/useRenderedQr.ts) for preview ownership. Release the previous preview when replacing it or closing the view. Never expose the raw payload as a spoken label.

Distinguish the recipient's provider badge from the payer app icon. Show a label with each icon. Follow the [bank app guide](bank-apps.md) when adding a shortcut.

## Appearance and language

Use [theme tokens](../src/theme/tokens.ts) for colors, type and spacing. System follows device appearance. Check explicit Light and Dark overrides as well. Respect the [motion preference](../src/ui/primitives/MotionPreference.tsx) when adding transitions.

Add English and Bahasa Melayu copy together in the [message catalog](../src/theme/messages.ts). Check long names, large text and TalkBack. Test picker cancellation and sheet dismissal as well as the successful path. Use [Maestro comparisons](android-testing.md#maestro-screenshots) for layout changes.

## Icon sources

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
