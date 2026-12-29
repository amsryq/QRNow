import { findProviderById } from "../banks/catalog";
import type { Provider, ProviderId } from "../banks/catalog";
import { eligibility } from "../../lib/duitnow";
import type { RecognizedQr } from "../../lib/duitnow";

export type QrMetadata = {
  readonly code: RecognizedQr | null;
  readonly provider: string | null;
  readonly providerId: ProviderId | null;
  readonly providerInfo: Provider | null;
  readonly cityHint: string | null;
};

export function inspectQrPayload(
  payload: string,
  override?: string,
): QrMetadata {
  const result = eligibility(payload);
  const code =
    result.verdict === "eligible" ||
    result.verdict === "fixed" ||
    result.verdict === "dynamic"
      ? result
      : null;
  const selected = findProviderById(override);
  const providerId = selected?.id ?? code?.providerId ?? null;
  return {
    code,
    provider: selected?.name ?? code?.provider ?? null,
    providerId,
    providerInfo: findProviderById(providerId),
    cityHint: code?.cityHint ?? null,
  };
}
