export type Field = { path: string; start: number; end: number; value: string };

export type ReadErrorReason = "input" | "unrelated" | "structure" | "checksum";

export type ReadResult =
  | { readonly error: ReadErrorReason; readonly fields?: undefined }
  | { readonly raw: string; readonly fields: Map<string, Field>; readonly error?: undefined };

export function crc16(input: string) {
  let crc = 0xff_ff;
  for (let i = 0; i < input.length; i++) {
    crc ^= input.charCodeAt(i) << 8;
    for (let bit = 0; bit < 8; bit++) {
      crc = ((crc << 1) ^ (crc & 0x80_00 ? 0x10_21 : 0)) & 0xff_ff;
    }
  }
  return crc.toString(16).toUpperCase().padStart(4, "0");
}

export function read(raw: string): ReadResult {
  if (
    typeof raw !== "string" ||
    !raw.length ||
    raw.length > 2048 ||
    /[^ -~]/.test(raw)
  ) {
    return { error: "input" } as const;
  }
  if (/^[a-z][a-z0-9+.-]*:/i.test(raw)) {
    return { error: "unrelated" } as const;
  }
  const fields = new Map<string, Field>();
  function consume(offset: number, limit: number, prefix = ""): boolean {
    while (offset < limit) {
      const header = raw.slice(offset, offset + 4);
      if (!/^\d{4}$/.test(header)) {
        return false;
      }
      const id = header.slice(0, 2);
      const path = prefix + id;
      const start = offset + 4;
      const end = start + Number(header.slice(2));
      if (end === start || end > limit || fields.has(path)) {
        return false;
      }
      if (
        !prefix &&
        ((offset === 0 && id !== "00") || (id === "63" && end !== limit))
      ) {
        return false;
      }
      fields.set(path, { path, start, end, value: raw.slice(start, end) });
      // 64 is inspected for ASCII metadata only. It never enables reuse.
      if (
        !prefix &&
        ["26", "62", "64"].includes(id) &&
        !consume(start, end, id + ".")
      ) {
        return false;
      }
      offset = end;
    }
    return true;
  }
  if (!consume(0, raw.length)) {
    return { error: "structure" } as const;
  }
  const crc = fields.get("63");
  if (
    !crc ||
    crc.value.length !== 4 ||
    crc16(raw.slice(0, crc.start)) !== crc.value
  ) {
    return { error: "checksum" } as const;
  }
  return { raw, fields } as const;
}
