package com.alvarosuarez.navata;

import android.app.Activity;
import android.app.DownloadManager;
import android.app.PendingIntent;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.content.IntentFilter;
import android.content.pm.PackageInfo;
import android.content.pm.PackageInstaller;
import android.database.Cursor;
import android.net.Uri;
import android.os.Build;
import android.speech.RecognizerIntent;
import android.util.Base64;
import android.webkit.JavascriptInterface;

import androidx.core.content.FileProvider;

import java.io.File;
import java.io.FileInputStream;
import java.io.InputStream;
import java.io.OutputStream;

/**
 * Puente JS ↔ nativo de Navata. Cuatro cosas y nada más:
 *
 *   · versionCode()  — qué build hay instalada, para saber si hay una nueva.
 *   · guardarFichero — el WebView de Android NO descarga blobs: la descarga de la
 *                      web (createObjectURL + clic) no hace nada dentro del APK, sin
 *                      error. Exportar va por el «Guardar como» del sistema.
 *   · downloadAndInstall — descarga el APK de la Release e instala ENCIMA.
 *   · dictar         — el WebView tampoco trae el reconocimiento de voz del navegador
 *                      (webkitSpeechRecognition existe en Chrome, no aquí): se dicta con
 *                      el reconocedor del sistema, que graba él (sin permiso de micro).
 *
 * Instalar encima (sin desinstalar, sin perder lo que hay en el teléfono) solo
 * funciona con la firma fija, el applicationId estable y un versionCode creciente.
 */
public class NavataNative {

    static final int CODIGO_GUARDAR = 4801;
    static final int CODIGO_DICTAR = 4802;

    private final Activity actividad;

    NavataNative(Activity actividad) {
        this.actividad = actividad;
    }

    /** versionCode del APK instalado; 0 si no se puede leer. */
    @JavascriptInterface
    public int versionCode() {
        try {
            PackageInfo info = actividad.getPackageManager().getPackageInfo(actividad.getPackageName(), 0);
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) {
                return (int) info.getLongVersionCode();
            }
            return info.versionCode;
        } catch (Exception e) {
            return 0;
        }
    }

    /**
     * Guarda un fichero donde elijas («Guardar como»). Llega en base64 porque puede
     * ser binario (el .zip con las fotos). La respuesta vuelve por
     * `window.__navataGuardado(ok, nombre)` cuando está ESCRITO, no antes.
     */
    @JavascriptInterface
    public void guardarFichero(final String nombre, final String base64, final String mime) {
        final byte[] datos;
        try {
            datos = Base64.decode(base64, Base64.DEFAULT);
        } catch (Exception e) {
            MainActivity.devolverGuardado(actividad, false, "");
            return;
        }
        MainActivity.prepararGuardado(datos);
        actividad.runOnUiThread(() -> {
            try {
                Intent intent = new Intent(Intent.ACTION_CREATE_DOCUMENT);
                intent.addCategory(Intent.CATEGORY_OPENABLE);
                intent.setType(mime == null || mime.isEmpty() ? "application/octet-stream" : mime);
                intent.putExtra(Intent.EXTRA_TITLE, nombre);
                actividad.startActivityForResult(intent, CODIGO_GUARDAR);
            } catch (Exception e) {
                MainActivity.prepararGuardado(null);
                MainActivity.devolverGuardado(actividad, false, "");
            }
        });
    }

    /** Si hay un reconocedor de voz en el móvil (para no ofrecer un micro que no hace nada). */
    @JavascriptInterface
    public boolean puedeDictar() {
        try {
            return new Intent(RecognizerIntent.ACTION_RECOGNIZE_SPEECH)
                    .resolveActivity(actividad.getPackageManager()) != null;
        } catch (Exception e) {
            return false;
        }
    }

    /**
     * Abre el dictado del sistema en español. Lo oído vuelve por
     * `window.__navataDictado(texto)` (o null si no se dijo nada o se canceló).
     */
    @JavascriptInterface
    public void dictar(final String indicacion) {
        actividad.runOnUiThread(() -> {
            try {
                Intent intent = new Intent(RecognizerIntent.ACTION_RECOGNIZE_SPEECH);
                intent.putExtra(RecognizerIntent.EXTRA_LANGUAGE_MODEL, RecognizerIntent.LANGUAGE_MODEL_FREE_FORM);
                intent.putExtra(RecognizerIntent.EXTRA_LANGUAGE, "es-ES");
                intent.putExtra(RecognizerIntent.EXTRA_MAX_RESULTS, 1);
                if (indicacion != null && !indicacion.isEmpty()) {
                    intent.putExtra(RecognizerIntent.EXTRA_PROMPT, indicacion);
                }
                actividad.startActivityForResult(intent, CODIGO_DICTAR);
            } catch (Exception e) {
                MainActivity.devolverDictado(actividad, null);
            }
        });
    }

    private static volatile boolean descargaEnCurso = false;

    /**
     * Descarga el APK de la Release (repositorio privado: va con el token en la
     * cabecera) y lo instala encima. Se protege contra dos llamadas a la vez: la
     * lanzan el detector y el botón, y la segunda borraría el fichero de la primera.
     */
    @JavascriptInterface
    public void downloadAndInstall(final String assetApiUrl, final String token) {
        synchronized (NavataNative.class) {
            if (descargaEnCurso) return;
            descargaEnCurso = true;
        }
        try {
            final File destino = new File(actividad.getExternalFilesDir(null), "navata-actualizacion.apk");
            if (destino.exists() && !destino.delete()) {
                descargaEnCurso = false;
                return;
            }
            DownloadManager.Request peticion = new DownloadManager.Request(Uri.parse(assetApiUrl));
            if (token != null && !token.isEmpty()) {
                peticion.addRequestHeader("Authorization", "Bearer " + token);
            }
            // Sin esto GitHub devuelve el JSON del asset en vez del binario.
            peticion.addRequestHeader("Accept", "application/octet-stream");
            peticion.setTitle("Navata");
            peticion.setDescription("Descargando la versión nueva…");
            peticion.setDestinationUri(Uri.fromFile(destino));
            peticion.setNotificationVisibility(DownloadManager.Request.VISIBILITY_VISIBLE_NOTIFY_COMPLETED);

            final DownloadManager gestor = (DownloadManager) actividad.getSystemService(Context.DOWNLOAD_SERVICE);
            final long id = gestor.enqueue(peticion);

            BroadcastReceiver alTerminar = new BroadcastReceiver() {
                @Override
                public void onReceive(Context contexto, Intent intent) {
                    long terminado = intent.getLongExtra(DownloadManager.EXTRA_DOWNLOAD_ID, -1);
                    if (terminado != id) return;
                    try {
                        contexto.unregisterReceiver(this);
                    } catch (Exception ignorado) {
                        // Ya estaba dado de baja.
                    }
                    descargaEnCurso = false;
                    if (descargaCorrecta(gestor, id)) instalar(destino);
                }
            };
            IntentFilter filtro = new IntentFilter(DownloadManager.ACTION_DOWNLOAD_COMPLETE);
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
                actividad.registerReceiver(alTerminar, filtro, Context.RECEIVER_EXPORTED);
            } else {
                actividad.registerReceiver(alTerminar, filtro);
            }
        } catch (Exception e) {
            // Si algo falla, el aviso sigue ahí para reintentar. Una actualización
            // nunca rompe la app.
            descargaEnCurso = false;
        }
    }

    private boolean descargaCorrecta(DownloadManager gestor, long id) {
        Cursor c = null;
        try {
            c = gestor.query(new DownloadManager.Query().setFilterById(id));
            if (c != null && c.moveToFirst()) {
                int columna = c.getColumnIndex(DownloadManager.COLUMN_STATUS);
                return columna >= 0 && c.getInt(columna) == DownloadManager.STATUS_SUCCESSFUL;
            }
            return false;
        } catch (Exception e) {
            return false;
        } finally {
            if (c != null) c.close();
        }
    }

    /**
     * Instala encima con `PackageInstaller`: así, desde Android 12, a partir de la
     * segunda vez no pregunta (la primera sí: la resuelve InstalacionNavata). Si la
     * sesión falla, cae al instalador de siempre, que pregunta.
     */
    private void instalar(File apk) {
        try {
            PackageInstaller instalador = actividad.getPackageManager().getPackageInstaller();
            PackageInstaller.SessionParams parametros =
                    new PackageInstaller.SessionParams(PackageInstaller.SessionParams.MODE_FULL_INSTALL);
            parametros.setAppPackageName(actividad.getPackageName());
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
                parametros.setRequireUserAction(PackageInstaller.SessionParams.USER_ACTION_NOT_REQUIRED);
            }
            int sesionId = instalador.createSession(parametros);
            try (PackageInstaller.Session sesion = instalador.openSession(sesionId)) {
                try (InputStream entrada = new FileInputStream(apk);
                        OutputStream salida = sesion.openWrite("navata.apk", 0, apk.length())) {
                    byte[] trozo = new byte[64 * 1024];
                    int n;
                    while ((n = entrada.read(trozo)) != -1) {
                        salida.write(trozo, 0, n);
                    }
                    sesion.fsync(salida);
                }
                Intent aviso = new Intent(actividad, InstalacionNavata.class);
                // MUTABLE a la fuerza: el sistema rellena el estado en los extras.
                // Es seguro porque el intent es explícito (lleva la clase).
                int banderas = PendingIntent.FLAG_UPDATE_CURRENT
                        | (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S ? PendingIntent.FLAG_MUTABLE : 0);
                PendingIntent pendiente = PendingIntent.getBroadcast(actividad, sesionId, aviso, banderas);
                sesion.commit(pendiente.getIntentSender());
            }
        } catch (Exception e) {
            instalarConIntent(apk);
        }
    }

    private void instalarConIntent(File apk) {
        try {
            Uri uri = FileProvider.getUriForFile(actividad, actividad.getPackageName() + ".fileprovider", apk);
            Intent intent = new Intent(Intent.ACTION_VIEW);
            intent.setDataAndType(uri, "application/vnd.android.package-archive");
            intent.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
            intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            actividad.startActivity(intent);
        } catch (Exception e) {
            // El APK queda descargado y se puede instalar a mano.
        }
    }
}
