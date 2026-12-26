// Promociones "compra N, lleva M gratis". Copia de las reglas de lib/pvn/promociones.ts del backend: deben dar
// lo mismo, porque el servidor recalcula el obsequio y, si no cuadra, lo guarda sin obsequio y con novedad.
// La cajera registra SOLO lo que se paga; la app suma lo gratis. No cambia el total ni los pagos.

export type ItemPromo = { f120_id: number; unidad: string }
export type ReglaPromo = { compra: number; gratis: number }
export type Regalo = ItemPromo & { descripcion: string }
export type PromocionVenta = ReglaPromo & { id: number; nombre: string; desde: string; hasta: string | null; items: ItemPromo[]; regalo?: Regalo | null }
export type Obsequio = ItemPromo & { cantidad: number; promocion_id: number }

export const claveItemPromo = (i: ItemPromo): string => `${i.f120_id}|${i.unidad.trim().toUpperCase()}`

/** Unidades gratis de `cantidad` pagadas: 2+1 → 2 da 1, 3 da 1, 4 da 2. */
export function unidadesGratis(cantidad: number, regla: ReglaPromo): number {
  if (!Number.isInteger(cantidad) || cantidad < 1 || !Number.isInteger(regla.compra) || regla.compra < 1 || !Number.isInteger(regla.gratis) || regla.gratis < 1) return 0
  return Math.floor(cantidad / regla.compra) * regla.gratis
}

/** Día de Bogotá (AAAA-MM-DD) de un instante. Colombia no tiene horario de verano: siempre UTC−5. */
export function diaBogota(instante: string): string {
  const t = Date.parse(instante)
  return Number.isFinite(t) ? new Date(t - 5 * 60 * 60 * 1000).toISOString().slice(0, 10) : ''
}

export function enFechas(p: { desde: string; hasta: string | null }, dia: string): boolean {
  return dia !== '' && dia >= p.desde && (p.hasta === null || dia <= p.hasta)
}

function sumarPorItem(lineas: (ItemPromo & { cantidad: number })[]): Map<string, ItemPromo & { cantidad: number }> {
  const m = new Map<string, ItemPromo & { cantidad: number }>()
  for (const l of lineas) {
    const k = claveItemPromo(l)
    const x = m.get(k)
    if (x) x.cantidad += l.cantidad
    else m.set(k, { f120_id: l.f120_id, unidad: l.unidad.trim().toUpperCase(), cantidad: l.cantidad })
  }
  return m
}

export function calcularObsequios(lineas: (ItemPromo & { cantidad: number })[], promociones: PromocionVenta[], instante: string): Obsequio[] {
  const dia = diaBogota(instante)
  const vigentes = promociones.filter(p => enFechas(p, dia))
  if (!vigentes.length) return []
  const salida: Obsequio[] = []
  const mezcla = new Map<PromocionVenta, number>() // con producto fijo, cuentan juntas todas las unidades de la lista
  for (const [k, l] of Array.from(sumarPorItem(lineas).entries())) {
    const p = vigentes.find(x => x.items.some(i => claveItemPromo(i) === k))
    if (p?.regalo) { mezcla.set(p, (mezcla.get(p) ?? 0) + l.cantidad); continue }
    const cantidad = p ? unidadesGratis(l.cantidad, p) : 0
    if (p && cantidad > 0) salida.push({ f120_id: l.f120_id, unidad: l.unidad, cantidad, promocion_id: p.id })
  }
  mezcla.forEach((compradas, p) => {
    const cantidad = unidadesGratis(compradas, p)
    if (p.regalo && cantidad > 0) salida.push({ f120_id: p.regalo.f120_id, unidad: p.regalo.unidad.trim().toUpperCase(), cantidad, promocion_id: p.id })
  })
  return salida
}
