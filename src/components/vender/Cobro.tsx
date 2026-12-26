import React, { useEffect, useRef, useState } from 'react'
import { Alert, ScrollView, StyleSheet, Text, TouchableOpacity, View } from 'react-native'
import { uuid } from 'expo'
import { postFotoTransferencia } from '../../api/vender'
import { ApiError, mensajeError } from '../../api/client'
import type { LineaGratis, MedioVenta, PagoEnvio } from '../../types/vender'
import { MAX_PAGOS, enteroDe, etiquetaMedio, soloDigitos } from '../../utils/reglasVenta'
import FotoComprobante from '../FotoComprobante'
import { Aviso, Boton, Campo, Desplazable, EntregaGratis, Renglon, Tarjeta } from './Comunes'
import { AMBAR, AZUL_PROFUNDO, ICONO_MEDIO, ROJO, SUAVE, VERDE, colorMedio, pesos } from './estilos'

/** `intentada`: se mandó y no hubo respuesta clara, así que puede estar en el servidor aunque `subida` sea false */
type Foto = { uri: string | null; uuid: string; subida: boolean; intentada: boolean }
export type Fila = { uuid: string; medio: MedioVenta; valor: string; recibido: string; referencia: string; foto: Foto }

const fotoNueva = (uri: string | null): Foto => ({ uri, uuid: uuid.v4(), subida: false, intentada: false })

/** Antes de soltar una foto que ya está en el servidor: sin su venta, la caja no va a cuadrar al cerrar. */
export function confirmarFotoSubida(filas: Fila[], seguir: () => void) {
  if (!filas.some(f => f.foto.subida || f.foto.intentada)) { seguir(); return }
  Alert.alert('La foto de esta transferencia ya se envió', 'Si cambias o quitas este pago, esa foto queda sin venta y la caja no cuadra al cerrar el turno. Avísale a tu líder si lo haces.', [
    { text: 'No cambiar', style: 'cancel' },
    { text: 'Cambiar de todos modos', style: 'destructive', onPress: seguir },
  ])
}

/** El servidor rechaza una referencia de 12 dígitos que parezca número de tarjeta (Luhn): se avisa antes de cobrar. */
function pareceTarjeta(ref: string): boolean {
  if (!/^\d{12}$/.test(ref)) return false
  const suma = Array.from(ref).reverse().reduce((a, c, i) => {
    const d = i % 2 === 1 ? Number(c) * 2 : Number(c)
    return a + (d > 9 ? d - 9 : d)
  }, 0)
  return suma % 10 === 0
}

type Props = {
  token: string
  filas: Fila[]
  setFilas: React.Dispatch<React.SetStateAction<Fila[]>>
  turnoId: number
  total: number
  gratis: LineaGratis[]
  medios: MedioVenta[]
  enviando: boolean
  /** Por qué el servidor no registró la venta */
  error: string
  onVolver: () => void
  onConfirmar: (pagos: PagoEnvio[]) => void
  /** Mientras suben las fotos no se puede salir del cobro */
  onOcupado: (ocupado: boolean) => void
}

// Cobro con uno o varios medios. Arriba, en grande, lo que FALTA o SOBRA; confirmar exige la suma exacta y la foto
// de cada transferencia.
//
// La foto se sube al CONFIRMAR y no al tomarla: una foto en el servidor sin su venta hace que la caja no cuadre al
// cerrar el turno. Con el mismo uuid, repetir la subida no la duplica.
export default function Cobro({ token, filas, setFilas, turnoId, total, gratis, medios, enviando, error, onVolver, onConfirmar, onOcupado }: Props) {
  const [subiendo, setSubiendo] = useState(false)
  const [errorFoto, setErrorFoto] = useState('')
  const enCurso = useRef(false)
  const scroll = useRef<React.ComponentRef<typeof ScrollView>>(null)
  const ocupado = enviando || subiendo

  // El motivo del rechazo queda junto al botón, donde está la cajera
  useEffect(() => { if (error || errorFoto) setTimeout(() => scroll.current?.scrollToEnd({ animated: true }), 80) }, [error, errorFoto])

  const suma = filas.reduce((a, f) => a + (enteroDe(f.valor) ?? 0), 0)
  const falta = total - suma
  const listo = filas.length > 0 && falta === 0 && filas.every(f => (enteroDe(f.valor) ?? 0) > 0 && (!f.medio.requiere_foto || f.foto.uri !== null) && !pareceTarjeta(f.referencia))

  const cambiar = (id: string, c: Partial<Fila>) => setFilas(fs => fs.map(f => (f.uuid === id ? { ...f, ...c } : f)))
  const agregar = (medio: MedioVenta) => setFilas(fs => [...fs, {
    uuid: uuid.v4(), medio, valor: falta > 0 ? String(falta) : '', recibido: '', referencia: '', foto: fotoNueva(null),
  }])

  async function confirmar() {
    if (!listo || enCurso.current) return
    enCurso.current = true
    setErrorFoto('')
    try {
      const porSubir = filas.filter(f => f.medio.requiere_foto && !f.foto.subida)
      if (porSubir.length) {
        setSubiendo(true)
        onOcupado(true)
        for (const f of porSubir) {
          try {
            await postFotoTransferencia(token, { uri: f.foto.uri!, valor: enteroDe(f.valor)!, uuid: f.foto.uuid, turnoId })
          } catch (e) {
            // Solo un 4xx asegura que no se guardó; sin respuesta o con un 5xx pudo quedar en el servidor
            if (!(e instanceof ApiError) || e.status >= 500) cambiar(f.uuid, { foto: { ...f.foto, intentada: true } })
            throw e
          }
          cambiar(f.uuid, { foto: { ...f.foto, subida: true } })
        }
      }
    } catch (e) {
      setErrorFoto(`La foto de la transferencia no se subió y la venta NO se ha registrado. ${mensajeError(e, 'Intenta de nuevo')}`)
      return
    } finally {
      enCurso.current = false
      setSubiendo(false)
      onOcupado(false)
    }
    onConfirmar(filas.map(f => ({
      uuid: f.uuid, medio_pago_id: f.medio.id, valor: enteroDe(f.valor)!,
      ...(f.medio.requiere_foto ? { foto_uuid: f.foto.uuid } : {}),
      ...(f.medio.codigo === 'tarjeta' && f.referencia ? { referencia: f.referencia } : {}),
    })))
  }

  const escala = Math.max(total, suma, 1)
  return (
    <Desplazable refScroll={scroll}>
      <Tarjeta>
        <Renglon etiqueta="Total a cobrar" valor={pesos(total)} color={AZUL_PROFUNDO} />
        <Text accessibilityLiveRegion="polite" style={[s.falta, { color: falta === 0 ? VERDE : falta > 0 ? AMBAR : ROJO }]} numberOfLines={1} adjustsFontSizeToFit>
          {falta === 0 ? 'Pago completo' : falta > 0 ? `Falta ${pesos(falta)}` : `Sobra ${pesos(-falta)}`}
        </Text>
        <View style={s.barra} importantForAccessibility="no-hide-descendants">
          {filas.map(f => <View key={f.uuid} style={{ width: `${((enteroDe(f.valor) ?? 0) / escala) * 100}%`, backgroundColor: colorMedio(f.medio.codigo) }} />)}
        </View>
        <EntregaGratis lineas={gratis} />
        {filas.length === 0 && <Text style={s.nota}>Elige cómo paga el cliente. Si paga con dos medios, agrega los dos.</Text>}
      </Tarjeta>

      {filas.map(f => {
        const valor = enteroDe(f.valor)
        const recibido = enteroDe(f.recibido)
        const color = colorMedio(f.medio.codigo)
        return (
          <Tarjeta key={f.uuid} estilo={{ borderLeftWidth: 6, borderLeftColor: color }}>
            <View style={s.titulo}>
              <Text style={[s.medio, { color }]}>{ICONO_MEDIO[f.medio.codigo] ?? ''} {etiquetaMedio(f.medio.nombre, f.medio.codigo)}</Text>
              <TouchableOpacity onPress={() => confirmarFotoSubida([f], () => setFilas(fs => fs.filter(x => x.uuid !== f.uuid)))} disabled={ocupado} accessibilityRole="button" accessibilityLabel={`Quitar pago en ${etiquetaMedio(f.medio.nombre, f.medio.codigo)}`} style={s.quitar}>
                <Text style={s.quitarTexto}>Quitar</Text>
              </TouchableOpacity>
            </View>
            {/* La foto queda atada a su valor en el servidor: si cambia el valor, se sube como una foto nueva */}
            <Campo etiqueta="Valor" value={f.valor} editable={!ocupado} keyboardType="number-pad" placeholder="0" ayuda={valor ? pesos(valor) : 'Escribe el valor en pesos'} errorAyuda={!valor}
              onChangeText={t => confirmarFotoSubida([f], () => cambiar(f.uuid, { valor: soloDigitos(t), foto: fotoNueva(f.foto.uri) }))} />
            {f.medio.codigo === 'efectivo' && (
              <>
                <Campo etiqueta="Recibido (opcional)" value={f.recibido} editable={!ocupado} keyboardType="number-pad" placeholder="Para calcular el cambio" onChangeText={t => cambiar(f.uuid, { recibido: soloDigitos(t) })} />
                {recibido !== null && valor !== null && recibido >= valor && <Text style={s.cambio}>Cambio {pesos(recibido - valor)}</Text>}
              </>
            )}
            {f.medio.codigo === 'tarjeta' && (
              <Campo etiqueta="Número de aprobación o últimos 4 dígitos (opcional)" value={f.referencia} editable={!ocupado} maxLength={12} autoCorrect={false}
                ayuda={pareceTarjeta(f.referencia) ? 'Parece un número de tarjeta. Escribe solo la aprobación o los últimos 4 dígitos.' : undefined} errorAyuda={pareceTarjeta(f.referencia)}
                onChangeText={t => cambiar(f.uuid, { referencia: t.replace(/[^A-Za-z0-9]/g, '').slice(0, 12) })} />
            )}
            {f.medio.requiere_foto && (
              <FotoComprobante uri={f.foto.uri} deshabilitado={ocupado} placeholderTexto="Falta la foto del comprobante"
                onChange={uri => confirmarFotoSubida([f], () => cambiar(f.uuid, { foto: fotoNueva(uri) }))} />
            )}
          </Tarjeta>
        )
      })}

      {filas.length < MAX_PAGOS && (
        <View style={s.medios}>
          {medios.map(m => {
            const color = colorMedio(m.codigo)
            const nombre = etiquetaMedio(m.nombre, m.codigo)
            return (
              <TouchableOpacity key={m.id} onPress={() => agregar(m)} disabled={ocupado} accessibilityRole="button" accessibilityLabel={`Agregar pago en ${nombre}`} style={[s.botonMedio, { borderColor: color }]}>
                <Text style={{ fontSize: 24 }}>{ICONO_MEDIO[m.codigo] ?? '＋'}</Text>
                <Text style={[s.botonMedioTexto, { color }]} numberOfLines={1} adjustsFontSizeToFit>{nombre.replace(/ \(.*\)$/, '')}</Text>
              </TouchableOpacity>
            )
          })}
        </View>
      )}

      {errorFoto || error ? <Aviso tono="error">{errorFoto || error}</Aviso> : null}
      <Boton texto={subiendo ? 'Subiendo la foto…' : enviando ? 'Registrando…' : listo ? `Confirmar venta de ${pesos(total)}` : 'Confirmar venta'}
        onPress={confirmar} deshabilitado={!listo} ocupado={ocupado} color={VERDE} estilo={{ minHeight: 64 }} />
      <Boton texto="Volver a los productos" onPress={onVolver} deshabilitado={ocupado} secundario />
    </Desplazable>
  )
}

const s = StyleSheet.create({
  falta: { fontSize: 34, fontWeight: '800', fontVariant: ['tabular-nums'] },
  barra: { flexDirection: 'row', height: 14, borderRadius: 7, overflow: 'hidden', backgroundColor: '#e2e8f0' },
  nota: { fontSize: 15, color: SUAVE, lineHeight: 21 },
  titulo: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  medio: { fontSize: 18, fontWeight: '800' },
  quitar: { minHeight: 44, paddingHorizontal: 12, justifyContent: 'center' },
  quitarTexto: { color: ROJO, fontSize: 16, fontWeight: '700' },
  cambio: { fontSize: 22, fontWeight: '800', color: VERDE, fontVariant: ['tabular-nums'] },
  medios: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  botonMedio: { flexGrow: 1, flexBasis: '30%', minHeight: 78, borderRadius: 14, borderWidth: 2, backgroundColor: '#fff', alignItems: 'center', justifyContent: 'center', padding: 6, gap: 2 },
  botonMedioTexto: { fontSize: 15, fontWeight: '800' },
})
