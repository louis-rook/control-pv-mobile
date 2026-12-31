import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { FlatList, RefreshControl, StyleSheet, Text, TextInput, TouchableOpacity, View } from 'react-native'
import { useAuth } from '../context/AuthContext'
import { ApiError } from '../api/client'
import { obtenerDescuentos, enviarDescuento, enviarLineaDescuento } from '../api/descuentos'
import type { Descuento, DescuentosApi, Orden } from '../types/descuentos'
import { COLOR_ESTADO, claveDe, puedeVerDescuentos, normalizarTexto } from '../utils/descuentos'
import { Aviso, Boton, Cargando } from '../components/vender/Comunes'
import FilaDescuento from '../components/descuentos/FilaDescuento'
import ModalConfirmar from '../components/descuentos/ModalConfirmar'
import { COLORS } from '../theme'

type Fila = { clave: string; item: Descuento }
type FiltroEstado = 'todos' | 'regular' | 'oferta' | 'sin_confirmar'
type TipoMensaje = 'bien' | 'error' | 'advertencia'
type EstadoFila = { tono: TipoMensaje; texto: string }

export default function DescuentosScreen() {
  const { user, token } = useAuth()

  const [data, setData] = useState<DescuentosApi | null>(null)
  const [cargaError, setCargaError] = useState<string | null>(null)
  const [refrescando, setRefrescando] = useState(false)
  const [filtroTexto, setFiltroTexto] = useState('')
  const [filtroEstado, setFiltroEstado] = useState<FiltroEstado>('todos')
  const [mensajes, setMensajes] = useState<Record<string, EstadoFila>>({})
  const [modal, setModal] = useState<{ item: Descuento; orden: Orden; ambiente: 'qa' | 'produccion' } | null>(null)

  // `useRef` para que un doble toque no dispare dos envíos en la misma fila (las otras filas siguen activas).
  const bloqueadas = useRef<Set<string>>(new Set())
  // `ocupadas` es estado (no ref) para que renderFila se repinte y la fila muestre "Enviando a Siesa…".
  const [ocupadas, setOcupadas] = useState<Set<string>>(new Set())
  // Solo cuenta la última carga de lista que se pidió.
  const contadorCarga = useRef(0)
  // Aviso a nivel de pantalla (recarga fallida, fila ya no existe...), sin borrar los avisos de envío.
  const [avisoPantalla, setAvisoPantalla] = useState<string | null>(null)
  // En Android, si la lista cabe completa, el gesto de actualizar no responde (visto en el emulador): se hace 1 punto más alta que la pantalla.
  const [altoLista, setAltoLista] = useState(0)

  /** Todas las filas mostrables: primero líneas y después descuentos (sin los que ya no están en comercial). */
  const filas: Fila[] = useMemo(() => {
    if (!data) return []
    const lineas: Fila[] = data.lineas
      .filter(l => l.en_comercial !== false)
      .map(l => ({ clave: claveDe(l), item: l }))
    const descuentos: Fila[] = data.descuentos
      .filter(d => d.en_comercial !== false)
      .map(d => ({ clave: claveDe(d), item: d }))
    return [...lineas, ...descuentos]
  }, [data])

  /** Búsqueda sin tildes ni mayúsculas, por palabras sueltas sobre nombre, código y número de línea. */
  const filasFiltradas = useMemo(() => {
    let lista = filas
    if (filtroEstado !== 'todos') {
      lista = lista.filter(f => {
        if (filtroEstado === 'sin_confirmar') return f.item.estado === 'sin_confirmar' || f.item.enviado_at === null
        return f.item.estado === filtroEstado
      })
    }
    const palabras = normalizarTexto(filtroTexto).split(/\s+/).filter(Boolean)
    if (palabras.length > 0) {
      lista = lista.filter(f => {
        const nombre = normalizarTexto(f.item.descripcion)
        const nro = f.item.linea?.nro ?? null
        return palabras.every(
          p =>
            nombre.includes(p) ||
            String(f.item.id_siesa).includes(p) ||
            (nro !== null && String(nro).includes(p)),
        )
      })
    }
    return lista
  }, [filas, filtroTexto, filtroEstado])

  const tieneFiltros = filtroTexto !== '' || filtroEstado !== 'todos'

  /** Carga (o recarga) la lista; ignora el resultado si ya se pidió otra carga después. */
  const cargarLista = useCallback(async () => {
    if (!token) return
    const n = ++contadorCarga.current
    setCargaError(null)
    setAvisoPantalla(null)
    try {
      const siguiente = await obtenerDescuentos(token)
      if (n !== contadorCarga.current) return
      setData(siguiente)
    } catch (e) {
      if (n !== contadorCarga.current) return
      setCargaError(e instanceof ApiError ? e.message : 'No se pudo cargar la lista de descuentos. Inténtalo de nuevo.')
    } finally {
      setRefrescando(false)
    }
  }, [token])

  useEffect(() => {
    if (!token) return
    cargarLista()
  }, [cargarLista, token])

  const quitarFiltros = useCallback(() => {
    setFiltroTexto('')
    setFiltroEstado('todos')
  }, [])

  const limpiarMensajeFila = useCallback((clave: string) => {
    setMensajes(prev => {
      const siguiente = { ...prev }
      delete siguiente[clave]
      return siguiente
    })
  }, [])

  const ocuparFila = useCallback((clave: string) => {
    setOcupadas(prev => {
      const siguiente = new Set(prev)
      siguiente.add(clave)
      return siguiente
    })
  }, [])

  const liberarFila = useCallback((clave: string) => {
    setOcupadas(prev => {
      const siguiente = new Set(prev)
      siguiente.delete(clave)
      return siguiente
    })
  }, [])

  /**
   * Vuelve a cargar la lista y desbloquea la fila. Siempre se ejecuta, con éxito o error
   * del envío. Si la recarga falla, se avisa sin borrar el aviso del envío.
   */
  const recargarYDesbloquear = useCallback(
    async (clave: string) => {
      // Sin token la sesión ya se cerró: no hay lista que recargar, pero la fila se libera igual.
      // No se borra avisoPantalla aquí: puede venir de "ya no está en tu lista".
      if (!token) {
        bloqueadas.current.delete(clave)
        liberarFila(clave)
        return
      }
      const n = ++contadorCarga.current
      try {
        const siguiente = await obtenerDescuentos(token)
        if (n === contadorCarga.current) {
          setData(siguiente)
          setCargaError(null)
        }
      } catch {
        // También pasa cuando no se envió nada: el texto no puede dar a entender que hubo un cambio
        setAvisoPantalla(prev => prev ?? 'No se pudo actualizar la lista. Puede estar desactualizada.')
      } finally {
        bloqueadas.current.delete(clave)
        liberarFila(clave)
      }
    },
    [token, liberarFila],
  )

  /**
   * Envío de un cambio (regla delicada):
   * 1. Bloqueo de fila (useRef + estado): las otras filas siguen activas.
   * 2. GET previo: si falla, no se envía. Si cambió el ambiente, ya no está o está bloqueado, no se envía.
   * 3. Un solo POST, nunca se reintenta ni se guarda en cola.
   * 4. Respuesta correcta: mensaje de éxito (+ general_sigue_inactiva si aplica).
   * 5. ApiError con mensaje del servidor: se muestra en la fila.
   * 6. Sin respuesta o 5xx sin mensaje: texto que invita a revisar después (no mensajeError).
   * 7. Siempre: recargar lista y desbloquear la fila al final.
   */
  const enviarCambio = useCallback(
    async (item: Descuento, orden: Orden, ambiente: 'qa' | 'produccion') => {
      if (!token) return
      setAvisoPantalla(null)
      const clave = claveDe(item)
      if (bloqueadas.current.has(clave)) return

      bloqueadas.current.add(clave)
      ocuparFila(clave)
      limpiarMensajeFila(clave)

      try {
        // Paso 2: GET previo para validar que nada cambió desde la confirmación.
        let actual: DescuentosApi | null = null
        try {
          actual = await obtenerDescuentos(token)
        } catch (e) {
          const msg = e instanceof ApiError && e.datos?.error ? String(e.datos.error) : 'No hay conexión con el servidor. No se envió nada.'
          setMensajes(prev => ({ ...prev, [clave]: { tono: 'error', texto: msg } }))
        }

        if (actual) {
          const ahora = [...actual.lineas, ...actual.descuentos].find(d => claveDe(d) === clave)
          if (!ahora || ahora.en_comercial === false) {
            setAvisoPantalla('Este descuento ya no está en tu lista. No se envió nada.')
          } else if (actual.ambiente !== ambiente) {
            setMensajes(prev => ({ ...prev, [clave]: { tono: 'error', texto: 'El ambiente cambió mientras se confirmaba. No se envió nada.' } }))
          } else if (ahora.bloqueado) {
            const motivo = ahora.motivo_bloqueo ? ` (${ahora.motivo_bloqueo})` : ''
            setMensajes(prev => ({ ...prev, [clave]: { tono: 'error', texto: `Bloqueado: cámbialo directamente en Siesa.${motivo}` } }))
          } else {
            // Paso 3: un solo POST, sin reintentos automáticos ni cola.
            try {
              let respuesta: { ok: true; general_sigue_inactiva?: boolean }
              if (ahora.linea) {
                respuesta = await enviarLineaDescuento(token, ahora.linea.id, orden, actual.ambiente)
              } else {
                respuesta = await enviarDescuento(token, ahora.id_siesa, orden, actual.ambiente)
              }

              // Paso 4: mensaje de éxito con nombre y orden.
              const verbo = orden === 'regular' ? 'regular' : 'oferta'
              let texto = `${ahora.descripcion}: ${verbo} en Siesa.`
              if (respuesta.general_sigue_inactiva) {
                texto += ' La línea general sigue inactiva, porque hay otro consumidor en oferta o sin confirmar.'
              }
              setMensajes(prev => ({ ...prev, [clave]: { tono: 'bien', texto } }))
            } catch (e) {
              // Paso 5 y 6: mensaje del servidor en tono error; todo lo demás, advertencia.
              let texto: string
              let tono: TipoMensaje = 'advertencia'
              if (e instanceof ApiError) {
                if (e.datos?.error) {
                  texto = String(e.datos.error)
                  if (e.status < 500) tono = 'error'
                } else {
                  texto = e.status >= 500
                    ? 'No se pudo confirmar si el cambio se hizo. Revisa el estado y, si tienes dudas, vuelve a tocar el botón en un par de minutos.'
                    : e.message
                }
              } else {
                texto = 'No se pudo confirmar si el cambio se hizo. Revisa el estado y, si tienes dudas, vuelve a tocar el botón en un par de minutos.'
              }
              setMensajes(prev => ({ ...prev, [clave]: { tono, texto } }))
            }
          }
        }
      } finally {
        // Paso 7: siempre recargar la lista y después desbloquear la fila, con éxito o error.
        await recargarYDesbloquear(clave)
      }
    },
    [token, limpiarMensajeFila, recargarYDesbloquear],
  )

  const abrirModal = useCallback((clave: string, orden: Orden) => {
    // Sin lista cargada no hay ambiente que confirmar: no se abre el modal.
    if (!data) return
    const fila = filas.find(f => f.clave === clave)
    if (!fila) return
    setModal({ item: fila.item, orden, ambiente: data.ambiente })
  }, [filas, data])

  const confirmarModal = useCallback(() => {
    if (!modal) return
    const { item, orden, ambiente } = modal
    setModal(null)
    enviarCambio(item, orden, ambiente)
  }, [modal, enviarCambio])

  const cancelarModal = useCallback(() => {
    setModal(null)
  }, [])

  const estadoDeFila = (item: Descuento): 'regular' | 'oferta' | 'otro' => {
    if (item.enviado_at === null) return 'otro'
    if (item.estado === 'regular') return 'regular'
    if (item.estado === 'oferta') return 'oferta'
    return 'otro'
  }

  const renderFila = useCallback(
    ({ item }: { item: Fila }) => {
      const estado = estadoDeFila(item.item)
      return (
        <FilaDescuento
          clave={item.clave}
          item={item.item}
          ocupado={ocupadas.has(item.clave)}
          bloqueado={item.item.bloqueado}
          esEstadoRegular={estado === 'regular'}
          esEstadoOferta={estado === 'oferta'}
          mensaje={mensajes[item.clave] ?? null}
          onRegular={() => abrirModal(item.clave, 'regular')}
          onOferta={() => abrirModal(item.clave, 'oferta')}
        />
      )
    },
    [abrirModal, mensajes, ocupadas],
  )

  const cabecera = (
    <View style={s.cabecera}>
      {/* Avisos al inicio de la cabecera: se desplazan con la lista y no quitan espacio fijo en pantalla. */}
      <Aviso tono="info">
        El estado que ves es el último cambio hecho desde la app. Si alguien lo cambió en Siesa, aquí no se puede saber.
      </Aviso>
      {data?.ambiente === 'qa' && (
        <Aviso tono="aviso">Siesa de pruebas: los cambios no llegan a Siesa real.</Aviso>
      )}
      {cargaError && (
        <>
          <Aviso tono="error">{cargaError}</Aviso>
          <Boton texto="Volver a intentar" color={COLORS.accent} onPress={() => { setRefrescando(true); cargarLista() }} estilo={s.botonReintentar} />
        </>
      )}
      {avisoPantalla && <Aviso tono="aviso">{avisoPantalla}</Aviso>}
      <TextInput
        placeholder="Buscar por nombre, código o línea"
        placeholderTextColor="#94a3b8"
        value={filtroTexto}
        onChangeText={setFiltroTexto}
        autoCapitalize="none"
        autoCorrect={false}
        accessibilityLabel="Buscar por nombre, código o número de línea"
        style={s.buscar}
      />
      <View style={s.filtrosEstado}>
        <Boton texto="Todos" color={COLORS.accent} secundario={filtroEstado !== 'todos'} onPress={() => setFiltroEstado('todos')} estilo={s.filtro} />
        <Boton texto="Regular" color={COLOR_ESTADO.regular} secundario={filtroEstado !== 'regular'} onPress={() => setFiltroEstado('regular')} estilo={s.filtro} />
        <Boton texto="Oferta" color={COLOR_ESTADO.oferta} secundario={filtroEstado !== 'oferta'} onPress={() => setFiltroEstado('oferta')} estilo={s.filtro} />
        <Boton texto="Sin confirmar" color={COLOR_ESTADO.sin_confirmar} secundario={filtroEstado !== 'sin_confirmar'} onPress={() => setFiltroEstado('sin_confirmar')} estilo={s.filtro} />
      </View>
        <View style={s.resumen}>
          <Text style={s.resumenTexto}>{filasFiltradas.length} de {filas.length}</Text>
          {tieneFiltros && (
            <TouchableOpacity onPress={quitarFiltros} style={s.botonQuitar} accessibilityRole="button">
              <Text style={s.textoQuitar}>Quitar filtros</Text>
            </TouchableOpacity>
          )}
        </View>
    </View>
  )

  const listaVacia =
    data && !data.disponible
      ? 'Los descuentos comerciales no están disponibles en este momento. Avisa a Sistemas para que los active.'
      : data && filas.length === 0
        ? 'Aún no tienes descuentos asignados. Pídelos a Sistemas.'
        : filasFiltradas.length === 0
          ? 'No se encontraron descuentos con esos filtros.'
          : null

  // La ruta ya impide entrar sin usuario ni sin permiso; esto es solo defensa.
  // Va al final, después de todos los hooks, para que su cantidad no cambie al cerrar sesión.
  if (!user || !puedeVerDescuentos(user) || !token) return null

  return (
    <View style={s.contenido}>
      {cargaError && !data && (
        <View style={s.errorCarga}>
          <Text style={s.textoError}>{cargaError}</Text>
          <Boton texto="Volver a intentar" color={COLORS.accent} onPress={() => { setRefrescando(true); cargarLista() }} estilo={s.botonReintentar} />
        </View>
      )}

      {!data && !cargaError && <Cargando />}

      {data && !data.disponible && (
        <View style={s.noDisponible}>
          <Aviso tono="error">{listaVacia}</Aviso>
          {cargaError && <Aviso tono="error">{cargaError}</Aviso>}
          <Boton texto="Volver a intentar" color={COLORS.accent} onPress={() => { setRefrescando(true); cargarLista() }} estilo={s.botonReintentar} />
        </View>
      )}

      {data && data.disponible && (
        <FlatList
          data={filasFiltradas}
          keyExtractor={f => f.clave}
          renderItem={renderFila}
          ListHeaderComponent={cabecera}
          ListEmptyComponent={<Aviso tono="info">{listaVacia || 'No se encontraron descuentos con esos filtros.'}</Aviso>}
          onLayout={e => setAltoLista(e.nativeEvent.layout.height)}
          contentContainerStyle={[s.lista, { minHeight: altoLista + 1 }]}
          keyboardShouldPersistTaps="handled" // si no, tras buscar, el primer toque en un botón solo cierra el teclado
          refreshControl={
            <RefreshControl refreshing={refrescando} onRefresh={() => { setRefrescando(true); cargarLista() }} />
          }
        />
      )}

      {modal && (
        <ModalConfirmar
          visible
          ocupado={ocupadas.has(claveDe(modal.item))}
          onCancelar={cancelarModal}
          onConfirmar={confirmarModal}
          nombre={modal.item.descripcion}
          codigo={
            modal.item.linea
              ? `Descuento ${modal.item.id_siesa}, línea ${modal.item.linea.nro}`
              : `Código ${modal.item.id_siesa}`
          }
          efecto={efectoTexto(modal.item, modal.orden)}
          ambienteTexto={modal.ambiente === 'qa' ? 'El cambio va a Siesa de pruebas.' : 'El cambio va a Siesa real.'}
          yaAparece={modal.item.estado === modal.orden && modal.item.enviado_at !== null}
          orden={modal.orden}
          colorOrden={modal.orden === 'regular' ? COLOR_ESTADO.regular : COLOR_ESTADO.oferta}
        />
      )}
    </View>
  )
}

/** Texto del efecto según tipo de fila y orden elegido (Siesa). */
function efectoTexto(item: Descuento, orden: Orden): string {
  const linea = item.linea
  if (!linea) {
    return orden === 'regular' ? 'El descuento quedará activo en Siesa.' : 'El descuento quedará inactivo en Siesa.'
  }
  if (!linea.consumidor) {
    return orden === 'regular'
      ? 'La línea quedará activa en Siesa. El resto del descuento no cambia.'
      : 'La línea quedará inactiva en Siesa. El resto del descuento no cambia.'
  }
  return orden === 'regular'
    ? 'La línea de este consumidor quedará inactiva en Siesa. La línea general se activará si no queda otro consumidor en oferta.'
    : 'La línea general quedará inactiva en Siesa y se activará la de este consumidor.'
}

const s = StyleSheet.create({
  contenido: { flex: 1, backgroundColor: '#EBF4FF' },
  lista: { paddingHorizontal: 16, paddingBottom: 24 },
  cabecera: { paddingVertical: 10, gap: 10 },
  buscar: {
    minHeight: 52,
    borderWidth: 1,
    borderColor: '#CADAEE',
    borderRadius: 10,
    paddingHorizontal: 14,
    fontSize: 15,
    color: COLORS.text,
    backgroundColor: '#fff',
  },
  filtrosEstado: { flexDirection: 'row', gap: 6, flexWrap: 'wrap' },
  filtro: { flexBasis: '48%', minHeight: 44 },
  resumen: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 2 },
  resumenTexto: { fontSize: 15, fontWeight: '700', color: COLORS.text2 },
  botonQuitar: { justifyContent: 'center', paddingHorizontal: 14, paddingVertical: 4, minHeight: 44, borderRadius: 8, backgroundColor: '#f1f5f9' },
  textoQuitar: { fontSize: 15, fontWeight: '700', color: COLORS.accent },
  errorCarga: { alignItems: 'center', padding: 24, gap: 10 },
  noDisponible: { marginHorizontal: 16, gap: 10 },
  textoError: { fontSize: 15, color: '#991b1b', textAlign: 'center' },
  botonReintentar: { minHeight: 44 },
})
