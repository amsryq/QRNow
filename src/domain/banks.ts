export const BANK_OPTIONS = [
  { id: "mae", name: "MAE", supported: true },
  { id: "cimb", name: "CIMB OCTO", supported: false },
  { id: "rhb", name: "RHB", supported: false },
  { id: "mypb", name: "MyPB", supported: false },
  { id: "hlb", name: "HLB Connect", supported: false },
  { id: "bimb", name: "BIMB Mobile", supported: false },
  { id: "amonline", name: "AmOnline", supported: false },
  { id: "uob", name: "UOB TMRW", supported: false },
  { id: "gxbank", name: "GXBank", supported: false },
  { id: "boost", name: "Boost Bank", supported: false },
] as const;

export type BankOption = (typeof BANK_OPTIONS)[number];
export type BankId = BankOption["id"];
