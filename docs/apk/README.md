# El APK de Navata

El APK se construye y se firma en un repositorio **privado**, `alvar0suarez/navata-perfil`,
que es también donde la app guarda tus datos. Este repositorio es público: aquí no hay
ni claves ni datos.

```
navata-perfil (privado)
├── .github/workflows/apk.yml   ← copia de docs/apk/apk.yml
├── clave/navata.jks            ← la clave fija de firma (no se cambia NUNCA)
├── clave/contrasena.txt
├── apk/navata.txt              ← tocarlo lanza una build nueva
└── perfil/                     ← lo que sube la app: casa.json, topografia.json
```

## Por qué así

- **Firma fija.** Android solo instala encima un APK firmado con la misma clave. Cambiarla
  obliga a desinstalar, y desinstalar borra lo que hay en el teléfono. La clave vive en el
  repositorio privado: en uno público serviría para firmar un APK que se hiciera pasar
  por este.
- **`applicationId` estable**: `com.alvarosuarez.navata`, para siempre.
- **`versionCode` creciente**: el número de ejecución del workflow. La Release
  `app-latest` lo lleva en su texto (`versionCode=NNN`) y la app lo compara con el suyo.
- **Un solo token.** El que pegas en la app (Contenido: lectura y escritura, solo en
  `navata-perfil`) sube tus datos y lee la Release para actualizarse. No va dentro del APK.

## La clave, una vez

```bash
keytool -genkeypair -keystore clave/navata.jks -alias navata -keyalg RSA -keysize 2048 \
  -validity 36500 -storepass "$PASS" -keypass "$PASS" -dname "CN=Navata, O=alvar0suarez"
printf '%s' "$PASS" > clave/contrasena.txt
```

## Cuándo se construye

Al tocar `apk/` o el workflow (lo hace Claude al mergear algo en navata), a mano desde
Actions, y cada 6 h si navata ha cambiado.
