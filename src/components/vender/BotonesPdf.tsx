import React, { useRef, useState } from 'react'
import { Platform, StyleSheet, Text, View } from 'react-native'
import { Directory } from 'expo-file-system'
import * as Sharing from 'expo-sharing'
import { getPdf } from '../../api/vender'
import { ApiError, mensajeError } from '../../api/client'
import { guardarParaCompartir, leerCarpeta, olvidarCarpeta, recordarCarpeta } from '../../storage/pdfLocal'
import { Aviso, Boton } from './Comunes'
import { SUAVE } from './estilos'

const PDF = 'application/pdf'
// Android no deja elegir la raíz de «Descargas»; la de «Documentos» sí, así que el selector se abre ahí
const DOCUMENTOS = 'content://com.android.externalstorage.documents/document/primary%3ADocuments'

const cancelado = (e: unknown) => /cancel/i.test(e instanceof Error ? e.message : '')

/** Guarda el PDF en la carpeta que eligió la cajera. Solo se pregunta la primera vez de cada sesión (o si esa carpeta ya no sirve). */
async function guardarEnCelular(nombre: string, bytes: Uint8Array) {
  const guardar = async (carpeta: Directory) => {
    const archivo = carpeta.createFile(`${nombre}.pdf`, PDF)
    try { await archivo.write(bytes) } catch (e) {
      // Un PDF a medias confunde más que ninguno
      try { archivo.delete() } catch { /* se informa el error original */ }
      throw e
    }
  }
  const recordada = Platform.OS === 'android' ? await leerCarpeta() : null
  if (recordada) {
    try { await guardar(new Directory(recordada)); return } catch { await olvidarCarpeta() }
  }
  const carpeta = await Directory.pickDirectoryAsync(Platform.OS === 'android' ? DOCUMENTOS : undefined)
  await guardar(carpeta)
  if (Platform.OS === 'android') await recordarCarpeta(carpeta.uri)
}

// Descargar o compartir en PDF el comprobante de una venta o el reporte de un cierre. El archivo lo arma el servidor.
export default function BotonesPdf({ token, ruta, nombre }: { token: string; ruta: string; nombre: string }) {
  const [ocupado, setOcupado] = useState<'descargar' | 'compartir' | null>(null)
  const [error, setError] = useState('')
  const [nota, setNota] = useState('')
  const enCurso = useRef(false)

  async function hacer(accion: 'descargar' | 'compartir') {
    if (enCurso.current) return
    enCurso.current = true
    setOcupado(accion); setError(''); setNota('')
    // Ya bajado, un "cancelado" es la cajera cerrando el selector. Antes, es la petición cortada por tiempo: eso sí se avisa
    let bajado = false
    try {
      const bytes = await getPdf(token, ruta)
      bajado = true
      if (accion === 'descargar') {
        await guardarEnCelular(nombre, bytes)
        setNota(`PDF guardado: ${nombre}.pdf`)
      } else {
        await Sharing.shareAsync(await guardarParaCompartir(nombre, bytes),{ mimeType: PDF, UTI: 'com.adobe.pdf', dialogTitle: 'Compartir PDF' })
      }
    } catch (e) {
      if (!bajado) setError(e instanceof ApiError ? e.message : 'No se pudo bajar el PDF. Revisa la conexión del celular e intenta de nuevo.')
      else if (!cancelado(e)) setError(mensajeError(e, accion === 'descargar' ? 'No se pudo guardar el PDF' : 'No se pudo compartir el PDF'))
    }
    enCurso.current = false
    setOcupado(null)
  }

  return (
    <View style={{ gap: 8 }}>
      <View style={s.fila}>
        <Boton texto={ocupado === 'descargar' ? 'Guardando…' : 'Descargar PDF'} onPress={() => hacer('descargar')} ocupado={ocupado === 'descargar'} deshabilitado={ocupado !== null} secundario estilo={s.boton} />
        <Boton texto={ocupado === 'compartir' ? 'Preparando…' : 'Compartir PDF'} onPress={() => hacer('compartir')} ocupado={ocupado === 'compartir'} deshabilitado={ocupado !== null} secundario estilo={s.boton} />
      </View>
      {nota ? <Text accessibilityLiveRegion="polite" style={s.nota}>{nota}</Text> : null}
      {error ? <Aviso tono="error">{error}</Aviso> : null}
    </View>
  )
}

const s = StyleSheet.create({
  fila: { flexDirection: 'row', gap: 10 },
  boton: { flex: 1, paddingHorizontal: 8 },
  nota: { fontSize: 15, fontWeight: '600', color: SUAVE, textAlign: 'center' },
})
