import React from 'react'
import { View, Text, Image, TouchableOpacity, StyleSheet, Alert } from 'react-native'
import * as ImagePicker from 'expo-image-picker'
import * as ImageManipulator from 'expo-image-manipulator'
import type { OrigenFoto } from '../types/vender'

/** De dónde salió la foto y su fecha original (AAAA-MM-DDTHH:MM:SS), para la revisión del cierre. */
export type DatosFoto = { origen: OrigenFoto; fecha: string | null }

type Props = {
  uri: string | null
  onChange: (uri: string | null, datos?: DatosFoto) => void
  placeholderTexto?: string
  deshabilitado?: boolean
}

async function comprimir(uri: string): Promise<string> {
  const result = await ImageManipulator.manipulateAsync(
    uri,
    [{ resize: { width: 1280 } }],
    { compress: 0.6, format: ImageManipulator.SaveFormat.JPEG }
  )
  return result.uri
}

// Del EXIF solo se toma la fecha; el resto (incluida la ubicación, si la trae) se descarta aquí mismo y la
// foto que se sube es la recomprimida
function fechaExif(exif: Record<string, unknown> | null | undefined): string | null {
  const m = /^(\d{4}):(\d{2}):(\d{2}) (\d{2}:\d{2}:\d{2})/.exec(String(exif?.DateTimeOriginal ?? ''))
  return m ? `${m[1]}-${m[2]}-${m[3]}T${m[4]}` : null
}

export default function FotoComprobante({ uri, onChange, placeholderTexto = 'Sin foto del comprobante', deshabilitado = false }: Props) {
  async function usar(result: ImagePicker.ImagePickerResult, origen: OrigenFoto) {
    if (result.canceled || !result.assets[0]) return
    try {
      const comprimida = await comprimir(result.assets[0].uri)
      onChange(comprimida, { origen, fecha: fechaExif(result.assets[0].exif) })
    } catch {
      Alert.alert('No se pudo usar la foto', 'Toma la foto otra vez o elige una distinta.')
    }
  }

  async function tomarFoto() {
    const perm = await ImagePicker.requestCameraPermissionsAsync()
    if (!perm.granted) {
      Alert.alert('Permiso requerido', 'Necesitamos acceso a la cámara para tomar la foto del comprobante.')
      return
    }
    await usar(await ImagePicker.launchCameraAsync({ quality: 0.8, allowsEditing: false, exif: true }), 'camara')
  }

  async function elegirDeGaleria() {
    const perm = await ImagePicker.requestMediaLibraryPermissionsAsync()
    if (!perm.granted) {
      Alert.alert('Permiso requerido', 'Necesitamos acceso a la galería para adjuntar la foto.')
      return
    }
    await usar(await ImagePicker.launchImageLibraryAsync({ quality: 0.8, mediaTypes: ['images'], exif: true }), 'galeria')
  }

  return (
    <View style={styles.container}>
      {uri ? (
        <View>
          <Image source={{ uri }} style={styles.preview} />
          <TouchableOpacity onPress={() => onChange(null)} disabled={deshabilitado} style={styles.quitar}>
            <Text style={styles.quitarTexto}>Quitar foto</Text>
          </TouchableOpacity>
        </View>
      ) : (
        <View style={styles.placeholder}>
          <Text style={styles.placeholderTexto}>{placeholderTexto}</Text>
        </View>
      )}
      <View style={styles.botones}>
        <TouchableOpacity onPress={tomarFoto} disabled={deshabilitado} style={[styles.btn, styles.btnPrimario]}>
          <Text style={styles.btnPrimarioTexto}>📷 Tomar foto</Text>
        </TouchableOpacity>
        <TouchableOpacity onPress={elegirDeGaleria} disabled={deshabilitado} style={[styles.btn, styles.btnSecundario]}>
          <Text style={styles.btnSecundarioTexto}>Galería</Text>
        </TouchableOpacity>
      </View>
    </View>
  )
}

const styles = StyleSheet.create({
  container: { gap: 12 },
  preview: { width: '100%', height: 220, borderRadius: 12, backgroundColor: '#f1f5f9' },
  placeholder: { width: '100%', height: 220, borderRadius: 12, backgroundColor: '#f1f5f9', alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: '#e2e8f0', borderStyle: 'dashed' },
  placeholderTexto: { color: '#94a3b8', fontSize: 13 },
  quitar: { marginTop: 8, alignSelf: 'flex-start' },
  quitarTexto: { color: '#dc2626', fontSize: 13, fontWeight: '600' },
  botones: { flexDirection: 'row', gap: 10 },
  btn: { flex: 1, paddingVertical: 12, borderRadius: 10, alignItems: 'center' },
  btnPrimario: { backgroundColor: '#0047BA' },
  btnPrimarioTexto: { color: '#fff', fontWeight: '700', fontSize: 14 },
  btnSecundario: { backgroundColor: '#f1f5f9', borderWidth: 1, borderColor: '#e2e8f0' },
  btnSecundarioTexto: { color: '#475569', fontWeight: '600', fontSize: 14 },
})
