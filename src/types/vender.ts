// Formatos de la API de ventas. Copia de types/pvn-vender.ts del backend (inventory-app): si allá cambia
// un campo que la app usa, hay que cambiarlo aquí también. El servidor es la fuente de verdad.
import type { Obsequio, PromocionVenta } from '../utils/promociones'

export type OrigenFoto = 'camara' | 'galeria'

export type ItemVenta = {
  f120_id: number
  unidad: string
  descripcion: string
  precio: number
  tipo_item: number | null
  vendible: boolean
  motivo: string | null
  /** Posición (1, 2, 3…) del favorito del punto, o null */
  favorito?: number | null
}

export type MedioVenta = { id: number; codigo: string; nombre: string; requiere_foto: boolean }

export type ContextoVenta = {
  puede: boolean
  codigo: string | null
  motivo: string | null
  cajera: string
  /** 'solo_qr' = Pago QR como siempre; 'ventas' = vende con turno y cierra con cuadre */
  modo: 'solo_qr' | 'ventas'
  programacion_hoy: { punto: string; hora_inicio: string; hora_fin: string; base_efectivo: number; recibe_dinero?: boolean; libre?: boolean } | null
  apertura_hoy?: { modo: 'ventas' | 'solo_qr'; punto: string | null; aviso: string } | null
  /** `recibe_dinero` false = el aliado cobra: sin precios, medios de pago, base ni conteo */
  turno: { id: number; fecha: string; abierto_at: string; base_efectivo: number; en_cuadre: boolean; recibe_dinero?: boolean } | null
  punto: { id: number; nombre: string; tipo: string } | null
  version_precios: number | null
  catalogo: ItemVenta[]
  medios: MedioVenta[]
  promociones?: PromocionVenta[]
}

export type PagoEnvio = { uuid: string; medio_pago_id: number; valor: number; foto_uuid?: string; referencia?: string }

/** El servidor rechaza cualquier campo que no esté en esta lista. */
export type VentaEnvio = {
  uuid: string
  turno_id: number
  creada_en_dispositivo: string
  version_precios: number
  consecutivo_turno: number | null
  lineas: { f120_id: number; unidad: string; cantidad: number; precio_unitario: number }[]
  pagos: PagoEnvio[]
  obsequios?: Obsequio[]
}

export type ResultadoSync =
  | { uuid: string; resultado: 'nueva' | 'ya_recibida'; numero: string; total: number }
  | { uuid: string | null; resultado: 'rechazada'; codigo: string; motivo: string }

export type ConceptoCuadre = { esperado: number; registrado: number; diferencia: number; estado: 'cuadra' | 'sobrante' | 'faltante' }

export type EstadoCuadre = {
  turno: { id: number; fecha: string; punto: string; base_efectivo: number; pendiente: boolean }
  paso: 'contar' | 'recontar_o_cerrar' | 'cerrar' | 'cerrado' | 'confirmar_cierre'
  sin_dinero?: boolean
  resumen?: { ventas: number; unidades: number; productos: { descripcion: string; cantidad: number }[] }
  pide_foto_datafono: boolean
  /** null antes del primer conteo: la cajera cuenta sin ver lo esperado */
  resultado: {
    efectivo: ConceptoCuadre
    datafono: ConceptoCuadre
    transferencia: ConceptoCuadre & { fotos_sin_venta: number }
    cuadra: boolean
    recontado: boolean
  } | null
  esperados_cambiaron?: boolean
}

export type VentaTurno = {
  uuid: string
  numero: string
  total: number | null
  estado: 'activa' | 'anulada'
  estado_siesa: string
  creada_en_dispositivo: string
  unidades: number
  productos?: { descripcion: string; cantidad: number }[]
  obsequios?: { descripcion: string; cantidad: number }[]
  motivo_anulacion: string | null
  correcciones?: string[]
}

export type MisVentasApi = {
  turno: { id: number; fecha: string; abierto: boolean } | null
  ventas: VentaTurno[]
  cantidad: number
  total: number | null
  sin_dinero?: boolean
}

export type DetalleVenta = {
  uuid: string
  numero: string
  punto: string
  cajera: string
  creada_en_dispositivo: string
  total: number | null
  estado: 'activa' | 'anulada'
  motivo_anulacion: string | null
  sin_dinero?: boolean
  lineas: { nro: number; descripcion: string; cantidad: number; precio_unitario: number | null; subtotal: number | null; correccion?: string | null; gratis?: number }[]
  regalos?: { descripcion: string; cantidad: number }[]
  pagos: { medio: string; valor: number; referencia: string | null }[]
  leyenda: string
}

/** Producto elegido: `cantidad` = lo que se paga; `gratis` = lo que suma la promoción */
export type LineaCarrito = { item: ItemVenta; cantidad: number; gratis: number }
/** `cantidad` 0 = producto fijo que regala la promoción (p. ej. un cono), aparte de lo comprado */
export type LineaGratis = { descripcion: string; cantidad: number; gratis: number }
