import React, { useState } from 'react'
import { View } from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'
import { useAuth } from '../../src/context/AuthContext'
import AppHeader from '../../src/components/AppHeader'
import TabSwitcher from '../../src/components/TabSwitcher'
import CajaScreen from '../../src/screens/CajaScreen'
import PvnVentasTab from '../../src/screens/PvnVentasTab'
import TurnoQRTab from '../../src/screens/TurnoQRTab'

export default function PvnHomeScreen() {
  const { user } = useAuth()

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: '#EBF4FF' }}>
      <AppHeader title={user?.name ?? 'PVN'} subtitle="Punto de Ventas Nacionales" />
      <CajaScreen pagosQR={revisar => <RegistroYPagoQR onTurnoDeVentas={revisar} />} />
    </SafeAreaView>
  )
}

/** Puntos que trabajan con Pagos QR: el registro diario y el pago QR de siempre. */
function RegistroYPagoQR({ onTurnoDeVentas }: { onTurnoDeVentas: () => void }) {
  const [tab, setTab] = useState<'ventas' | 'qr'>('ventas')
  return (
    <>
      <TabSwitcher
        active={tab}
        onChange={k => setTab(k as 'ventas' | 'qr')}
        tabs={[
          { key: 'ventas', label: 'Registrar Ventas' },
          { key: 'qr', label: 'Pago QR' },
        ]}
      />
      <View style={{ flex: 1 }}>
        {tab === 'ventas' ? <PvnVentasTab /> : <TurnoQRTab onTurnoDeVentas={onTurnoDeVentas} />}
      </View>
    </>
  )
}
