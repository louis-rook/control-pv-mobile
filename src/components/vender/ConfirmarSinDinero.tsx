import React from 'react'
import { StyleSheet, Text, View } from 'react-native'
import type { LineaCarrito, LineaGratis } from '../../types/vender'
import { claveCarrito, textoProductos } from '../../utils/reglasVenta'
import { Aviso, Boton, Desplazable, EntregaGratis, EtiquetaGratis, Tarjeta } from './Comunes'
import { AZUL_PROFUNDO, SUAVE, TEXTO, VERDE } from './estilos'

// Paso final cuando el dinero lo cobra el punto aliado: solo productos y cantidades. El servidor pone el precio.
export default function ConfirmarSinDinero({ lineas, regalos, unidades, enviando, error, onConfirmar, onVolver }: {
  lineas: LineaCarrito[]; regalos: LineaGratis[]; unidades: number; enviando: boolean; error: string; onConfirmar: () => void; onVolver: () => void
}) {
  return (
    <Desplazable>
      <Tarjeta>
        <Text style={s.nota}>El aliado cobra: tú solo registras</Text>
        <Text style={s.titulo}>{textoProductos(unidades)}</Text>
        <EntregaGratis lineas={regalos} />
        {lineas.map(({ item, cantidad, gratis }) => (
          <View key={claveCarrito(item)} style={s.linea}>
            <View style={{ flex: 1 }}>
              <Text style={s.nombre}>{item.descripcion}</Text>
              <EtiquetaGratis cantidad={cantidad} gratis={gratis} />
            </View>
            <Text style={[s.nombre, { fontWeight: '800' }]}>{cantidad}</Text>
          </View>
        ))}
      </Tarjeta>
      {error ? <Aviso tono="error">{error}</Aviso> : null}
      <Boton texto={enviando ? 'Registrando…' : 'Confirmar venta'} onPress={onConfirmar} ocupado={enviando} color={VERDE} estilo={{ minHeight: 64 }} />
      <Boton texto="Volver a los productos" onPress={onVolver} deshabilitado={enviando} secundario />
    </Desplazable>
  )
}

const s = StyleSheet.create({
  nota: { fontSize: 16, color: SUAVE, fontWeight: '600' },
  titulo: { fontSize: 26, fontWeight: '800', color: AZUL_PROFUNDO },
  linea: { flexDirection: 'row', gap: 10, borderBottomWidth: 1, borderBottomColor: '#e2e8f0', paddingBottom: 8 },
  nombre: { fontSize: 17, color: TEXTO },
})
