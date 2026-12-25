# QRNow contributor guides

Start with the [Android setup instructions](../README.md#getting-started). QRNow stores private QRs on the device. Charity uses a public directory. Only the bank can confirm the recipient, amount and payment outcome.

## How QRNow works

| Question | Guide |
| --- | --- |
| Where do scans, saved QRs and contact links live? | [Architecture](architecture.md) |
| How should a screen distinguish a nickname from the encoded name? | [Interface](interface.md) |
| Which codes can a user save or send to a bank app? | [DuitNow eligibility](duitnow.md) |
| What do the numbered fields mean? | [PayNet fields](paynet-fields.md) |
| How does QRNow open a bank app and remove its gallery copy? | [Bank apps](bank-apps.md) |
| What does Charity send to sedekah.je and when can it show a QR? | [Charity](charity.md) |

## Testing and distribution

- [Android testing](android-testing.md) covers local checks, device tests and Maestro screenshots.
- [Release checks](release.md) covers signing, upgrades, physical bank tests and public directory risks.

Follow the [documentation rules](../AGENTS.md#documentation) when changing a guide.
