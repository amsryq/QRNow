# Which codes may QRNow keep?

[Back to the plan](../PLAN.md) · [Acceptance examples](qr-cases.json)

Read the [field guide](02_paynet_fields.md) first. Apply structural and CRC checks before profile validation. The [13 variation cases](qr-variations.json) distinguish inspection from eligibility. Specifically classify an otherwise well-formed overlength 59 or an observed format 01 with zero amount as unsupported for reuse. Keep the deviation visible in inspection without truncation or repair. Format 02 with zero amount remains invalid. Sensitive mobile fields trigger a disclosure before sharing, even when the profile permits review.

The parser answers “Can this app safely reproduce the data it read, under our supported profile?” Only the user's bank can evaluate the payment against its network. Don't label anything “verified” on the strength of parsing, a checksum, an acquirer ID or a directory entry.

## Contract for the first release

The recognition function returns four mutually exclusive results. The separate MVP eligibility function narrows static review to `eligible` (no amount) or `fixed` (amount present). Only `eligible` can reach regeneration or handoff. Dynamic and fixed codes are read-only and must never be saved, shared or placed in Recent scans. Apply the same rules at review, on loading older records and immediately before rendering. Return stable reasons for localization. Never attach input strings to errors or analytics.

| Result | Meaning | Permitted actions |
| --- | --- | --- |
| `review` | Supported static domestic code. Includes exact payload, QR name, city, category, amount in sen or null and flags. | Show details and cautions. Apply the MVP eligibility gate before any reuse. Public data needs [additional checks](04_discovery.md). |
| `dynamic` | Recognized dynamic code. Its validity can depend on an acquirer check. | “This QR may expire. Ask for a reusable code or use the original in your bank app now.” No save, regeneration or share. |
| `unsupported` | Unrelated QR or a feature we do not handle. | Name the limitation if known. Suggest using the original with the issuing app. Never navigate to scanned URLs. |
| `invalid` | Truncated, conflicting or malformed data in a recognized format, or wrong checksum. | “We couldn't read a complete payment code. Try another image or ask for the original.” No repair or manual bypass. |

A photo with no decode is a capture failure before this contract. Don't treat a network failure or denied camera as a bad QR. An older saved record that fails a newer check remains deletable and labelled unavailable. Revalidation and app updates must never change the encoded contents.

## Exact parsing sequence

1. **Bound input.** Accept one complete QR payload at a time. For the first slice support printable ASCII only, capped at 2,048 characters as an app limit. Reject replacement characters, line endings, NULs and controls. No trim, case conversion, Unicode normalization or whitespace repair. Compare source bytes when the scanner exposes actual content bytes. QR bitstream segments and error-correction codewords are different from decoded content. Require agreement where comparable. Other scripts in private nicknames are fine. Defer multibyte payment data, including language template 64, until length units, character sets and both scanners have fixtures. Explain unsupported codes without implying they are fraudulent.
2. **Read tag, length, value.** Two ASCII digits each for tag and decimal length 01–99. Consume exactly that many characters in the supported ASCII profile. Use original slices with offsets. Cap work at the input length. Parse 26 and 62 one level down. Inspect ASCII 64 subfields for diagnostics only. Require full consumption per container. Reject duplicate IDs at the same level, short headers, non-decimal lengths, overrun, a non-first 00 or a non-final 63. Identify unrelated links before parsing. Never search for the substring 6304, which can occur inside a name. Ordering of other fields can vary.
3. **Check the original checksum.** Require final 63 of length 04 with four uppercase hexadecimal digits for this profile. CRC-16 with polynomial 0x1021, initial 0xFFFF, no reflection, final XOR 0. Cover the unmodified content through the final literal 6304, excluding only the four checksum digits. Left-pad computed hex to four characters. Check vector `123456789 → 29B1`. Stop on mismatch, even for a dynamic QR. A substituted QR can have a perfectly correct CRC.
4. **Recognize the network and context.** Require format 00 = 02, method 01 = 11 or 12, one 26 template with 26.00 = A0000006150001, a nonblank 26.01 acquirer ID of up to six characters and 26.02 alphanumeric QR ID of 1–28 characters. Accept optional descriptor 26.03 and mobile 26.04 within documented limits. Require 52 four digits, 53 = 458 and 58 = MY. Treat 52 = 0000 as P2P context, never as proof of a particular person. Unknown formats, schemes and additional account templates are unsupported. Missing mandatory fields within the profile are invalid.
5. **Extract read-only fields.** Require nonblank 59 up to 25 and 60 up to 15, both in the supported common character set. City “MY” can be hidden as a placeholder. Check optional 61 is five digits. Never substitute OCR text, directory names or user input for missing 59. Retain 26.01 as data if needed for diagnostics on-device. Don't label it the recipient's bank. Never surface account IDs, mobile numbers or tax identifiers by default.
6. **Handle amounts without floating point.** If 54 exists, limit it to 13 characters, match `^[0-9]+(?:[.][0-9]{0,2})?$`, split once, pad fractional digits right to two, convert to integer sen and require a positive safe integer. Preserve the original spelling. Absent means no amount encoded. Zero is invalid. “98.” is RM98.00 and “0.1” is RM0.10. An amount sets the `amount` flag. Display the amount and direct the user to the original. The MVP does not create a bank copy for these codes.
7. **Apply exclusions before reuse.** Unsupported initially are JomPAY (26.01 = 898989 or 62.90/91), cash-out (52 = 6010), tips and fees (55–57), bills (62.01), customer requests and unrecognized payment tags. For 62 allow nonempty, in-range mobile (02), store (03), loyalty (04), reference (05), customer label (06), terminal (07), transaction purpose (08), merchant tax ID (10) and channel (11) fields only. Treat a request placeholder such as `***` as unsupported. A reference sets `reference`. Show its value privately and warn “This QR contains a reference. Check it is still appropriate before reuse.” Never print the reference as additional card text. Tag 82 is optional and opaque, preserved in full with `integrityPresent`. Accept 16-, 32- or 64-character hexadecimal values in the reuse profile; keep other forms unsupported until their format is understood. Do not calculate, replace or claim to authenticate Tag 82. Revisit every exclusion against consented fixtures.
8. **Decide.** For otherwise supported codes, 12 returns dynamic irrespective of amount, 11 reaches review. Structural errors win over reuse decisions. Keep validation, reuse policy, public eligibility and presentation separate so widening one cannot loosen the others accidentally.

**Source of truth** is the exact decoded string for the accepted subset. Compute derived fields anew whenever read. The only input to the QR encoder is that string. Never serialize parsed fields into a replacement payment payload, regenerate the CRC, remove a reference, change a name or turn dynamic into static. Never silently accept a second QR because the first fails.

## Acceptance evidence and limits

[PayNet's published examples](https://docs.developer.paynet.my/docs/duitNow-QR/integration/QR-generation-specification/merchant-presented-mode/example) were checked independently with the algorithm above. Their CRCs reproduced as 343F, 3A23, B623 and 5DFB respectively. Cases 1–3 should reach fixed-amount review, including the integrity field in case 3. Case 4 is a bill and must stay unsupported even with a good CRC.

[The 40 synthetic cases](qr-cases.json) use invented identifiers. Never submit them for payment. Read each `raw` verbatim, compare `verdict`, then compare every supplied field for review cases, treating flags as a set. Expected totals are 9 review, 2 dynamic, 12 unsupported and 17 invalid. Independently checked checksum relationships with Python's `binascii.crc_hqx`. Many negative cases deliberately have a correct CRC. These are recognition verdicts. Six base cases and six variations are eligible under the narrower MVP policy.

Add property tests for all truncated prefixes, duplicate nested tags, lengths 00 and 99, maximum input plus one, newline suffixes and recomputed-CRC mutations. Confirm bounded completion, no throw, no network, and no accepted input altered by a round trip. A useful regression test saves two names differing only in internal spaces, edits the nickname, reopens the record and checks that original bytes still differ.

### Desktop reproduction check

On 12 December 2026 I used the nine synthetic review strings, QR correction M, a four-module white border, integer module scaling and white padding to 1,024 and 2,048 pixel squares. I also resized each output to 512 pixels with area sampling and JPEG quality 65. Each number below counts exact payload matches out of nine. No real names or bank scans were involved.

| Encoder and decoder | PNG 1024 | PNG 2048 | JPEG from 1024 | JPEG from 2048 |
| --- | ---: | ---: | ---: | ---: |
| Python qrcode 8.2, optimization disabled → ZXing-C++ 2.3.0 | 9 | 9 | 9 | 9 |
| Same encoder → OpenCV 5.0.0 | 8 | 8 | 8 | 8 |
| OpenCV 5.0.0 auto → ZXing-C++ | 9 | 9 | 9 | 9 |
| OpenCV 5.0.0 auto → OpenCV | 8 | 7 | 8 | 8 |
| OpenCV 5.0.0 byte mode, automatic version → either | 0 | 0 | 0 | 0 |
| OpenCV 5.0.0 byte mode, version 10 → ZXing-C++ | 9 | 9 | 9 | 9 |
| OpenCV 5.0.0 byte mode, version 10 → OpenCV | 8 | 6 | 9 | 7 |

On the first forced-byte case, ZXing reported a truncated bit stream. Selecting a sufficiently large version explicitly restored the data. Version 10 was a diagnostic, not a production default. Require the encoder to select a version that fits the actual bytes and correction level. Treat overflow as an error. Dimensions and one desktop reader alone cannot establish compatibility. Use native readers on actual devices and check the received image after chat compression. Never promise a universal scan guarantee.

## References

- PayNet [object definitions, amounts, CRC and acquirers](https://docs.developer.paynet.my/docs/duitNow-QR/integration/QR-generation-specification/merchant-presented-mode/qr-data-object), [ordering and character conventions](https://docs.developer.paynet.my/docs/duitNow-QR/integration/QR-generation-specification/merchant-presented-mode/overview) and [common character set](https://docs.developer.paynet.my/docs/duitNow-QR/integration/QR-generation-specification/merchant-presented-mode/appendix-a).
- PayNet [domestic QR flow](https://docs.developer.paynet.my/docs/duitNow-QR/integration/merchant-presented-QR/domestic-QR) describes checks performed by payment participants, including dynamic validity.
- DENSO WAVE [symbol margin and module guidance](https://www.qrcode.com/en/howto/code.html/index.html).

