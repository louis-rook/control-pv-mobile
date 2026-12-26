import React, { useEffect, useState, useCallback } from 'react'
import { View, ActivityIndicator, Alert } from 'react-native'
import { useAuth } from '../context/AuthContext'
import { getTurno, postAbrirTurno, postCerrarTurno, type Turno } from '../api/turno'
import { getPuntosVenta, type PuntoVenta } from '../api/pvn'
import { ApiError, mensajeError } from '../api/client'
import AbrirTurnoAviso from '../components/AbrirTurnoAviso'
import TurnoPendienteAviso from '../components/TurnoPendienteAviso'
import CierreDatafonoModal from '../components/CierreDatafonoModal'
import CantidadQRModal from '../components/CantidadQRModal'
import CargarQRPendienteForm from '../components/CargarQRPendienteForm'
import PagoQRForm from './PagoQRForm'

function fmtFecha(s: string) {
  return new Date(s + 'T12:00:00').toLocaleDateString('es-CO', { weekday: 'long', day: 'numeric', month: 'long' })
}

/** `onTurnoDeVentas`: al abrir, el servidor dijo que hoy le toca un turno de ventas (se programó con la app abierta). */
export default function TurnoQRTab({ onTurnoDeVentas }: { onTurnoDeVentas?: () => void }) {
  const { user, token } = useAuth()
  const pvFijo = user?.punto_venta_id ?? null
  const esRotatoria = user?.rol === 'pvv' && !pvFijo

  const [turnoHoy, setTurnoHoy]           = useState<Turno | null | undefined>(undefined)
  const [turnoPendiente, setTurnoPendiente] = useState<Turno | null>(null)
  const [puntos, setPuntos]               = useState<PuntoVenta[]>([])
  const [puntoSel, setPuntoSel]           = useState<number | null>(null)
  const [abriendo, setAbriendo]           = useState(false)
  const [cerrandoPendiente, setCerrandoPendiente] = useState(false)
  const [error, setError]                 = useState('')
  const [mostrarDatafonoPendiente, setMostrarDatafonoPendiente] = useState(false)
  const [errorDatafonoPendiente, setErrorDatafonoPendiente]     = useState('')

  // Carga tardía de QR del turno pendiente: primero se pregunta la cantidad,
  // luego se exige registrar exactamente esa cantidad (ni más, para no dejar
  // colar ventas del turno nuevo) antes de poder continuar con el cierre.
  const [mostrarCantidadQR, setMostrarCantidadQR] = useState(false)
  const [cantidadQRPendientes, setCantidadQRPendientes] = useState<number | null>(null)
  const [qrPendientesCargados, setQrPendientesCargados] = useState(0)

  const cargarTurno = useCallback(() => {
    if (!token) return
    getTurno(token)
      .then(d => { setTurnoHoy(d.turnoHoy); setTurnoPendiente(d.turnoPendiente) })
      .catch(() => { setTurnoHoy(null); setTurnoPendiente(null) })
  }, [token])

  useEffect(() => { cargarTurno() }, [cargarTurno])

  useEffect(() => {
    if (!token || !esRotatoria) return
    getPuntosVenta(token, 'principal').then(data => setPuntos(data.filter(p => p.activo))).catch(() => {})
  }, [token, esRotatoria])

  async function abrir(puntoId?: number) {
    if (!token) return
    setError('')
    if (esRotatoria && !puntoId) { setError('Selecciona el punto de venta'); return }
    setAbriendo(true)
    try {
      const t = await postAbrirTurno(token, puntoId)
      setTurnoHoy(t)
    } catch (e) {
      if (onTurnoDeVentas && e instanceof ApiError && e.datos?.codigo === 'turno_de_ventas_en_web') { onTurnoDeVentas(); return }
      setError(e instanceof ApiError ? e.message : 'Error al abrir turno')
    } finally {
      setAbriendo(false)
    }
  }

  // PVV (fijo o rotativo) debe adjuntar la foto de cierre del datafono + el
  // número de recogida del cuadre de caja antes de poder cerrar; PVN cierra
  // directo sin ese paso.
  function cerrarPendiente(turnoId: number) {
    if (user?.rol === 'pvv') {
      setErrorDatafonoPendiente('')
      setMostrarDatafonoPendiente(true)
      return
    }
    cerrarPendienteSimple(turnoId)
  }

  function avisarCierreFueraDeFecha(turno: Turno) {
    Alert.alert(
      'Turno cerrado',
      `El turno del ${fmtFecha(turno.fecha)} quedó cerrado con fecha de hoy. El turno sigue registrado en su día original.`,
    )
  }

  async function cerrarPendienteSimple(turnoId: number) {
    if (!token) return
    setCerrandoPendiente(true)
    setErrorDatafonoPendiente('')
    try {
      await postCerrarTurno(token, turnoId)
      if (turnoPendiente) avisarCierreFueraDeFecha(turnoPendiente)
      setTurnoPendiente(null)
      setCantidadQRPendientes(null); setQrPendientesCargados(0)
    } catch (e) {
      setErrorDatafonoPendiente(mensajeError(e, 'Error al cerrar turno'))
    } finally {
      setCerrandoPendiente(false)
    }
  }

  async function cerrarPendienteConDatafono(fotoUri: string, numeroRecogida: string) {
    if (!token || !turnoPendiente) return
    setCerrandoPendiente(true)
    setErrorDatafonoPendiente('')
    try {
      await postCerrarTurno(token, turnoPendiente.id, { fotoUri, numeroRecogida })
      avisarCierreFueraDeFecha(turnoPendiente)
      setTurnoPendiente(null)
      setMostrarDatafonoPendiente(false)
      setCantidadQRPendientes(null); setQrPendientesCargados(0)
    } catch (e) {
      setErrorDatafonoPendiente(mensajeError(e, 'Error al cerrar turno'))
    } finally {
      setCerrandoPendiente(false)
    }
  }

  if (turnoHoy === undefined) {
    return <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}><ActivityIndicator color="#0047BA" /></View>
  }

  if (turnoPendiente && !turnoHoy) {
    // Fase 2: ya dijo cuántos QR pendientes tiene y todavía le faltan por
    // subir — solo puede registrar esa cantidad exacta, del turno anterior.
    if (cantidadQRPendientes !== null && qrPendientesCargados < cantidadQRPendientes) {
      return (
        <CargarQRPendienteForm
          turno={turnoPendiente}
          numero={qrPendientesCargados + 1}
          total={cantidadQRPendientes}
          onRegistrado={() => setQrPendientesCargados(n => n + 1)}
          onCancelarTanda={() => { setCantidadQRPendientes(null); setQrPendientesCargados(0) }}
        />
      )
    }

    // Fase 1 (o Fase 3, ya con los pendientes al día): aviso normal de turno
    // pendiente, con la opción de declarar QR pendientes antes de cerrar.
    return (
      <View style={{ flex: 1 }}>
        <TurnoPendienteAviso
          turno={turnoPendiente}
          onCerrar={() => cerrarPendiente(turnoPendiente.id)}
          cerrando={cerrandoPendiente}
          error={mostrarDatafonoPendiente ? undefined : errorDatafonoPendiente}
          onPreguntarQR={() => {
            Alert.alert(
              'Ventas QR pendientes',
              '¿Tienes pagos QR de ese turno que no alcanzaste a subir?',
              [
                { text: 'No tengo pendientes', style: 'cancel' },
                { text: 'Sí, tengo pendientes', onPress: () => setMostrarCantidadQR(true) },
              ],
            )
          }}
        />
        <CantidadQRModal
          visible={mostrarCantidadQR}
          onCancelar={() => setMostrarCantidadQR(false)}
          onConfirmar={(n) => {
            setCantidadQRPendientes(n)
            setQrPendientesCargados(0)
            setMostrarCantidadQR(false)
          }}
        />
        <CierreDatafonoModal
          visible={mostrarDatafonoPendiente}
          cerrando={cerrandoPendiente}
          error={errorDatafonoPendiente}
          onCancelar={() => setMostrarDatafonoPendiente(false)}
          onConfirmar={cerrarPendienteConDatafono}
        />
      </View>
    )
  }

  if (!turnoHoy) {
    return (
      <AbrirTurnoAviso
        esRotatoria={esRotatoria}
        puntos={puntos}
        puntoSel={puntoSel}
        onSeleccionar={setPuntoSel}
        onIniciar={() => abrir(puntoSel ?? undefined)}
        abriendo={abriendo}
        error={error}
      />
    )
  }

  return (
    <PagoQRForm
      puntoVentaId={turnoHoy.punto_venta_id}
      puntoNombre={turnoHoy.punto_venta_nombre}
      onTurnoCerrado={() => { setTurnoHoy(null); setPuntoSel(null) }}
    />
  )
}
