import type { StoredUser } from '../storage/secureStore'
import { puedeVerDescuentos } from './descuentos'

// Pantalla de inicio según el usuario, una sola vez para no desincronizar
// index.tsx / login.tsx / cambiar-password.tsx entre sí.
export function homeRoute(user: StoredUser): string {
  if (user.rol === 'pvn') return '/(app)/pvn-registrar'
  if (user.rol === 'pvv') return '/(app)/pvv-pago-qr'
  if (puedeVerDescuentos(user)) return '/(app)/descuentos'
  return '/(app)/movimiento-foto'
}
