import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import { NavigationContainer } from '@react-navigation/native';
import React from 'react';
import { ActivityIndicator, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useAuth } from '../context/AuthContext';
import { CustomersUdhariScreen } from '../screens/CustomersUdhariScreen';
import { InventoryStockScreen } from '../screens/InventoryStockScreen';
import { LoginScreen } from '../screens/LoginScreen';
import { PosBillingScreen } from '../screens/PosBillingScreen';
import { ReportsScreen } from '../screens/ReportsScreen';

const Tab = createBottomTabNavigator();

type TabRouteName = 'POS' | 'Udhari' | 'Stock' | 'Reports';

const TabIcon: React.FC<{ name: TabRouteName; color: string }> = ({ name, color }) => {
  if (name === 'POS') {
    return (
      <View style={[iconStyles.receipt, { borderColor: color }]}>
        <View style={[iconStyles.line, { backgroundColor: color, width: 10 }]} />
        <View style={[iconStyles.line, { backgroundColor: color, width: 10 }]} />
        <View style={[iconStyles.line, { backgroundColor: color, width: 6 }]} />
      </View>
    );
  }
  if (name === 'Udhari') {
    return (
      <View style={[iconStyles.wallet, { borderColor: color }]}>
        <View style={[iconStyles.walletDot, { backgroundColor: color }]} />
      </View>
    );
  }
  if (name === 'Stock') {
    return (
      <View style={[iconStyles.box, { borderColor: color }]}>
        <View style={[iconStyles.boxLid, { borderBottomColor: color }]} />
      </View>
    );
  }
  return (
    <View style={iconStyles.chart}>
      <View style={[iconStyles.bar, { backgroundColor: color, height: 8 }]} />
      <View style={[iconStyles.bar, { backgroundColor: color, height: 15 }]} />
      <View style={[iconStyles.bar, { backgroundColor: color, height: 11 }]} />
    </View>
  );
};

export const AppNavigator: React.FC = () => {
  const { user, loading, isOwnerOrManager } = useAuth();
  const insets = useSafeAreaInsets();

  if (loading) {
    return (
      <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}>
        <ActivityIndicator size="large" color="#0F172A" />
      </View>
    );
  }

  if (!user) {
    return <LoginScreen />;
  }

  const bottomPad = Math.max(insets.bottom, 8);

  return (
    <NavigationContainer>
      <Tab.Navigator
        screenOptions={({ route }) => ({
          headerShown: false,
          tabBarActiveTintColor: '#0F172A',
          tabBarInactiveTintColor: '#64748B',
          tabBarStyle: {
            height: 54 + bottomPad,
            paddingTop: 6,
            paddingBottom: bottomPad,
            borderTopColor: '#E2E8F0',
            backgroundColor: '#FFFFFF',
          },
          tabBarLabelStyle: { fontSize: 11, fontWeight: '600' },
          tabBarIcon: ({ color }) => <TabIcon name={route.name as TabRouteName} color={color} />,
        })}
      >
        <Tab.Screen name="POS" component={PosBillingScreen} options={{ title: 'Billing' }} />
        <Tab.Screen name="Udhari" component={CustomersUdhariScreen} options={{ title: 'Udhari' }} />
        <Tab.Screen name="Stock" component={InventoryStockScreen} options={{ title: 'Stock' }} />
        {isOwnerOrManager ? (
          <Tab.Screen name="Reports" component={ReportsScreen} options={{ title: 'Reports' }} />
        ) : null}
      </Tab.Navigator>
    </NavigationContainer>
  );
};

const iconStyles = StyleSheet.create({
  receipt: {
    width: 18,
    height: 20,
    borderWidth: 1.8,
    borderRadius: 3,
    paddingHorizontal: 2.5,
    justifyContent: 'center',
    gap: 2.5,
  },
  line: { height: 1.8, borderRadius: 1 },
  wallet: {
    width: 21,
    height: 16,
    borderWidth: 1.8,
    borderRadius: 4,
    justifyContent: 'center',
    alignItems: 'flex-end',
    paddingRight: 3,
  },
  walletDot: { width: 4, height: 4, borderRadius: 2 },
  box: {
    width: 19,
    height: 19,
    borderWidth: 1.8,
    borderRadius: 3,
  },
  boxLid: {
    marginTop: 5,
    borderBottomWidth: 1.8,
  },
  chart: {
    width: 20,
    height: 18,
    flexDirection: 'row',
    alignItems: 'flex-end',
    justifyContent: 'space-between',
    paddingHorizontal: 1,
  },
  bar: { width: 4, borderRadius: 1.5 },
});
