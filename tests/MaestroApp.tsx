import { adapters as native } from "../src/AndroidApp";
import { eligibility } from "../src/domain/duitnow";
import { App as QRNow } from "../src/App";
import { parseInstitutionsResponse } from "../src/platform/directoryResponse";
import type { AppAdapters } from "../src/domain/ports";
import { makePayee } from "./factories";
import cases from "./fixtures/qr-cases.json";

async function seedLibrary() {
  const repository = await native.openRepository();
  const snapshot = await repository.loadSnapshot();
  if (snapshot.payees.length) {
    return repository;
  }
  const payee = makePayee("maestro", "TEST ONLY");
  for (const id of ["personal", "merchant-embedded-crc-marker"]) {
    const fixture = cases.find((entry) => entry.id === id);
    if (!fixture || eligibility(fixture.raw).verdict !== "eligible") {
      throw new Error("Missing or ineligible Maestro QR fixture " + id);
    }
    await repository.saveQr({
      id,
      payload: fixture.raw,
      qrType: id === "personal" ? "Personal" : "Business",
      payee,
    });
  }
  return repository;
}

let library: ReturnType<typeof seedLibrary> | undefined;
let malay = false;
function payload(id: string) {
  const qr = cases.find((entry) => entry.id === id);
  if (!qr) {
    throw new Error("Missing fixture " + id);
  }
  return qr.raw;
}

async function gallery() {
  return Promise.all(
    [
      "preserve-spaces",
      "personal",
      "static-with-amount",
      "dynamic-no-amount",
      "merchant-embedded-crc-marker",
    ].map(async (id) => {
      const image = await native.qrMedia.renderQr(payload(id));
      return { id, uri: image.uri };
    }),
  );
}

// Keep one set of preview URIs for the lifetime of the fixture process.
let photos: ReturnType<typeof gallery> | undefined;
const adapters: AppAdapters = {
  ...native,
  directory: {
    search: async () => ({
      items: parseInstitutionsResponse({
        institutions: [{
          id: 1,
          name: "Masjid TEST ONLY",
          category: "masjid",
          slug: "test-only",
          city: "Klang",
          state: "Selangor",
        }],
      }),
      hasMore: false,
    }),
    resolve: async () => payload("merchant-embedded-crc-marker"),
  },
  qrMedia: {
    ...native.qrMedia,
    ensurePhotoAccess: async () => true,
    isPartialPhotoAccess: async () => false,
    listPhotos: async () => ({
      items: await (photos ??= gallery()),
      hasMore: false,
    }),
    decodePhoto: async (uri) => {
      const photo = (await photos)?.find((item) => item.uri === uri);
      if (photo?.id === "merchant-embedded-crc-marker") {
        return {
          kind: "multiple",
          payloads: [payload(photo.id), payload("personal")],
        };
      }
      return photo
        ? { kind: "captured", payload: payload(photo.id) }
        : { kind: "failed" };
    },
  },
  takeInitialSnapshot: undefined,
  openRepository: () => (library ??= seedLibrary()),
  system: {
    ...native.system,
    isMalay: () => malay,
    setMalay: (enabled: boolean) => {
      malay = enabled;
    },
  },
};

export function App({ onReady }: { readonly onReady?: () => void } = {}) {
  return <QRNow adapters={adapters} onReady={onReady} />;
}
