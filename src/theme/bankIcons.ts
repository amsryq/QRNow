import type { FC } from "react";
import type { ImageSourcePropType } from "react-native";
import type { SvgProps } from "react-native-svg";
import type { BankId, ProviderId } from "../domain/banks";

import aeonbankIcon from "../assets/banks/icons/aeonbank.svg";
import affinIcon from "../assets/banks/icons/affin.svg";
import agrobankIcon from "../assets/banks/icons/agrobank.svg";
import allianceIcon from "../assets/banks/icons/alliance.svg";
import alrajhiIcon from "../assets/banks/icons/alrajhi.jpg";
import ambankIcon from "../assets/banks/icons/ambank.svg";
import bankrakyatIcon from "../assets/banks/icons/bankrakyat.svg";
import bigpayIcon from "../assets/banks/icons/bigpay.jpg";
import bimbIcon from "../assets/banks/icons/bimb.svg";
import bnpparibasIcon from "../assets/banks/icons/bnpparibas.svg";
import bocIcon from "../assets/banks/icons/boc.svg";
import boostIcon from "../assets/banks/icons/boost.svg";
import boostbankIcon from "../assets/banks/icons/boostbank.svg";
import bsnIcon from "../assets/banks/icons/bsn.svg";
import cimbIcon from "../assets/banks/icons/cimb.svg";
import citibankIcon from "../assets/banks/icons/citibank.svg";
import coopbankIcon from "../assets/banks/icons/coopbank.jpg";
import deutschebankIcon from "../assets/banks/icons/deutschebank.svg";
import faveIcon from "../assets/banks/icons/fave.svg";
import fiuuIcon from "../assets/banks/icons/fiuu.svg";
import grabpayIcon from "../assets/banks/icons/grabpay.svg";
import gxbankIcon from "../assets/banks/icons/gxbank.svg";
import hlbIcon from "../assets/banks/icons/hlb.svg";
import hsbcIcon from "../assets/banks/icons/hsbc.svg";
import icbcIcon from "../assets/banks/icons/icbc.jpg";
import kafbankIcon from "../assets/banks/icons/kafbank.jpg";
import kfhIcon from "../assets/banks/icons/kfh.svg";
import maybankIcon from "../assets/banks/icons/maybank.svg";
import mbsbIcon from "../assets/banks/icons/mbsb.svg";
import merchantradeIcon from "../assets/banks/icons/merchantrade.jpg";
import muamalatIcon from "../assets/banks/icons/muamalat.svg";
import ocbcIcon from "../assets/banks/icons/ocbc.svg";
import publicbankIcon from "../assets/banks/icons/publicbank.svg";
import rhbIcon from "../assets/banks/icons/rhb.svg";
import rytbankIcon from "../assets/banks/icons/rytbank.svg";
import scbIcon from "../assets/banks/icons/scb.svg";
import setelIcon from "../assets/banks/icons/setel.svg";
import shopeepayIcon from "../assets/banks/icons/shopeepay.svg";
import spayglobalIcon from "../assets/banks/icons/spayglobal.svg";
import tngIcon from "../assets/banks/icons/tng.svg";
import uobIcon from "../assets/banks/icons/uob.svg";
import wiseIcon from "../assets/banks/icons/wise.jpg";

import aeonbankWordmark from "../assets/banks/wordmarks/aeonbank.svg";
import affinWordmark from "../assets/banks/wordmarks/affin.svg";
import agrobankWordmark from "../assets/banks/wordmarks/agrobank.svg";
import allianceWordmark from "../assets/banks/wordmarks/alliance.svg";
import alrajhiWordmark from "../assets/banks/wordmarks/alrajhi.svg";
import ambankWordmark from "../assets/banks/wordmarks/ambank.svg";
import bankrakyatWordmark from "../assets/banks/wordmarks/bankrakyat.svg";
import bimbWordmark from "../assets/banks/wordmarks/bimb.svg";
import bnpparibasWordmark from "../assets/banks/wordmarks/bnpparibas.svg";
import bocWordmark from "../assets/banks/wordmarks/boc.svg";
import boostWordmark from "../assets/banks/wordmarks/boost.svg";
import boostbankWordmark from "../assets/banks/wordmarks/boostbank.svg";
import bsnWordmark from "../assets/banks/wordmarks/bsn.svg";
import cimbWordmark from "../assets/banks/wordmarks/cimb.svg";
import citibankWordmark from "../assets/banks/wordmarks/citibank.svg";
import deutschebankWordmark from "../assets/banks/wordmarks/deutschebank.svg";
import faveWordmark from "../assets/banks/wordmarks/fave.svg";
import fiuuWordmark from "../assets/banks/wordmarks/fiuu.svg";
import grabpayWordmark from "../assets/banks/wordmarks/grabpay.svg";
import gxbankWordmark from "../assets/banks/wordmarks/gxbank.svg";
import hlbWordmark from "../assets/banks/wordmarks/hlb.svg";
import hsbcWordmark from "../assets/banks/wordmarks/hsbc.svg";
import kfhWordmark from "../assets/banks/wordmarks/kfh.svg";
import maybankWordmark from "../assets/banks/wordmarks/maybank.svg";
import mbsbWordmark from "../assets/banks/wordmarks/mbsb.svg";
import muamalatWordmark from "../assets/banks/wordmarks/muamalat.svg";
import ocbcWordmark from "../assets/banks/wordmarks/ocbc.svg";
import publicbankWordmark from "../assets/banks/wordmarks/publicbank.svg";
import rhbWordmark from "../assets/banks/wordmarks/rhb.svg";
import rytbankWordmark from "../assets/banks/wordmarks/rytbank.svg";
import scbWordmark from "../assets/banks/wordmarks/scb.svg";
import setelWordmark from "../assets/banks/wordmarks/setel.svg";
import shopeepayWordmark from "../assets/banks/wordmarks/shopeepay.svg";
import tngWordmark from "../assets/banks/wordmarks/tng.svg";
import uobWordmark from "../assets/banks/wordmarks/uob.svg";
import wiseWordmark from "../assets/banks/wordmarks/wise.svg";

import aeonbankApp from "../assets/icons/aeonbankApp.jpg";
import affinApp from "../assets/icons/affinApp.jpg";
import agrobankApp from "../assets/icons/agrobankApp.jpg";
import allianceApp from "../assets/icons/allianceApp.jpg";
import alrajhiApp from "../assets/icons/alrajhiApp.jpg";
import bankrakyatApp from "../assets/icons/bankrakyatApp.jpg";
import bigpayApp from "../assets/icons/bigpayApp.jpg";
import bocApp from "../assets/icons/bocApp.jpg";
import boostApp from "../assets/icons/boostApp.jpg";
import bsnApp from "../assets/icons/bsnApp.jpg";
import coopbankApp from "../assets/icons/coopbankApp.jpg";
import fasspayApp from "../assets/icons/fasspayApp.jpg";
import finexusApp from "../assets/icons/finexusApp.jpg";
import grabpayApp from "../assets/icons/grabpayApp.jpg";
import hsbcApp from "../assets/icons/hsbcApp.jpg";
import icbcApp from "../assets/icons/icbcApp.jpg";
import imuamalatApp from "../assets/icons/imuamalatApp.jpg";
import instapayApp from "../assets/icons/instapayApp.jpg";
import kafbankApp from "../assets/icons/kafbankApp.jpg";
import mbsbApp from "../assets/icons/mbsbApp.jpg";
import mcashApp from "../assets/icons/mcashApp.jpg";
import merchantradeApp from "../assets/icons/merchantradeApp.jpg";
import muamalatApp from "../assets/icons/muamalatApp.jpg";
import ocbcApp from "../assets/icons/ocbcApp.jpg";
import rytbankApp from "../assets/icons/rytbankApp.jpg";
import scbApp from "../assets/icons/scbApp.jpg";
import setelApp from "../assets/icons/setelApp.jpg";
import shopeeApp from "../assets/icons/shopeeApp.jpg";
import shopeepayApp from "../assets/icons/shopeepayApp.jpg";
import spayglobalApp from "../assets/icons/spayglobalApp.jpg";
import tngApp from "../assets/icons/tngApp.jpg";
import wannapayApp from "../assets/icons/wannapayApp.jpg";
import wiseApp from "../assets/icons/wiseApp.jpg";
import amonline from "../assets/icons/amonline.jpg";
import bimb from "../assets/icons/bimb.jpg";
import boost from "../assets/icons/boost.jpg";
import gxbank from "../assets/icons/gxbank.jpg";
import hlb from "../assets/icons/hlb.jpg";
import mae from "../assets/icons/mae.jpg";
import mypb from "../assets/icons/mypb.jpg";
import octo from "../assets/icons/octo.jpg";
import rhb from "../assets/icons/rhb.jpg";
import uob from "../assets/icons/uob.jpg";

export const bankIcons: Record<BankId, ImageSourcePropType> = {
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

export const providerSvgIcons: Partial<Record<ProviderId, FC<SvgProps>>> = {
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
  Record<ProviderId, ImageSourcePropType>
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
  readonly Component: FC<SvgProps>;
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
