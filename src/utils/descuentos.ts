import type { StoredUser } from '../storage/secureStore'
import type { Descuento } from '../types/descuentos'

/** Colores de estado. Nunca se usa el color como único indicador: cada estado lleva su texto. */
export const COLOR_ESTADO: Record<string, string> = {
  regular: '#065f46',
  oferta: '#b45309',
  sin_confirmar: '#92400e',
}

/** Clave de una fila (línea o descuento): se reusa para el FlatList, los envíos y los avisos. */
export function claveDe(d: Descuento): string {
  return d.linea ? `L${d.linea.id}` : `D${d.id_siesa}`
}

/** Normaliza para buscar: minúsculas, sin tildes ni otros diacríticos. */
export function normalizarTexto(t: string): string {
  return t.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '')
}

/**
 * Quién puede ver la pantalla de descuentos comerciales.
 * Las cajeras (pvn, pvv) nunca, aunque traigan el módulo de una sesión vieja.
 */
export function puedeVerDescuentos(user: StoredUser): boolean {
  if (user.rol === 'pvn' || user.rol === 'pvv') return false
  const modulos = user.modulos ?? []
  return user.rol === 'admin' || modulos.includes('comercial_descuentos') || modulos.includes('comercial_descuentos_admin')
}
