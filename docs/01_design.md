# QRNow on a phone

Use midnight blue and pine for favorite shortcuts. Repeat the rounded QR finder
shape in fine lines on one corner. Keep the rest of the library quiet.
The nickname is for recognition. Always show the original encoded name and
provider in review, before a bank is chosen.

```
Original                  Revised
brand      recent         QRNow          history
Saved                     search          filter
search                    Favorites
four filters              [Kak Long] [Kopi Pagi]
category     sort         Saved QRs        sort
favorites                 avatar   name        >
                          provider or location
                          Saved   Add QR   Discover
```

The original takes three rows to narrow a list before anyone can tap a
recipient. Put category and type in one sheet, keep sort with the list,
and let a search flatten both groups. Left-align names across the library.
Only center the navigation and the share preview.

## Foundation

Use paper #FFFFFF, ink #14213D, secondary #56657C, action blue #2156D8,
mist #F2F4F7 and line #E5EBF2. Reserve saturated blue for primary actions. Never use a color alone to distinguish bank accounts.

Use Plus Jakarta Sans with a heavy wordmark, bold headings and names,
and medium supporting text. See [src/theme/tokens.ts](../src/theme/tokens.ts) for sizes in logical units.
Use 20 units at the edges, 12 between shortcuts and at least 44 for taps.
Allow the list to scroll behind a floating pill navigation bar with safe area padding.
Keep favorites in a swipeable row of compact 128–148 unit shortcuts.

Use neutral avatars throughout the list. Show the provider when known
and the city otherwise. In review, use a checked button to switch between
saved QRs. Only the bank app chooser uses the official app icons. Keep each icon and
label together, icon above name, in a borderless horizontal row.
Hide scrollbars for both rows and use horizontal scroll views.

## Native handoff

Share the data and tokens. Map horizontal groups to View layout with
flexDirection row, paints to style.background, and type to Text props.
Use bundled SVG Image assets and local font files registered for each weight
(or system fonts with the same hierarchy). Use bundled outline SVGs, a native
TextInput, scrolling list, native bottom sheets and safe area insets. Keep dismissal,
focus return and reduced motion behavior. All recipients, bank actions and QR
images are examples. The appearance preference, saved library and scan history
persist locally. Each scan has its own history event and resolution status.

## Appearance and bank icons

Default to System and follow changes through React Native useColorScheme on native.
Light and Dark override it. Preserve the white background under QR images.
The app icons bundled for this app come from the Malaysian App Store
listings for [MAE](https://apps.apple.com/my/app/id1481028763),
[CIMB OCTO MY](https://apps.apple.com/my/app/id1591184221),
[RHB Mobile Banking](https://apps.apple.com/my/app/id1440953606),
[MyPB](https://apps.apple.com/my/app/id6446102283),
[HLB Connect](https://apps.apple.com/my/app/id1446719260),
[BIMB Mobile](https://apps.apple.com/my/app/id6670779902),
[AmOnline](https://apps.apple.com/my/app/id1514166708),
[UOB TMRW](https://apps.apple.com/my/app/id1239716055),
[GXBank](https://apps.apple.com/my/app/id6454673510) and
[Boost Bank](https://apps.apple.com/my/app/id6468943740).
