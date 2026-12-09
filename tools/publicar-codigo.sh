#!/usr/bin/env bash
# Prepara y revisa el árbol que se publica como código abierto en JcperezDev/vigia.
# Solo prepara y revisa: no sube nada ni toca ningún repo. Sale con 1 si se cuela algo que no debe publicarse.
#
# Uso: bash tools/publicar-codigo.sh <commit> <carpeta de salida, vacía o que no exista>
#
# Qué se queda fuera: docs/informes (auditorías internas, con rutas del PC donde se hicieron).
# El historial tampoco sale: el árbol es el de un solo commit.
set -uo pipefail
commit="${1:?Uso: bash tools/publicar-codigo.sh <commit> <carpeta de salida>}"
out="${2:?Falta la carpeta de salida}"
raiz="$(git rev-parse --show-toplevel)" || exit 2
if [ -e "$out" ] && [ -n "$(ls -A "$out" 2>/dev/null)" ]; then echo "La carpeta de salida no está vacía: $out"; exit 2; fi
mkdir -p "$out" || exit 2
sha="$(git -C "$raiz" rev-parse --verify "$commit^{commit}")" || { echo "No existe el commit $commit"; exit 2; }

( cd "$raiz" && git archive "$sha" -- . ':(exclude)docs/informes' ) | ( cd "$out" && tar -x ) || { echo "No se pudo sacar el árbol"; exit 2; }
echo "$sha" > "$out/.commit-de-origen"

fallos=0
mal() { echo "FAIL $1"; fallos=$((fallos + 1)); }
bien() { echo "OK   $1"; }
cd "$out" || exit 2

# 1. Nada que nombre a quien lo prepara: usuario de Windows, su forma corta 8.3 y el nombre del PC.
usuario="$(basename "${USERPROFILE:-$HOME}")"
equipo="${COMPUTERNAME:-$(hostname)}"
corto="$(printf '%s' "$usuario" | tr -d ' ' | cut -c1-6)~"
for dato in "$usuario" "$corto" "$equipo"; do
  [ ${#dato} -lt 4 ] && continue
  lista="$(grep -rIilF -e "$dato" . 2>/dev/null | head -20)"
  if [ -n "$lista" ]; then mal "aparece un dato del PC (${#dato} letras) en: $(echo "$lista" | tr '\n' ' ')"; else bien "ningún archivo lleva un dato del PC (${#dato} letras)"; fi
done

# 2. Nada que parezca una clave o un token (lo mismo que mira ci.yml, más Supabase y cadenas de conexión).
claves='(ghp_[A-Za-z0-9]{30,}|github_pat_[A-Za-z0-9_]{40,}|gho_[A-Za-z0-9]{30,}|AKIA[0-9A-Z]{16}|xox[baprs]-[A-Za-z0-9-]{10,}|sk-[A-Za-z0-9]{32,}|sb_secret_[A-Za-z0-9_-]{16,}|eyJhbGciOi[A-Za-z0-9_-]{16,}\.[A-Za-z0-9_-]{16,}|postgres(ql)?://[^ :/"]+:[^ @"]+@)'
lista="$(grep -rIlE -e "$claves" . 2>/dev/null | head -20)"
if [ -n "$lista" ]; then mal "algo parece una clave o un token en: $(echo "$lista" | tr '\n' ' ')"; else bien "nada parece una clave ni un token"; fi
# Una clave privada de verdad es la cabecera más su cuerpo en base64; la cabecera sola sale en pruebas que la buscan.
lista="$(grep -rIlE -e '-----BEGIN ([A-Z]+ )*PRIVATE KEY-----' . 2>/dev/null | while read -r f; do grep -qE '^[A-Za-z0-9+/=]{60,}$' "$f" && echo "$f"; done | head -20)"
if [ -n "$lista" ]; then mal "hay una clave privada entera en: $(echo "$lista" | tr '\n' ' ')"; else bien "ninguna clave privada entera"; fi

# 3. Ningún archivo de los que nunca se publican.
lista="$(find . -type f \( -iname '*.pem' -o -iname '*.key' -o -iname '*.pfx' -o -iname '*.p12' -o -iname '*.sig' -o -iname '*.log' -o -iname '.env' -o -iname '.env.*' -o -iname 'settings.json' -o -iname 'estado.json' \) | head -20)"
if [ -n "$lista" ]; then mal "hay archivos que no se publican: $(echo "$lista" | tr '\n' ' ')"; else bien "sin claves, firmas, registros ni ajustes locales"; fi

# 4. Lo que tiene que estar.
[ -d docs/informes ] && mal "docs/informes se coló" || bien "docs/informes se quedó fuera"
head -3 LICENSE | grep -q 'GNU GENERAL PUBLIC LICENSE' && head -3 LICENSE | grep -q 'Version 3' && bien "LICENSE es la GPL versión 3" || mal "LICENSE no es la GPL versión 3"
for f in README.md README.es.md THIRD-PARTY-NOTICES.md SECURITY.md support.json app/Vigia/Vigia.csproj app/Puente/Puente.csproj; do
  [ -f "$f" ] || mal "falta $f"
done
if grep -rIlE 'PolyForm' --include='*.html' --include='*.cs' --include='LICENSE' . 2>/dev/null | grep -v 'landing/legal.html' | grep -q .; then mal "queda la licencia anterior nombrada como vigente en: $(grep -rIlE 'PolyForm' --include='*.html' --include='*.cs' --include='LICENSE' . | grep -v 'landing/legal.html' | tr '\n' ' ')"; else bien "la licencia anterior solo se nombra como historia"; fi

# 5. Las direcciones que llevan el nombre de Vigia tienen que ser del proyecto. Un dominio parecido que es de
#    otra persona (pasó con el punto-app de «vigia», registrado por un tercero desde 2022) deja a su dueño servir el
#    install.ps1 que la web y el README mandan ejecutar. Para añadir una dirección aquí, comprobar antes por
#    RDAP que es nuestra: https://pubapi.registry.google/rdap/domain/<nombre>.app (200 = registrado).
# vigiaos.vercel.app es la dirección de ahora; vigiapc.vercel.app es la anterior y sigue en el mismo proyecto
# de Vercel. No soltarla nunca: notas viejas, winget y apps instaladas mandan a ella.
propias='^(vigiaos\.vercel\.app|vigiapc\.vercel\.app)$'
# app.vigia no sale a internet: es el nombre interno con el que WebView2 sirve la carpeta de la app.
internas='^(app\.vigia)$'
reservadas='\.(example|invalid|test)$'
con_esquema="$(grep -rIohiE 'https?://[A-Za-z0-9.-]*vigia[A-Za-z0-9.-]*' . 2>/dev/null | sed -E 's#^[A-Za-z]+://##; s#\.$##' | tr 'A-Z' 'a-z')"
sueltas="$(grep -rIohE '(^|[^A-Za-z0-9./@_-])vigia[a-z0-9-]*\.(app|com|dev|io|net|org)($|[^A-Za-z0-9-])' . 2>/dev/null | grep -oE 'vigia[a-z0-9-]*\.(app|com|dev|io|net|org)')"
ajenas="$(printf '%s\n%s\n' "$con_esquema" "$sueltas" | grep -v '^$' | sort -u | grep -vE "$propias" | grep -vE "$internas" | grep -vE "$reservadas")"
if [ -n "$ajenas" ]; then
  for d in $ajenas; do mal "dirección que no es del proyecto: $d en: $(grep -rIlF -e "$d" . 2>/dev/null | head -8 | tr '\n' ' ')"; done
else bien "las direcciones con el nombre de Vigia son del proyecto ($(printf '%s\n' "$con_esquema" | grep -c .) usos)"; fi

echo
echo "Árbol: $out ($(find . -type f | wc -l) archivos, commit $sha)"
if [ "$fallos" -gt 0 ]; then echo "$fallos FAIL: no publicar."; exit 1; fi
echo "0 FAIL. Falta compilar desde esta carpeta antes de publicar."
