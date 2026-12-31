import React from 'react'
import { Text, View, StyleSheet } from 'react-native'
import { Aviso, Boton, Tarjeta } from '../vender/Comunes'
import type { Descuento } from '../../types/descuentos'
import { COLOR_ESTADO } from '../../utils/descuentos'
import { COLORS } from '../../theme'

type TipoMensaje = 'bien' | 'error' | 'advertencia'

type Props = {
  clave: string
  item: Descuento
  ocupado: boolean
  bloqueado: boolean
  esEstadoRegular: boolean
  esEstadoOferta: boolean
  mensaje: { tono: TipoMensaje; texto: string } | null
  onRegular: () => void
  onOferta: () => void
}

export default function FilaDescuento({
  clave,
  item,
  ocupado,
  bloqueado,
  esEstadoRegular,
  esEstadoOferta,
  mensaje,
  onRegular,
  onOferta,
}: Props) {
  const d = item
  const ESTADO_TEXTO: Record<Descuento['estado'], string> = {
    regular: 'Regular',
    oferta: 'Oferta',
    sin_confirmar: 'Sin confirmar',
  }
  // Sin cambios desde la app: texto plano y color neutro. Nunca "Sin_confirmar".
  const estadoTexto = ocupado ? 'Enviando a Siesa…' : d.enviado_at === null ? 'Sin cambios desde la app' : ESTADO_TEXTO[d.estado]
  const colorEstado = d.enviado_at === null ? '#64748b' : d.estado === 'regular' ? COLOR_ESTADO.regular : d.estado === 'oferta' ? COLOR_ESTADO.oferta : COLOR_ESTADO.sin_confirmar
  const codigo = d.linea ? `Descuento ${d.id_siesa}, línea ${d.linea.nro}` : `Código ${d.id_siesa}`
  let fecha: string | null = null
  if (d.enviado_at) {
    const f = new Intl.DateTimeFormat('es-CO', {
      timeZone: 'America/Bogota',
      day: 'numeric',
      month: 'numeric',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    }).format(new Date(d.enviado_at))
    fecha = d.enviado_por ? `${f}, ${d.enviado_por}` : f
  }

  return (
    <Tarjeta key={clave} estilo={s.fila}>
      <View style={s.contenido}>
        <View style={s.texto}>
          <Text style={s.nombre}>{d.descripcion}</Text>
          <Text style={s.codigo}>{codigo}</Text>
          <View style={s.estadoFila}>
            <View style={[s.punto, { backgroundColor: colorEstado }]} />
            <Text style={s.estado}>{estadoTexto}</Text>
          </View>
          {fecha ? <Text style={s.fecha}>{fecha}</Text> : null}
        </View>
        <View style={s.botones}>
          <Boton
            texto="Regular"
            onPress={onRegular}
            color={COLOR_ESTADO.regular}
            secundario={!esEstadoRegular}
            ocupado={ocupado}
            deshabilitado={bloqueado}
            estilo={s.boton}
          />
          <Boton
            texto="Oferta"
            onPress={onOferta}
            color={COLOR_ESTADO.oferta}
            secundario={!esEstadoOferta}
            ocupado={ocupado}
            deshabilitado={bloqueado}
            estilo={s.boton}
          />
        </View>
      </View>
      {bloqueado && (
        <Text style={s.bloqueo}>
          Bloqueado: cámbialo directamente en Siesa. {d.motivo_bloqueo ? `(${d.motivo_bloqueo})` : ''}
        </Text>
      )}
      {mensaje && (
        <Aviso tono={mensaje.tono === 'advertencia' ? 'aviso' : mensaje.tono}>{mensaje.texto}</Aviso>
      )}
    </Tarjeta>
  )
}

const s = StyleSheet.create({
  fila: { marginBottom: 10 },
  contenido: { gap: 8 },
  texto: { gap: 4 },
  nombre: { fontSize: 18, fontWeight: '800', color: COLORS.text },
  codigo: { fontSize: 15, fontWeight: '700', color: COLORS.text2 },
  estadoFila: { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 2 },
  punto: { width: 10, height: 10, borderRadius: 5 },
  estado: { fontSize: 15, fontWeight: '700', color: COLORS.text },
  fecha: { fontSize: 15, color: '#64748b' },
  botones: { flexDirection: 'row', gap: 8, marginTop: 2 },
  boton: { flex: 1, minHeight: 56 },
  bloqueo: { fontSize: 15, fontWeight: '700', color: '#b91c1c', marginTop: 6 },
})
