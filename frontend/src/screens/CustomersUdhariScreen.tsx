import React, { useEffect, useState } from 'react';
import { FlatList, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { apiRequest } from '../api/client';

interface AgingBuckets {
  days1To15: number;
  days16To30: number;
  days30Plus: number;
  totalOverdue: number;
  totalOutstanding: number;
}

interface OverdueAccount {
  customerId: string;
  name: string;
  phone: string;
  udhariBalance: number;
  overdueAmount: number;
  maxDaysOverdue: number;
  bucket: string;
}

export const CustomersUdhariScreen: React.FC = () => {
  const [buckets, setBuckets] = useState<AgingBuckets | null>(null);
  const [accounts, setAccounts] = useState<OverdueAccount[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [payAmount, setPayAmount] = useState('');
  const [payMode, setPayMode] = useState<'UPI' | 'CASH' | 'CARD'>('UPI');
  const [message, setMessage] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);

  const loadAging = async () => {
    try {
      setMessage(null);
      const data = await apiRequest<{ buckets: AgingBuckets; accounts: OverdueAccount[] }>(
        '/udhari/aging'
      );
      setBuckets(data.buckets);
      setAccounts(data.accounts);
    } catch (err) {
      setMessage(err instanceof Error ? err.message : 'Unable to load udhari aging');
    }
  };

  useEffect(() => {
    loadAging();
  }, []);

  const recordPayment = async () => {
    if (!selectedId || !Number(payAmount)) return;
    try {
      const res = await apiRequest<{ newBalance: number }>('/udhari/payments', {
        method: 'POST',
        body: JSON.stringify({
          customerId: selectedId,
          amount: Number(payAmount),
          paymentMode: payMode,
          note: 'Mobile counter collection',
        }),
      });
      setMessage(`Payment recorded. Remaining Udhari: ₹${res.newBalance}`);
      setPayAmount('');
      setSelectedId(null);
      await loadAging();
    } catch (err) {
      setMessage(err instanceof Error ? err.message : 'Payment failed');
    }
  };

  return (
    <SafeAreaView style={styles.container} edges={['top']}>
      <Text style={styles.heading}>Udhari & Overdue Aging</Text>

      {buckets ? (
        <View style={styles.bucketGrid}>
          <View style={styles.bucketCard}>
            <Text style={styles.bucketLabel}>1–15d Overdue</Text>
            <Text style={styles.bucketVal}>₹{buckets.days1To15}</Text>
          </View>
          <View style={styles.bucketCard}>
            <Text style={styles.bucketLabel}>16–30d Overdue</Text>
            <Text style={styles.bucketVal}>₹{buckets.days16To30}</Text>
          </View>
          <View style={styles.bucketCard}>
            <Text style={styles.bucketLabel}>30+d Critical</Text>
            <Text style={[styles.bucketVal, { color: '#DC2626' }]}>₹{buckets.days30Plus}</Text>
          </View>
        </View>
      ) : null}

      {message ? <Text style={styles.msg}>{message}</Text> : null}

      <FlatList
        data={accounts}
        keyExtractor={(item) => item.customerId}
        contentContainerStyle={{ padding: 12, paddingBottom: 24, flexGrow: 1 }}
        showsVerticalScrollIndicator={true}
        refreshing={refreshing}
        onRefresh={async () => {
          setRefreshing(true);
          await loadAging();
          setRefreshing(false);
        }}
        ListEmptyComponent={
          !message ? (
            <Text style={styles.emptyText}>No overdue udhari accounts. Pull down to refresh.</Text>
          ) : (
            <Pressable style={styles.retryBtn} onPress={loadAging}>
              <Text style={styles.retryText}>Tap to Retry</Text>
            </Pressable>
          )
        }
        renderItem={({ item }) => (
          <View style={styles.accountCard}>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
              <Text style={styles.name}>{item.name}</Text>
              <Text style={styles.balance}>₹{item.udhariBalance}</Text>
            </View>
            <Text style={styles.meta}>
              {item.phone} · {item.bucket.replace('_', ' ')} · {item.maxDaysOverdue}d overdue
            </Text>
            <Pressable
              style={styles.collectBtn}
              onPress={() => {
                setSelectedId(item.customerId);
                setPayAmount(String(item.udhariBalance));
              }}
            >
              <Text style={styles.collectText}>Record Payment</Text>
            </Pressable>
          </View>
        )}
      />

      {selectedId ? (
        <View style={styles.payBar}>
          <TextInput
            style={styles.payInput}
            keyboardType="numeric"
            value={payAmount}
            onChangeText={setPayAmount}
            placeholder="Amount ₹"
          />
          <Pressable
            style={styles.modeBtn}
            onPress={() =>
              setPayMode((m) => (m === 'UPI' ? 'CASH' : m === 'CASH' ? 'CARD' : 'UPI'))
            }
          >
            <Text style={{ fontWeight: '600' }}>{payMode}</Text>
          </Pressable>
          <Pressable style={styles.confirmBtn} onPress={recordPayment}>
            <Text style={{ color: '#FFF', fontWeight: '700' }}>Save</Text>
          </Pressable>
        </View>
      ) : null}
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#F8FAFC' },
  heading: { fontSize: 20, fontWeight: '700', color: '#0F172A', padding: 14 },
  bucketGrid: { flexDirection: 'row', gap: 8, paddingHorizontal: 12 },
  bucketCard: {
    flex: 1,
    backgroundColor: '#FFFFFF',
    borderRadius: 12,
    padding: 10,
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  bucketLabel: { fontSize: 11, color: '#64748B' },
  bucketVal: { fontSize: 16, fontWeight: '700', color: '#0F172A', marginTop: 4 },
  msg: { paddingHorizontal: 14, paddingTop: 8, color: '#0369A1', fontSize: 13 },
  accountCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 12,
    padding: 14,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    marginBottom: 10,
  },
  name: { fontSize: 15, fontWeight: '600', color: '#0F172A' },
  balance: { fontSize: 16, fontWeight: '700', color: '#0F172A' },
  meta: { fontSize: 12, color: '#64748B', marginTop: 4 },
  collectBtn: {
    minHeight: 40,
    marginTop: 10,
    backgroundColor: '#F1F5F9',
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
  },
  collectText: { fontSize: 13, fontWeight: '600', color: '#0F172A' },
  payBar: {
    flexDirection: 'row',
    gap: 8,
    padding: 12,
    backgroundColor: '#FFFFFF',
    borderTopWidth: 1,
    borderColor: '#E2E8F0',
  },
  payInput: {
    flex: 1,
    minHeight: 44,
    borderWidth: 1,
    borderColor: '#CBD5E1',
    borderRadius: 8,
    paddingHorizontal: 12,
  },
  modeBtn: {
    minHeight: 44,
    paddingHorizontal: 14,
    borderWidth: 1,
    borderColor: '#CBD5E1',
    borderRadius: 8,
    justifyContent: 'center',
  },
  confirmBtn: {
    minHeight: 44,
    paddingHorizontal: 18,
    backgroundColor: '#0F172A',
    borderRadius: 8,
    justifyContent: 'center',
  },
  emptyText: { textAlign: 'center', color: '#64748B', marginTop: 28, fontSize: 14 },
  retryBtn: {
    alignSelf: 'center',
    marginTop: 16,
    minHeight: 44,
    paddingHorizontal: 20,
    backgroundColor: '#0F172A',
    borderRadius: 10,
    justifyContent: 'center',
  },
  retryText: { color: '#FFFFFF', fontWeight: '600', fontSize: 14 },
});
