import React, { useState } from 'react'
import { Alert, StyleSheet, Text, TouchableOpacity, View } from 'react-native'
import type { ColaVentas } from '../../hooks/useColaVentas'
import type { RegistroCola } from '../../storage/colaVentas'
import { horaBogota, textoVentas } from '../../utils/reglasVenta'
import { Boton } from './Comunes'
import { AMBAR, ROJO, SUAVE, TEXTO, pesos } from './estilos'

// Ventas que siguen en el celular: las que faltan por enviar y las que el servidor no aceptó. Sin ninguna, no ocupa espacio.
export default function EstadoCola({ cola }: { cola: ColaVentas }) {
  const [abierto, setAbierto] = useState(false)
  const { pendientes, problemas, sincronizando, aviso } = cola

  function quitar(r: RegistroCola) {
    Alert.alert('¿Ya le avisaste a tu líder?', 'Esta venta NO quedó registrada. Al quitarla de aquí se borra del celular y no se puede recuperar.', [
      { text: 'Todavía no', style: 'cancel' },
      { text: 'Sí, quitarla', style: 'destructive', onPress: () => { cola.quitar(r.uuid) } },
    ])
  }

  // No se pudo leer lo guardado en el celular: se dice, en vez de parecer que no hay nada pendiente
  if (!cola.cargada) return aviso ? <View style={s.caja}><Text style={[s.nota, { color: ROJO }]}>{aviso}</Text></View> : null
  if (!pendientes.length && !problemas.length) return null
  return (
    <View style={s.caja}>
      {pendientes.length > 0 && (
        <View style={s.fila}>
          <View style={{ flex: 1 }}>
            <Text style={[s.titulo, { color: AMBAR }]}>{textoVentas(pendientes.length)} por enviar</Text>
            <Text style={s.nota}>{aviso || 'Guardadas en este celular. Se envían solas.'}</Text>
          </View>
          <Boton texto={sincronizando ? 'Enviando…' : 'Enviar ahora'} onPress={() => { cola.sincronizar() }} ocupado={sincronizando} color={AMBAR} secundario estilo={{ minHeight: 48 }} />
        </View>
      )}
      {problemas.length > 0 && (
        <>
          <TouchableOpacity onPress={() => setAbierto(a => !a)} accessibilityRole="button" accessibilityState={{ expanded: abierto }} style={{ minHeight: 44, justifyContent: 'center' }}>
            <Text style={[s.titulo, { color: ROJO }]}>{textoVentas(problemas.length)} sin registrar ({abierto ? 'ocultar' : 'ver'})</Text>
          </TouchableOpacity>
          {abierto && problemas.map(r => (
            <View key={r.uuid} style={s.problema}>
              {r.resumen ? <Text style={s.resumen}>{horaBogota(r.encolada_at)}: {r.resumen}{r.total > 0 ? `, ${pesos(r.total)}` : ''}</Text> : null}
              <Text style={[s.nota, { color: ROJO }]}>{r.problema}</Text>
              <TouchableOpacity onPress={() => quitar(r)} accessibilityRole="button" style={{ minHeight: 44, justifyContent: 'center' }}>
                <Text style={s.quitar}>Ya le avisé a mi líder: quitar</Text>
              </TouchableOpacity>
            </View>
          ))}
        </>
      )}
    </View>
  )
}

const s = StyleSheet.create({
  caja: { marginHorizontal: 16, marginBottom: 10, backgroundColor: '#fff', borderRadius: 12, paddingVertical: 8, paddingHorizontal: 12, borderLeftWidth: 6, borderLeftColor: AMBAR },
  fila: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  titulo: { fontSize: 16, fontWeight: '800' },
  nota: { fontSize: 14, color: SUAVE, lineHeight: 19 },
  problema: { borderTopWidth: 1, borderTopColor: '#e2e8f0', paddingTop: 8 },
  resumen: { fontSize: 15, color: TEXTO, fontWeight: '600' },
  quitar: { fontSize: 15, color: SUAVE, fontWeight: '700', textDecorationLine: 'underline' },
})
