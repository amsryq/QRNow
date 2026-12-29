import type { ListingUrl } from "../../types/models";
import { eligibility, inspect } from "../../lib/duitnow";
import type { RecognizedQr } from "../../lib/duitnow";

const LISTING_URL_PATTERN =
  /^https:\/\/sedekah\.je\/(masjid|surau)\/[a-z0-9-]+$/;

function isListingUrlValue(url: string): url is ListingUrl {
  return LISTING_URL_PATTERN.test(url);
}

export function parseListingUrl(url: string): ListingUrl | null {
  return isListingUrlValue(url) ? url : null;
}

export type ScanOnlyQr = {
  readonly verdict: "scan";
  readonly wallet?: "boost" | "tng";
  readonly raw: string;
  readonly provider: string;
  readonly category?: string;
  readonly amountSen?: number | null;
  readonly dynamic?: boolean;
};

function scanOnlyProvider(raw: string) {
  if (/^https:\/\/qr\.tngdigital\.com\.my\/[a-zA-Z]\/\d+$/.test(raw)) {
    return { provider: "Touch ’n Go eWallet", wallet: "tng" } as const;
  }
  if (/^https:\/\/toyyibpay\.com\/[A-Za-z0-9_-]+$/.test(raw)) {
    return { provider: "ToyyibPay" } as const;
  }
  if (/^(?:[A-Za-z0-9+/]{43}=|[A-Za-z0-9+/]{64})$/.test(raw)) {
    return { provider: "Boost", wallet: "boost" } as const;
  }
  return null;
}

// Only the private-library eligible subset can be handed to a bank.
// Wallet-specific codes can open only their corresponding wallet.
export function donationQr(payload: string): RecognizedQr | ScanOnlyQr | null {
  const raw = payload.trim();
  if (!raw || raw.length > 2048) { return null; }
  const code = eligibility(raw);
  if (code.verdict === "eligible" || code.verdict === "fixed" || code.verdict === "dynamic") {
    return code;
  }
  const provider = scanOnlyProvider(raw);
  if (provider) { return { verdict: "scan", raw, ...provider }; }
  if (code.verdict === "unsupported") {
    const info = inspect(raw);
    if (info.fields && info.fields.get("26.00")?.value === "A0000006150001" &&
        info.fields.get("53")?.value === "458" && info.fields.get("58")?.value === "MY" &&
        info.qrId && info.acquirer && info.qrName.trim() && (!info.amountText || info.amountSen !== null)) {
      return { verdict: "scan", raw, provider: "DuitNow QR", amountSen: info.amountSen, dynamic: info.method === "12" };
    }
  }
  return null;
}
