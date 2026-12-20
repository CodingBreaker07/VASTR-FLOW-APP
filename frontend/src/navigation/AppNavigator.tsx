import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import { NavigationContainer } from '@react-navigation/native';
import React from 'react';
import { ActivityIndicator, View } from 'react-native';
import { useAuth } from '../context/AuthContext';
import { CustomersUdhariScreen } from '../screens/CustomersUdhariScreen';
import { InventoryStockScreen } from '../screens/InventoryStockScreen';
import { LoginScreen } from '../screens/LoginScreen';
import { PosBillingScreen } from '../screens/PosBillingScreen';
import { ReportsScreen } from '../screens/ReportsScreen';

const Tab = createBottomTabNavigator();

export const AppNavigator: React.FC = () => {
  const { user, loading, isOwnerOrManager } = useAuth();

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

  return (
    <NavigationContainer>
      <Tab.Navigator
        screenOptions={{
          headerShown: false,
          tabBarActiveTintColor: '#0F172A',
          tabBarInactiveTintColor: '#64748B',
          tabBarStyle: { height: 60, paddingBottom: 6 },
        }}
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
