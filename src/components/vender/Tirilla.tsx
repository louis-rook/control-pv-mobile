import React, { useState } from 'react'
import { Alert, ScrollView, StyleSheet, Text, TouchableOpacity, View, useWindowDimensions } from 'react-native'
import type { ItemVenta, LineaCarrito, LineaGratis } from '../../types/vender'
import { claveCarrito, textoProductos } from '../../utils/reglasVenta'
import { BordeDentado, Boton, EntregaGratis, EtiquetaGratis } from './Comunes'
import { AZUL, AZUL_PROFUNDO, LINEA, ROJO, SUAVE, TEXTO, pesos } from './estilos'

type Props = {
  lineas: LineaCarrito[]
  regalos: LineaGratis[]
  total: number
  unidades: number
  onCambiar: (item: ItemVenta, delta: number) => void
  onVaciar: () => void
  onCobrar: () => void
  sinPrecios: boolean
}

// La TIRILLA: el papel del recibo, siempre abajo, con el total en grande. Al tocarla se despliega el detalle.
export default function Tirilla({ lineas, regalos, total, unidades, onCambiar, onVaciar, onCobrar, sinPrecios }: Props) {
  const [abierta, setAbierta] = useState(false)
  const { height } = useWindowDimensions()
  const vacia = unidades === 0
  const gratis = lineas.filter(l => l.gratis > 0).map(l => ({ descripcion: l.item.descripcion, cantidad: l.cantidad, gratis: l.gratis })).concat(regalos)

  function vaciar() {
    Alert.alert('¿Vaciar la venta?', 'Se quitan todos los productos elegidos.', [
      { text: 'No', style: 'cancel' },
      { text: 'Vaciar', style: 'destructive', onPress: () => { onVaciar(); setAbierta(false) } },
    ])
  }

  return (
    <View>
      <BordeDentado />
      <View style={s.papel}>
        {abierta && !vacia && (
          <ScrollView style={[s.detalle, { maxHeight: height * 0.34 }]}>
            {lineas.map(({ item, cantidad, gratis: deRegalo }) => (
              <View key={claveCarrito(item)} style={s.linea}>
                <View style={{ flex: 1 }}>
                  <Text style={s.nombre}>{item.descripcion}</Text>
                  {!sinPrecios && <Text style={s.cuenta}>{cantidad} × {pesos(item.precio)} = {pesos(cantidad * item.precio)}</Text>}
                  <EtiquetaGratis cantidad={cantidad} gratis={deRegalo} />
                </View>
                <TouchableOpacity onPress={() => onCambiar(item, -1)} accessibilityRole="button" accessibilityLabel={`Quitar uno de ${item.descripcion}`} style={s.mini}>
                  <Text style={s.miniTexto}>−</Text>
                </TouchableOpacity>
                <Text style={s.cantidad}>{cantidad}</Text>
                <TouchableOpacity onPress={() => onCambiar(item, 1)} accessibilityRole="button" accessibilityLabel={`Agregar uno de ${item.descripcion}`} style={[s.mini, { backgroundColor: AZUL }]}>
                  <Text style={[s.miniTexto, { color: '#fff' }]}>+</Text>
                </TouchableOpacity>
              </View>
            ))}
            <TouchableOpacity onPress={vaciar} accessibilityRole="button" style={s.vaciar}><Text style={s.vaciarTexto}>Vaciar la venta</Text></TouchableOpacity>
          </ScrollView>
        )}
        {!abierta && <EntregaGratis lineas={gratis} />}
        <View style={s.pie}>
          <TouchableOpacity onPress={() => setAbierta(a => !a)} disabled={vacia} accessibilityRole="button" accessibilityState={{ expanded: abierta }} style={{ flex: 1, minHeight: 56, justifyContent: 'center' }}>
            <Text style={s.resumen}>{vacia ? 'Toca un producto para empezar' : `${textoProductos(unidades)} (${abierta ? 'ocultar' : 'ver'} detalle)`}</Text>
            <Text style={s.total} numberOfLines={1} adjustsFontSizeToFit>{sinPrecios ? `${unidades} ${unidades === 1 ? 'unidad' : 'unidades'}` : pesos(total)}</Text>
          </TouchableOpacity>
          <Boton texto={sinPrecios ? 'Registrar' : 'Cobrar'} onPress={onCobrar} deshabilitado={vacia} estilo={{ minHeight: 60, minWidth: 132 }} />
        </View>
      </View>
    </View>
  )
}

const s = StyleSheet.create({
  papel: { backgroundColor: '#fff', paddingHorizontal: 16, paddingTop: 6, paddingBottom: 12, gap: 8 },
  detalle: { borderBottomWidth: 1, borderBottomColor: LINEA },
  linea: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingVertical: 6 },
  nombre: { fontSize: 15, fontWeight: '700', color: TEXTO },
  cuenta: { fontSize: 14, color: SUAVE, fontVariant: ['tabular-nums'] },
  cantidad: { minWidth: 26, textAlign: 'center', fontSize: 17, fontWeight: '800', color: TEXTO },
  mini: { width: 46, height: 46, borderRadius: 23, borderWidth: 2, borderColor: AZUL, backgroundColor: '#fff', alignItems: 'center', justifyContent: 'center' },
  miniTexto: { fontSize: 22, fontWeight: '800', color: AZUL, lineHeight: 26 },
  vaciar: { minHeight: 44, justifyContent: 'center' },
  vaciarTexto: { color: ROJO, fontSize: 15, fontWeight: '700' },
  pie: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  resumen: { fontSize: 15, color: SUAVE, fontWeight: '600' },
  total: { fontSize: 30, fontWeight: '800', color: AZUL_PROFUNDO, fontVariant: ['tabular-nums'] },
})
