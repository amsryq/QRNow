import { expect, test } from "bun:test";
import cases from "../../fixtures/qr-cases.json";
import {
  BANK_OPTIONS,
  PROVIDERS,
  findProviderByAcquirerId,
  findProviderById,
} from "../../../src/features/banks/catalog";
import type { ProviderId } from "../../../src/features/banks/catalog";
import { crc16, eligibility, inspect } from "../../../src/lib/duitnow";
import { inspectQrPayload } from "../../../src/features/qr/metadata";
import { matchesSavedItem } from "../../../src/features/library/filters";
import { makePayee, makeQr } from "../../support/factories";

function withAcquirer(acquirerId: string, terminal = ""): string {
  const base = cases[0].raw
    .slice(0, -4)
    .replace("0106000000", `01${String(acquirerId.length).padStart(2, "0")}${acquirerId}`);
  const body = terminal
    ? `${base.slice(0, -4)}62${String(4 + terminal.length).padStart(2, "0")}07${String(terminal.length).padStart(2, "0")}${terminal}6304`
    : base;
  return body + crc16(body);
}

test("bank shortcuts match Android visibility and the native launch allowlist", async () => {
  const main = "android/app/src/main/";
  const manifest = await Bun.file(main + "AndroidManifest.xml").text();
  const moduleSource = await Bun.file(
    "Modules/LibraryStore/android/src/main/java/com/margelo/nitro/app/librarystore/HybridLibraryStore.kt",
  ).text();
  const packages = BANK_OPTIONS.map((bank) => bank.androidPackage);
  expect(new Set(packages).size).toBe(packages.length);
  expect(new Set(BANK_OPTIONS.map((app) => app.id)).size).toBe(packages.length);
  expect(packages).not.toContain("com.kfit.fave");
  expect(packages).toContain("my.com.tngdigital.ewallet");
  expect(packages).toContain("my.com.muamalat.mobile.rib");
  expect(manifest).not.toContain("QUERY_ALL_PACKAGES");
  const queries = manifest.split("<!-- Payment apps -->")[1]?.split("<!-- End payment apps -->")[0];
  expect(queries?.trim().split(/\s*\n\s*/)).toEqual(
    packages.map((name) => `<package android:name="${name}" />`),
  );
  const allowlist = moduleSource.split("bankPackages = setOf(")[1]?.split(")")[0];
  expect(Array.from(allowlist?.matchAll(/"([^"]+)"/g) ?? [], (m) => m[1])).toEqual(packages);
});

test("PROVIDERS covers all 70 PayNet Table 9 acquirer IDs without duplicates", () => {
  expect(PROVIDERS).toHaveLength(70);
  const ids = new Set(PROVIDERS.map((p) => p.id));
  expect(ids.size).toBe(70);

  const acquirers = PROVIDERS.flatMap((p) => p.providerIds);
  expect(acquirers).toHaveLength(70);
  expect(new Set(acquirers).size).toBe(70);
});

test("findProviderByAcquirerId resolves banks, digital banks, e-wallets, and acquirers", () => {
  const expected: Array<[string, ProviderId, string, string | null]> = [
    ["588734", "maybank", "Maybank", "com.maybank2u.life"],
    ["501854", "cimb", "CIMB Bank", "com.cimb.cimbocto"],
    ["564160", "rhb", "RHB Bank", "com.rhbgroup.rhbmobilebanking"],
    ["564162", "publicbank", "Public Bank", "com.pbb.mypb"],
    ["588830", "hlb", "Hong Leong Bank", "my.com.hongleongconnect.mobileconnect"],
    ["603346", "bimb", "Bank Islam", "com.bankislam.bimbmobile"],
    ["564169", "ambank", "AmBank", "com.ambank.ambankonline"],
    ["519469", "uob", "UOB", "com.uob.mightymy"],
    ["629279", "gxbank", "GXBank", "my.com.gxbank.app"],
    ["629303", "boostbank", "Boost Bank", "co.myboostbank.boostberhad"],
    ["501664", "affin", "Affin Bank", "com.affin.mobilebanking"],
    ["504374", "alliance", "Alliance Bank", "com.aop2023"],
    ["420709", "bsn", "BSN", "com.bsn.mybsn"],
    ["589267", "bankrakyat", "Bank Rakyat", "com.irakyatmob.bkrm"],
    ["564167", "muamalat", "Bank Muamalat", "my.com.muamalat.atlas"],
    ["589373", "agrobank", "Agrobank", "com.cedarplus.agro"],
    ["504324", "ocbc", "OCBC Bank", "com.ocbc.mobilemy"],
    ["589836", "hsbc", "HSBC", "my.com.hsbc.hsbcmalaysia"],
    ["539981", "scb", "Standard Chartered", "air.app.scb.breeze.android.main.my.prod"],
    ["432310", "mbsb", "MBSB Bank", "com.MBSB.Bank.Mobile.Banking"],
    ["629295", "aeonbank", "AEON Bank", "com.personal.adb"],
    ["629287", "rytbank", "Ryt Bank", "my.rytbank.app"],
    ["629311", "kafbank", "KAF Digital Bank", "com.kdb.kafdigitalbanking"],
    ["890053", "tng", "Touch 'n Go eWallet", "my.com.tngdigital.ewallet"],
    ["890061", "boost", "Boost", "my.com.myboost"],
    ["890046", "grabpay", "GrabPay", "com.grabtaxi.passenger"],
    ["890004", "shopeepay", "ShopeePay", "com.shopeepay.my"],
    ["890012", "bigpay", "BigPay", "com.tpaay.bigpay"],
    ["890129", "setel", "Setel", "com.setel.mobile"],
    ["890350", "wise", "Wise", "com.transferwise.android"],
    ["890087", "fiuu", "Fiuu", null],
    ["890095", "revenuemonster", "Revenue Monster", null],
    ["890079", "ipay88", "iPay88", null],
    ["898989", "jompay", "JomPAY", null],
  ];

  for (const [acquirerId, id, name, androidPackage] of expected) {
    const provider = findProviderByAcquirerId(acquirerId);
    expect(provider?.id).toBe(id);
    expect(provider?.name).toBe(name);
    expect(provider?.androidPackage).toBe(androidPackage);
    expect(findProviderById(id)).toEqual(provider);
  }
  expect(findProviderByAcquirerId("000000")).toBeNull();
});

test("inspect, eligibility, and inspectQrPayload resolve provider metadata cleanly", () => {
  const tngQr = withAcquirer("890053");
  const gxQr = withAcquirer("629279");
  const hlbQr = withAcquirer("588830", "TILL1");

  expect(inspect(tngQr)).toMatchObject({
    providerId: "tng",
    provider: "Touch 'n Go eWallet",
  });
  expect(eligibility(gxQr)).toMatchObject({
    verdict: "eligible",
    providerId: "gxbank",
    provider: "GXBank",
  });
  const hlbMeta = inspectQrPayload(hlbQr);
  expect(hlbMeta.providerId).toBe("hlb");
  expect(hlbMeta.provider).toBe("Hong Leong Bank");
  expect(hlbMeta.providerInfo?.appName).toBe("HLB Connect");
});

test("matchesSavedItem finds QRs by bank aliases and app names", () => {
  const payee = makePayee("p1", "Siti");
  const payees = new Map([[payee.id, payee]]);

  const casesByAlias: Array<[string, string]> = [
    ["890053", "tng"],
    ["588734", "mae"],
    ["588830", "hlb"],
    ["564162", "pbb"],
    ["603346", "bimb"],
    ["890087", "razer"],
  ];

  for (const [acquirerId, alias] of casesByAlias) {
    const qr = makeQr("q", payee.id, withAcquirer(acquirerId));
    expect(matchesSavedItem(qr, payees, alias, "All", 1)).toBe(true);
  }
});
