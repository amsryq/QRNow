import type { FC } from "react";
import type { BankId, ProviderId } from "./catalog";
import type { Asset, VectorIconProps } from "../../native/assets";

import aeonbankIcon from "../../assets/banks/logos/aeonbank.svg.qrnow";
import affinIcon from "../../assets/banks/logos/affin.svg.qrnow";
import agrobankIcon from "../../assets/banks/logos/agrobank.svg.qrnow";
import allianceIcon from "../../assets/banks/logos/alliance.svg.qrnow";
import alrajhiIcon from "../../assets/banks/logos/alrajhi.jpg.qrnow";
import ambankIcon from "../../assets/banks/logos/ambank.svg.qrnow";
import bankrakyatIcon from "../../assets/banks/logos/bankrakyat.svg.qrnow";
import bigpayIcon from "../../assets/banks/logos/bigpay.jpg.qrnow";
import bimbIcon from "../../assets/banks/logos/bimb.svg.qrnow";
import bnpparibasIcon from "../../assets/banks/logos/bnpparibas.svg.qrnow";
import bocIcon from "../../assets/banks/logos/boc.svg.qrnow";
import boostIcon from "../../assets/banks/logos/boost.svg.qrnow";
import boostbankIcon from "../../assets/banks/logos/boostbank.svg.qrnow";
import bsnIcon from "../../assets/banks/logos/bsn.svg.qrnow";
import cimbIcon from "../../assets/banks/logos/cimb.svg.qrnow";
import citibankIcon from "../../assets/banks/logos/citibank.svg.qrnow";
import coopbankIcon from "../../assets/banks/logos/coopbank.jpg.qrnow";
import deutschebankIcon from "../../assets/banks/logos/deutschebank.svg.qrnow";
import faveIcon from "../../assets/banks/logos/fave.svg.qrnow";
import fiuuIcon from "../../assets/banks/logos/fiuu.svg.qrnow";
import grabpayIcon from "../../assets/banks/logos/grabpay.svg.qrnow";
import gxbankIcon from "../../assets/banks/logos/gxbank.svg.qrnow";
import hlbIcon from "../../assets/banks/logos/hlb.svg.qrnow";
import hsbcIcon from "../../assets/banks/logos/hsbc.svg.qrnow";
import icbcIcon from "../../assets/banks/logos/icbc.jpg.qrnow";
import kafbankIcon from "../../assets/banks/logos/kafbank.jpg.qrnow";
import kfhIcon from "../../assets/banks/logos/kfh.svg.qrnow";
import maybankIcon from "../../assets/banks/logos/maybank.svg.qrnow";
import mbsbIcon from "../../assets/banks/logos/mbsb.svg.qrnow";
import merchantradeIcon from "../../assets/banks/logos/merchantrade.jpg.qrnow";
import muamalatIcon from "../../assets/banks/logos/muamalat.svg.qrnow";
import ocbcIcon from "../../assets/banks/logos/ocbc.svg.qrnow";
import publicbankIcon from "../../assets/banks/logos/publicbank.svg.qrnow";
import rhbIcon from "../../assets/banks/logos/rhb.svg.qrnow";
import rytbankIcon from "../../assets/banks/logos/rytbank.svg.qrnow";
import scbIcon from "../../assets/banks/logos/scb.svg.qrnow";
import setelIcon from "../../assets/banks/logos/setel.svg.qrnow";
import shopeepayIcon from "../../assets/banks/logos/shopeepay.svg.qrnow";
import spayglobalIcon from "../../assets/banks/logos/spayglobal.svg.qrnow";
import tngIcon from "../../assets/banks/logos/tng.svg.qrnow";
import uobIcon from "../../assets/banks/logos/uob.svg.qrnow";
import wiseIcon from "../../assets/banks/logos/wise.jpg.qrnow";

import aeonbankWordmark from "../../assets/banks/wordmarks/aeonbank.svg.qrnow";
import affinWordmark from "../../assets/banks/wordmarks/affin.svg.qrnow";
import agrobankWordmark from "../../assets/banks/wordmarks/agrobank.svg.qrnow";
import allianceWordmark from "../../assets/banks/wordmarks/alliance.svg.qrnow";
import alrajhiWordmark from "../../assets/banks/wordmarks/alrajhi.svg.qrnow";
import ambankWordmark from "../../assets/banks/wordmarks/ambank.svg.qrnow";
import bankrakyatWordmark from "../../assets/banks/wordmarks/bankrakyat.svg.qrnow";
import bimbWordmark from "../../assets/banks/wordmarks/bimb.svg.qrnow";
import bnpparibasWordmark from "../../assets/banks/wordmarks/bnpparibas.svg.qrnow";
import bocWordmark from "../../assets/banks/wordmarks/boc.svg.qrnow";
import boostWordmark from "../../assets/banks/wordmarks/boost.svg.qrnow";
import boostbankWordmark from "../../assets/banks/wordmarks/boostbank.svg.qrnow";
import bsnWordmark from "../../assets/banks/wordmarks/bsn.svg.qrnow";
import cimbWordmark from "../../assets/banks/wordmarks/cimb.svg.qrnow";
import citibankWordmark from "../../assets/banks/wordmarks/citibank.svg.qrnow";
import deutschebankWordmark from "../../assets/banks/wordmarks/deutschebank.svg.qrnow";
import faveWordmark from "../../assets/banks/wordmarks/fave.svg.qrnow";
import fiuuWordmark from "../../assets/banks/wordmarks/fiuu.svg.qrnow";
import grabpayWordmark from "../../assets/banks/wordmarks/grabpay.svg.qrnow";
import gxbankWordmark from "../../assets/banks/wordmarks/gxbank.svg.qrnow";
import hlbWordmark from "../../assets/banks/wordmarks/hlb.svg.qrnow";
import hsbcWordmark from "../../assets/banks/wordmarks/hsbc.svg.qrnow";
import kfhWordmark from "../../assets/banks/wordmarks/kfh.svg.qrnow";
import maybankWordmark from "../../assets/banks/wordmarks/maybank.svg.qrnow";
import mbsbWordmark from "../../assets/banks/wordmarks/mbsb.svg.qrnow";
import muamalatWordmark from "../../assets/banks/wordmarks/muamalat.svg.qrnow";
import ocbcWordmark from "../../assets/banks/wordmarks/ocbc.svg.qrnow";
import publicbankWordmark from "../../assets/banks/wordmarks/publicbank.svg.qrnow";
import rhbWordmark from "../../assets/banks/wordmarks/rhb.svg.qrnow";
import rytbankWordmark from "../../assets/banks/wordmarks/rytbank.svg.qrnow";
import scbWordmark from "../../assets/banks/wordmarks/scb.svg.qrnow";
import setelWordmark from "../../assets/banks/wordmarks/setel.svg.qrnow";
import shopeepayWordmark from "../../assets/banks/wordmarks/shopeepay.svg.qrnow";
import tngWordmark from "../../assets/banks/wordmarks/tng.svg.qrnow";
import uobWordmark from "../../assets/banks/wordmarks/uob.svg.qrnow";
import wiseWordmark from "../../assets/banks/wordmarks/wise.svg.qrnow";

import aeonbankApp from "../../assets/banks/app-icons/aeonbank.jpg.qrnow";
import affinApp from "../../assets/banks/app-icons/affin.jpg.qrnow";
import agrobankApp from "../../assets/banks/app-icons/agrobank.jpg.qrnow";
import allianceApp from "../../assets/banks/app-icons/alliance.jpg.qrnow";
import alrajhiApp from "../../assets/banks/app-icons/alrajhi.jpg.qrnow";
import bankrakyatApp from "../../assets/banks/app-icons/bankrakyat.jpg.qrnow";
import bigpayApp from "../../assets/banks/app-icons/bigpay.jpg.qrnow";
import bocApp from "../../assets/banks/app-icons/boc.jpg.qrnow";
import boostApp from "../../assets/banks/app-icons/boost.jpg.qrnow";
import bsnApp from "../../assets/banks/app-icons/bsn.jpg.qrnow";
import coopbankApp from "../../assets/banks/app-icons/coopbank.jpg.qrnow";
import fasspayApp from "../../assets/banks/app-icons/fasspay.jpg.qrnow";
import finexusApp from "../../assets/banks/app-icons/finexus.jpg.qrnow";
import grabpayApp from "../../assets/banks/app-icons/grabpay.jpg.qrnow";
import hsbcApp from "../../assets/banks/app-icons/hsbc.jpg.qrnow";
import icbcApp from "../../assets/banks/app-icons/icbc.jpg.qrnow";
import imuamalatApp from "../../assets/banks/app-icons/imuamalat.jpg.qrnow";
import instapayApp from "../../assets/banks/app-icons/instapay.jpg.qrnow";
import kafbankApp from "../../assets/banks/app-icons/kafbank.jpg.qrnow";
import mbsbApp from "../../assets/banks/app-icons/mbsb.jpg.qrnow";
import mcashApp from "../../assets/banks/app-icons/mcash.jpg.qrnow";
import merchantradeApp from "../../assets/banks/app-icons/merchantrade.jpg.qrnow";
import muamalatApp from "../../assets/banks/app-icons/muamalat.jpg.qrnow";
import ocbcApp from "../../assets/banks/app-icons/ocbc.jpg.qrnow";
import rytbankApp from "../../assets/banks/app-icons/rytbank.jpg.qrnow";
import scbApp from "../../assets/banks/app-icons/scb.jpg.qrnow";
import setelApp from "../../assets/banks/app-icons/setel.jpg.qrnow";
import shopeeApp from "../../assets/banks/app-icons/shopee.jpg.qrnow";
import shopeepayApp from "../../assets/banks/app-icons/shopeepay.jpg.qrnow";
import spayglobalApp from "../../assets/banks/app-icons/spayglobal.jpg.qrnow";
import tngApp from "../../assets/banks/app-icons/tng.jpg.qrnow";
import wannapayApp from "../../assets/banks/app-icons/wannapay.jpg.qrnow";
import wiseApp from "../../assets/banks/app-icons/wise.jpg.qrnow";
import amonline from "../../assets/banks/app-icons/amonline.jpg.qrnow";
import bimb from "../../assets/banks/app-icons/bimb.jpg.qrnow";
import boost from "../../assets/banks/app-icons/boostbank.jpg.qrnow";
import gxbank from "../../assets/banks/app-icons/gxbank.jpg.qrnow";
import hlb from "../../assets/banks/app-icons/hlb.jpg.qrnow";
import mae from "../../assets/banks/app-icons/mae.jpg.qrnow";
import mypb from "../../assets/banks/app-icons/mypb.jpg.qrnow";
import octo from "../../assets/banks/app-icons/octo.jpg.qrnow";
import rhb from "../../assets/banks/app-icons/rhb.jpg.qrnow";
import uob from "../../assets/banks/app-icons/uob.jpg.qrnow";

export const bankIcons: Record<BankId, Asset> = {
  maybank: mae,
  cimb: octo,
  rhb,
  publicbank: mypb,
  hlb,
  bimb,
  ambank: amonline,
  uob,
  gxbank,
  boostbank: boost,
  aeonbank: aeonbankApp,
  affin: affinApp,
  agrobank: agrobankApp,
  alliance: allianceApp,
  alrajhi: alrajhiApp,
  bankrakyat: bankrakyatApp,
  bigpay: bigpayApp,
  boc: bocApp,
  boost: boostApp,
  bsn: bsnApp,
  coopbank: coopbankApp,
  fasspay: fasspayApp,
  finexus: finexusApp,
  grabpay: grabpayApp,
  hsbc: hsbcApp,
  icbc: icbcApp,
  imuamalat: imuamalatApp,
  instapay: instapayApp,
  kafbank: kafbankApp,
  mbsb: mbsbApp,
  mcash: mcashApp,
  merchantrade: merchantradeApp,
  muamalat: muamalatApp,
  ocbc: ocbcApp,
  rytbank: rytbankApp,
  scb: scbApp,
  setel: setelApp,
  shopee: shopeeApp,
  shopeepay: shopeepayApp,
  spayglobal: spayglobalApp,
  tng: tngApp,
  wannapay: wannapayApp,
  wise: wiseApp,
};

export const providerSvgIcons: Partial<Record<ProviderId, FC<VectorIconProps>>> = {
  maybank: maybankIcon,
  cimb: cimbIcon,
  rhb: rhbIcon,
  publicbank: publicbankIcon,
  hlb: hlbIcon,
  bimb: bimbIcon,
  ambank: ambankIcon,
  uob: uobIcon,
  gxbank: gxbankIcon,
  boostbank: boostbankIcon,
  affin: affinIcon,
  alliance: allianceIcon,
  bsn: bsnIcon,
  bankrakyat: bankrakyatIcon,
  muamalat: muamalatIcon,
  agrobank: agrobankIcon,
  ocbc: ocbcIcon,
  hsbc: hsbcIcon,
  scb: scbIcon,
  mbsb: mbsbIcon,
  aeonbank: aeonbankIcon,
  rytbank: rytbankIcon,
  boc: bocIcon,
  kfh: kfhIcon,
  citibank: citibankIcon,
  bnpparibas: bnpparibasIcon,
  deutschebank: deutschebankIcon,
  tng: tngIcon,
  boost: boostIcon,
  grabpay: grabpayIcon,
  shopeepay: shopeepayIcon,
  setel: setelIcon,
  spayglobal: spayglobalIcon,
  fave: faveIcon,
  fiuu: fiuuIcon,
};

export const providerRasterIcons: Partial<
  Record<ProviderId, Asset>
> = {
  kafbank: kafbankIcon,
  alrajhi: alrajhiIcon,
  coopbank: coopbankIcon,
  icbc: icbcIcon,
  bigpay: bigpayIcon,
  merchantrade: merchantradeIcon,
  wise: wiseIcon,
};

export type WordmarkAsset = {
  readonly Component: FC<VectorIconProps>;
  readonly aspectRatio: number;
  readonly lightColor?: string;
  readonly darkColor?: string;
};

export const providerWordmarks: Partial<Record<ProviderId, WordmarkAsset>> = {
  maybank: {
    Component: maybankWordmark,
    aspectRatio: 4.976,
    lightColor: "#231F20",
    darkColor: "#F1F6FF",
  },
  cimb: {
    Component: cimbWordmark,
    aspectRatio: 6.298,
    lightColor: "#76101C",
    darkColor: "#F1F6FF",
  },
  rhb: {
    Component: rhbWordmark,
    aspectRatio: 3.108,
    lightColor: "#0067B1",
    darkColor: "#58B4FF",
  },
  publicbank: {
    Component: publicbankWordmark,
    aspectRatio: 2.333,
  },
  hlb: {
    Component: hlbWordmark,
    aspectRatio: 8.5,
    lightColor: "#181F40",
    darkColor: "#F1F6FF",
  },
  bimb: {
    Component: bimbWordmark,
    aspectRatio: 4.286,
    lightColor: "#656263",
    darkColor: "#F1F6FF",
  },
  ambank: {
    Component: ambankWordmark,
    aspectRatio: 2.338,
    lightColor: "#ED1C24",
    darkColor: "#FFF200",
  },
  uob: {
    Component: uobWordmark,
    aspectRatio: 2.799,
    lightColor: "#003E7E",
    darkColor: "#F1F6FF",
  },
  gxbank: {
    Component: gxbankWordmark,
    aspectRatio: 4.762,
    lightColor: "#0C0120",
    darkColor: "#FFFFFF",
  },
  boostbank: {
    Component: boostbankWordmark,
    aspectRatio: 4.149,
    lightColor: "#14213D",
    darkColor: "#FFFFFF",
  },
  affin: {
    Component: affinWordmark,
    aspectRatio: 5.272,
    lightColor: "#0867B3",
    darkColor: "#58B4FF",
  },
  alliance: {
    Component: allianceWordmark,
    aspectRatio: 6.643,
    lightColor: "#2C3F75",
    darkColor: "#F1F6FF",
  },
  bsn: {
    Component: bsnWordmark,
    aspectRatio: 2.683,
    lightColor: "#009CA6",
    darkColor: "#38D9E2",
  },
  bankrakyat: {
    Component: bankrakyatWordmark,
    aspectRatio: 5.296,
    lightColor: "#176FC1",
    darkColor: "#F1F6FF",
  },
  muamalat: {
    Component: muamalatWordmark,
    aspectRatio: 7.302,
    lightColor: "#26366F",
    darkColor: "#F1F6FF",
  },
  agrobank: {
    Component: agrobankWordmark,
    aspectRatio: 3.125,
    lightColor: "#231F20",
    darkColor: "#F1F6FF",
  },
  ocbc: {
    Component: ocbcWordmark,
    aspectRatio: 4.7,
  },
  hsbc: {
    Component: hsbcWordmark,
    aspectRatio: 3.73,
    lightColor: "#111111",
    darkColor: "#F1F6FF",
  },
  scb: {
    Component: scbWordmark,
    aspectRatio: 2.624,
    lightColor: "#006EA6",
    darkColor: "#58B4FF",
  },
  mbsb: {
    Component: mbsbWordmark,
    aspectRatio: 4.445,
    lightColor: "#00599D",
    darkColor: "#58B4FF",
  },
  aeonbank: {
    Component: aeonbankWordmark,
    aspectRatio: 5.706,
  },
  rytbank: {
    Component: rytbankWordmark,
    aspectRatio: 3.75,
    lightColor: "#0202E6",
    darkColor: "#6B9BFF",
  },
  alrajhi: {
    Component: alrajhiWordmark,
    aspectRatio: 2.804,
    lightColor: "#221AFB",
    darkColor: "#6B9BFF",
  },
  boc: {
    Component: bocWordmark,
    aspectRatio: 3.54,
    lightColor: "#111111",
    darkColor: "#F1F6FF",
  },
  kfh: {
    Component: kfhWordmark,
    aspectRatio: 3.69,
  },
  citibank: {
    Component: citibankWordmark,
    aspectRatio: 3.977,
    lightColor: "#255BE3",
    darkColor: "#6B9BFF",
  },
  bnpparibas: {
    Component: bnpparibasWordmark,
    aspectRatio: 4.819,
    lightColor: "#111111",
    darkColor: "#F1F6FF",
  },
  deutschebank: {
    Component: deutschebankWordmark,
    aspectRatio: 6.288,
    lightColor: "#1E2A78",
    darkColor: "#F1F6FF",
  },
  tng: {
    Component: tngWordmark,
    aspectRatio: 1.277,
    lightColor: "#015ABF",
    darkColor: "#FFFFFF",
  },
  boost: {
    Component: boostWordmark,
    aspectRatio: 3.167,
  },
  grabpay: {
    Component: grabpayWordmark,
    aspectRatio: 1.151,
    lightColor: "#008A33",
    darkColor: "#00C84B",
  },
  shopeepay: {
    Component: shopeepayWordmark,
    aspectRatio: 2.446,
  },
  setel: {
    Component: setelWordmark,
    aspectRatio: 3.438,
    lightColor: "#111111",
    darkColor: "#F1F6FF",
  },
  fave: {
    Component: faveWordmark,
    aspectRatio: 3.061,
  },
  wise: {
    Component: wiseWordmark,
    aspectRatio: 2.393,
    lightColor: "#163300",
    darkColor: "#9FE870",
  },
  fiuu: {
    Component: fiuuWordmark,
    aspectRatio: 5.49,
    lightColor: "#1B8A12",
    darkColor: "#44D62C",
  },
};
