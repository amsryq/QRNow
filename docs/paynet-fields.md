# PayNet fields

Use [PayNet's data object tables](https://docs.developer.paynet.my/docs/duitNow-QR/integration/QR-generation-specification/merchant-presented-mode/qr-data-object) for field definitions. Use [QRNow's eligibility rules](duitnow.md) for what the app accepts. QRNow supports a subset of these fields and accepts some variations.

## Reading a payload

Each field has a two-digit ID, a two-digit decimal length and a value. In `5909AUSERNAME`, field `59` contains nine characters. The length excludes the header. Read by length because another value can contain the digits `59`.

A dot in a field path marks a nested value. Root `01` gives the initiation method. Field `26.01` identifies the acquirer inside field `26`. The dot never appears in the encoded header.

## Fields that affect review

| Path | Meaning | What to check |
| --- | --- | --- |
| `00`, `01` | Format and initiation method | Method `11` is static and `12` is dynamic. A static code can include an amount. |
| `26.00` | Application identifier | QRNow expects `A0000006150001` for DuitNow. |
| `26.01`, `26.02` | Acquirer and QR identifier | Keep leading zeros. The acquirer identifies the recipient's provider. The user chooses the payer app. |
| `26.03`, `26.04` | Merchant descriptor and mobile number | Keep the phone number private. Use `59` for the encoded name. |
| `52` | Category | `0000` indicates a personal transfer. `6010` indicates cash out. |
| `53`, `54` | Currency and optional amount | `458` means MYR. Field `540510.00` encodes RM10.00. |
| `55`, `56`, `57` | Tip prompt, fixed fee or percentage | QRNow excludes these codes from reuse. |
| `58`, `59`, `60`, `61` | Country, name, city and postcode | Expect `MY` in `58`. QRNow hides `MY` as a city hint. Keep a nickname separate from `59`. |
| `62` | Additional data | Read the child IDs below. |
| `64` | Alternate language, name and city | The reader can inspect ASCII children. This template prevents reuse. |
| `82` | Integrity data | Preserve the value. QRNow cannot authenticate it. |
| `63` | Checksum | This field comes last. A match cannot confirm who controls the account. |

## Additional data in field 62

| Child IDs | Meaning |
| --- | --- |
| `01`, `02` | Bill number and mobile number |
| `03`, `04` | Store label and loyalty number |
| `05`, `06` | Reference and customer label |
| `07`, `08` | Terminal label and transaction purpose |
| `09` | Requests for address, mobile or email |
| `10`, `11` | Merchant tax ID and channel |
| `90`, `91` | JomPAY references |
| `92` | Location data that QRNow treats as sensitive |

An entry prompt such as `***` asks the banking app to collect a value. A supplied reference already travels with the QR. Hiding it in the interface leaves it in the shared image.

Compare [PayNet's examples](https://docs.developer.paynet.my/docs/duitNow-QR/integration/QR-generation-specification/merchant-presented-mode/example) with the [synthetic test cases](../tests/fixtures/qr-cases.json). Use synthetic data for new tests.
