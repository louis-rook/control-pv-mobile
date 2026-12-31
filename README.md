# PVN / PVV — App móvil

App Expo (React Native + TypeScript) para los roles `pvn` (Puntos de Venta Nacionales) y `pvv` (cajeras de los puntos principales) del sistema de inventario.

- **pvn**: registra ventas diarias por turno y sube comprobantes de pago QR (su punto de venta es fijo, asignado por el admin).
- **pvv**: si tiene un punto de venta fijo asignado, abre turno directo ahí; si es rotativa (sin punto fijo), elige el punto al abrir turno. El turno (abrir/cerrar) es el mismo estado real que usa la web (tabla `pvn_turnos`), consistente entre plataformas.

**Venta con turno:** si el turno o el punto trabaja con ventas, las dos ven Vender (abrir turno, cobrar, mis ventas y cierre con cuadre). Lo decide el servidor en `GET /api/pvn/ventas/contexto`, no el rol. Cada venta se guarda cifrada en el celular antes de enviarla y se reintenta con el mismo uuid. Necesita la API que acepta `soporta_ventas` al abrir turno: despliega la API antes de repartir el APK.

**Descuentos comerciales:** quien tiene ese módulo ve los descuentos de Comercial y los pasa a Regular u Oferta en Siesa. Las cajeras no lo ven. Detalle en `docs/descuentos-comerciales.md`.

Consume la misma API del backend Next.js (`inventory-app`) vía un JWT propio emitido por `POST /api/auth/mobile/login`.

## Requisitos previos en el backend

1. Migraciones SQL ejecutadas en Neon (tabla `pvn_pagos_qr`, columna `tipo` en `pvn_puntos_venta` + seed de los 5 puntos principales).
2. `BLOB_READ_WRITE_TOKEN` configurado en el backend (Vercel Blob).
3. Al menos un usuario con rol `pvn` (con punto de venta asignado) o `pvv` creado desde `/admin/usuarios`.

## Desarrollo local

```bash
npm install
cp .env.example .env.local
# Edita .env.local con la IP LAN de tu máquina (no localhost), ej:
# EXPO_PUBLIC_API_URL=http://192.168.1.100:3000

npx expo start
```

Antes de probar, revisa a qué dirección apunta `.env.local`: si es la de producción, las pruebas entran a producción. En el emulador se puede fijar en la misma terminal, sin tocar el archivo:

```powershell
$env:EXPO_PUBLIC_API_URL = 'http://localhost:3000'
npx expo start --go --localhost --clear
```

El manual para las cajeras está en `docs/manual/` (PDF y Word, con las capturas dentro). Se edita `manual-control-pv.html`, que toma las
capturas de `img/` y por eso no se puede enviar solo. Después se rehace todo, en este orden:

```powershell
python docs/manual/marcar-capturas.py   # solo si cambió una captura o sus números
python docs/manual/generar-pdf.py       # índice y PDF
python docs/manual/generar-word.py      # Word; al final, ábrelo, Ctrl+E, F9 y guarda para actualizar el índice
```

Necesita Edge y los paquetes de Python `pillow`, `pypdfium2`, `python-docx` y `lxml`.

Escanea el QR con la app **Expo Go** en un celular conectado a la misma red Wi-Fi que el backend (`npm run dev` en `inventory-app`).

## Estructura

```
app/                      # rutas (expo-router)
  login.tsx
  (app)/
    pvn-registrar.tsx      # rol pvn: ventas + pago QR (pestañas)
    pvv-pago-qr.tsx
src/
  context/                 # AuthContext (sesión)
  api/                      # cliente fetch + wrappers por dominio (incluye turno.ts)
  components/               # FotoComprobante, AppHeader, TabSwitcher, avisos de turno
  components/vender/        # catálogo, tirilla, cobro, mis ventas, cierre con cuadre
  hooks/                    # useColaVentas (envío de la cola)
  screens/                   # CajaScreen (elige el modo), VenderScreen, TurnoQRTab (turno + PagoQRForm), PvnVentasTab
  storage/                    # SecureStore (token + usuario, cola de ventas)
  utils/promociones.ts      # copia de lib/pvn/promociones.ts del backend: cambian juntas
```
