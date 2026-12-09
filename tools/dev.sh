#!/usr/bin/env bash
# Vigia Dev: compila la Vigia de pruebas y la instala en este PC, al lado de la pública. Ver docs/DEV.md.
#
#   bash tools/dev.sh            compila, selftest, instala (un «Sí» de UAC) y la deja lista en el menú Inicio
#   bash tools/dev.sh --rapido   igual, sin selftest
#   bash tools/dev.sh --compilar solo compila en out/dev/Vigia (sin instalar, sin UAC)
#   bash tools/dev.sh --instalar instala lo que ya está en out/dev/Vigia (sin compilar)
#   bash tools/dev.sh --quitar   quita la de pruebas (servicio, carpeta y acceso directo; no los datos)
#
# Sin firma, sin Puente, sin GitHub, sin notas: nada de esto vale para publicar. Para publicar sigue tools/release.sh,
# que se niega a empaquetar una compilación dev.
set -euo pipefail
cd "$(dirname "$0")/.."
DOTNET="$USERPROFILE/.dotnet/dotnet.exe"
OUT="out/dev"
MODO="${1:-}"
win() { cygpath -w "$1" 2>/dev/null || echo "$1"; }

instalar() {   # $1 = argumentos para dev-install.ps1
  local res="$OUT/instalar.txt"; rm -f "$res"
  local ps1; ps1="$(win "$PWD/tools/dev-install.ps1")"
  local resw; resw="$(win "$PWD/$res")"
  echo "Pide permiso de administrador (UAC): dale «Sí»."
  powershell.exe -NoProfile -Command "try { Start-Process powershell.exe -Verb RunAs -WindowStyle Hidden -ArgumentList '-NoProfile','-ExecutionPolicy','Bypass','-WindowStyle','Hidden','-File','\"$ps1\"',$1,'-Resultado','\"$resw\"' -ErrorAction Stop } catch { 'UAC: ' + \$_.Exception.Message; exit 1 }" \
    || { echo "No se dio el permiso: no se instaló nada."; exit 1; }
  for _ in $(seq 1 180); do [ -s "$res" ] && grep -q '^.* rc [0-9]' "$res" && break; sleep 1; done
  [ -s "$res" ] || { echo "No llegó respuesta del instalador en 3 minutos."; exit 1; }
  cat "$res"
  grep -q ' rc 0$' "$res"
}

if [ "$MODO" = "--quitar" ]; then mkdir -p "$OUT"; instalar "'-Quitar'"; exit $?; fi
if [ "$MODO" = "--instalar" ]; then
  [ -f "$OUT/Vigia/Vigia.exe" ] || { echo "No hay compilación en $OUT/Vigia: usa tools/dev.sh --compilar."; exit 1; }
  instalar "'-Origen','\"$(win "$PWD/$OUT/Vigia")\"'"; rc=$?
  [ $rc = 0 ] && echo "Listo: abre «Vigia Dev» desde el menú Inicio."; exit $rc
fi

rm -rf "$OUT/Vigia"; mkdir -p "$OUT"
echo "Compilando Vigia Dev…"
"$DOTNET" publish app/Vigia/Vigia.csproj -c Release -r win-x64 --self-contained true -o "$OUT/Vigia" \
  -v quiet -nologo -m:1 -nodeReuse:false -p:SensorService=true -p:Canal=dev -p:SourceRevisionId="$(git rev-parse HEAD)"
set +e; "$OUT/Vigia/Vigia.exe" --canal < /dev/null > /dev/null 2>&1; rc=$?; set -e
[ "$rc" = 10 ] || { echo "La compilación no salió como dev (--canal rc $rc)."; exit 1; }
sucio=""; git diff --quiet HEAD -- app/Vigia 2>/dev/null || sucio=" + cambios sin commit"
echo "$(git rev-parse --short HEAD)$sucio $(date '+%Y-%m-%d %H:%M')" > "$OUT/Vigia/dev-commit.txt"

if [ "$MODO" != "--rapido" ] && [ "$MODO" != "--compilar" ]; then
  ST="$OUT/selftest"; rm -rf "$ST"; mkdir -p "$ST/data"
  set +e; VIGIA_DATA="$(win "$PWD/$ST/data")" "$OUT/Vigia/Vigia.exe" --selftest "$(win "$PWD/$ST/out.txt")" < /dev/null; rc=$?; set -e
  echo "  selftest: $(grep -c '^OK' "$ST/out.txt" || true) OK, $(grep -c '^FAIL' "$ST/out.txt" || true) FAIL"
  [ "$rc" = 0 ] || { grep '^FAIL' "$ST/out.txt" | head -20; echo "El selftest falló: no se instala."; exit 1; }
fi

[ "$MODO" = "--compilar" ] && { echo "Compilada en $OUT/Vigia ($(cat "$OUT/Vigia/dev-commit.txt"))."; exit 0; }
instalar "'-Origen','\"$(win "$PWD/$OUT/Vigia")\"'"
echo "Listo: abre «Vigia Dev» desde el menú Inicio."
