// Reglas puras de la venta (sin React ni módulos nativos). Equivalen a las de la web: lib/pvn/ventas.ts,
// lib/pvn/favoritos.ts, lib/pvn/medios.ts y lib/pvn-offline/reglas.ts.
import type { ItemVenta } from '../types/vender'

export const MAX_LINEAS = 50
export const MAX_PAGOS = 5
export const VENTAS_POR_LOTE = 20
export const MOTIVO_ANULACION_MIN = 10
export const MOTIVO_ANULACION_MAX = 200
export const OBSERVACION_MIN = 10
export const OBSERVACION_MAX = 300

export const claveCarrito = (i: Pick<ItemVenta, 'f120_id' | 'unidad'>): string => `${i.f120_id}|${i.unidad}`

/** Lo que escribe la cajera en un campo de dinero: solo dígitos ("25.000" queda 25000), sin centavos. */
export const soloDigitos = (s: string): string => s.replace(/\D/g, '').slice(0, 9)
export const enteroDe = (s: string): number | null => (s === '' ? null : Number(s))

export function categoria(nombre: string): string {
  const n = nombre.toUpperCase()
  if (n.startsWith('HELADO')) return 'Helados'
  if (n.startsWith('GRANIZADO')) return 'Granizados'
  if (n.includes('SUNDAE')) return 'Sundaes'
  return 'Otros'
}

/** El medio "Tarjeta (datáfono)" se muestra como "Datáfono"; el código y lo que se envía no cambian. */
export function etiquetaMedio(nombre: string, codigo?: string): string {
  const base = nombre.trim().toLowerCase()
  return codigo === 'tarjeta' || base === 'tarjeta' || base.startsWith('tarjeta (') ? 'Datáfono' : nombre
}

/** Refleja en pantalla un favorito que el servidor ya aceptó: el nuevo va al final; al quitar uno se cierra el hueco. */
export function aplicarCambioFavorito(catalogo: ItemVenta[], item: ItemVenta, marcar: boolean): ItemVenta[] {
  const k = claveCarrito(item)
  const actuales = catalogo
    .filter(i => typeof i.favorito === 'number')
    .sort((a, b) => (a.favorito as number) - (b.favorito as number))
    .map(claveCarrito)
  if (marcar === actuales.includes(k)) return catalogo
  const siguientes = marcar ? [...actuales, k] : actuales.filter(x => x !== k)
  return catalogo.map(i => {
    const p = siguientes.indexOf(claveCarrito(i))
    return { ...i, favorito: p >= 0 ? p + 1 : null }
  })
}

const plural = (n: number, uno: string, varios: string) => `${n} ${n === 1 ? uno : varios}`
export const textoVentas = (n: number): string => plural(n, 'venta', 'ventas')
export const textoProductos = (n: number): string => plural(n, 'producto', 'productos')

export function horaBogota(iso: string): string {
  return new Date(iso).toLocaleTimeString('es-CO', { hour: '2-digit', minute: '2-digit', timeZone: 'America/Bogota' })
}
/** "2026-11-23" → "lunes, 23 de noviembre" (mediodía UTC: el día no se corre con la zona) */
export function fechaLarga(f: string): string {
  return new Date(`${f}T12:00:00Z`).toLocaleDateString('es-CO', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'America/Bogota' })
}
