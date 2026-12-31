import React from 'react'
import { Modal, ScrollView, Text, View, StyleSheet } from 'react-native'
import { Boton } from '../vender/Comunes'
import { COLORS } from '../../theme'
import type { Orden } from '../../types/descuentos'

type Props = {
  visible: boolean
  ocupado: boolean
  onCancelar: () => void
  onConfirmar: () => void
  nombre: string
  codigo: string
  efecto: string
  ambienteTexto: string
  yaAparece: boolean
  orden: Orden
  colorOrden: string
}

export default function ModalConfirmar({
  visible,
  ocupado,
  onCancelar,
  onConfirmar,
  nombre,
  codigo,
  efecto,
  ambienteTexto,
  yaAparece,
  orden,
  colorOrden,
}: Props) {
  // El título del modal es la pregunta; el botón conserva el texto corto.
  const textoPregunta = orden === 'regular' ? '¿Pasar a regular?' : '¿Pasar a oferta?'
  const textoConfirmar = orden === 'regular' ? 'Pasar a regular' : 'Pasar a oferta'

  return (
    <Modal transparent visible={visible} onRequestClose={onCancelar} animationType="fade">
      <ScrollView style={s.fondo} contentContainerStyle={s.contenido} keyboardShouldPersistTaps="handled">
        <View style={s.tarjeta}>
          <Text style={s.pregunta}>{textoPregunta}</Text>
          <Text style={s.nombre}>{nombre}</Text>
          <Text style={s.codigo}>{codigo}</Text>
          <Text style={s.efecto}>{efecto}</Text>
          <Text style={s.ambiente}>{ambienteTexto}</Text>
          {yaAparece ? (
            <Text style={s.yaAparece}>Ya aparece así en la app; se enviará de nuevo.</Text>
          ) : null}
          <View style={s.botones}>
            <Boton texto="Cancelar" onPress={onCancelar} secundario deshabilitado={ocupado} estilo={s.botonCancelar} />
            <Boton
              texto={textoConfirmar}
              onPress={onConfirmar}
              color={colorOrden}
              ocupado={ocupado}
              estilo={s.botonConfirmar}
            />
          </View>
        </View>
      </ScrollView>
    </Modal>
  )
}

const s = StyleSheet.create({
  fondo: { flex: 1, backgroundColor: 'rgba(0, 0, 0, 0.45)' },
  contenido: { flexGrow: 1, alignItems: 'center', justifyContent: 'center', gap: 10, padding: 24 },
  tarjeta: { backgroundColor: '#fff', borderRadius: 12, padding: 20, gap: 10, alignItems: 'center', maxWidth: 340, width: '100%' },
  pregunta: { fontSize: 17, fontWeight: '800', color: COLORS.text, textAlign: 'center' },
  nombre: { fontSize: 18, fontWeight: '800', color: COLORS.accent, textAlign: 'center', marginBottom: 4 },
  codigo: { fontSize: 15, fontWeight: '700', color: COLORS.text2, textAlign: 'center' },
  efecto: { fontSize: 15, color: '#334155', textAlign: 'center', lineHeight: 20 },
  ambiente: { fontSize: 15, color: '#334155', textAlign: 'center', lineHeight: 20 },
  yaAparece: { fontSize: 15, color: '#b45309', fontWeight: '700', textAlign: 'center' },
  botones: { flexDirection: 'row', gap: 10, marginTop: 4, alignSelf: 'stretch' },
  botonCancelar: { flex: 1 },
  botonConfirmar: { flex: 1 },
})
