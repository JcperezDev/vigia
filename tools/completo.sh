#!/usr/bin/env bash
# Instalador completo (sin internet) a partir de una publicación ya firmada: out/<versión>/ con el zip, el manifiesto,
# Puente.exe y sus .sig. Comprueba las firmas con el propio Puente (--verify-manifest) antes de meterlas dentro.
#   bash tools/completo.sh 0.21.17        -> out/0.21.17/Vigia-Setup-Completo.exe (+ huella en out/0.21.17/completo.txt)
# No firma con Authenticode ni publica nada.
set -euo pipefail
cd "$(dirname "$0")/.."
VER="${1:?versión, p. ej. 0.21.17}"
SRC="out/$VER"
DOTNET="${DOTNET:-$USERPROFILE/.dotnet/dotnet.exe}"
ZIP="Vigia-$VER-win-x64.zip"
for f in "$ZIP" "$ZIP.sig" vigia-manifest.json vigia-manifest.json.sig Puente.exe Puente.exe.sig; do
  [ -s "$SRC/$f" ] || { echo "falta $SRC/$f" >&2; exit 1; }
done
"$SRC/Puente.exe" --verify-manifest "$(cygpath -w "$SRC/vigia-manifest.json")" | tee "$SRC/completo-firmas.txt"
grep -q ": bien$" "$SRC/completo-firmas.txt" || { echo "las firmas no cuadran; no se arma" >&2; exit 1; }
PAY="out/completo-payload-$VER"
rm -rf "$PAY" && mkdir -p "$PAY"
for f in "$ZIP" "$ZIP.sig" vigia-manifest.json vigia-manifest.json.sig Puente.exe Puente.exe.sig; do cp "$SRC/$f" "$PAY/"; done
OUTD="out/completo-build-$VER"
rm -rf "$OUTD"
"$DOTNET" publish app/Completo/Completo.csproj -c Release -o "$OUTD" -v quiet -nologo \
  -p:Payload="$(cygpath -w "$PWD/$PAY")" -p:Version="$VER" -p:SourceRevisionId="$(git rev-parse HEAD)"
cp "$OUTD/Vigia-Setup-Completo.exe" "$SRC/"
rm -rf "$PAY"
{ echo "Vigia-Setup-Completo.exe $(stat -c %s "$SRC/Vigia-Setup-Completo.exe") $(sha256sum "$SRC/Vigia-Setup-Completo.exe" | cut -d' ' -f1)"; } | tee "$SRC/completo.txt"
