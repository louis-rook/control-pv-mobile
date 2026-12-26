// Cola de ventas del celular. Cada venta se guarda AQUÍ con su uuid antes de enviarla: si se corta la señal o se
// cierra la app, no se pierde, y al reenviarla el servidor la reconoce por el uuid y no la duplica.
//
// Va en SecureStore (cifrado por el sistema), una clave por venta más un índice por cajera. Es una cola corta: las
// ventas salen de aquí en cuanto el servidor responde. No guarda el catálogo ni las fotos.
// Cada cajera tiene su cola: en un celular compartido, las ventas de una nunca se envían con la sesión de otra.
import * as SecureStore from 'expo-secure-store'
import type { ResultadoSync, VentaEnvio } from '../types/vender'
import { ApiError } from '../api/client'
import { postSincronizar } from '../api/vender'
import { VENTAS_POR_LOTE } from '../utils/reglasVenta'

export type RegistroCola = {
  uuid: string
  /** null solo si el registro no se pudo leer: se muestra como problema en vez de desaparecer en silencio */
  venta: VentaEnvio | null
  /** "2 HELADO…", para que la cajera reconozca la venta */
  resumen: string
  total: number
  encolada_at: string
  /** Motivo del rechazo del servidor. Con motivo ya no se reenvía: queda para reportarla al líder */
  problema: string | null
  /** Veces que el servidor falló al guardarla (no cuenta la falta de señal) */
  fallos?: number
}

/** Con tantos fallos del servidor ya no parece pasajero: se deja cerrar el turno sin esperar esa venta */
export const FALLOS_PARA_CERRAR = 5

const limpio = (s: string) => s.replace(/[^A-Za-z0-9._-]/g, '_')
const claveIndice = (u: string) => `pvn_cola_${limpio(u)}`
const claveVenta = (u: string, uuid: string) => `pvn_venta_${limpio(u)}_${limpio(uuid)}`
const claveConsecutivo = (u: string) => `pvn_consecutivo_${limpio(u)}`

// Las escrituras van de a una: dos a la vez sobre el índice podrían borrar una venta recién guardada
let fila: Promise<unknown> = Promise.resolve()
function enFila<T>(f: () => Promise<T>): Promise<T> {
  const p = fila.then(f, f)
  fila = p.catch(() => undefined)
  return p
}

// Si el índice existe pero no se entiende, se lanza el error: tratarlo como vacío lo sobrescribiría y perdería ventas
async function leerIndice(u: string): Promise<string[]> {
  const raw = await SecureStore.getItemAsync(claveIndice(u))
  return raw ? (JSON.parse(raw) as string[]) : []
}
const escribirIndice = (u: string, uuids: string[]) => SecureStore.setItemAsync(claveIndice(u), JSON.stringify(uuids))

async function leerRegistro(u: string, uuid: string): Promise<RegistroCola> {
  try {
    const raw = await SecureStore.getItemAsync(claveVenta(u, uuid))
    if (raw) return JSON.parse(raw) as RegistroCola
  } catch { /* cae al registro ilegible */ }
  return { uuid, venta: null, resumen: '', total: 0, encolada_at: '', problema: 'No se pudo leer esta venta guardada en el celular.' }
}

export async function listarCola(u: string): Promise<RegistroCola[]> {
  const uuids = await enFila(() => leerIndice(u))
  return Promise.all(uuids.map(x => leerRegistro(u, x)))
}

export async function contarPendientes(u: string): Promise<number> {
  return (await listarCola(u)).filter(r => !r.problema).length
}

export function encolarVenta(u: string, r: { venta: VentaEnvio; resumen: string; total: number }): Promise<void> {
  return enFila(async () => {
    const reg: RegistroCola = { uuid: r.venta.uuid, venta: r.venta, resumen: r.resumen, total: r.total, encolada_at: new Date().toISOString(), problema: null }
    const indice = await leerIndice(u)
    await SecureStore.setItemAsync(claveVenta(u, reg.uuid), JSON.stringify(reg))
    await escribirIndice(u, [...indice, reg.uuid])
  })
}

export function quitarDeCola(u: string, uuid: string): Promise<void> {
  return enFila(async () => {
    await escribirIndice(u, (await leerIndice(u)).filter(x => x !== uuid))
    await SecureStore.deleteItemAsync(claveVenta(u, uuid))
  })
}

function marcarProblema(u: string, reg: RegistroCola, motivo: string): Promise<void> {
  return enFila(() => SecureStore.setItemAsync(claveVenta(u, reg.uuid), JSON.stringify({ ...reg, problema: motivo })))
}

function contarFallo(u: string, reg: RegistroCola): Promise<void> {
  return enFila(() => SecureStore.setItemAsync(claveVenta(u, reg.uuid), JSON.stringify({ ...reg, fallos: (reg.fallos ?? 0) + 1 })))
}

// ── Consecutivo del turno: es la terminación del número corto del comprobante (el uuid es lo que identifica la venta) ──
type Consecutivo = { turno: number; ultimo: number }
async function leerConsecutivo(u: string): Promise<Consecutivo | null> {
  try { return JSON.parse((await SecureStore.getItemAsync(claveConsecutivo(u))) ?? 'null') as Consecutivo | null } catch { return null }
}
export function siguienteConsecutivo(u: string, turno: number): Promise<number> {
  return enFila(async () => {
    const c = await leerConsecutivo(u)
    const ultimo = (c?.turno === turno ? c.ultimo : 0) + 1
    await SecureStore.setItemAsync(claveConsecutivo(u), JSON.stringify({ turno, ultimo }))
    return ultimo
  })
}
/** La venta se rechazó y no existe en el servidor: el número se vuelve a usar, para no dejar huecos. */
export function liberarConsecutivo(u: string, turno: number, n: number | null): Promise<void> {
  return enFila(async () => {
    const c = await leerConsecutivo(u)
    if (n !== null && c?.turno === turno && c.ultimo === n) await SecureStore.setItemAsync(claveConsecutivo(u), JSON.stringify({ turno, ultimo: n - 1 }))
  })
}

// ── Envío ──
export type EstadoSync = { estado: 'ok' | 'sin_red' | 'error'; mensaje: string }

let corrida: Promise<EstadoSync> | null = null
// Resultado de cada venta enviada, hasta que la pantalla lo recoja. Hace falta porque la venta recién confirmada la
// puede enviar la sincronización automática que ya estaba en curso, y no la que pidió la pantalla.
const resultados = new Map<string, ResultadoSync>()

export function tomarResultado(uuid: string): ResultadoSync | null {
  const r = resultados.get(uuid) ?? null
  resultados.delete(uuid)
  return r
}

/** `soloSiLibre`: los disparos automáticos no esperan si ya hay un envío en curso; la cajera sí. */
export async function sincronizarCola(u: string, token: string, soloSiLibre = false): Promise<EstadoSync | null> {
  while (corrida) {
    if (soloSiLibre) return null
    await corrida
  }
  corrida = enviar(u, token).finally(() => { corrida = null })
  return corrida
}

/** Espera a que termine el envío en curso, si hay uno. */
export async function esperarEnvio(): Promise<void> { await corrida }

const SERVIDOR_FALLA = 'El servidor no responde bien. Las ventas siguen guardadas y se reintenta solo.'

async function enviar(u: string, token: string): Promise<EstadoSync> {
  let temporal = false
  try {
    const pendientes = (await listarCola(u)).filter(r => !r.problema && r.venta)
    for (let i = 0; i < pendientes.length; i += VENTAS_POR_LOTE) {
      const lote = pendientes.slice(i, i + VENTAS_POR_LOTE)
      const resp = await postSincronizar(token, lote.map(r => r.venta!))
      for (const reg of lote) {
        // Sin resultado para esta venta: se queda pendiente y se reintenta
        const r = resp.resultados.find(x => x.uuid?.toLowerCase() === reg.uuid.toLowerCase())
        if (!r) continue
        // La base del servidor falló un momento: no es un rechazo de la venta, se reintenta con el mismo uuid
        if (r.resultado === 'rechazada' && r.codigo === 'error_temporal') { temporal = true; await contarFallo(u, reg); continue }
        // Primero el resultado: si falla la escritura local, la pantalla igual sabe qué respondió el servidor
        resultados.set(reg.uuid, r)
        if (r.resultado === 'rechazada') await marcarProblema(u, reg, r.motivo)
        else await quitarDeCola(u, reg.uuid)
      }
    }
    return temporal ? { estado: 'error', mensaje: SERVIDOR_FALLA } : { estado: 'ok', mensaje: '' }
  } catch (e) {
    // Ningún error de la petición completa descarta ventas: siguen guardadas y se reintentan
    if (e instanceof ApiError) {
      return { estado: 'error', mensaje: e.status >= 500 ? SERVIDOR_FALLA : `${e.message} Las ventas siguen guardadas en este celular.` }
    }
    return { estado: 'sin_red', mensaje: 'Sin conexión. Las ventas siguen guardadas en este celular y se envían solas cuando vuelva la señal.' }
  }
}
