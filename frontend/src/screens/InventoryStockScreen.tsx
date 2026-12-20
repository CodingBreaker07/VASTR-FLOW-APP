import React, { useEffect, useState } from 'react';
import { FlatList, Pressable, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { apiRequest } from '../api/client';
import { useAuth } from '../context/AuthContext';

interface GarmentRow {
  _id: string;
  sku: string;
  name: string;
  category: string;
  brand: string;
  lotNumber: string;
  size: string;
  color: string;
  purchasePrice: number;
  sellingPrice: number;
  quantity: number;
  lowStockThreshold: number;
}

export const InventoryStockScreen: React.FC = () => {
  const { isOwnerOrManager, signOut, user } = useAuth();
  const [lowOnly, setLowOnly] = useState(false);
  const [items, setItems] = useState<GarmentRow[]>([]);
  const [notice, setNotice] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);

  const loadStock = async (filterLow: boolean) => {
    try {
      setNotice(null);
      const res = await apiRequest<{ items: GarmentRow[] }>(
        `/garments?lowStockOnly=${filterLow ? 'true' : 'false'}`
      );
      setItems(res.items);
    } catch (err) {
      setNotice(err instanceof Error ? err.message : 'Unable to load inventory');
    }
  };

  useEffect(() => {
    loadStock(lowOnly);
  }, [lowOnly]);

  const restockFive = async (id: string) => {
    try {
      await apiRequest(`/garments/${id}/stock`, {
        method: 'POST',
        body: JSON.stringify({
          type: 'STOCK_IN',
          quantityDelta: 5,
          reason: 'Quick reorder restock (+5 pcs)',
        }),
      });
      await loadStock(lowOnly);
    } catch (err) {
      setNotice(err instanceof Error ? err.message : 'Restock failed');
    }
  };

  return (
    <SafeAreaView style={styles.container} edges={['top']}>
      <View style={styles.topRow}>
        <View style={{ flex: 1 }}>
          <Text style={styles.heading}>Garment Stock</Text>
          {user ? (
            <Text style={styles.userMeta}>
              {user.name} · {user.role}
            </Text>
          ) : null}
        </View>
        <Pressable
          style={[styles.filterBtn, lowOnly && styles.filterBtnActive]}
          onPress={() => setLowOnly((v) => !v)}
        >
          <Text style={lowOnly ? styles.filterTextActive : styles.filterText}>
            {lowOnly ? 'Low Stock' : 'Low Alerts'}
          </Text>
        </Pressable>
        <Pressable style={styles.signOutBtn} onPress={signOut}>
          <Text style={styles.signOutText}>Sign Out</Text>
        </Pressable>
      </View>

      {notice ? <Text style={styles.notice}>{notice}</Text> : null}

      <FlatList
        data={items}
        keyExtractor={(i) => i._id}
        contentContainerStyle={{ padding: 12, paddingBottom: 24 }}
        showsVerticalScrollIndicator={true}
        refreshing={refreshing}
        onRefresh={async () => {
          setRefreshing(true);
          await loadStock(lowOnly);
          setRefreshing(false);
        }}
        renderItem={({ item }) => {
          const isLow = item.quantity <= item.lowStockThreshold;
          return (
            <View style={styles.card}>
              <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
                <Text style={styles.title}>
                  {item.name} ({item.size})
                </Text>
                <Text style={[styles.qty, isLow && { color: '#DC2626' }]}>
                  {item.quantity} pcs
                </Text>
              </View>
              <Text style={styles.meta}>
                {item.sku} · {item.brand} · {item.lotNumber} · {item.color}
              </Text>
              <Text style={styles.meta}>
                Cost ₹{item.purchasePrice} · Sell ₹{item.sellingPrice} · Alert ≤ {item.lowStockThreshold}
              </Text>
              {isOwnerOrManager ? (
                <Pressable style={styles.restockBtn} onPress={() => restockFive(item._id)}>
                  <Text style={styles.restockText}>Stock-In +5</Text>
                </Pressable>
              ) : null}
            </View>
          );
        }}
      />
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#F8FAFC' },
  topRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    padding: 14,
  },
  heading: { fontSize: 20, fontWeight: '700', color: '#0F172A' },
  userMeta: { fontSize: 11, color: '#64748B', marginTop: 2 },
  filterBtn: {
    minHeight: 38,
    paddingHorizontal: 10,
    borderRadius: 8,
    backgroundColor: '#E2E8F0',
    justifyContent: 'center',
  },
  filterBtnActive: { backgroundColor: '#DC2626' },
  filterText: { fontSize: 12, fontWeight: '600', color: '#0F172A' },
  filterTextActive: { fontSize: 12, fontWeight: '600', color: '#FFFFFF' },
  signOutBtn: {
    minHeight: 38,
    paddingHorizontal: 10,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#CBD5E1',
    backgroundColor: '#FFFFFF',
    justifyContent: 'center',
  },
  signOutText: { fontSize: 12, fontWeight: '600', color: '#0F172A' },
  notice: { paddingHorizontal: 14, color: '#DC2626', fontSize: 13 },
  card: {
    backgroundColor: '#FFFFFF',
    borderRadius: 12,
    padding: 14,
    marginBottom: 10,
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  title: { fontSize: 15, fontWeight: '600', color: '#0F172A', flex: 1 },
  qty: { fontSize: 15, fontWeight: '700', color: '#0F172A' },
  meta: { fontSize: 12, color: '#64748B', marginTop: 4 },
  restockBtn: {
    minHeight: 40,
    marginTop: 10,
    backgroundColor: '#0F172A',
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
  },
  restockText: { color: '#FFFFFF', fontSize: 13, fontWeight: '600' },
});
