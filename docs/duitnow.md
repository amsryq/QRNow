# DuitNow eligibility

Use [eligibility](../src/domain/duitnow/eligibility.ts) to decide whether a private QR can be saved, shared or opened in a bank app. A decoded image or a matching checksum alone cannot answer that question.

| Result | Single-scan behavior |
| --- | --- |
| `eligible` | Record the scan. Allow saving, image sharing and bank handoff. |
| `fixed` | Show the encoded amount and retain the scan for review. Disable reuse. |
| `dynamic` | Retain the scan for review even when it includes an amount. QRNow cannot check expiry. Disable reuse. |
| `invalid` | Reject malformed input, a failed checksum or invalid required data. |
| `unsupported` | Reject unrelated content and features outside the supported profile. |

For photos with several codes, see [scan history](architecture.md#scan-history-and-saved-qrs). [Charity](charity.md) has separate rules for displaying public codes and opening a matching wallet.

## How the parser decides

1. [Read](../src/domain/duitnow/reader.ts) accepts 1 to 2,048 printable ASCII characters. It treats a URI scheme as unrelated. It rejects empty values, duplicate paths and fields that extend past their container. It parses nested fields in `26`, `62` and `64`.
2. The first field must be `00`. The last must be `63` with four uppercase hexadecimal digits. Calculate CRC-16 with polynomial `0x1021` and initial value `0xFFFF` over the original text through the final `6304` header. A value can itself contain `6304`. Use the parsed offset.
3. [Inspect](../src/domain/duitnow/inspection.ts) extracts [fields](paynet-fields.md), flags sensitive data and records deviations. It converts the amount to integer sen. It keeps the original string intact.
4. `recognize` checks the profile. It returns `review` for supported static codes and `dynamic` for method `12`. `eligibility` splits `review` into `fixed` for a positive amount and `eligible` for no amount or an accepted zero.

## Compatibility rules

- QRNow accepts formats `01` and `02`. A zero amount is valid only in format `01`. An amount may have up to 13 characters and up to two fractional digits.
- A name longer than 25 characters, a nonstandard postcode and a bill number in `62.01` raise deviations. None alone prevents reuse. Preserve the full name and payload.
- Field `82` accepts 16, 32, 40 or 64 hexadecimal characters. Inspection flags length 40. QRNow checks the shape only.
- Reject JomPAY acquirer `898989`, fields `62.90` and `62.91`, cash-out category `6010`, entry prompts such as `***` and fields outside the allowlist. A supplied reference in `62.05` alone does not make a QR dynamic.

Recheck the original string immediately before handoff. A nickname, a normalized search term or a matching account identifier must never replace it.

## Regression tests

Run `bun test tests/duitnow.test.ts`. The [cases](../tests/fixtures/qr-cases.json) and [variations](../tests/fixtures/qr-variations.json) record recognition results. A fixture with `review` still needs the amount check. The [tests](../tests/duitnow.test.ts) assert both decisions and check the exact string passed to the native adapter. Never submit fixtures to a bank.
