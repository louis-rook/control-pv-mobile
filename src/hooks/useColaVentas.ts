import { useCallback, useEffect, useState } from 'react'
import { AppState } from 'react-native'
import { esperarEnvio, listarCola, quitarDeCola, sincronizarCola, type EstadoSync, type RegistroCola } from '../storage/colaVentas'

const INTERVALO_MS = 60_000

export type ColaVentas = {
  /** false hasta leer el celular (o si no se pudo leer): "sin pendientes" todavía no significa nada */
  cargada: boolean
  pendientes: RegistroCola[]
  problemas: RegistroCola[]
  sincronizando: boolean
  /** Por qué no se pudo enviar la última vez; vacío si todo salió */
  aviso: string
  /** Sube cada vez que termina un envío: sirve para volver a pedir "Mis ventas" */
  version: number
  refrescar: () => Promise<void>
  sincronizar: (soloSiLibre?: boolean) => Promise<EstadoSync | null>
  quitar: (uuid: string) => Promise<void>
}

/** Cola de la cajera: se envía al abrir, al volver a la app, cada minuto si hay pendientes y con "Enviar ahora". */
export function useColaVentas(usuarioId: string, token: string): ColaVentas {
  const [registros, setRegistros] = useState<RegistroCola[]>([])
  const [cargada, setCargada] = useState(false)
  const [sincronizando, setSincronizando] = useState(false)
  const [aviso, setAviso] = useState('')
  const [version, setVersion] = useState(0)

  const refrescar = useCallback(async () => {
    try { setRegistros(await listarCola(usuarioId)); setCargada(true) }
    catch { setAviso('No se pudieron leer las ventas guardadas en este celular. Avisa a sistemas antes de cerrar sesión.') }
  }, [usuarioId])

  const sincronizar = useCallback(async (soloSiLibre = false) => {
    setSincronizando(true)
    const r = await sincronizarCola(usuarioId, token, soloSiLibre)
    // Ya había un envío en curso (quizá de una pantalla que ya no existe): se espera, para no dejar "Enviando…" fijo
    if (!r) await esperarEnvio()
    setSincronizando(false)
    if (r) setAviso(r.mensaje)
    setVersion(v => v + 1)
    await refrescar()
    return r
  }, [usuarioId, token, refrescar])

  const quitar = useCallback(async (uuid: string) => {
    await quitarDeCola(usuarioId, uuid)
    await refrescar()
  }, [usuarioId, refrescar])

  useEffect(() => {
    // Primero se muestra lo guardado: con mala señal el envío tarda y la cajera creería que no hay nada pendiente
    refrescar().then(() => sincronizar(true))
    const sub = AppState.addEventListener('change', s => { if (s === 'active') sincronizar(true) })
    return () => sub.remove()
  }, [refrescar, sincronizar])

  const pendientes = registros.filter(r => !r.problema)
  const hayPendientes = pendientes.length > 0
  useEffect(() => {
    if (!hayPendientes) return
    const t = setInterval(() => sincronizar(true), INTERVALO_MS)
    return () => clearInterval(t)
  }, [hayPendientes, sincronizar])

  return { cargada, pendientes, problemas: registros.filter(r => r.problema), sincronizando, aviso, version, refrescar, sincronizar, quitar }
}
