import React, { useCallback, useEffect, useRef, useState } from 'react'
import { Alert, ScrollView, StyleSheet, Text, View } from 'react-native'
import { getCuadre, postCerrarConCuadre, postConfirmarCierre, postConteo, rutaPdfCierre, type FotoDatafono } from '../../api/vender'
import BotonesPdf from './BotonesPdf'
import { ApiError, mensajeError } from '../../api/client'
import type { ColaVentas } from '../../hooks/useColaVentas'
import { FALLOS_PARA_CERRAR } from '../../storage/colaVentas'
import type { ConceptoCuadre, EstadoCuadre } from '../../types/vender'
import { OBSERVACION_MAX, OBSERVACION_MIN, fechaLarga, soloDigitos, textoProductos, textoVentas } from '../../utils/reglasVenta'
import FotoComprobante from '../FotoComprobante'
import { Aviso, Boton, Campo, Cargando, Desplazable, Pasos, Renglon, Tarjeta, textoDiferencia } from './Comunes'
import { AMBAR, AZUL, ICONO_MEDIO, SUAVE, TEXTO, VERDE, pesos } from './estilos'

type Props = {
  token: string
  cola: ColaVentas
  /** Tras el primer conteo el turno ya no vende: la pantalla recarga su contexto */
  onContado: () => void
  /** La cajera terminó de ver el resultado del cierre */
  onListo: () => void
}

// Puerta del cierre: no se cuenta la caja con ventas todavía en el celular, porque entrarían después del conteo.
export default function CerrarTurno({ cola, ...resto }: Props) {
  const n = cola.pendientes.length
  // Una vez adentro no se vuelve a la puerta: se perdería lo que la cajera ya escribió
  const vacia = cola.cargada && n === 0
  const [adentro, setAdentro] = useState(vacia)
  useEffect(() => { if (vacia) setAdentro(true) }, [vacia])

  function cerrarSinEsperar() {
    Alert.alert('¿Ya le avisaste a tu líder?', `${textoVentas(n)} de este celular no entrará en el cuadre y la caja puede mostrar un sobrante. Se sigue intentando enviar después de cerrar.`, [
      { text: 'Todavía no', style: 'cancel' },
      { text: 'Sí, cerrar', onPress: () => setAdentro(true) },
    ])
  }

  if (!adentro && !cola.cargada) {
    if (!cola.aviso) return <Cargando />
    return <Desplazable><Aviso tono="error">{cola.aviso}</Aviso><Boton texto="Reintentar" onPress={() => { cola.refrescar() }} secundario /></Desplazable>
  }
  if (!adentro) {
    return (
      <Desplazable>
        <Tarjeta estilo={{ borderLeftWidth: 6, borderLeftColor: AMBAR }}>
          <Text style={[s.titulo, { color: AMBAR }]}>Todavía no puedes cerrar el turno</Text>
          <Text style={s.texto}>{n === 1 ? 'Falta' : 'Faltan'} por enviar {textoVentas(n)} de este celular. Busca señal y toca «Enviar ahora».</Text>
          {cola.aviso ? <Aviso tono="aviso">{cola.aviso}</Aviso> : null}
          <Boton texto={cola.sincronizando ? 'Enviando…' : 'Enviar ahora'} onPress={() => { cola.sincronizar() }} ocupado={cola.sincronizando} />
          {/* El servidor falla una y otra vez con ellas: no se deja a la cajera sin poder cerrar. Siguen en la cola */}
          {cola.pendientes.every(p => (p.fallos ?? 0) >= FALLOS_PARA_CERRAR) && <Boton texto="Cerrar sin esperar" onPress={cerrarSinEsperar} secundario />}
        </Tarjeta>
      </Desplazable>
    )
  }
  return <Cuadre {...resto} problemas={cola.problemas.length} />
}

function Cuadre({ token, onContado, onListo, problemas }: Omit<Props, 'cola'> & { problemas: number }) {
  const [estado, setEstado] = useState<EstadoCuadre | null>(null)
  const [cargando, setCargando] = useState(true)
  const [enviando, setEnviando] = useState(false)
  const [error, setError] = useState('')
  const [cambio, setCambio] = useState('')
  const [recontando, setRecontando] = useState(false)
  const [efectivo, setEfectivo] = useState('')
  const [datafono, setDatafono] = useState('')
  const [observacion, setObservacion] = useState('')
  const [foto, setFoto] = useState<FotoDatafono | null>(null)
  const [yaCerrado, setYaCerrado] = useState(false)
  const scroll = useRef<React.ComponentRef<typeof ScrollView>>(null)
  useEffect(() => { if (error) setTimeout(() => scroll.current?.scrollToEnd({ animated: true }), 80) }, [error])

  /** 404: el turno ya no está abierto (lo cerró el líder, o el cierre sí llegó y se perdió la respuesta). Reintentar no sirve */
  const quedoCerrado = useCallback((e: unknown): boolean => {
    if (!(e instanceof ApiError) || e.status !== 404) return false
    setYaCerrado(true)
    return true
  }, [])

  const cargar = useCallback(async () => {
    setCargando(true); setError('')
    try { setEstado(await getCuadre(token)) } catch (e) { if (!quedoCerrado(e)) setError(mensajeError(e, 'No se pudo abrir el cierre')) }
    setCargando(false)
  }, [token, quedoCerrado])
  useEffect(() => { cargar() }, [cargar])

  function pedirConteo() {
    setError('')
    if (efectivo === '' || datafono === '') { setError('Escribe el efectivo contado y el total del datáfono (0 si no hubo ventas con datáfono)'); return }
    Alert.alert(
      recontando ? '¿Registrar el reconteo?' : '¿Registrar el conteo?',
      `Efectivo: ${pesos(Number(efectivo))}\nDatáfono: ${pesos(Number(datafono))}\n\n${recontando ? 'Es tu único reconteo.' : 'Después ya no podrás vender ni anular en este turno.'}`,
      [{ text: 'No, volver', style: 'cancel' }, { text: 'Sí, registrar', onPress: contar }],
    )
  }

  async function contar() {
    if (!estado) return
    setEnviando(true); setCambio('')
    try {
      const nuevo = await postConteo(token, recontando ? 'recontar' : 'contar', estado.turno.id, Number(efectivo), Number(datafono))
      setEstado(nuevo); setRecontando(false); setEfectivo(''); setDatafono('')
      if (!recontando) onContado()
    } catch (e) {
      // 409: el conteo anterior sí había llegado. Se muestra el estado real en vez de dejarla contando de nuevo
      if (e instanceof ApiError && e.status === 409) { setRecontando(false); await cargar(); setCambio(e.message) }
      else if (!quedoCerrado(e)) setError(mensajeError(e, 'No se pudo registrar el conteo'))
    }
    setEnviando(false)
  }

  async function cerrar() {
    if (!estado?.resultado) return
    setError(''); setCambio('')
    if (!estado.resultado.cuadra && observacion.trim().length < OBSERVACION_MIN) { setError(`Explica la diferencia (mínimo ${OBSERVACION_MIN} caracteres)`); return }
    if (estado.pide_foto_datafono && !foto) { setError('Adjunta la foto del cierre del datáfono'); return }
    await enviarCierre(() => postCerrarConCuadre(token, { turnoId: estado.turno.id, observacion, foto: estado.pide_foto_datafono ? foto : null }))
  }

  async function enviarCierre(peticion: () => Promise<EstadoCuadre>) {
    setEnviando(true); setError('')
    try {
      setEstado(await peticion())
    } catch (e) {
      if (e instanceof ApiError && e.datos?.esperados_cambiaron) {
        // Entró o se anuló una venta después del conteo: el servidor manda el resultado nuevo para revisarlo
        setEstado(e.datos as unknown as EstadoCuadre); setCambio(e.message)
      } else if (!quedoCerrado(e)) {
        setError(mensajeError(e, 'No se pudo cerrar el turno'))
      }
    }
    setEnviando(false)
  }

  if (yaCerrado) return <Desplazable><Aviso tono="info">Este turno ya no está abierto.</Aviso><Cerrado onListo={onListo} /></Desplazable>
  if (!estado) {
    if (cargando) return <Cargando />
    return <Desplazable><Aviso tono="error">{error || 'No se pudo abrir el cierre'}</Aviso><Boton texto="Reintentar" onPress={cargar} secundario /></Desplazable>
  }

  const { turno, paso, resultado, resumen } = estado
  const contando = paso === 'contar' || recontando
  const cerrado = paso === 'cerrado'
  return (
    <Desplazable refScroll={scroll}>
      {!estado.sin_dinero && !cerrado && <Pasos pasos={['Cuenta', 'Revisa', 'Cierra']} actual={contando ? 0 : paso === 'recontar_o_cerrar' ? 1 : 2} />}
      {problemas > 0 && !cerrado && <Aviso tono="error">Tienes {textoVentas(problemas)} sin registrar. Avisa a tu líder antes de cerrar.</Aviso>}
      <Tarjeta>
        <Text style={s.nota}>{turno.pendiente ? `Turno pendiente del ${fechaLarga(turno.fecha)}` : 'Turno de hoy'} en {turno.punto}</Text>
        {estado.sin_dinero
          ? <Text style={s.nota}>El dinero lo cobra el aliado: no hay base, conteo de caja ni datáfono.</Text>
          : <><Renglon etiqueta="Base recibida" valor={pesos(turno.base_efectivo)} /><Text style={s.nota}>La base se queda en el punto. Cuéntala junto con el efectivo de la caja.</Text></>}
      </Tarjeta>
      {cambio ? <Aviso tono="aviso">{cambio}</Aviso> : null}
      {resultado && !contando && <Resultado r={resultado} />}

      {cerrado && <Cerrado onListo={onListo} pdf={<BotonesPdf token={token} ruta={rutaPdfCierre(turno.id)} nombre={`cierre-${turno.fecha}-${turno.id}`} />} />}

      {!cerrado && estado.sin_dinero && (
        <Tarjeta>
          <Text style={s.titulo}>Resumen del turno</Text>
          <Text style={s.texto}>{textoVentas(resumen?.ventas ?? 0)}, {textoProductos(resumen?.unidades ?? 0)}</Text>
          {resumen?.productos.map(p => <Renglon key={p.descripcion} etiqueta={p.descripcion} valor={String(p.cantidad)} />)}
          <Text style={s.nota}>Al confirmar el cierre ya no podrás vender ni anular en este turno.</Text>
          {error ? <Aviso tono="error">{error}</Aviso> : null}
          <Boton texto={enviando ? 'Cerrando…' : 'Confirmar cierre'} onPress={() => enviarCierre(() => postConfirmarCierre(token, turno.id))} ocupado={enviando} color={VERDE} />
        </Tarjeta>
      )}

      {!cerrado && !estado.sin_dinero && contando && (
        <Tarjeta>
          <Text style={s.titulo}>{recontando ? 'Vuelve a contar' : 'Cuenta la caja'}</Text>
          <Campo etiqueta="Efectivo contado (con la base)" value={efectivo} editable={!enviando} onChangeText={t => { setEfectivo(soloDigitos(t)); setError('') }} keyboardType="number-pad" placeholder="0" ayuda={efectivo ? pesos(Number(efectivo)) : undefined} />
          <Campo etiqueta="Total del cierre del datáfono" value={datafono} editable={!enviando} onChangeText={t => { setDatafono(soloDigitos(t)); setError('') }} keyboardType="number-pad" placeholder="0"
            ayuda={datafono ? pesos(Number(datafono)) : 'El total que imprime el datáfono. 0 si no hubo ventas con datáfono.'} />
          <Text style={s.nota}>Las transferencias no las cuentas: se cuadran solas con las fotos que subiste.</Text>
          {error ? <Aviso tono="error">{error}</Aviso> : null}
          <Boton texto={enviando ? 'Registrando…' : recontando ? 'Registrar reconteo' : 'Registrar conteo'} onPress={pedirConteo} ocupado={enviando} />
          {recontando && <Boton texto="Cancelar reconteo" onPress={() => { setRecontando(false); setError('') }} deshabilitado={enviando} secundario />}
        </Tarjeta>
      )}

      {!cerrado && !estado.sin_dinero && !contando && resultado && (
        <Tarjeta>
          {paso === 'recontar_o_cerrar' && <Boton texto="Volver a contar (una sola vez)" onPress={() => { setRecontando(true); setError(''); setCambio('') }} deshabilitado={enviando} secundario />}
          {!resultado.cuadra && (
            <Campo etiqueta="¿Por qué no cuadra? (obligatorio)" value={observacion} editable={!enviando} onChangeText={setObservacion} multiline maxLength={OBSERVACION_MAX} placeholder="Ej: le di mal el cambio a un cliente"
              ayuda={`${observacion.trim().length}/${OBSERVACION_MAX}, mínimo ${OBSERVACION_MIN}. Lo revisa tu líder.`} />
          )}
          {estado.pide_foto_datafono && (
            <View style={{ gap: 6 }}>
              <Text style={s.campo}>Foto del cierre del datáfono</Text>
              <FotoComprobante uri={foto?.uri ?? null} deshabilitado={enviando} placeholderTexto="Falta la foto del cierre del datáfono"
                onChange={(uri, d) => { setFoto(uri ? { uri, origen: d?.origen ?? null, fecha: d?.fecha ?? null } : null); setError('') }} />
            </View>
          )}
          {error ? <Aviso tono="error">{error}</Aviso> : null}
          <Boton texto={enviando ? 'Cerrando…' : 'Cerrar turno'} onPress={cerrar} ocupado={enviando} color={resultado.cuadra ? VERDE : AZUL} />
        </Tarjeta>
      )}
    </Desplazable>
  )
}

function Cerrado({ onListo, pdf }: { onListo: () => void; pdf?: React.ReactNode }) {
  return (
    <Tarjeta estilo={{ borderTopWidth: 6, borderTopColor: VERDE }}>
      <Text accessibilityLiveRegion="polite" style={[s.titulo, { color: VERDE, textAlign: 'center' }]}>Turno cerrado</Text>
      <Text style={[s.nota, { textAlign: 'center' }]}>{pdf ? 'Descarga o comparte el reporte del cierre. También queda 7 días en la web, en Vender, «Mis cierres».' : 'El reporte del cierre está en la web, en Vender, «Mis cierres».'}</Text>
      {pdf}
      <Boton texto="Listo" onPress={onListo} />
    </Tarjeta>
  )
}

function Resultado({ r }: { r: NonNullable<EstadoCuadre['resultado']> }) {
  const sueltas = r.transferencia.fotos_sin_venta
  return (
    <>
      <Aviso tono={r.cuadra ? 'bien' : 'error'}>{r.cuadra ? 'La caja cuadra' : 'La caja no cuadra'}</Aviso>
      <Concepto titulo={`${ICONO_MEDIO.efectivo} Efectivo`} nota="Base + ventas en efectivo" c={r.efectivo} />
      <Concepto titulo={`${ICONO_MEDIO.tarjeta} Datáfono`} nota="Ventas con datáfono" c={r.datafono} />
      <Concepto titulo={`${ICONO_MEDIO.transferencia} Transferencias`} nota="Ventas con transferencia contra las fotos subidas" c={r.transferencia}
        extra={sueltas > 0 ? `${sueltas} ${sueltas === 1 ? 'foto' : 'fotos'} sin venta activa` : undefined} />
    </>
  )
}

function Concepto({ titulo, nota, c, extra }: { titulo: string; nota: string; c: ConceptoCuadre; extra?: string }) {
  const { texto, color } = textoDiferencia(c.estado, c.diferencia)
  return (
    <Tarjeta estilo={{ borderLeftWidth: 6, borderLeftColor: color, gap: 4 }}>
      <View style={s.fila}>
        <Text style={s.concepto}>{titulo}</Text>
        <Text style={[s.concepto, { color }]}>{texto}</Text>
      </View>
      <Text style={s.nota}>{nota}</Text>
      <Renglon etiqueta="Debía haber" valor={pesos(c.esperado)} />
      <Renglon etiqueta="Registrado" valor={pesos(c.registrado)} />
      {extra ? <Text style={s.extra}>{extra}</Text> : null}
    </Tarjeta>
  )
}

const s = StyleSheet.create({
  titulo: { fontSize: 21, fontWeight: '800', color: TEXTO },
  texto: { fontSize: 17, color: TEXTO, lineHeight: 23 },
  nota: { fontSize: 15, color: SUAVE, lineHeight: 20 },
  campo: { fontSize: 16, fontWeight: '700', color: TEXTO },
  fila: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', gap: 8 },
  concepto: { fontSize: 18, fontWeight: '800', color: TEXTO },
  extra: { fontSize: 15, fontWeight: '700', color: '#b91c1c' },
})
