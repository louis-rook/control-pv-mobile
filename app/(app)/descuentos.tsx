import React, { useState } from 'react'
import { StyleSheet, View } from 'react-native'
import { Redirect } from 'expo-router'
import { SafeAreaView } from 'react-native-safe-area-context'
import { useAuth } from '../../src/context/AuthContext'
import AppHeader from '../../src/components/AppHeader'
import TabSwitcher from '../../src/components/TabSwitcher'
import DescuentosScreen from '../../src/screens/DescuentosScreen'
import MovimientoFotoScreen from '../../src/screens/MovimientoFotoScreen'
import { homeRoute } from '../../src/utils/homeRoute'
import { puedeVerDescuentos } from '../../src/utils/descuentos'

export default function DescuentosRoute() {
  const { user } = useAuth()

  const [pestana, setPestana] = useState<'descuentos' | 'movimientos-tic'>('descuentos')
  // La pestaña TIC, desde su primera apertura, queda montada (oculta al salir) para no perder la foto.
  const [ticAbierta, setTicAbierta] = useState(false)
  // Admin, o quien tiene el módulo de Movimientos TIC, ve además las pestañas.
  const mostrarTabs = user ? (user.rol === 'admin' || (user.modulos ?? []).includes('movimientos_tic')) : false

  // Sin usuario no se muestra nada (el layout padre ya redirige a /login si no hay sesión).
  if (!user) return null

  // Las cajeras nunca entran aquí, aunque tengan el módulo guardado.
  if (!puedeVerDescuentos(user)) return <Redirect href={homeRoute(user) as never} />

  return (
    <SafeAreaView style={s.container}>
      <AppHeader title={user.name} subtitle="Descuentos comerciales" />
      {mostrarTabs ? (
        <View style={s.contenidoTabs}>
          <TabSwitcher
            tabs={[
              { key: 'descuentos', label: 'Descuentos' },
              { key: 'movimientos-tic', label: 'Movimientos TIC' },
            ]}
            active={pestana}
            onChange={(key: string) => {
              setPestana(key as 'descuentos' | 'movimientos-tic')
              if (key === 'movimientos-tic') setTicAbierta(true)
            }}
          />
          <View style={s.papel}>
            {/* DescuentosScreen sigue montada (oculta) al cambiar de pestaña, para no perder un envío en curso. */}
            <View style={pestana === 'descuentos' ? s.visible : s.oculta}>
              <DescuentosScreen />
            </View>
            {/* La pestaña TIC se monta en su primera apertura y queda montada, para no perder la foto. */}
            {ticAbierta && (
              <View style={pestana === 'movimientos-tic' ? s.visible : s.oculta}>
                <MovimientoFotoScreen />
              </View>
            )}
          </View>
        </View>
      ) : (
        <DescuentosScreen />
      )}
    </SafeAreaView>
  )
}

const s = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#EBF4FF' },
  contenidoTabs: { flex: 1 },
  papel: { flex: 1 },
  visible: { flex: 1 },
  oculta: { display: 'none' },
})
