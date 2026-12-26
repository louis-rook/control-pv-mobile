import { apiFetch } from './client'
import type { ContextoVenta, DetalleVenta, EstadoCuadre, ItemVenta, MisVentasApi, OrigenFoto, ResultadoSync, VentaEnvio } from '../types/vender'

// Con mala señal una petición puede quedar colgada sin fallar: pasado este tiempo se trata como "sin conexión".
// Las ventas y las fotos se pueden reintentar sin duplicar porque llevan su propio uuid.
const ESPERA = 25_000
const ESPERA_LARGA = 60_000 // subidas de foto y cierre de turno

export function getContextoVenta(token: string) {
  return apiFetch<ContextoVenta>('/api/pvn/ventas/contexto', { token, timeoutMs: ESPERA })
}

export function postSincronizar(token: string, ventas: VentaEnvio[]) {
  return apiFetch<{ resultados: ResultadoSync[] }>('/api/pvn/ventas/sincronizar', { method: 'POST', token, body: { ventas }, timeoutMs: ESPERA })
}

const archivo = (uri: string, name: string) => ({ uri, name, type: 'image/jpeg' }) as unknown as Blob

/** Foto de una transferencia. Se sube ANTES de la venta; el servidor exige que el pago tenga este mismo valor. */
export function postFotoTransferencia(token: string, p: { uri: string; valor: number; uuid: string; turnoId: number }) {
  const form = new FormData()
  form.append('foto', archivo(p.uri, 'comprobante.jpg'))
  form.append('valor', String(p.valor))
  form.append('uuid', p.uuid)
  form.append('turno_id', String(p.turnoId))
  return apiFetch<{ id: number }>('/api/qr/pagos', { method: 'POST', token, formData: form, timeoutMs: ESPERA_LARGA })
}

export function getMisVentas(token: string) {
  return apiFetch<MisVentasApi>('/api/pvn/ventas', { token, timeoutMs: ESPERA })
}

export function getDetalleVenta(token: string, uuid: string) {
  return apiFetch<DetalleVenta>(`/api/pvn/ventas/${uuid}`, { token, timeoutMs: ESPERA })
}

// ── PDF que arma el servidor: comprobante de una venta propia y reporte de un cierre propio (últimos 7 días) ──
export const rutaPdfVenta = (uuid: string) => `/api/pvn/ventas/${uuid}/pdf`
export const rutaPdfCierre = (turnoId: number) => `/api/pvn/turnos/cierres/${turnoId}/pdf`

export function getPdf(token: string, ruta: string) {
  return apiFetch<Uint8Array>(ruta, { token, timeoutMs: ESPERA, binario: true })
}

export function postAnularVenta(token: string, uuid: string, motivo: string) {
  return apiFetch<unknown>(`/api/pvn/ventas/${uuid}/anular`, { method: 'POST', token, body: { motivo }, timeoutMs: ESPERA })
}

export function cambiarFavorito(token: string, puntoId: number, item: ItemVenta, marcar: boolean) {
  if (marcar) {
    return apiFetch<unknown>('/api/pvn/favoritos', { method: 'POST', token, body: { punto_venta_id: puntoId, f120_id: item.f120_id, unidad: item.unidad }, timeoutMs: ESPERA })
  }
  const qs = `punto_venta_id=${puntoId}&f120_id=${item.f120_id}&unidad=${encodeURIComponent(item.unidad)}`
  return apiFetch<unknown>(`/api/pvn/favoritos?${qs}`, { method: 'DELETE', token, timeoutMs: ESPERA })
}

// ── Cierre con cuadre de caja ──
const CUADRE = '/api/pvn/turnos/cuadre'

export function getCuadre(token: string) {
  return apiFetch<EstadoCuadre>(CUADRE, { token, timeoutMs: ESPERA })
}

export function postConteo(token: string, accion: 'contar' | 'recontar', turnoId: number, efectivo: number, datafono: number) {
  return apiFetch<EstadoCuadre>(CUADRE, { method: 'POST', token, body: { accion, turno_id: turnoId, efectivo, datafono }, timeoutMs: ESPERA })
}

export function postConfirmarCierre(token: string, turnoId: number) {
  return apiFetch<EstadoCuadre>(CUADRE, { method: 'POST', token, body: { accion: 'confirmar_cierre', turno_id: turnoId }, timeoutMs: ESPERA_LARGA })
}

export type FotoDatafono = { uri: string; origen: OrigenFoto | null; fecha: string | null }

export function postCerrarConCuadre(token: string, p: { turnoId: number; observacion: string; foto: FotoDatafono | null }) {
  const observacion = p.observacion.trim()
  if (!p.foto) {
    return apiFetch<EstadoCuadre>(CUADRE, {
      method: 'POST', token, timeoutMs: ESPERA_LARGA,
      body: { accion: 'cerrar', turno_id: p.turnoId, ...(observacion ? { observacion } : {}) },
    })
  }
  const form = new FormData()
  form.append('accion', 'cerrar')
  form.append('turno_id', String(p.turnoId))
  if (observacion) form.append('observacion', observacion)
  form.append('foto_datafono', archivo(p.foto.uri, 'datafono.jpg'))
  if (p.foto.origen) form.append('origen_foto', p.foto.origen)
  if (p.foto.fecha) form.append('fecha_foto', p.foto.fecha)
  return apiFetch<EstadoCuadre>(CUADRE, { method: 'POST', token, formData: form, timeoutMs: ESPERA_LARGA })
}
