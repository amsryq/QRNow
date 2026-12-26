import { adapters as native } from "../src/AndroidApp";
import { eligibility } from "../src/domain/duitnow";
import { App as QRNow } from "../src/App";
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
const adapters = {
  ...native,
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
