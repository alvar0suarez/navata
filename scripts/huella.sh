#!/usr/bin/env bash
# Comprueba que un APK va firmado con la clave fija de Navata. Si no, Android no
# lo instala encima del que hay: exige desinstalar, y desinstalar borra lo que
# hay en el teléfono. Por eso falla en rojo, y falla también si alguna huella
# sale vacía (comparar dos cadenas vacías saldría verde siempre).
#
# Uso: scripts/huella.sh <apk> <keystore> <contraseña> [alias]
set -euo pipefail

APK="${1:?Falta el APK}"
KEYSTORE="${2:?Falta el keystore}"
PASS="${3:?Falta la contraseña}"
ALIAS="${4:-navata}"

APKSIGNER=$(ls "${ANDROID_HOME:-${ANDROID_SDK_ROOT:-/nonexistent}}"/build-tools/*/apksigner 2>/dev/null | sort -V | tail -1 || true)
[ -n "$APKSIGNER" ] || { echo "::error::No encuentro apksigner en las build-tools del SDK."; exit 1; }

normaliza() { awk '{print $NF}' | tr -d ':' | tr 'A-Z' 'a-z'; }
HUELLA=$("$APKSIGNER" verify --print-certs "$APK" | grep -m1 -i 'certificate SHA-256 digest' | normaliza || true)
ESPERADA=$(keytool -list -v -keystore "$KEYSTORE" -storepass "$PASS" -alias "$ALIAS" | grep -m1 'SHA256:' | normaliza || true)

echo "APK      → ${HUELLA:-(vacía)}"
echo "keystore → ${ESPERADA:-(vacía)}"
if [ -z "$HUELLA" ] || [ -z "$ESPERADA" ]; then
  echo "::error::No he podido leer alguna de las dos huellas."; exit 1
fi
if [ "$HUELLA" != "$ESPERADA" ]; then
  echo "::error::El APK NO va firmado con la clave fija: no se instalaría encima."; exit 1
fi
echo "Firma correcta: se instala encima sin perder nada."
