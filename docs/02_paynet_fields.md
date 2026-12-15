# DuitNow QR field guide for QRNow

**Yes, a recipient label is normally recoverable without contacting a bank.** The domestic merchant-presented format used for shops and personal receiving codes requires a name in tag 59. That is often enough to suggest a title. It may be a username, trading name, abbreviation or name padded with spaces. The QR does not establish the current account holder. Ask “What do you call them?” and index both answers privately.

[Back to the plan](../PLAN.md) · [Parser and reuse rules](03_duitnow.md) · [Test cases](qr-cases.json)

## How to read one

A decoded code contains a sequence of two-digit IDs, two-digit decimal lengths and values. A dot below means “inside the value of”. It is not part of the encoding. The same numeric ID can mean entirely different things in different containers. These fragments illustrate [PayNet's personal receiving example](https://docs.developer.paynet.my/docs/duitNow-QR/integration/QR-generation-specification/merchant-presented-mode/example).

| Fragment or path | Read it as | What QRNow can say |
| --- | --- | --- |
| `00 02 02` | ID 00, length 2, value 02 | Payload format 02. Not the version of the printed QR matrix or the documentation. |
| `01 02 11` | Method 11 | Static. Still inspect amount and references. |
| `26 41 …` | 41 characters of nested data | Read another set of ID-length-value fields within this boundary. |
| `26.00` = `A0000006150001` | Malaysian application identifier | Candidate for the Malaysian scheme. Other fields still matter. |
| `26.01` = `501664` | Acquiring participant code | Affin Bank in PayNet's table. The payer can use a different bank. |
| `26.02` | Identifier assigned by that acquirer | Keep opaque, including leading zeros. |
| `52 04 0000` | P2P category | Suggest “Personal”. |
| `53 03 458` and `54 05 10.00` | Currency and amount | **RM10.00 encoded, despite being static.** |
| `58 02 MY`, `59 09 AUSERNAME`, `60 05 BANGI` | Country, name and city | Suggest “AUSERNAME”. Offer a private nickname such as “Kak Long”. |
| `63 04 3A23` | Four hex check digits | The data passes the checksum. This says nothing about who placed the sticker. |

Only 00 first and 63 last are fixed positions at the root. Do not depend on a fixed prefix longer than the format field or find “59” with a regex. A terminal ID or a name may contain those digits. Read [PayNet's ordering rules](https://docs.developer.paynet.my/docs/duitNow-QR/integration/QR-generation-specification/merchant-presented-mode/overview).

## What is extractable

This inventory follows the [PayNet merchant-presented QR data object tables](https://docs.developer.paynet.my/docs/duitNow-QR/integration/QR-generation-specification/merchant-presented-mode/qr-data-object). Lengths below are limits on values, excluding each field's four-character header. Optional fields can be absent. Extracting a field, using it for search and permitting a code to be shared are three different decisions.

| Path | Meaning and constraints | Suggested treatment |
| --- | --- | --- |
| 00, 01 | Required two digits each. Format 02. Method 11 static or 12 dynamic. | Keep independent of amount. See observed 01 format below. |
| 26, 27 | Account template up to 99. PayNet reserves 27. | Parse 26. Flag unfamiliar or multiple routes. Never pick a plausible account by scanning all strings. |
| 26.00, .01, .02 | Required AID 14, acquirer up to 6, QR ID up to 28 alphanumeric. | Optional acquirer label from a dated offline lookup. Store IDs as strings. No inferred bank account number or personal ID. |
| 26.03 | Acquirer-issued merchant descriptor up to 20. | Optional secondary search term after checking for placeholders or private IDs. Never supersedes 59. |
| 26.04 | Merchant mobile up to 15. | Sensitive. Hide by default. No automatic contacts match. |
| 52 | Required four-digit category. 0000 P2P, 6010 cash-out. | Classification hint. Do not deduce charity status or ownership. |
| 53, 54 | Required currency (458 MYR), optional amount up to 13. | Show exact amount. Absent can prompt entry. Encoded zero is a deviation under current rules. Never infer recurring intent. |
| 55, 56, 57 | Tip prompt (01), fixed fee (02 with 56, up to 13), percentage (03 with 57, up to 5). | Show separately from amount. 0.06 in 57 means 0.06 percent. Defer reuse. |
| 58, 59, 60, 61 | Country MY, required name up to 25, required city up to 15, optional five-digit postcode. | Index name and city. MY in city can mean unavailable. Keep postcode as text. No derived home location. |
| 62 | Additional information container up to 99. | See below. Child fields can change the meaning of reuse. |
| 64.00, .01, .02 | Optional alternative-language container up to 99. If present, two-character language and alternate name up to 25 are required. Alternate city up to 15 optional. | Index both scripts when supported. No guessing or automatic translation. |
| 82 | Optional integrity data. PayNet's table lists 99, but examples 3 and 4 actually contain 64 and 32 characters. | Preserve opaque bytes. The initial reuse profile accepts 16- and 64-character hexadecimal values; other shapes remain unsupported. Do not assume the value is a SHA-256 digest or treat its presence as trust. |
| 63 | Mandatory final CRC. | Check received content before interpreting it for use. Never repair a failed code. |

### The easily missed fields inside 62

Each of 01 through 08 can hold up to 25 characters. A literal `***` can request entry by the banking app. Distinguish that from a missing value and a supplied value.

| Child ID | Encoded meaning | Why it matters |
| --- | --- | --- |
| 01, 02 | Bill or invoice number, mobile | A specific bill may not be reusable. This mobile has a different context from 26.04. |
| 03, 04 | Store label, loyalty number | Store may distinguish branches. Loyalty can identify a customer. |
| 05, 06 | Reference, customer label | Could be a transaction or consumer identifier. A reference does not imply a dynamic code. |
| 07, 08 | Terminal, transaction purpose | Useful for disambiguating tills or purposes. An export caption is separate from the bank's reference and purpose. |
| 09 | Requested customer details, up to three distinct letters A, M, E | Address, mobile and email **requests**. These are not the actual details. QRNow should collect none. |
| 10 | Merchant tax ID up to 15 | Keep out of search, logs and visible card text. |
| 11 | Channel, up to three characters | For three positions decode medium, transaction location, attendance. For example 521 denotes web, remote, unattended. It cannot tell whether QRNow got the image from WhatsApp. |
| 90, 91 | Ref-1 up to 20, Ref-2 up to 30 | JomPAY requires Ref-1. Never reclassify a bill as a personal transfer just because it has a name. |
| 92 | Coordinates up to 35 in one row of PayNet's table | Another row overlaps 92 with reserved IDs. Keep opaque pending clarification. Never auto-pin a location. |
| Other reserved values | Network extensions | Preserve exact input in memory and classify as unsupported until understood. |

## What actually varies in public codes

On 12 December 2026 I sampled three pages of the public sedekah.je mosque and surau endpoint, [page 1](https://sedekah.je/api/institutions?category=masjid%2Csurau&page=1&limit=100), [page 11](https://sedekah.je/api/institutions?category=masjid%2Csurau&page=11&limit=100) and [page 21](https://sedekah.je/api/institutions?category=masjid%2Csurau&page=21&limit=100). The first page is the same slice used in the [discovery notes](04_discovery.md). The API returned 300 distinct listing IDs. For 282 rows, qrContent began with 0002, parsed structurally, had a matching CRC, Malaysian AID, MY and 458. The remaining 18 were outside this sample of payloads. Counts below are per listing, not per unique payload. No real payloads were saved to this project.

| Observation among those 282 | Implication |
| --- | --- |
| All 282 had 59 and 60. Only 128 names matched the institution after trimming and lowercasing. 78 names occupied exactly 25 characters. 21 had outer whitespace. | A title is feasible. Search a trimmed copy and preserve raw spaces for CRC and sharing. A full field might have been shortened. Never guess missing letters. |
| 94 cities were MY. 112 matched the directory city after simple cleanup. 152 included postcodes. | Directory city and payment city are independent. Do not fill a placeholder by modifying the QR. |
| 277 had format 02. **Five had format 01, method 11, P2P category and an explicit zero amount.** The only five amount fields in this sample were those zeros. | Recognize an observed variant separately. Do not silently delete 54, rewrite 00 or tell someone they will pay RM0.00. No evidence here establishes its origin or bank acceptance. |
| Two format-02 names measured 33 and 46 characters. | Accept the length for structural inspection, report a profile deviation and keep the entire value. Never truncate it to “fix” a code. |
| 17 carried P2P category. Every method was static. | A donation listing can encode a personal destination. This sample cannot estimate dynamic-code prevalence or typical bank-issued family QR behavior. |
| 143 had descriptors. 27 had phone-like values in 26.04. | Even a perfectly clean QR can disclose a phone number to anyone who decodes it. A hidden label does not redact the code. Warn before sharing. |
| 122 carried 62. Store labels occurred 115 times, references 105, terminals 88 and bills 5. Nine carried 82, all 64 hex characters. | Model the individual children. Rejecting everything with 62 would discard useful codes. |
| 13 distinct acquirer IDs. QR IDs spanned 8–28 characters, 277 contained letters. 280 distinct payloads but only 274 distinct acquirer/QR-ID pairs. | Exact payload equality can detect identical codes. The pair is a useful similarity hint, unsafe as a database key. Different branches or purposes can share routing identifiers. |

These are public donation listings selected by page, with no private screenshots, bank confirmation or representative sampling. Do not use percentages from them to predict all Malaysian QRs. A sample with no dynamic codes needs separate dynamic test data. Counts can change as the provider updates rows.

## Variation policy

| Family | What to do |
| --- | --- |
| Domestic static, standard format | Show QR name, optional descriptor and locality. Allow explicit save after the [reuse checks](03_duitnow.md). Highlight amounts and references independently. |
| Domestic dynamic | Read available metadata, mark potentially time-limited, never invent an expiry time. There is no general expiry timestamp in the cited core fields. |
| Format 01 with zero, overlength name or unfamiliar extension | Report readable fields as an unconfirmed preview after structural and checksum checks. No share or reusable entry until a specific compatibility rule has independent evidence. |
| JomPAY | Recognize acquirer 898989, treat 26.02 as biller code and 62.90 as required bill reference. Show “Bill payment”. |
| Other EMV schemes, consumer-presented tokens, wallet URLs, cross-border destinations | Different types can look similar or be accepted by the same bank. Do not treat a generic EMV prefix or acceptance by a Malaysian bank as domestic DuitNow. No navigation or persistence for unknown content. |

Use two outputs internally. **Inspection** returns fields, source paths, raw positions, sensitivity and deviations. **Eligibility** applies QRNow's current policy. For example, a checksum-correct name longer than 25 can still be read, even if sharing is disabled. Unsupported cases are not evidence of fraud. Invalid checksums never get a payee preview.

For Unicode, [EMVCo's merchant-presented format](https://www.emvco.com/documents-search/?post_id=12643&type=specifications) uses character lengths. Retain the original encoded data for CRC. Before enabling 64, exercise multilingual fixtures with characters whose UTF-8 byte count, Unicode code point count and JavaScript UTF-16 length differ. Never try multiple interpretations until one happens to validate.

**What remains unknowable offline** includes the current bank-confirmed payee, whether a QR still works, who controls the account, whether the sticker was replaced and whether a transfer succeeded. PayNet's [account enquiry flow](https://docs.developer.paynet.my/docs/duitNow-QR/integration/merchant-presented-QR/domestic-QR) returns merchant details and lets the acquirer check validity. The bank's review screen is where the user should check the recipient and amount.

## Next evidence worth collecting

With consent on the owner's devices, compare own receiving codes from two banks and an e-wallet, a reusable merchant sticker, an amount request and a dynamic checkout. For each capture only field paths, lengths, placeholder flags, format, method, amount category, CRC outcome and whether the bank displayed the same name or a fuller one. Keep personal names, IDs, phone numbers, full strings, photos and bank screenshots off the test tracker. Compare an original and an unchanged re-render at the bank review screen without sending money. Promote each variation independently, with an anonymized synthetic regression case.
