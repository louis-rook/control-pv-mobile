import { Directory, File, Paths } from 'expo-file-system'
import * as SecureStore from 'expo-secure-store'

// Lo que dejan en el celular los PDF de una cajera. Los celulares se comparten: al cerrar sesión no queda nada para la siguiente.
const CLAVE_CARPETA = 'pdf_carpeta'
const compartidos = () => new Directory(Paths.cache, 'pdf-compartidos')

export const leerCarpeta = () => SecureStore.getItemAsync(CLAVE_CARPETA).catch(() => null)
export const recordarCarpeta = (uri: string) => SecureStore.setItemAsync(CLAVE_CARPETA, uri).catch(() => undefined)
export const olvidarCarpeta = () => SecureStore.deleteItemAsync(CLAVE_CARPETA).catch(() => undefined)

/** Copia temporal para el menú de compartir: la otra app la lee de aquí */
export async function guardarParaCompartir(nombre: string, bytes: Uint8Array): Promise<string> {
  const carpeta = compartidos()
  carpeta.create({ intermediates: true, idempotent: true })
  const archivo = new File(carpeta, `${nombre}.pdf`)
  archivo.create({ overwrite: true })
  await archivo.write(bytes)
  return archivo.uri
}

/** Al cerrar sesión. Nunca lanza: un archivo que no se deja borrar no puede impedir la salida */
export async function limpiarPdf() {
  await olvidarCarpeta()
  try {
    const carpeta = compartidos()
    if (carpeta.exists) carpeta.delete()
  } catch { /* queda en la caché privada de la app, que Android también limpia */ }
}
