import { open } from "@op-engineering/op-sqlite";
import { View } from "react-native";
import { eligibility } from "../src/domain/duitnow";
import { App } from "../src/App";
import { createAndroidAdapters } from "../src/platform/androidAdapters";
import NativeQRTools from "../src/platform/NativeQRTools";
import { createSqliteLibraryRepository } from "../src/storage/sqliteLibraryRepository";
import { makePayee } from "./factories";
import cases from "./fixtures/qr-cases.json";

async function seedLibrary() {
  const db = open({
    name: "maestro",
    location: ":memory:",
    encryptionKey: "synthetic",
  });
  const repository = createSqliteLibraryRepository({
    execute: (sql, params) => db.execute(sql, params),
    transaction: (fn) => db.transaction((tx) => fn(tx)),
    close: () => db.close(),
  });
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

const native = createAndroidAdapters(NativeQRTools);
let library: ReturnType<typeof seedLibrary> | undefined;
let malay = false;
const adapters = {
  ...native,
  openRepository: () => (library ??= seedLibrary()),
  system: {
    ...native.system,
    isMalay: () => malay,
    setMalay: (enabled: boolean) => {
      malay = enabled;
    },
  },
};

export function AndroidApp() {
  return (
    <View testID="maestro-fixture" style={{ flex: 1 }}>
      <App adapters={adapters} />
    </View>
  );
}
