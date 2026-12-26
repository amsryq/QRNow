"""Set CI versions in the compiled Android XML without rebuilding native code."""

from pathlib import Path
from struct import pack, pack_into, unpack_from
import sys


def version_manifest(xml, version, code):
    # Android ResourceTypes.h: ResXMLTree_header, then ResStringPool_header.
    if unpack_from("<HHI", xml) != (3, 8, len(xml)):
        raise ValueError("Expected binary Android XML")
    kind, header, size, count, styles, flags, start, _ = unpack_from("<HH6I", xml, 8)
    if (kind, header, styles, start) != (1, 28, 0, 28 + count * 4) or flags & 1:
        raise ValueError("Unsupported manifest string pool")
    if not version.isascii() or len(version) >= 128:
        raise ValueError("Expected a short ASCII version")

    # Append a string so existing references and the resource map stay valid.
    if flags & 0x100:
        entry = bytes([len(version)] * 2) + version.encode() + b"\0"
    else:
        entry = pack("<H", len(version)) + version.encode("utf-16le") + b"\0\0"
    entry += bytes(-len(entry) % 4)
    end = 8 + size
    result = bytearray(xml[:8 + start] + pack("<I", size - start)
                       + xml[8 + start:end] + entry + xml[end:])
    pack_into("<I", result, 4, len(result))
    pack_into("<II", result, 12, size + 4 + len(entry), count + 1)
    pack_into("<I", result, 28, start + 4)

    pos = end + 4 + len(entry)
    resources = ()
    while pos < len(result):
        kind, header, size = unpack_from("<HHI", result, pos)
        if size < 8 or pos + size > len(result):
            raise ValueError("Invalid XML chunk")
        if kind == 0x180:
            resources = unpack_from(f"<{(size - header) // 4}I", result, pos + header)
        if kind == 0x102:  # First start element is the manifest.
            ext = pos + header
            offset, stride, total = unpack_from("<HHH", result, ext + 8)
            changed = set()
            for i in range(total):
                attr = ext + offset + i * stride
                name, = unpack_from("<I", result, attr + 4)
                if name >= len(resources):
                    continue
                resource = resources[name]
                if resource == 0x0101021B:  # android:versionCode
                    pack_into("<IHBBI", result, attr + 8, 0xFFFFFFFF, 8, 0, 16, code)
                    changed.add(resource)
                if resource == 0x0101021C:  # android:versionName
                    pack_into("<IHBBI", result, attr + 8, count, 8, 0, 3, count)
                    changed.add(resource)
            if len(changed) == 2:
                return result
            break
        pos += size
    raise ValueError("Missing Android version attributes")


if __name__ == "__main__":
    path = Path(sys.argv[1])
    path.write_bytes(version_manifest(path.read_bytes(), sys.argv[2], int(sys.argv[3])))
