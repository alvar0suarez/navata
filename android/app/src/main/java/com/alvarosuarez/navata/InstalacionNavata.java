package com.alvarosuarez.navata;

import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.content.pm.PackageInstaller;
import android.os.Build;
import android.widget.Toast;

/**
 * La respuesta del sistema a la instalación que pide `NavataNative.instalar`.
 *
 *  · Hace falta confirmar (la primera vez que Navata se instala a sí misma, o si
 *    falta el permiso de instalar apps): se abre la confirmación del sistema. Sin
 *    esto, la sesión esperaría una confirmación que nadie ve.
 *  · Ha ido bien: nada que hacer; el sistema ya ha cerrado la versión vieja.
 *  · Ha fallado: se dice en una línea, y el aviso de la app sigue ahí para reintentar.
 */
public class InstalacionNavata extends BroadcastReceiver {

    @Override
    public void onReceive(Context contexto, Intent intent) {
        int estado = intent.getIntExtra(PackageInstaller.EXTRA_STATUS, PackageInstaller.STATUS_FAILURE);
        if (estado == PackageInstaller.STATUS_PENDING_USER_ACTION) {
            Intent confirmar;
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
                confirmar = intent.getParcelableExtra(Intent.EXTRA_INTENT, Intent.class);
            } else {
                confirmar = intent.getParcelableExtra(Intent.EXTRA_INTENT);
            }
            if (confirmar == null) return;
            confirmar.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            try {
                contexto.startActivity(confirmar);
            } catch (Exception e) {
                // Sin poder abrirla, el botón del aviso lo vuelve a intentar.
            }
            return;
        }
        if (estado != PackageInstaller.STATUS_SUCCESS) {
            Toast.makeText(contexto, "No se ha podido instalar la versión nueva. Prueba otra vez desde el aviso.",
                    Toast.LENGTH_LONG).show();
        }
    }
}
