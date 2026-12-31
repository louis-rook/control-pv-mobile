// Tipos de la API de descuentos comerciales. El servidor es la fuente de verdad.
export type Orden = 'regular' | 'oferta'

export type LineaDescuento = {
  id: number
  nro: number
  consumidor: boolean
}

export type Descuento = {
  id_siesa: number
  descripcion: string
  estado: Orden | 'sin_confirmar'
  enviado_at: string | null
  enviado_por: string | null
  bloqueado: boolean
  en_comercial?: boolean
  motivo_bloqueo?: string | null
  linea?: LineaDescuento
}

export type DescuentosApi = {
  disponible: boolean
  admin: boolean
  ambiente: 'qa' | 'produccion'
  descuentos: Descuento[]
  lineas: Descuento[]
}
