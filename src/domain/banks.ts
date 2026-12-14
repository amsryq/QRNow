import type { ComponentProps } from "react";
import type { Image } from "nitro-ui-renderer";
import mae from "../assets/icons/mae.jpg";
import octo from "../assets/icons/octo.jpg";
import rhb from "../assets/icons/rhb.jpg";
import mypb from "../assets/icons/mypb.jpg";
import hlb from "../assets/icons/hlb.jpg";
import bimb from "../assets/icons/bimb.jpg";
import amonline from "../assets/icons/amonline.jpg";
import uob from "../assets/icons/uob.jpg";
import gxbank from "../assets/icons/gxbank.jpg";
import boost from "../assets/icons/boost.jpg";

export type BankOption = {
  id: string;
  name: string;
  icon: ComponentProps<typeof Image>["image"];
  supported: boolean;
};

export const BANK_OPTIONS: ReadonlyArray<BankOption> = [
  { id: "mae", name: "MAE", icon: mae, supported: true },
  { id: "cimb", name: "CIMB OCTO", icon: octo, supported: false },
  { id: "rhb", name: "RHB", icon: rhb, supported: false },
  { id: "mypb", name: "MyPB", icon: mypb, supported: false },
  { id: "hlb", name: "HLB Connect", icon: hlb, supported: false },
  { id: "bimb", name: "BIMB Mobile", icon: bimb, supported: false },
  { id: "amonline", name: "AmOnline", icon: amonline, supported: false },
  { id: "uob", name: "UOB TMRW", icon: uob, supported: false },
  { id: "gxbank", name: "GXBank", icon: gxbank, supported: false },
  { id: "boost", name: "Boost Bank", icon: boost, supported: false },
];
