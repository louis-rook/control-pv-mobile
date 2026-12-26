import React, { useMemo, useState } from 'react'
import { FlatList, ScrollView, StyleSheet, Text, TextInput, TouchableOpacity, View } from 'react-native'
import type { ItemVenta } from '../../types/vender'
import { categoria, claveCarrito, textoProductos } from '../../utils/reglasVenta'
import { AZUL, LINEA, SUAVE, TEXTO, colorFamilia, pesos } from './estilos'

type Props = {
  catalogo: ItemVenta[]
  carrito: Map<string, number>
  onCambiar: (item: ItemVenta, delta: number) => void
  onFavorito: (item: ItemVenta, marcar: boolean) => void
  /** Producto cuya estrella se está guardando */
  ocupadoFav: string | null
  avisoFavorito: string
  sinPrecios: boolean
}

const FAVORITOS = '★ Favoritos'
const DORADO = '#b45309'

// Catálogo del punto: cada producto es una tarjeta que se toca completa para agregar. El globo dice cuántos van y
// "−" quita uno. Lo que no se puede vender queda al final con su motivo.
export default function Catalogo({ catalogo, carrito, onCambiar, onFavorito, ocupadoFav, avisoFavorito, sinPrecios }: Props) {
  const [texto, setTexto] = useState('')
  const [cat, setCat] = useState('Todos')
  const familias = useMemo(() => Array.from(new Set(catalogo.map(i => categoria(i.descripcion)))), [catalogo])
  const q = texto.trim().toLowerCase()
  const soloFav = cat === FAVORITOS
  const visibles = useMemo(() => {
    const v = catalogo.filter(i =>
      (cat === 'Todos' || soloFav || categoria(i.descripcion) === cat) &&
      (!soloFav || typeof i.favorito === 'number') &&
      (!q || i.descripcion.toLowerCase().includes(q) || String(i.f120_id).includes(q)))
    return soloFav ? v.sort((a, b) => (a.favorito as number) - (b.favorito as number)) : v
  }, [catalogo, cat, soloFav, q])
  const vendibles = visibles.filter(i => i.vendible)
  const noVendibles = visibles.filter(i => !i.vendible)

  return (
    <View style={{ flex: 1 }}>
      <View style={s.filtros}>
        <TextInput value={texto} onChangeText={setTexto} placeholder="Buscar producto" placeholderTextColor={SUAVE} accessibilityLabel="Buscar producto" autoCorrect={false} style={s.buscar} />
        <ScrollView horizontal showsHorizontalScrollIndicator={false} keyboardShouldPersistTaps="handled" contentContainerStyle={{ gap: 8 }}>
          {[FAVORITOS, 'Todos', ...familias].map(c => {
            const activo = cat === c
            const color = c === 'Todos' ? AZUL : c === FAVORITOS ? DORADO : colorFamilia(c)
            return (
              <TouchableOpacity key={c} onPress={() => setCat(c)} accessibilityRole="button" accessibilityState={{ selected: activo }}
                style={[s.familia, { borderColor: activo ? color : LINEA, backgroundColor: activo ? color : '#fff' }]}>
                <Text style={[s.familiaTexto, activo && { color: '#fff' }]}>{c}</Text>
              </TouchableOpacity>
            )
          })}
        </ScrollView>
        {avisoFavorito ? <Text accessibilityLiveRegion="polite" style={s.avisoFav}>{avisoFavorito}</Text> : null}
      </View>

      <FlatList
        data={vendibles}
        extraData={[carrito, ocupadoFav]}
        keyExtractor={claveCarrito}
        numColumns={2}
        keyboardShouldPersistTaps="handled"
        columnWrapperStyle={{ gap: 10 }}
        contentContainerStyle={s.lista}
        renderItem={({ item }) => (
          <Producto item={item} cantidad={carrito.get(claveCarrito(item)) ?? 0} sinPrecios={sinPrecios}
            ocupado={ocupadoFav === claveCarrito(item)} onCambiar={onCambiar} onFavorito={onFavorito} />
        )}
        ListEmptyComponent={
          <Text style={s.vacio}>
            {soloFav && !q ? 'Este punto aún no tiene favoritos. Elige «Todos» y toca la ☆ de un producto.' : 'Ningún producto coincide. Prueba con otra palabra o elige «Todos».'}
          </Text>
        }
        ListFooterComponent={noVendibles.length > 0 ? (
          <View style={{ gap: 6, marginTop: 8 }}>
            <Text style={s.noVendeTitulo}>{textoProductos(noVendibles.length)} que no se {noVendibles.length === 1 ? 'puede' : 'pueden'} vender</Text>
            {noVendibles.map(i => <Text key={claveCarrito(i)} style={s.noVende}>{i.descripcion}: {i.motivo}</Text>)}
          </View>
        ) : undefined}
      />
    </View>
  )
}

function Producto({ item, cantidad, sinPrecios, ocupado, onCambiar, onFavorito }: {
  item: ItemVenta; cantidad: number; sinPrecios: boolean; ocupado: boolean
  onCambiar: Props['onCambiar']; onFavorito: Props['onFavorito']
}) {
  const marcado = typeof item.favorito === 'number'
  const elegido = cantidad > 0
  return (
    <View style={s.celda}>
      <TouchableOpacity
        onPress={() => onCambiar(item, 1)}
        activeOpacity={0.7}
        accessibilityRole="button"
        accessibilityLabel={`Agregar ${item.descripcion}${sinPrecios ? '' : `, ${pesos(item.precio)}`}${elegido ? `, van ${cantidad}` : ''}`}
        style={[s.producto, { borderColor: elegido ? AZUL : '#fff', borderTopColor: colorFamilia(categoria(item.descripcion)) }]}
      >
        <Text style={s.nombre}>{item.descripcion}</Text>
        <Text style={s.precio}>{sinPrecios ? ' ' : pesos(item.precio)}</Text>
      </TouchableOpacity>
      <TouchableOpacity onPress={() => onFavorito(item, !marcado)} disabled={ocupado} accessibilityRole="button" accessibilityState={{ selected: marcado }}
        accessibilityLabel={marcado ? `Quitar ${item.descripcion} de favoritos` : `Marcar ${item.descripcion} como favorito`}
        style={[s.estrella, ocupado && { opacity: 0.4 }]}>
        <Text style={{ fontSize: 26, color: marcado ? '#d97706' : SUAVE }}>{marcado ? '★' : '☆'}</Text>
      </TouchableOpacity>
      {elegido && (
        <>
          <View style={s.globo} pointerEvents="none"><Text style={s.globoTexto}>{cantidad}</Text></View>
          <TouchableOpacity onPress={() => onCambiar(item, -1)} accessibilityRole="button" accessibilityLabel={`Quitar uno de ${item.descripcion}`} style={s.menos}>
            <Text style={s.menosTexto}>−</Text>
          </TouchableOpacity>
        </>
      )}
    </View>
  )
}

const s = StyleSheet.create({
  filtros: { paddingHorizontal: 16, gap: 10, paddingBottom: 10 },
  buscar: { minHeight: 50, borderRadius: 25, borderWidth: 1, borderColor: LINEA, backgroundColor: '#fff', paddingHorizontal: 18, fontSize: 17, color: TEXTO },
  familia: { minHeight: 44, borderRadius: 22, borderWidth: 2, paddingHorizontal: 16, justifyContent: 'center' },
  familiaTexto: { fontSize: 15, fontWeight: '700', color: '#334155' },
  avisoFav: { fontSize: 15, fontWeight: '700', color: '#92400e', backgroundColor: '#fffbeb', borderRadius: 10, padding: 10 },
  lista: { paddingHorizontal: 16, paddingTop: 8, paddingBottom: 20, gap: 12 },
  vacio: { textAlign: 'center', color: SUAVE, fontSize: 16, padding: 20, lineHeight: 22 },
  // Con número impar de productos, el último no se estira a todo el ancho
  celda: { flex: 1, maxWidth: '49%' },
  producto: { flex: 1, minHeight: 116, backgroundColor: '#fff', borderRadius: 14, borderWidth: 2, borderTopWidth: 5, padding: 12, justifyContent: 'space-between', gap: 10 },
  nombre: { fontSize: 15, fontWeight: '700', color: TEXTO, lineHeight: 19, paddingRight: 34 },
  precio: { fontSize: 19, fontWeight: '800', color: AZUL, fontVariant: ['tabular-nums'] },
  estrella: { position: 'absolute', top: 4, right: 0, width: 46, height: 46, alignItems: 'center', justifyContent: 'center' },
  globo: { position: 'absolute', top: -10, left: -10, minWidth: 28, height: 28, borderRadius: 14, paddingHorizontal: 5, backgroundColor: AZUL, borderWidth: 2, borderColor: '#EBF4FF', alignItems: 'center', justifyContent: 'center' },
  globoTexto: { color: '#fff', fontSize: 16, fontWeight: '800', fontVariant: ['tabular-nums'] },
  menos: { position: 'absolute', right: 6, bottom: 6, width: 46, height: 46, borderRadius: 23, borderWidth: 2, borderColor: AZUL, backgroundColor: '#fff', alignItems: 'center', justifyContent: 'center' },
  menosTexto: { fontSize: 24, fontWeight: '800', color: AZUL, lineHeight: 28 },
  noVendeTitulo: { fontSize: 15, fontWeight: '700', color: SUAVE },
  noVende: { fontSize: 15, color: SUAVE, backgroundColor: '#fff', borderRadius: 10, padding: 10 },
})
