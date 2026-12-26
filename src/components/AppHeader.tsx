import React from 'react'
import { View, Text, TouchableOpacity, Image, StyleSheet, Alert } from 'react-native'
import { useAuth } from '../context/AuthContext'
import { contarPendientes } from '../storage/colaVentas'
import { textoVentas } from '../utils/reglasVenta'
import { COLORS } from '../theme'

export default function AppHeader({ title, subtitle }: { title: string; subtitle?: string }) {
  const { user, logout } = useAuth()

  async function confirmarSalir() {
    // Las ventas sin enviar no se borran al salir, pero solo se envían con la sesión de esta misma cajera
    const pendientes = user ? await contarPendientes(user.id).catch(() => 0) : 0
    const mensaje = pendientes > 0
      ? `Tienes ${textoVentas(pendientes)} sin enviar en este celular. Se enviarán cuando vuelvas a entrar con tu usuario en este mismo celular. ¿Salir de todos modos?`
      : '¿Seguro que deseas salir?'
    Alert.alert('Cerrar sesión', mensaje, [
      { text: 'Cancelar', style: 'cancel' },
      { text: 'Salir', style: 'destructive', onPress: logout },
    ])
  }

  return (
    <View style={styles.container}>
      <Image source={require('../../assets/klarens-logo.png')} style={styles.logo} resizeMode="cover" />
      <View style={{ flex: 1, marginLeft: 12 }}>
        <Text style={styles.title}>{title}</Text>
        {subtitle ? <Text style={styles.subtitle}>{subtitle}</Text> : null}
      </View>
      <TouchableOpacity onPress={confirmarSalir} style={styles.logout} hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}>
        <Text style={styles.logoutTexto}>Salir</Text>
      </TouchableOpacity>
    </View>
  )
}

const styles = StyleSheet.create({
  container: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 20, paddingTop: 16, paddingBottom: 18 },
  // El archivo es muy ancho (2208×474) y el dibujo va en el centro: con "cover" y esta proporción se recorta solo el espacio vacío
  logo: { width: 64, height: 50 },
  title: { fontSize: 17, fontWeight: '800', color: COLORS.text },
  subtitle: { fontSize: 12, color: COLORS.text2, marginTop: 1 },
  logout: { paddingHorizontal: 16, paddingVertical: 10, borderRadius: 8, backgroundColor: '#fee2e2' },
  logoutTexto: { color: COLORS.danger, fontWeight: '700', fontSize: 13 },
})
