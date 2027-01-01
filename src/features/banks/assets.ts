import type { ProviderId } from "./catalog";

export type WordmarkMeta = {
  readonly aspectRatio: number;
  readonly lightColor?: string;
  readonly darkColor?: string;
};

export const WORDMARK_META: Partial<Record<ProviderId, WordmarkMeta>> = {
  maybank: { aspectRatio: 4.976, lightColor: "#231F20", darkColor: "#F1F6FF" },
  cimb: { aspectRatio: 6.298, lightColor: "#76101C", darkColor: "#F1F6FF" },
  rhb: { aspectRatio: 3.108, lightColor: "#0067B1", darkColor: "#58B4FF" },
  publicbank: { aspectRatio: 2.333 },
  hlb: { aspectRatio: 8.5, lightColor: "#181F40", darkColor: "#F1F6FF" },
  bimb: { aspectRatio: 4.286, lightColor: "#656263", darkColor: "#F1F6FF" },
  ambank: { aspectRatio: 2.338, lightColor: "#ED1C24", darkColor: "#FFF200" },
  uob: { aspectRatio: 2.799, lightColor: "#003E7E", darkColor: "#F1F6FF" },
  gxbank: { aspectRatio: 4.762, lightColor: "#0C0120", darkColor: "#FFFFFF" },
  boostbank: { aspectRatio: 4.149, lightColor: "#14213D", darkColor: "#FFFFFF" },
  affin: { aspectRatio: 5.272, lightColor: "#0867B3", darkColor: "#58B4FF" },
  alliance: { aspectRatio: 6.643, lightColor: "#2C3F75", darkColor: "#F1F6FF" },
  bsn: { aspectRatio: 2.683, lightColor: "#009CA6", darkColor: "#38D9E2" },
  bankrakyat: {
    aspectRatio: 5.296,
    lightColor: "#176FC1",
    darkColor: "#F1F6FF",
  },
  muamalat: { aspectRatio: 7.302, lightColor: "#26366F", darkColor: "#F1F6FF" },
  agrobank: { aspectRatio: 3.125, lightColor: "#231F20", darkColor: "#F1F6FF" },
  ocbc: { aspectRatio: 4.7 },
  hsbc: { aspectRatio: 3.73, lightColor: "#111111", darkColor: "#F1F6FF" },
  scb: { aspectRatio: 2.624, lightColor: "#006EA6", darkColor: "#58B4FF" },
  mbsb: { aspectRatio: 4.445, lightColor: "#00599D", darkColor: "#58B4FF" },
  aeonbank: { aspectRatio: 5.706 },
  rytbank: { aspectRatio: 3.75, lightColor: "#0202E6", darkColor: "#6B9BFF" },
  alrajhi: { aspectRatio: 2.804, lightColor: "#221AFB", darkColor: "#6B9BFF" },
  boc: { aspectRatio: 3.54, lightColor: "#111111", darkColor: "#F1F6FF" },
  kfh: { aspectRatio: 3.69 },
  citibank: { aspectRatio: 3.977, lightColor: "#255BE3", darkColor: "#6B9BFF" },
  bnpparibas: {
    aspectRatio: 4.819,
    lightColor: "#111111",
    darkColor: "#F1F6FF",
  },
  deutschebank: {
    aspectRatio: 6.288,
    lightColor: "#1E2A78",
    darkColor: "#F1F6FF",
  },
  tng: { aspectRatio: 1.277, lightColor: "#015ABF", darkColor: "#FFFFFF" },
  boost: { aspectRatio: 3.167 },
  grabpay: { aspectRatio: 1.151, lightColor: "#008A33", darkColor: "#00C84B" },
  shopeepay: { aspectRatio: 2.446 },
  setel: { aspectRatio: 3.438, lightColor: "#111111", darkColor: "#F1F6FF" },
  fave: { aspectRatio: 3.061 },
  wise: { aspectRatio: 2.393, lightColor: "#163300", darkColor: "#9FE870" },
  fiuu: { aspectRatio: 5.49, lightColor: "#1B8A12", darkColor: "#44D62C" },
};

export const LOGO_EXT: Partial<Record<ProviderId, "svg" | "jpg">> = {
  maybank: "svg",
  cimb: "svg",
  rhb: "svg",
  publicbank: "svg",
  hlb: "svg",
  bimb: "svg",
  ambank: "svg",
  uob: "svg",
  gxbank: "svg",
  boostbank: "svg",
  affin: "svg",
  alliance: "svg",
  bsn: "svg",
  bankrakyat: "svg",
  muamalat: "svg",
  agrobank: "svg",
  ocbc: "svg",
  hsbc: "svg",
  scb: "svg",
  mbsb: "svg",
  aeonbank: "svg",
  rytbank: "svg",
  boc: "svg",
  kfh: "svg",
  citibank: "svg",
  bnpparibas: "svg",
  deutschebank: "svg",
  tng: "svg",
  boost: "svg",
  grabpay: "svg",
  shopeepay: "svg",
  setel: "svg",
  spayglobal: "svg",
  fave: "svg",
  fiuu: "svg",
  kafbank: "jpg",
  alrajhi: "jpg",
  coopbank: "jpg",
  icbc: "jpg",
  bigpay: "jpg",
  merchantrade: "jpg",
  wise: "jpg",
};

export function isLightHex(hex: string): boolean {
  const clean = hex.replace("#", "");
  if (clean.length !== 6) {
    return false;
  }
  const r = Number.parseInt(clean.slice(0, 2), 16);
  const g = Number.parseInt(clean.slice(2, 4), 16);
  const b = Number.parseInt(clean.slice(4, 6), 16);
  return 0.299 * r + 0.587 * g + 0.114 * b > 165;
}

export function providerMonogram(name: string): string {
  const words = name
    .trim()
    .split(/[\s.-]+/)
    .filter(Boolean);
  if (words.length >= 2) {
    return (Array.from(words[0])[0] + Array.from(words[1])[0]).toUpperCase();
  }
  return Array.from(words[0] ?? "")
    .slice(0, 2)
    .join("")
    .toUpperCase();
}

export function fitWordmarkSize(
  aspectRatio: number,
  height: number,
  maxWidth: number,
): { readonly width: number; readonly height: number } {
  const width = Math.round(Math.min(height * aspectRatio, maxWidth));
  return {
    width,
    height: Math.max(12, Math.round(width / aspectRatio)),
  };
}
