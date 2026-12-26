import React, { useCallback, useEffect, useState } from 'react'
import { StyleSheet, Text, View } from 'react-native'
import { getMisVentas, postAnularVenta } from '../../api/vender'
import { ApiError, mensajeError } from '../../api/client'
import type { RegistroCola } from '../../storage/colaVentas'
import type { MisVentasApi, VentaTurno } from '../../types/vender'
import { MOTIVO_ANULACION_MAX, MOTIVO_ANULACION_MIN, horaBogota, textoProductos, textoVentas } from '../../utils/reglasVenta'
import { Aviso, Boton, Campo, Cargando, Desplazable, Renglon, Tarjeta } from './Comunes'
import { AMBAR, AZUL_PROFUNDO, ROJO, SUAVE, TEXTO, VERDE, pesos } from './estilos'

type Props = {
  token: string
  turnoId: number | null
  pendientes: RegistroCola[]
  /** Cambia después de cada envío: vuelve a pedir la lista */
  version: number
  sinDinero: boolean
  onComprobante: (uuid: string) => void
}

// Ventas del turno abierto: cuántas van, el total y cada una con su comprobante y la opción de anular.
export default function MisVentas({ token, turnoId, pendientes, version, sinDinero: sinDineroTurno, onComprobante }: Props) {
  const [datos, setDatos] = useState<MisVentasApi | null>(null)
  const [error, setError] = useState('')
  const [cargando, setCargando] = useState(true)
  const [anulando, setAnulando] = useState<VentaTurno | null>(null)

  const cargar = useCallback(async () => {
    setCargando(true)
    try { setDatos(await getMisVentas(token)); setError('') } catch (e) { setError(mensajeError(e, 'No se pudieron cargar tus ventas')) }
    setCargando(false)
  }, [token])
  useEffect(() => { cargar() }, [cargar, version])

  const sinDinero = sinDineroTurno || datos?.sin_dinero === true
  if (anulando) {
    return <Anular token={token} venta={anulando} sinDinero={sinDinero} onSalir={recargar => { setAnulando(null); if (recargar) cargar() }} />
  }
  if (!datos && cargando) return <Cargando />

  // Una venta que el servidor ya tiene pero cuya confirmación no llegó al celular no se cuenta dos veces
  const enviadas = new Set((datos?.ventas ?? []).map(v => v.uuid.toLowerCase()))
  const porEnviar = pendientes.filter(p => p.venta?.turno_id === turnoId && !enviadas.has(p.uuid.toLowerCase()))
  const totalPorEnviar = porEnviar.reduce((a, p) => a + p.total, 0)

  return (
    <Desplazable>
      <Tarjeta>
        <Renglon etiqueta="Ventas en el turno" valor={datos ? String(datos.cantidad + porEnviar.length) : 'Sin datos'} grande color={AZUL_PROFUNDO} />
        {!sinDinero && datos && datos.total !== null && <Renglon etiqueta="Total vendido" valor={pesos(datos.total + totalPorEnviar)} grande color={AZUL_PROFUNDO} />}
        {porEnviar.length > 0 && <Text style={s.porEnviar}>Incluye {textoVentas(porEnviar.length)} por enviar{sinDinero ? '' : ` (${pesos(totalPorEnviar)})`}</Text>}
      </Tarjeta>
      {error ? <><Aviso tono="error">{error}</Aviso><Boton texto="Reintentar" onPress={cargar} ocupado={cargando} secundario /></> : null}
      {datos && datos.ventas.length === 0 && <Text style={s.vacio}>Todavía no hay ventas enviadas en este turno.</Text>}
      {datos?.ventas.map(v => {
        const anulada = v.estado === 'anulada'
        return (
          <Tarjeta key={v.uuid} estilo={anulada ? { opacity: 0.65 } : undefined}>
            <View style={s.fila}>
              <Text style={s.numero}>{v.numero}</Text>
              {!sinDinero && v.total !== null && <Text style={[s.total, anulada && s.tachado]}>{pesos(v.total)}</Text>}
            </View>
            <Text style={s.nota}>{horaBogota(v.creada_en_dispositivo)}, {textoProductos(v.unidades)}</Text>
            {v.productos?.map((p, i) => <Text key={i} style={s.producto}>{p.cantidad} × {p.descripcion}</Text>)}
            {v.obsequios?.map((o, i) => <Text key={i} style={[s.producto, { color: VERDE, fontWeight: '700' }]}>+ {o.cantidad} GRATIS: {o.descripcion}</Text>)}
            {v.correcciones?.map(c => <Text key={c} style={s.nota}>{c}</Text>)}
            {anulada ? <Text style={s.anulada}>Anulada: {v.motivo_anulacion}</Text> : (
              <View style={{ flexDirection: 'row', gap: 8 }}>
                <Boton texto="Comprobante" onPress={() => onComprobante(v.uuid)} secundario estilo={s.accion} />
                {/* Lo que ya se envió a Siesa no lo anula la cajera */}
                {datos.turno?.abierto && v.estado_siesa === 'pendiente' && <Boton texto="Anular" onPress={() => setAnulando(v)} color={ROJO} secundario estilo={s.accion} />}
              </View>
            )}
          </Tarjeta>
        )
      })}
    </Desplazable>
  )
}

// Va en lugar de la lista y no en un <Modal>: así el teclado no tapa el motivo (ver CierreDatafonoModal)
function Anular({ token, venta, sinDinero, onSalir }: { token: string; venta: VentaTurno; sinDinero: boolean; onSalir: (recargar: boolean) => void }) {
  const [motivo, setMotivo] = useState('')
  const [enviando, setEnviando] = useState(false)
  const [error, setError] = useState('')
  const largo = motivo.trim().length
  const listo = largo >= MOTIVO_ANULACION_MIN

  async function anular() {
    setEnviando(true); setError('')
    try {
      await postAnularVenta(token, venta.uuid, motivo.trim())
      onSalir(true)
    } catch (e) {
      setEnviando(false)
      setError(e instanceof ApiError && e.status === 404
        ? 'Esta venta ya no se puede anular: es de otro día, el turno se cerró o ya estaba anulada.'
        : `${mensajeError(e, 'No se pudo anular')} Vuelve a Mis ventas para ver si quedó anulada.`)
    }
  }

  return (
    <Desplazable>
      <Tarjeta estilo={{ borderTopWidth: 6, borderTopColor: ROJO }}>
        <Text style={s.tituloAnular}>¿Anular esta venta?</Text>
        <View style={s.fila}>
          <Text style={s.numero}>{venta.numero}</Text>
          {!sinDinero && venta.total !== null && <Text style={s.total}>{pesos(venta.total)}</Text>}
        </View>
        {venta.productos?.length ? venta.productos.map((p, i) => <Text key={i} style={s.producto}>{p.cantidad} × {p.descripcion}</Text>) : <Text style={s.producto}>{textoProductos(venta.unidades)}</Text>}
        {venta.obsequios?.map((o, i) => <Text key={i} style={s.nota}>+ {o.cantidad} GRATIS: {o.descripcion} (también se anula)</Text>)}
      </Tarjeta>
      <Campo etiqueta="Motivo de la anulación (obligatorio)" value={motivo} onChangeText={setMotivo} editable={!enviando} multiline maxLength={MOTIVO_ANULACION_MAX}
        placeholder="Ej: el cliente devolvió el producto" ayuda={`${largo}/${MOTIVO_ANULACION_MAX}, mínimo ${MOTIVO_ANULACION_MIN} caracteres`} errorAyuda={!listo} />
      {error ? <Aviso tono="error">{error}</Aviso> : null}
      <Boton texto={enviando ? 'Anulando…' : 'Anular venta'} onPress={anular} deshabilitado={!listo} ocupado={enviando} color={ROJO} />
      <Boton texto="No anular" onPress={() => onSalir(error !== '')} deshabilitado={enviando} secundario />
    </Desplazable>
  )
}

const s = StyleSheet.create({
  fila: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline', gap: 8 },
  numero: { fontSize: 16, fontWeight: '700', color: TEXTO },
  total: { fontSize: 20, fontWeight: '800', color: TEXTO, fontVariant: ['tabular-nums'] },
  tachado: { textDecorationLine: 'line-through', color: SUAVE },
  nota: { fontSize: 15, color: SUAVE },
  producto: { fontSize: 16, color: TEXTO },
  anulada: { fontSize: 15, fontWeight: '700', color: ROJO },
  porEnviar: { fontSize: 15, fontWeight: '700', color: AMBAR },
  vacio: { textAlign: 'center', color: SUAVE, fontSize: 16, padding: 12 },
  accion: { flex: 1, minHeight: 48, paddingHorizontal: 8 },
  tituloAnular: { fontSize: 22, fontWeight: '800', color: ROJO },
})
