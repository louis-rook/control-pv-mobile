import React, { useEffect, useMemo, useRef, useState } from 'react'
import { Alert, AppState, BackHandler, StyleSheet, Text, TouchableOpacity, View } from 'react-native'
import { uuid } from 'expo'
import { ApiError, mensajeError } from '../api/client'
import { postAbrirTurnoVentas } from '../api/turno'
import { cambiarFavorito, rutaPdfVenta } from '../api/vender'
import BotonesPdf from '../components/vender/BotonesPdf'
import CerrarTurno from '../components/vender/CerrarTurno'
import Catalogo from '../components/vender/Catalogo'
import Cobro, { confirmarFotoSubida, type Fila } from '../components/vender/Cobro'
import Comprobante from '../components/vender/Comprobante'
import { Aviso, BordeDentado, Boton, Desplazable, EntregaGratis, Pasos, Renglon, Tarjeta, textoGratis } from '../components/vender/Comunes'
import ConfirmarSinDinero from '../components/vender/ConfirmarSinDinero'
import EstadoCola from '../components/vender/EstadoCola'
import MisVentas from '../components/vender/MisVentas'
import Tirilla from '../components/vender/Tirilla'
import { AMBAR, AZUL, AZUL_PROFUNDO, SUAVE, TEXTO, VERDE, pesos } from '../components/vender/estilos'
import type { ColaVentas } from '../hooks/useColaVentas'
import { encolarVenta, liberarConsecutivo, siguienteConsecutivo, tomarResultado } from '../storage/colaVentas'
import type { ContextoVenta, ItemVenta, LineaCarrito, LineaGratis, PagoEnvio, VentaEnvio } from '../types/vender'
import { calcularObsequios, claveItemPromo } from '../utils/promociones'
import { MAX_LINEAS, aplicarCambioFavorito, claveCarrito } from '../utils/reglasVenta'

type Pestana = 'vender' | 'mis' | 'cerrar'
type Paso = 'productos' | 'cobro' | 'listo'

type Props = {
  token: string
  usuarioId: string
  ctx: ContextoVenta
  cola: ColaVentas
  onCatalogo: (cambio: (c: ItemVenta[]) => ItemVenta[]) => void
  /** Vuelve a pedir el contexto al servidor; si falla, se queda el que hay */
  recargar: () => Promise<void>
}

// Venta con turno, como la pantalla Vender de la web: abrir turno, elegir productos, cobrar, ver mis ventas y cerrar
// con cuadre. Quién puede vender, los precios y las promociones los decide el servidor.
export default function VenderScreen({ token, usuarioId, ctx, cola, onCatalogo, recargar }: Props) {
  const [pestana, setPestana] = useState<Pestana>('vender')
  const [paso, setPaso] = useState<Paso>('productos')
  const [carrito, setCarrito] = useState<Map<string, number>>(new Map())
  const [enviando, setEnviando] = useState(false)
  const [subiendoFoto, setSubiendoFoto] = useState(false)
  const [error, setError] = useState('')
  const [guardada, setGuardada] = useState('')
  const [resultado, setResultado] = useState<{ uuid: string; numero: string; total: number; gratis: LineaGratis[] } | null>(null)
  const [comprobante, setComprobante] = useState<string | null>(null)
  const [avisoFav, setAvisoFav] = useState('')
  const [ocupadoFav, setOcupadoFav] = useState<string | null>(null)
  // Ventas rechazadas desde ESTE carrito: si la cajera corrige y la nueva se acepta, dejan de ser un problema
  const rechazadas = useRef<string[]>([])
  const enCurso = useRef(false)
  // Los pagos viven aquí y no en Cobro: una foto ya subida debe seguir atada a esta venta aunque vuelva a los productos
  const [filas, setFilas] = useState<Fila[]>([])
  // Quedaron pagos con foto enviada de un carrito que se vació: antes de usarlos se pregunta si es la misma venta
  const deOtroCarrito = useRef(false)
  useEffect(() => {
    if (carrito.size > 0) return
    // Con el carrito en cero la siguiente venta es otra: la rechazada sigue como problema hasta que la cajera la reporte
    rechazadas.current = []
    deOtroCarrito.current = true
    setFilas(fs => fs.filter(f => f.foto.subida || f.foto.intentada))
  }, [carrito])

  const sinDinero = ctx.turno?.recibe_dinero === false
  const items = useMemo(() => new Map(ctx.catalogo.map(i => [claveCarrito(i), i])), [ctx.catalogo])
  const elegidas: { item: ItemVenta; cantidad: number }[] = []
  carrito.forEach((cantidad, k) => {
    const item = items.get(k)
    if (item?.vendible && cantidad > 0) elegidas.push({ item, cantidad })
  })

  const promociones = ctx.promociones ?? []
  const obsequiosDe = (instante: string) => calcularObsequios(elegidas.map(l => ({ f120_id: l.item.f120_id, unidad: l.item.unidad, cantidad: l.cantidad })), promociones, instante)
  const obsequios = obsequiosDe(new Date().toISOString())
  const fijoDe = (promocionId: number) => promociones.find(p => p.id === promocionId)?.regalo ?? null
  const regalos: LineaGratis[] = obsequios.flatMap(o => {
    const r = fijoDe(o.promocion_id)
    return r ? [{ descripcion: r.descripcion, cantidad: 0, gratis: o.cantidad }] : []
  })
  const lineas: LineaCarrito[] = elegidas.map(l => ({ ...l, gratis: obsequios.find(o => !fijoDe(o.promocion_id) && claveItemPromo(o) === claveItemPromo(l.item))?.cantidad ?? 0 }))
  const paraEntregar: LineaGratis[] = lineas.filter(l => l.gratis > 0).map(l => ({ descripcion: l.item.descripcion, cantidad: l.cantidad, gratis: l.gratis })).concat(regalos)
  const total = lineas.reduce((a, l) => a + l.item.precio * l.cantidad, 0)
  const unidades = lineas.reduce((a, l) => a + l.cantidad, 0)

  // Al volver a la app se refrescan precios y turno, pero nunca a mitad de un cobro ni del cierre (la cámara también
  // manda la app al fondo y la trae de vuelta)
  const puedeRefrescar = ctx.puede ? pestana === 'vender' && paso === 'productos' : ctx.codigo === 'sin_turno'
  useEffect(() => {
    if (!puedeRefrescar) return
    const sub = AppState.addEventListener('change', e => { if (e === 'active') recargar() })
    return () => sub.remove()
  }, [puedeRefrescar, recargar])

  // Botón "atrás" de Android: vuelve un paso en vez de salir de la app
  const ocupado = enviando || subiendoFoto
  useEffect(() => {
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      if (ocupado) return true
      if (pestana !== 'vender') { setPestana('vender'); return true }
      if (ctx.puede && paso !== 'productos') { setPaso('productos'); setError(''); return true }
      return false
    })
    return () => sub.remove()
  }, [ocupado, pestana, paso, ctx.puede])

  useEffect(() => {
    if (!avisoFav) return
    const t = setTimeout(() => setAvisoFav(''), 6000)
    return () => clearTimeout(t)
  }, [avisoFav])

  function cambiar(item: ItemVenta, delta: number) {
    setGuardada('')
    setCarrito(prev => {
      const k = claveCarrito(item)
      const m = new Map(prev)
      const n = Math.max(0, Math.min(999, (m.get(k) ?? 0) + delta))
      if (n === 0) m.delete(k); else m.set(k, n)
      return m
    })
  }

  function cobrar() {
    if (lineas.length > MAX_LINEAS) { setGuardada(`Una venta puede tener hasta ${MAX_LINEAS} productos distintos. Regístrala en dos ventas.`); return }
    const seguir = () => { deOtroCarrito.current = false; setError(''); setGuardada(''); setPaso('cobro') }
    if (!deOtroCarrito.current || filas.length === 0) { seguir(); return }
    Alert.alert('¿Es la misma venta?', `Ya se envió la foto de una transferencia de ${filas.map(f => pesos(Number(f.valor))).join(' y ')} y esa venta no se registró.`, [
      { text: 'No, es otro cliente', onPress: () => { setFilas([]); seguir() } },
      { text: 'Sí, usar esa foto', onPress: seguir },
    ])
  }

  async function confirmar(pagos: PagoEnvio[]) {
    if (enCurso.current || !ctx.turno || !ctx.version_precios || !lineas.length) return
    enCurso.current = true
    setEnviando(true); setError('')
    try { await registrar(ctx.turno.id, ctx.version_precios, pagos) }
    finally { enCurso.current = false; setEnviando(false) }
  }

  async function registrar(turnoId: number, version: number, pagos: PagoEnvio[]) {
    const creada = new Date().toISOString()
    const regalo = obsequiosDe(creada)
    let venta: VentaEnvio
    try {
      venta = {
        uuid: uuid.v4(), turno_id: turnoId, creada_en_dispositivo: creada, version_precios: version,
        consecutivo_turno: await siguienteConsecutivo(usuarioId, turnoId),
        // Si el aliado cobra, el precio va en 0 y sin pagos: el servidor pone el de la lista
        lineas: lineas.map(l => ({ f120_id: l.item.f120_id, unidad: l.item.unidad, cantidad: l.cantidad, precio_unitario: sinDinero ? 0 : l.item.precio })),
        pagos: sinDinero ? [] : pagos,
        ...(regalo.length ? { obsequios: regalo } : {}),
      }
      // Primero queda guardada en el celular con su uuid y después se envía: un corte no la pierde ni la duplica
      await encolarVenta(usuarioId, { venta, resumen: lineas.map(l => `${l.cantidad} ${l.item.descripcion}`).join(', '), total: sinDinero ? 0 : total })
    } catch {
      setError('No se pudo guardar la venta en este celular, así que NO se registró. Intenta de nuevo.')
      return
    }

    const envio = await cola.sincronizar()
    const r = tomarResultado(venta.uuid)

    if (r?.resultado === 'rechazada') {
      rechazadas.current.push(venta.uuid)
      await liberarConsecutivo(usuarioId, turnoId, venta.consecutivo_turno).catch(() => undefined)
      setError(`La venta no se registró: ${r.motivo}`)
      // El rechazo puede venir de una lista de precios nueva o de un turno que ya cambió: se traen los datos al día
      await recargar()
      return
    }

    // Aceptada o guardada: el carrito se vacía, para que otro toque en "Confirmar" no cree una segunda venta
    const corregidas = rechazadas.current
    rechazadas.current = []
    setCarrito(new Map())
    setFilas([])
    if (!r) {
      const gratis = textoGratis(paraEntregar)
      setGuardada(`Venta${sinDinero ? '' : ` de ${pesos(total)}`} guardada en este celular; se envía sola ${envio?.estado === 'error' ? 'cuando el servidor responda' : 'cuando haya señal'}. No la registres otra vez.${gratis ? ` Entrega también GRATIS: ${gratis}.` : ''}`)
      setPaso('productos')
      return
    }
    setResultado({ uuid: venta.uuid, numero: r.numero, total: r.total, gratis: paraEntregar })
    setPaso('listo')
    for (const u of corregidas) await cola.quitar(u).catch(() => undefined)
  }

  async function favorito(item: ItemVenta, marcar: boolean) {
    if (!ctx.punto || ocupadoFav) return
    setAvisoFav(''); setOcupadoFav(claveCarrito(item))
    try {
      await cambiarFavorito(token, ctx.punto.id, item, marcar)
      onCatalogo(c => aplicarCambioFavorito(c, item, marcar))
    } catch (e) {
      setAvisoFav(e instanceof ApiError ? e.message : 'Necesitas conexión para cambiar los favoritos')
    }
    setOcupadoFav(null)
  }

  const terminarCierre = () => { setPestana('vender'); setPaso('productos'); setCarrito(new Map()); setFilas([]); recargar() }
  const cierre = <CerrarTurno token={token} cola={cola} onContado={recargar} onListo={terminarCierre} />

  function contenido() {
    if (!ctx.puede) {
      // Cuadre empezado o turno pendiente de otro día: lo único que sigue es cerrar
      if (ctx.codigo === 'en_cuadre' || ctx.codigo === 'turno_pendiente') {
        return <><View style={s.margen}><Aviso tono="aviso">{ctx.codigo === 'en_cuadre' ? 'Estás cerrando el turno: ya no se puede vender. Termina el cierre aquí abajo.' : ctx.motivo}</Aviso></View>{cierre}</>
      }
      if (ctx.codigo === 'sin_turno') return <AbrirTurno token={token} ctx={ctx} recargar={recargar} />
      if (pestana === 'cerrar') return cierre
      return (
        <Desplazable>
          <Tarjeta>
            <Text style={[s.titulo, { color: AMBAR }]}>No se puede vender ahora</Text>
            <Text style={s.texto}>{ctx.motivo}</Text>
          </Tarjeta>
          {error ? <Aviso tono="error">{error}</Aviso> : null}
          <Boton texto="Revisar de nuevo" onPress={recargar} secundario />
          {ctx.turno && <Boton texto="Cerrar mi turno" onPress={() => setPestana('cerrar')} secundario />}
        </Desplazable>
      )
    }

    return (
      <>
        <View style={s.pestanas} accessibilityRole="tablist">
          {(['vender', 'mis', 'cerrar'] as const).map(p => (
            <TouchableOpacity key={p} onPress={() => { if (pestana === 'cerrar' && p !== 'cerrar') recargar(); setPestana(p) }} disabled={ocupado} accessibilityRole="tab" accessibilityState={{ selected: pestana === p }} style={[s.pestana, pestana === p && s.pestanaActiva]}>
              <Text style={[s.pestanaTexto, pestana === p && { color: AZUL }]} numberOfLines={1} adjustsFontSizeToFit>{p === 'vender' ? 'Vender' : p === 'mis' ? 'Mis ventas' : 'Cerrar turno'}</Text>
            </TouchableOpacity>
          ))}
        </View>
        {pestana === 'mis' && <MisVentas token={token} turnoId={ctx.turno?.id ?? null} pendientes={cola.pendientes} version={cola.version} sinDinero={sinDinero} onComprobante={setComprobante} />}
        {pestana === 'cerrar' && cierre}
        {/* Se oculta en vez de desmontarse: mirar "Mis ventas" a mitad de un cobro no borra los pagos ni la foto */}
        <View style={{ flex: 1, display: pestana === 'vender' ? 'flex' : 'none' }}>
          <View style={s.margen}>
            <Pasos pasos={sinDinero ? ['Elige', 'Revisa', 'Listo'] : ['Elige', 'Cobra', 'Listo']} actual={paso === 'productos' ? 0 : paso === 'cobro' ? 1 : 2} />
            {guardada ? <Aviso tono="aviso">{guardada}</Aviso> : null}
          </View>
          {paso === 'productos' && (
            <>
              <Catalogo catalogo={ctx.catalogo} carrito={carrito} onCambiar={cambiar} onFavorito={favorito} ocupadoFav={ocupadoFav} avisoFavorito={avisoFav} sinPrecios={sinDinero} />
              <Tirilla lineas={lineas} regalos={regalos} total={total} unidades={unidades} sinPrecios={sinDinero} onCambiar={cambiar} onCobrar={cobrar}
                onVaciar={() => confirmarFotoSubida(filas, () => { setCarrito(new Map()); setFilas([]) })} />
            </>
          )}
          {paso === 'cobro' && (sinDinero
            ? <ConfirmarSinDinero lineas={lineas} regalos={regalos} unidades={unidades} enviando={enviando} error={error} onConfirmar={() => confirmar([])} onVolver={() => { setPaso('productos'); setError('') }} />
            : ctx.turno && <Cobro token={token} filas={filas} setFilas={setFilas} turnoId={ctx.turno.id} total={total} gratis={paraEntregar} medios={ctx.medios} enviando={enviando} error={error} onConfirmar={confirmar} onOcupado={setSubiendoFoto} onVolver={() => { setPaso('productos'); setError('') }} />)}
          {paso === 'listo' && resultado && (
            <Desplazable>
              <View>
                <View style={s.recibo}>
                  <Text accessibilityLiveRegion="polite" style={[s.titulo, { color: VERDE }]}>✓ Venta registrada</Text>
                  {!sinDinero && <Text style={s.totalListo} numberOfLines={1} adjustsFontSizeToFit>{pesos(resultado.total)}</Text>}
                  <Text style={s.nota}>Número {resultado.numero}</Text>
                  <EntregaGratis lineas={resultado.gratis} />
                </View>
                <BordeDentado abajo />
              </View>
              <Boton texto="Nueva venta" onPress={() => { setResultado(null); setPaso('productos') }} estilo={{ minHeight: 64 }} />
              <Boton texto="Ver comprobante" onPress={() => setComprobante(resultado.uuid)} secundario />
              <BotonesPdf token={token} ruta={rutaPdfVenta(resultado.uuid)} nombre={`comprobante-${resultado.numero}`} />
            </Desplazable>
          )}
        </View>
      </>
    )
  }

  return (
    <View style={{ flex: 1 }}>
      {ctx.punto && (
        <View style={s.punto}>
          <Text style={s.puntoNombre} numberOfLines={2}>{ctx.punto.nombre}</Text>
          {ctx.turno && <Text style={s.base}>{sinDinero ? 'El aliado cobra' : `Base ${pesos(ctx.turno.base_efectivo)}`}</Text>}
        </View>
      )}
      <EstadoCola cola={cola} />
      {contenido()}
      {comprobante && <Comprobante token={token} uuid={comprobante} onCerrar={() => setComprobante(null)} />}
    </View>
  )
}

function AbrirTurno({ token, ctx, recargar }: { token: string; ctx: ContextoVenta; recargar: () => Promise<void> }) {
  const [abriendo, setAbriendo] = useState(false)
  const [error, setError] = useState('')
  const p = ctx.programacion_hoy

  async function abrir() {
    setAbriendo(true); setError('')
    try { await postAbrirTurnoVentas(token) } catch (e) { setError(mensajeError(e, 'No se pudo abrir el turno')) }
    // También tras un error: si la respuesta se perdió pero el turno sí abrió, aquí aparece ya abierto
    await recargar()
    setAbriendo(false)
  }

  if (!p) {
    return (
      <Desplazable>
        <Tarjeta>
          <Text style={s.titulo}>No tienes turno programado hoy</Text>
          <Text style={s.texto}>Pídele a tu líder que te programe el turno. Cuando lo haga, toca «Revisar de nuevo».</Text>
          <Boton texto="Revisar de nuevo" onPress={recargar} secundario />
        </Tarjeta>
      </Desplazable>
    )
  }
  return (
    <Desplazable>
      <Tarjeta>
        <Text style={s.nota}>Tu turno de hoy</Text>
        <Text style={[s.titulo, { fontSize: 26, color: AZUL_PROFUNDO }]}>{p.punto}</Text>
        <Text style={s.texto}>{p.libre ? 'Turno libre: abre y cierra a cualquier hora de hoy' : `De ${p.hora_inicio} a ${p.hora_fin}`}</Text>
        {p.recibe_dinero === false
          ? <Aviso tono="info">El dinero lo cobra el aliado. Solo registras productos y cantidades: sin base, precios ni conteo de caja.</Aviso>
          : (
            <>
              <Renglon etiqueta="Recibes de base" valor={pesos(p.base_efectivo)} grande color={VERDE} />
              <Text style={s.nota}>Cuenta la base antes de abrir. Se queda en el punto y al cerrar la cuentas junto con lo vendido.</Text>
            </>
          )}
        {ctx.apertura_hoy ? <Aviso tono="info">{ctx.apertura_hoy.aviso}</Aviso> : null}
        {error ? <Aviso tono="error">{error}</Aviso> : null}
        <Boton texto={abriendo ? 'Abriendo…' : 'Abrir turno'} onPress={abrir} ocupado={abriendo} estilo={{ minHeight: 64 }} />
      </Tarjeta>
    </Desplazable>
  )
}

const s = StyleSheet.create({
  punto: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12, paddingHorizontal: 16, paddingBottom: 10 },
  puntoNombre: { flex: 1, fontSize: 20, fontWeight: '800', color: AZUL_PROFUNDO },
  base: { fontSize: 15, fontWeight: '800', color: VERDE, fontVariant: ['tabular-nums'] },
  pestanas: { flexDirection: 'row', gap: 4, backgroundColor: '#d5e2f3', padding: 4, borderRadius: 14, marginHorizontal: 16, marginBottom: 12 },
  pestana: { flex: 1, minHeight: 48, borderRadius: 11, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 4 },
  pestanaActiva: { backgroundColor: '#fff' },
  pestanaTexto: { fontSize: 16, fontWeight: '800', color: '#475569' },
  margen: { paddingHorizontal: 16, paddingBottom: 10, gap: 10 },
  titulo: { fontSize: 22, fontWeight: '800', color: TEXTO },
  texto: { fontSize: 17, color: TEXTO, lineHeight: 23 },
  nota: { fontSize: 15, color: SUAVE, lineHeight: 20 },
  recibo: { backgroundColor: '#fff', borderTopLeftRadius: 14, borderTopRightRadius: 14, borderTopWidth: 6, borderTopColor: VERDE, padding: 20, gap: 6, alignItems: 'center' },
  totalListo: { fontSize: 40, fontWeight: '800', color: AZUL_PROFUNDO, fontVariant: ['tabular-nums'] },
})
