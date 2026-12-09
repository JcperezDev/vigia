"""Contraste opcional, sin red: solo biblioteca estándar; no forma parte del lector C#.

Uso: python tests/verify_image.py <imagen> <json del lector>
Contrasta cada salida LZMA y las cabeceras IFR mediante un recorrido independiente.
"""
import collections
import hashlib
import json
import lzma
from pathlib import Path
import struct
import sys
import uuid


def verify(image_path, json_path):
    image = Path(image_path).read_bytes()
    actual = json.loads(Path(json_path).read_text(encoding="utf-8"))
    assert hashlib.sha256(image).hexdigest() == actual["imageSha256"]
    compression_guid = uuid.UUID("ee4e5898-3914-4259-9d6e-dc7bd79403cf").bytes_le
    setup_guid = uuid.UUID("ec87d643-eba4-4bb5-a1e5-3f3e36b20da9").bytes_le
    sections, forms, selected = [], [], []

    def walk(data, source, depth):
        # No reutiliza los árboles ni las condiciones del lector; valida la estructura lineal.
        for start in range(len(data) - 27):
            if data[start + 3:start + 5] != b"\x02\x0e":
                continue
            length = int.from_bytes(data[start:start + 3], "little")
            if not data[start + 5] & 128 or start + length > len(data):
                continue
            p, end, nesting, count, question_count, form_count = start + 4, start + length, 0, 0, 0, 0
            stores, questions = {}, []
            try:
                while p < end:
                    op, header = data[p:p + 2]
                    size = header & 127
                    assert size >= 2 and p + size <= end and op <= 0x64
                    nesting += header >> 7
                    if op == 0x29:
                        nesting -= 1
                        assert nesting >= 0 and size == 2
                    count += 1
                    form_count += op == 1
                    question_count += op in (5, 6, 7)
                    if op == 0x24:
                        store_id, store_size = struct.unpack_from("<HH", data, p + 18)
                        stores[store_id] = (data[p + 2:p + 18], data[p + 22:p + size].rstrip(b"\0"), store_size)
                    if op in (5, 6, 7):
                        qid, store, offset = struct.unpack_from("<HHH", data, p + 6)
                        width = 1 if op == 6 else 1 << (data[p + 13] & 3)
                        questions.append((qid, store, offset, width))
                    p += size
                assert nesting == 0 and p == end and count > 2
                guid = str(uuid.UUID(bytes_le=data[start + 6:start + 22]))
                forms.append((source, start, count, question_count, form_count))
                selected.extend((guid, qid, store, offset, width) for qid, store, offset, width in questions
                                if store in stores and stores[store][:2] == (setup_guid, b"Setup"))
            except (AssertionError, ValueError, IndexError, struct.error):
                continue

        position = 0
        while True:
            found = data.find(compression_guid, position)
            if found < 0:
                break
            position = found + 16
            start = found - 4
            if start < 0 or start + 24 > len(data) or data[start + 3] != 2:
                continue
            length = int.from_bytes(data[start:start + 3], "little")
            offset = struct.unpack_from("<H", data, start + 20)[0]
            if not (24 <= offset < length and start + length <= len(data)):
                continue
            output = lzma.decompress(data[start + offset:start + length], format=lzma.FORMAT_ALONE)
            child = source + "/0x" + format(start, "X")
            sections.append({"source": child, "length": len(output), "sha256": hashlib.sha256(output).hexdigest()})
            assert depth < 8
            walk(output, child, depth + 1)

    walk(image, "imagen", 0)
    assert sections == actual["compressionSections"], "Diferencia en una salida LZMA."
    expected_forms = sorted((f["source"], f["packageOffset"], f["operationCount"], f["questionCount"], len(f["forms"])) for f in actual["formSets"])
    assert sorted(forms) == expected_forms, "Diferencia en los formsets o preguntas."
    actual_selected = [(s["formSet"], s["questionId"], s["varStoreId"], s["offset"], s["size"]) for s in actual["settings"]]
    assert collections.Counter(selected) == collections.Counter(actual_selected), "Diferencia en las preguntas de Setup."
    print(f"Contraste correcto: {len(sections)} salidas LZMA, {len(forms)} formsets, {sum(f[3] for f in forms)} preguntas, {len(selected)} ajustes de Setup.")
    print(f"Bytes descomprimidos contrastados: {sum(s['length'] for s in sections)}.")


if __name__ == "__main__":
    verify(*sys.argv[1:])
