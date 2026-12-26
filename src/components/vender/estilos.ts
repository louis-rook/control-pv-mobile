// Colores de la caja: los mismos de la web (components/pvn-vender/estilos.ts). Cada medio de pago tiene SU color y
// se repite en todo el flujo, para que la cajera lo reconozca sin leer.
export const AZUL = '#0047BA'
export const AZUL_PROFUNDO = '#0A2E6E'
export const TEXTO = '#0f172a'
export const SUAVE = '#526077' // más oscuro que en la web (#64748b): se lee mejor con luz de día sobre el fondo celeste
export const VERDE = '#0B7A53'
export const AMBAR = '#b45309'
export const ROJO = '#b91c1c'
export const LINEA = '#cbd5e1'

const COLOR_MEDIO: Record<string, string> = { efectivo: VERDE, tarjeta: AZUL, transferencia: '#6D3FD1' }
export const colorMedio = (codigo: string): string => COLOR_MEDIO[codigo] ?? '#475569'
export const ICONO_MEDIO: Record<string, string> = { efectivo: '💵', tarjeta: '💳', transferencia: '📲' }

/** Color de la familia del producto; estable para cada nombre. */
const FAMILIAS = ['#D6336C', '#0891B2', '#7C3AED', '#C2410C', '#0E8A5F', '#B45309', '#2563EB', '#9333EA']
export function colorFamilia(nombre: string): string {
  let h = 0
  for (const c of nombre) h = (h * 31 + c.charCodeAt(0)) >>> 0
  return FAMILIAS[h % FAMILIAS.length]
}

export function pesos(v: number): string {
  const n = Math.round(Number(v))
  return `${n < 0 ? '-' : ''}$ ${Math.abs(n).toLocaleString('es-CO')}`
}
