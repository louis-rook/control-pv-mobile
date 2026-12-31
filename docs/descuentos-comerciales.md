# Descuentos comerciales (versión 1.5.0)

Quien trabaja con los descuentos de Comercial los ve y los pasa a Regular u Oferta en Siesa desde el celular. Es la misma lista de la
pestaña web; agregar, quitar de Comercial, ver líneas, programación y descuentos totales siguen solo en la web.

## Quién entra
- Con el módulo `comercial_descuentos` o `comercial_descuentos_admin`, o rol `admin`. Nunca `pvn` ni `pvv`.
- No pide punto de venta ni turno. `src/utils/homeRoute.ts` decide a dónde va cada usuario al entrar.
- La pantalla solo oculta: el permiso real lo revisa el servidor en cada petición.
- Los módulos se guardan al iniciar sesión. Si se da el módulo a alguien con la sesión abierta, debe salir y volver a entrar.
- Quien también tiene Movimientos TIC (o es admin) ve las dos pestañas.

## Cómo se envía un cambio (`src/screens/DescuentosScreen.tsx`)
1. Confirmación con nombre, código, efecto y si va a Siesa real o de pruebas.
2. Se consulta la lista otra vez. Si falla, cambió el ambiente, quedó bloqueado o ya no está, **no se envía**.
3. Un solo envío, con espera de 75 s (el servidor corta a los 60 s). **Nunca se reintenta solo ni se guarda en cola**: sin internet no se envía.
4. Si se pierde la respuesta, la app dice que no se pudo confirmar. Repetir el mismo botón a los dos minutos no daña nada.
5. Siempre se recarga la lista, y hasta entonces los botones de esa fila siguen bloqueados.

Las líneas se envían con `linea.id`; el número que se ve en pantalla es `linea.nro`. No son lo mismo.

## Límites
- El estado es el último cambio hecho desde la app (web o celular). Si alguien lo cambió en Siesa, no se puede saber.
- Quien administra ve en el celular solo los de Comercial, aunque el servidor le permita cambiar también los de Sistemas.

## Orden de salida
Primero el servidor (`inventory-app`) en producción y después el APK. Las cajeras no necesitan el APK nuevo por este cambio.
Las reglas del servidor y cómo cortar el acceso están en `docs/modulos/comercial.md` (sección 9) de `inventory-app`.
