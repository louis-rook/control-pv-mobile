import React from 'react'
import { ActivityIndicator, KeyboardAvoidingView, Platform, ScrollView, StyleSheet, Text, TextInput, TouchableOpacity, View, type StyleProp, type TextInputProps, type ViewStyle } from 'react-native'
import type { LineaGratis } from '../../types/vender'
import { AMBAR, AZUL, LINEA, ROJO, SUAVE, TEXTO, VERDE, pesos } from './estilos'

/** Botón de la caja: 56 px o más de alto. `secundario` = borde y fondo blanco. */
export function Boton({ texto, onPress, deshabilitado = false, ocupado = false, color = AZUL, secundario = false, estilo }: {
  texto: string; onPress: () => void; deshabilitado?: boolean; ocupado?: boolean; color?: string; secundario?: boolean; estilo?: StyleProp<ViewStyle>
}) {
  const inactivo = deshabilitado || ocupado
  const colorTexto = secundario ? (deshabilitado ? '#94a3b8' : color) : '#fff'
  return (
    <TouchableOpacity
      onPress={onPress}
      disabled={inactivo}
      accessibilityRole="button"
      accessibilityState={{ disabled: inactivo, busy: ocupado }}
      style={[
        s.boton,
        secundario ? [s.botonSecundario, { borderColor: deshabilitado ? LINEA : color }] : { backgroundColor: deshabilitado ? '#94a3b8' : color },
        estilo,
      ]}
    >
      {ocupado && <ActivityIndicator color={colorTexto} />}
      <Text style={[s.botonTexto, { color: colorTexto }]}>{texto}</Text>
    </TouchableOpacity>
  )
}

const TONOS = {
  error: { color: ROJO, backgroundColor: '#fef2f2', borderColor: '#fca5a5' },
  aviso: { color: '#92400e', backgroundColor: '#fffbeb', borderColor: '#fcd34d' },
  bien: { color: VERDE, backgroundColor: '#ecfdf5', borderColor: '#a7f3d0' },
  info: { color: AZUL, backgroundColor: '#eff6ff', borderColor: '#bfdbfe' },
}
export function Aviso({ tono, children }: { tono: keyof typeof TONOS; children: React.ReactNode }) {
  const { color, ...caja } = TONOS[tono]
  return (
    <View accessibilityRole={tono === 'error' ? 'alert' : undefined} accessibilityLiveRegion="polite" style={[s.aviso, caja]}>
      <Text style={[s.avisoTexto, { color }]}>{children}</Text>
    </View>
  )
}

export function Tarjeta({ children, estilo }: { children: React.ReactNode; estilo?: StyleProp<ViewStyle> }) {
  return <View style={[s.tarjeta, estilo]}>{children}</View>
}

/** Etiqueta a la izquierda y cifra a la derecha. */
export function Renglon({ etiqueta, valor, grande = false, color = TEXTO }: { etiqueta: string; valor: string; grande?: boolean; color?: string }) {
  return (
    <View style={s.renglon}>
      <Text style={s.renglonEtiqueta}>{etiqueta}</Text>
      <Text style={[s.cifra, { color, fontSize: grande ? 26 : 18 }]}>{valor}</Text>
    </View>
  )
}

export function Campo({ etiqueta, ayuda, errorAyuda = false, estilo, ...entrada }: { etiqueta: string; ayuda?: string; errorAyuda?: boolean; estilo?: StyleProp<ViewStyle> } & Omit<TextInputProps, 'style'>) {
  return (
    <View style={[{ gap: 6 }, estilo]}>
      <Text style={s.campoEtiqueta}>{etiqueta}</Text>
      <TextInput
        accessibilityLabel={etiqueta}
        placeholderTextColor="#94a3b8"
        {...entrada}
        style={[s.campo, entrada.multiline && s.campoAlto]}
      />
      {ayuda ? <Text style={[s.ayuda, errorAyuda && { color: ROJO }]}>{ayuda}</Text> : null}
    </View>
  )
}

/** En qué paso va: los tres son una secuencia real (Elige, Cobra, Listo / Cuenta, Revisa, Cierra). */
export function Pasos({ pasos, actual }: { pasos: string[]; actual: number }) {
  return (
    <View style={s.pasos} accessible accessibilityLabel={`Paso ${Math.min(actual + 1, pasos.length)} de ${pasos.length}: ${pasos[Math.min(actual, pasos.length - 1)]}`}>
      {pasos.map((p, i) => (
        <View key={p} style={{ flex: 1, gap: 4 }}>
          <View style={[s.pasoBarra, i <= actual && { backgroundColor: i < actual ? VERDE : AZUL }]} />
          <Text style={[s.pasoTexto, i === actual && { color: AZUL, fontWeight: '800' }]}>{p}</Text>
        </View>
      ))}
    </View>
  )
}

/** Contenido con desplazamiento que no queda tapado por el teclado (mismo ajuste que PvnVentasTab). */
export function Desplazable({ children, refScroll }: { children: React.ReactNode; refScroll?: React.Ref<React.ComponentRef<typeof ScrollView>> }) {
  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : 'height'} keyboardVerticalOffset={Platform.OS === 'ios' ? 0 : 24}>
      <ScrollView ref={refScroll} style={{ flex: 1 }} contentContainerStyle={s.desplazable} keyboardShouldPersistTaps="handled">
        {children}
      </ScrollView>
    </KeyboardAvoidingView>
  )
}

export function Cargando() {
  return <View style={s.cargando}><ActivityIndicator size="large" color={AZUL} /></View>
}

/** Borde dentado del papel del recibo. `abajo` = dientes hacia abajo. */
export function BordeDentado({ abajo = false }: { abajo?: boolean }) {
  return (
    <View style={[s.dientes, abajo && { transform: [{ rotate: '180deg' }] }]} importantForAccessibility="no-hide-descendants" pointerEvents="none">
      {Array.from({ length: 60 }, (_, i) => <View key={i} style={s.diente} />)}
    </View>
  )
}

// ── Promociones: la cajera registra solo lo que se paga; aquí siempre se dice el TOTAL A ENTREGAR ──
export const textoGratis = (lineas: LineaGratis[]): string => lineas.map(l => `${l.gratis} ${l.descripcion}`).join(', ')

export function EtiquetaGratis({ cantidad, gratis }: { cantidad: number; gratis: number }) {
  if (gratis <= 0) return null
  return <Text style={s.gratis}>Entrega {cantidad + gratis}: {cantidad} + {gratis} GRATIS</Text>
}

export function EntregaGratis({ lineas }: { lineas: LineaGratis[] }) {
  if (!lineas.length) return null
  return (
    <View style={s.gratisCaja}>
      {lineas.map((l, i) => (
        <Text key={`${l.descripcion}-${i}`} style={[s.gratis, { fontSize: 17 }]}>
          {l.cantidad === 0 ? `Entrega GRATIS: ${l.gratis} ${l.descripcion}` : `Entrega ${l.cantidad + l.gratis} de ${l.descripcion}: ${l.cantidad} + ${l.gratis} GRATIS`}
        </Text>
      ))}
    </View>
  )
}

export const textoDiferencia = (estado: 'cuadra' | 'sobrante' | 'faltante', diferencia: number): { texto: string; color: string } =>
  estado === 'cuadra' ? { texto: 'Cuadra', color: VERDE }
    : estado === 'sobrante' ? { texto: `Sobran ${pesos(Math.abs(diferencia))}`, color: AMBAR }
      : { texto: `Faltan ${pesos(Math.abs(diferencia))}`, color: ROJO }

const s = StyleSheet.create({
  boton: { minHeight: 56, borderRadius: 12, paddingHorizontal: 18, paddingVertical: 10, flexDirection: 'row', gap: 10, alignItems: 'center', justifyContent: 'center' },
  botonSecundario: { backgroundColor: '#fff', borderWidth: 1.5 },
  botonTexto: { fontSize: 18, fontWeight: '800', textAlign: 'center', flexShrink: 1 },
  aviso: { borderWidth: 1, borderRadius: 10, paddingVertical: 12, paddingHorizontal: 14 },
  avisoTexto: { fontSize: 16, fontWeight: '600', lineHeight: 22 },
  tarjeta: { backgroundColor: '#fff', borderRadius: 12, padding: 16, gap: 10 },
  renglon: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline', gap: 12 },
  renglonEtiqueta: { fontSize: 16, color: SUAVE, fontWeight: '600', flexShrink: 1 },
  cifra: { fontWeight: '800', fontVariant: ['tabular-nums'] },
  campoEtiqueta: { fontSize: 16, fontWeight: '700', color: TEXTO },
  campo: { minHeight: 54, borderWidth: 1, borderColor: LINEA, borderRadius: 10, paddingHorizontal: 14, fontSize: 19, color: TEXTO, backgroundColor: '#fff' },
  campoAlto: { minHeight: 92, paddingVertical: 12, fontSize: 16, textAlignVertical: 'top' },
  ayuda: { fontSize: 15, color: SUAVE, fontWeight: '600' },
  pasos: { flexDirection: 'row', gap: 8 },
  pasoBarra: { height: 6, borderRadius: 3, backgroundColor: LINEA },
  pasoTexto: { fontSize: 14, color: SUAVE, fontWeight: '600' },
  desplazable: { paddingHorizontal: 16, paddingBottom: 32, gap: 12 },
  cargando: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 32 },
  dientes: { height: 7, flexDirection: 'row', overflow: 'hidden' },
  diente: { width: 10, height: 10, marginRight: 4, marginTop: 2, backgroundColor: '#fff', transform: [{ rotate: '45deg' }] },
  gratis: { fontSize: 15, fontWeight: '800', color: VERDE },
  gratisCaja: { backgroundColor: '#ecfdf5', borderRadius: 10, paddingVertical: 10, paddingHorizontal: 12, gap: 4 },
})
