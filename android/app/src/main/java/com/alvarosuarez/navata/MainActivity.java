package com.alvarosuarez.navata;

import android.app.Activity;
import android.content.Intent;
import android.net.Uri;
import android.os.Bundle;
import android.speech.RecognizerIntent;

import com.getcapacitor.BridgeActivity;

import org.json.JSONObject;

import java.io.OutputStream;
import java.util.ArrayList;

public class MainActivity extends BridgeActivity {

    @Override
    public void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        // Desde el JS: window.NavataNative (guardar ficheros, versión, actualizarse).
        getBridge().getWebView().addJavascriptInterface(new NavataNative(this), "NavataNative");
    }

    /*
     * Lo que espera a que elijas dónde guardarlo. No cabe en un Intent (una copia
     * con fotos son decenas de MB), así que espera aquí entre la llamada del JS y
     * la vuelta del «Guardar como».
     */
    private static byte[] guardadoPendiente = null;

    static synchronized void prepararGuardado(byte[] datos) {
        guardadoPendiente = datos;
    }

    private static synchronized byte[] recogerGuardado() {
        byte[] d = guardadoPendiente;
        guardadoPendiente = null;
        return d;
    }

    @Override
    public void onActivityResult(int codigo, int resultado, Intent datos) {
        super.onActivityResult(codigo, resultado, datos);
        if (codigo == NavataNative.CODIGO_GUARDAR) {
            escribirGuardado(resultado, datos);
        } else if (codigo == NavataNative.CODIGO_DICTAR) {
            devolverDictado(this, textoDictado(resultado, datos));
        }
    }

    /** Lo que entendió el reconocedor: la primera opción, o null si nada. */
    private static String textoDictado(int resultado, Intent datos) {
        if (resultado != Activity.RESULT_OK || datos == null) return null;
        ArrayList<String> oido = datos.getStringArrayListExtra(RecognizerIntent.EXTRA_RESULTS);
        return oido == null || oido.isEmpty() ? null : oido.get(0);
    }

    /**
     * `window.__navataDictado(texto)`. El texto es libre: va con JSONObject.quote, o el
     * primer apóstrofo rompería la sentencia (y sería una inyección).
     */
    static void devolverDictado(Activity actividad, String texto) {
        if (!(actividad instanceof MainActivity)) return;
        MainActivity yo = (MainActivity) actividad;
        yo.runOnUiThread(() -> {
            try {
                String js = "window.__navataDictado && window.__navataDictado("
                        + (texto == null ? "null" : JSONObject.quote(texto)) + ")";
                yo.getBridge().getWebView().evaluateJavascript(js, null);
            } catch (Exception e) {
                // El WebView ya no está: no hay a quién contárselo.
            }
        });
    }

    /**
     * Vuelta del «Guardar como». Se escribe aquí, y solo si se escribe entero se le
     * dice al JS que sí: decir «guardado» antes de tiempo es peor que no decir nada.
     */
    private void escribirGuardado(int resultado, Intent datos) {
        byte[] contenido = recogerGuardado();
        if (resultado != Activity.RESULT_OK || datos == null || datos.getData() == null || contenido == null) {
            devolverGuardado(this, false, "");
            return;
        }
        Uri destino = datos.getData();
        new Thread(() -> {
            boolean ok;
            try (OutputStream os = getContentResolver().openOutputStream(destino, "wt")) {
                if (os == null) throw new java.io.IOException("sin destino");
                os.write(contenido);
                os.flush();
                ok = true;
            } catch (Exception e) {
                ok = false;
            }
            devolverGuardado(this, ok, String.valueOf(destino.getLastPathSegment()));
        }).start();
    }

    /** `window.__navataGuardado(ok, nombre)`, con el nombre escapado. */
    static void devolverGuardado(Activity actividad, boolean ok, String nombre) {
        if (!(actividad instanceof MainActivity)) return;
        MainActivity yo = (MainActivity) actividad;
        yo.runOnUiThread(() -> {
            try {
                String js = "window.__navataGuardado && window.__navataGuardado("
                        + ok + "," + JSONObject.quote(nombre) + ")";
                yo.getBridge().getWebView().evaluateJavascript(js, null);
            } catch (Exception e) {
                // El WebView ya no está: no hay a quién contárselo.
            }
        });
    }
}
