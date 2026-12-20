import * as FileSystem from 'expo-file-system';
import * as Sharing from 'expo-sharing';
import React, { useEffect, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { apiRequest, getApiBaseUrl } from '../api/client';
import { useAuth } from '../context/AuthContext';
import { getAccessToken } from '../storage/secureTokens';

interface ReportData {
  period: string;
  invoiceCount: number;
  grossSales: number;
  netSales: number;
  estimatedProfit: number;
  profitMarginPercent: number;
  gstSummary: { cgst: number; sgst: number; igst: number; totalTax: number };
  paymentBreakdown: { cash: number; upi: number; card: number; udhari: number };
  udhariAging: { totalOutstanding: number; totalOverdue: number };
}

export const ReportsScreen: React.FC = () => {
  const { signOut, user } = useAuth();
  const [period, setPeriod] = useState<'daily' | 'monthly' | 'quarterly' | 'yearly'>('monthly');
  const [report, setReport] = useState<ReportData | null>(null);
  const [status, setStatus] = useState<string | null>(null);

  const loadReport = async (p: typeof period) => {
    try {
      const res = await apiRequest<{ report: ReportData }>(`/reports?period=${p}&format=json`);
      setReport(res.report);
      setStatus(null);
    } catch (err) {
      setStatus(err instanceof Error ? err.message : 'Unable to load report');
    }
  };

  useEffect(() => {
    loadReport(period);
  }, [period]);

  const exportFile = async (format: 'csv' | 'pdf') => {
    try {
      const token = await getAccessToken();
      const targetUri = `${FileSystem.documentDirectory}vastraflow-${period}-report.${format}`;
      const dl = await FileSystem.downloadAsync(
        `${getApiBaseUrl()}/reports?period=${period}&format=${format}`,
        targetUri,
        { headers: token ? { Authorization: `Bearer ${token}` } : {} }
      );
      if (await Sharing.isAvailableAsync()) {
        await Sharing.shareAsync(dl.uri);
      }
    } catch (err) {
      setStatus(err instanceof Error ? err.message : 'Export failed');
    }
  };

  return (
    <SafeAreaView style={styles.container} edges={['top']}>
      <ScrollView contentContainerStyle={{ padding: 14 }}>
        <View style={styles.headerRow}>
          <View>
            <Text style={styles.heading}>Store Reports</Text>
            <Text style={styles.sub}>{user?.name} ({user?.role})</Text>
          </View>
          <Pressable style={styles.logoutBtn} onPress={signOut}>
            <Text style={styles.logoutText}>Sign Out</Text>
          </Pressable>
        </View>

        <View style={styles.periodRow}>
          {(['daily', 'monthly', 'quarterly', 'yearly'] as const).map((p) => (
            <Pressable
              key={p}
              style={[styles.periodBtn, period === p && styles.periodBtnActive]}
              onPress={() => setPeriod(p)}
            >
              <Text style={period === p ? styles.periodTextActive : styles.periodText}>
                {p.toUpperCase()}
              </Text>
            </Pressable>
          ))}
        </View>

        {status ? <Text style={styles.errText}>{status}</Text> : null}

        {report ? (
          <View style={styles.card}>
            <Text style={styles.metricTitle}>Net Sales: ₹{report.netSales.toFixed(2)}</Text>
            <Text style={styles.meta}>
              Invoices: {report.invoiceCount} · Est. Profit: ₹{report.estimatedProfit.toFixed(2)} ({report.profitMarginPercent}%)
            </Text>
            <Text style={styles.meta}>
              GST Total: ₹{report.gstSummary.totalTax.toFixed(2)} (CGST ₹{report.gstSummary.cgst} / SGST ₹{report.gstSummary.sgst} / IGST ₹{report.gstSummary.igst})
            </Text>
            <Text style={styles.meta}>
              Cash ₹{report.paymentBreakdown.cash} · UPI ₹{report.paymentBreakdown.upi} · Card ₹{report.paymentBreakdown.card} · Udhari ₹{report.paymentBreakdown.udhari}
            </Text>
          </View>
        ) : null}

        <View style={styles.exportRow}>
          <Pressable style={styles.exportBtn} onPress={() => exportFile('csv')}>
            <Text style={styles.exportText}>Export CSV</Text>
          </Pressable>
          <Pressable style={styles.exportBtn} onPress={() => exportFile('pdf')}>
            <Text style={styles.exportText}>Export PDF</Text>
          </Pressable>
        </View>
      </ScrollView>
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#F8FAFC' },
  headerRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14 },
  heading: { fontSize: 20, fontWeight: '700', color: '#0F172A' },
  sub: { fontSize: 12, color: '#64748B' },
  logoutBtn: { minHeight: 40, paddingHorizontal: 12, justifyContent: 'center', backgroundColor: '#E2E8F0', borderRadius: 8 },
  logoutText: { fontSize: 12, fontWeight: '600', color: '#0F172A' },
  periodRow: { flexDirection: 'row', gap: 6, marginBottom: 14 },
  periodBtn: { flex: 1, minHeight: 40, borderRadius: 8, backgroundColor: '#E2E8F0', alignItems: 'center', justifyContent: 'center' },
  periodBtnActive: { backgroundColor: '#0F172A' },
  periodText: { fontSize: 11, fontWeight: '600', color: '#334155' },
  periodTextActive: { fontSize: 11, fontWeight: '600', color: '#FFFFFF' },
  errText: { color: '#DC2626', marginBottom: 10 },
  card: { backgroundColor: '#FFFFFF', borderRadius: 12, padding: 16, borderWidth: 1, borderColor: '#E2E8F0', marginBottom: 14 },
  metricTitle: { fontSize: 18, fontWeight: '700', color: '#0F172A', marginBottom: 8 },
  meta: { fontSize: 13, color: '#475569', marginTop: 4 },
  exportRow: { flexDirection: 'row', gap: 10 },
  exportBtn: { flex: 1, minHeight: 46, backgroundColor: '#0F172A', borderRadius: 10, alignItems: 'center', justifyContent: 'center' },
  exportText: { color: '#FFFFFF', fontWeight: '600' },
});
