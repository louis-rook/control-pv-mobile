import React, { useCallback, useEffect, useState } from 'react'
import { Modal, ScrollView, StyleSheet, Text, View } from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'
import { getDetalleVenta, rutaPdfVenta } from '../../api/vender'
import { mensajeError } from '../../api/client'
import BotonesPdf from './BotonesPdf'
import type { DetalleVenta } from '../../types/vender'
import { etiquetaMedio, horaBogota } from '../../utils/reglasVenta'
import { Aviso, BordeDentado, Boton, Cargando, EtiquetaGratis, Renglon } from './Comunes'
import { AZUL_PROFUNDO, LINEA, ROJO, SUAVE, TEXTO, VERDE, pesos } from './estilos'

// Comprobante en pantalla, para mostrárselo al cliente. La leyenda ("no es una factura") la manda el servidor.
export default function Comprobante({ token, uuid, onCerrar }: { token: string; uuid: string; onCerrar: () => void }) {
  const [d, setD] = useState<DetalleVenta | null>(null)
  const [error, setError] = useState('')

  const cargar = useCallback(async () => {
    setError('')
    try { setD(await getDetalleVenta(token, uuid)) } catch (e) { setError(mensajeError(e, 'No se pudo abrir el comprobante')) }
  }, [token, uuid])
  useEffect(() => { cargar() }, [cargar])

  return (
    <Modal visible animationType="slide" onRequestClose={onCerrar}>
      <SafeAreaView style={s.fondo}>
        <ScrollView contentContainerStyle={{ padding: 16, gap: 12 }}>
          {!d && !error && <Cargando />}
          {error ? <><Aviso tono="error">{error}</Aviso><Boton texto="Reintentar" onPress={cargar} secundario /></> : null}
          {d && (
            <View>
              <BordeDentado />
              <View style={s.papel}>
                <Text style={s.punto}>{d.punto}</Text>
                <Text style={s.nota}>
                  {new Date(d.creada_en_dispositivo).toLocaleDateString('es-CO', { timeZone: 'America/Bogota' })}, {horaBogota(d.creada_en_dispositivo)}
                </Text>
                <Text style={s.nota}>Comprobante {d.numero}</Text>
                <Text style={s.nota}>Atiende: {d.cajera}</Text>
                {d.estado === 'anulada' && <Text style={s.anulada}>VENTA ANULADA{d.motivo_anulacion ? `: ${d.motivo_anulacion}` : ''}</Text>}
                <View style={s.corte} />
                {d.lineas.map(l => (
                  <View key={l.nro} style={{ gap: 2 }}>
                    <Text style={s.producto}>{l.descripcion}</Text>
                    {l.subtotal !== null && l.precio_unitario !== null
                      ? <Renglon etiqueta={`${l.cantidad} × ${pesos(l.precio_unitario)}`} valor={pesos(l.subtotal)} />
                      : <Text style={s.nota}>Cantidad: {l.cantidad}</Text>}
                    <EtiquetaGratis cantidad={l.cantidad} gratis={l.gratis ?? 0} />
                    {l.correccion ? <Text style={s.nota}>{l.correccion}</Text> : null}
                  </View>
                ))}
                {d.regalos?.map((r, i) => <Text key={i} style={[s.producto, { color: VERDE }]}>GRATIS: {r.cantidad} {r.descripcion}</Text>)}
                {d.total !== null && (
                  <>
                    <View style={s.corte} />
                    <Renglon etiqueta="Total" valor={pesos(d.total)} grande color={AZUL_PROFUNDO} />
                    {d.pagos.map((p, i) => <Renglon key={i} etiqueta={`${etiquetaMedio(p.medio)}${p.referencia ? ` (${p.referencia})` : ''}`} valor={pesos(p.valor)} />)}
                  </>
                )}
                <View style={s.corte} />
                <Text style={s.leyenda}>{d.leyenda}</Text>
              </View>
              <BordeDentado abajo />
            </View>
          )}
        </ScrollView>
        <View style={{ padding: 16, gap: 10 }}>{d && <BotonesPdf token={token} ruta={rutaPdfVenta(uuid)} nombre={`comprobante-${d.numero}`} />}<Boton texto="Cerrar comprobante" onPress={onCerrar} /></View>
      </SafeAreaView>
    </Modal>
  )
}

const s = StyleSheet.create({
  fondo: { flex: 1, backgroundColor: '#EBF4FF' },
  papel: { backgroundColor: '#fff', padding: 18, gap: 8 },
  punto: { fontSize: 22, fontWeight: '800', color: AZUL_PROFUNDO },
  nota: { fontSize: 15, color: SUAVE },
  anulada: { fontSize: 17, fontWeight: '800', color: ROJO },
  corte: { height: 1, backgroundColor: LINEA, marginVertical: 4 },
  producto: { fontSize: 16, fontWeight: '700', color: TEXTO },
  leyenda: { fontSize: 14, color: TEXTO, lineHeight: 20, textAlign: 'center' },
})
