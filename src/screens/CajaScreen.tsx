import React, { useCallback, useEffect, useState } from 'react'
import { View } from 'react-native'
import { useAuth } from '../context/AuthContext'
import { ApiError, mensajeError } from '../api/client'
import { getContextoVenta } from '../api/vender'
import { Aviso, Boton, Cargando, Desplazable } from '../components/vender/Comunes'
import EstadoCola from '../components/vender/EstadoCola'
import { useColaVentas } from '../hooks/useColaVentas'
import type { ContextoVenta, ItemVenta } from '../types/vender'
import VenderScreen from './VenderScreen'

type Props = {
  /** Lo de siempre (Pago QR). Recibe cómo volver a preguntar qué turno le toca. */
  pagosQR: (revisar: () => void) => React.ReactNode
}

// Entrada única de la cajera. El modo lo decide el servidor según el turno o el punto (nunca el rol): con turno de
// ventas ve Vender; con Pagos QR ve lo mismo que en las versiones anteriores.
export default function CajaScreen({ pagosQR }: Props) {
  const { token, user } = useAuth()
  if (!token || !user) return null
  return <Caja token={token} usuarioId={user.id} pagosQR={pagosQR} />
}

function Caja({ token, usuarioId, pagosQR }: Props & { token: string; usuarioId: string }) {
  // La cola vive aquí y no en Vender: si ayer quedaron ventas sin enviar y hoy le toca Pagos QR, igual se envían
  const cola = useColaVentas(usuarioId, token)
  const [ctx, setCtx] = useState<ContextoVenta | null>(null)
  const [error, setError] = useState('')
  const [sinVentas, setSinVentas] = useState(false)

  const cargar = useCallback(async () => {
    try {
      const c = await getContextoVenta(token)
      if (!c?.modo) throw new Error('Respuesta incompleta del servidor')
      setCtx(c); setError(''); setSinVentas(false)
    } catch (e) {
      setError(mensajeError(e, 'No se pudo cargar tu turno'))
      // El servidor respondió, pero el módulo de ventas falló: Pago QR no depende de él y debe seguir funcionando
      if (e instanceof ApiError && e.status !== 401) setSinVentas(true)
    }
  }, [token])
  useEffect(() => { cargar() }, [cargar])

  const reiniciar = useCallback(() => { setCtx(null); setError(''); setSinVentas(false); cargar() }, [cargar])
  // Sobre el contexto más reciente: mientras se guarda un favorito pueden llegar precios nuevos
  const cambiarCatalogo = useCallback((f: (c: ItemVenta[]) => ItemVenta[]) => setCtx(prev => (prev ? { ...prev, catalogo: f(prev.catalogo) } : prev)), [])

  // Con datos en pantalla, un fallo al refrescar no la saca de la venta
  if (ctx?.modo === 'ventas') return <VenderScreen token={token} usuarioId={usuarioId} ctx={ctx} cola={cola} onCatalogo={cambiarCatalogo} recargar={cargar} />
  if (ctx || sinVentas) {
    return (
      <>
        <EstadoCola cola={cola} />
        {!ctx && (
          <View style={{ paddingHorizontal: 16, paddingBottom: 10, gap: 8 }}>
            <Aviso tono="aviso">No se pudo revisar si hoy tienes turno de ventas. {error}</Aviso>
            <Boton texto="Revisar de nuevo" onPress={reiniciar} secundario />
          </View>
        )}
        <View style={{ flex: 1 }}>{pagosQR(reiniciar)}</View>
      </>
    )
  }
  if (error) return <><EstadoCola cola={cola} /><Desplazable><Aviso tono="error">{error}</Aviso><Boton texto="Reintentar" onPress={reiniciar} /></Desplazable></>
  return <Cargando />
}
