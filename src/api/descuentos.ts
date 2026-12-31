import { apiFetch } from './client'
import type { DescuentosApi, Orden } from '../types/descuentos'

type Ambiente = 'qa' | 'produccion'

/**
 * Espera 20 s. Si la respuesta llega cortada o no es del servidor (wifi con portal), apiFetch devuelve null sin fallar:
 * aquí se trata como error, para no borrar la lista ni seguir con un envío sin haber revisado el estado.
 */
export async function obtenerDescuentos(token: string): Promise<DescuentosApi> {
  const r = await apiFetch<DescuentosApi | null>('/api/comercial/descuentos', {
    method: 'GET',
    token,
    timeoutMs: 20_000,
  })
  if (!r || !Array.isArray(r.descuentos) || !Array.isArray(r.lineas)) throw new Error('Respuesta incompleta')
  return r
}

/** Espera 75 s. Envía un descuento (id_siesa, nunca el nro de línea). */
export async function enviarDescuento(token: string, id_siesa: number, orden: Orden, ambiente: Ambiente): Promise<{ ok: true }> {
  return apiFetch<{ ok: true }>('/api/comercial/descuentos/enviar', {
    method: 'POST',
    token,
    timeoutMs: 75_000,
    body: { id_siesa, orden, ambiente },
  })
}

/** Espera 75 s. `id` es linea.id, no linea.nro. */
export async function enviarLineaDescuento(token: string, id: number, orden: Orden, ambiente: Ambiente): Promise<{ ok: true; general_sigue_inactiva: boolean }> {
  return apiFetch<{ ok: true; general_sigue_inactiva: boolean }>('/api/comercial/descuentos/lineas/enviar', {
    method: 'POST',
    token,
    timeoutMs: 75_000,
    body: { id, orden, ambiente },
  })
}
