import { CameraView, useCameraPermissions } from 'expo-camera';
import * as Print from 'expo-print';
import * as Sharing from 'expo-sharing';
import React, { useEffect, useState } from 'react';
import {
  FlatList,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { apiRequest } from '../api/client';

interface GarmentItem {
  _id: string;
  sku: string;
  barcode?: string;
  name: string;
  category: string;
  size: string;
  color: string;
  gstRate: number;
  sellingPrice: number;
  quantity: number;
}

interface CartLine {
  garment: GarmentItem;
  quantity: number;
  itemDiscount: number;
}

interface CustomerOption {
  _id: string;
  name: string;
  phone: string;
  udhariBalance: number;
}

function escapeHtml(raw: string): string {
  return raw
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export const PosBillingScreen: React.FC = () => {
  const [query, setQuery] = useState('');
  const [garments, setGarments] = useState<GarmentItem[]>([]);
  const [customers, setCustomers] = useState<CustomerOption[]>([]);
  const [selectedCustomer, setSelectedCustomer] = useState<CustomerOption | null>(null);
  const [cart, setCart] = useState<CartLine[]>([]);
  const [billDiscount, setBillDiscount] = useState('0');
  const [taxType, setTaxType] = useState<'INTRA_STATE' | 'INTER_STATE'>('INTRA_STATE');
  const [paymentMode, setPaymentMode] = useState<'CASH' | 'UPI' | 'CARD' | 'SPLIT' | 'UDHARI'>('UPI');
  const [splitCash, setSplitCash] = useState('0');
  const [splitUpi, setSplitUpi] = useState('0');
  const [splitCard, setSplitCard] = useState('0');
  const [splitUdhari, setSplitUdhari] = useState('0');
  const [scannerOpen, setScannerOpen] = useState(false);
  const [permission, requestPermission] = useCameraPermissions();
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [refreshing, setRefreshing] = useState(false);

  const loadCatalog = async (q = '') => {
    try {
      const [gRes, cRes] = await Promise.all([
        apiRequest<{ items: GarmentItem[] }>(`/garments?q=${encodeURIComponent(q)}`),
        apiRequest<{ customers: CustomerOption[] }>('/customers'),
      ]);
      setGarments(gRes.items);
      setCustomers(cRes.customers);
    } catch (err) {
      setStatusMsg(err instanceof Error ? err.message : 'Failed to load catalog');
    }
  };

  useEffect(() => {
    loadCatalog();
  }, []);

  const addToCart = (garment: GarmentItem) => {
    if (garment.quantity <= 0) {
      setStatusMsg(`${garment.name} (${garment.size}) is out of stock.`);
      return;
    }
    setCart((prev) => {
      const existing = prev.find((l) => l.garment._id === garment._id);
      if (existing) {
        if (existing.quantity >= garment.quantity) return prev;
        return prev.map((l) =>
          l.garment._id === garment._id ? { ...l, quantity: l.quantity + 1 } : l
        );
      }
      return [...prev, { garment, quantity: 1, itemDiscount: 0 }];
    });
    setStatusMsg(null);
  };

  const handleScanBarcode = async (code: string) => {
    setScannerOpen(false);
    try {
      const res = await apiRequest<{ garment: GarmentItem }>(
        `/garments/lookup/${encodeURIComponent(code)}`
      );
      addToCart(res.garment);
    } catch (err) {
      setStatusMsg(err instanceof Error ? err.message : 'Scanned code not found');
    }
  };

  const openScanner = async () => {
    if (!permission?.granted) {
      const res = await requestPermission();
      if (!res.granted) {
        setStatusMsg('Camera permission is required to scan garment barcodes.');
        return;
      }
    }
    setScannerOpen(true);
  };

  const subtotal = cart.reduce((s, l) => s + l.garment.sellingPrice * l.quantity, 0);
  const disc = Math.min(Number(billDiscount) || 0, subtotal);
  const grandTotal = Math.max(0, Math.round(subtotal - disc));

  const handleCheckout = async () => {
    if (cart.length === 0) return;
    setSubmitting(true);
    setStatusMsg(null);

    const paymentBreakdown =
      paymentMode === 'SPLIT'
        ? {
            cash: Number(splitCash) || 0,
            upi: Number(splitUpi) || 0,
            card: Number(splitCard) || 0,
            udhari: Number(splitUdhari) || 0,
          }
        : {
            cash: paymentMode === 'CASH' ? grandTotal : 0,
            upi: paymentMode === 'UPI' ? grandTotal : 0,
            card: paymentMode === 'CARD' ? grandTotal : 0,
            udhari: paymentMode === 'UDHARI' ? grandTotal : 0,
          };

    try {
      const res = await apiRequest<{
        invoice: {
          invoiceNumber: string;
          customerName: string;
          grandTotal: number;
          totalCgst: number;
          totalSgst: number;
          totalIgst: number;
          items: Array<{ name: string; size: string; quantity: number; lineTotal: number }>;
        };
      }>('/billing', {
        method: 'POST',
        body: JSON.stringify({
          customerId: selectedCustomer?._id,
          taxType,
          taxInclusive: true,
          billDiscount: disc,
          paymentMode,
          paymentBreakdown,
          items: cart.map((l) => ({
            garmentId: l.garment._id,
            quantity: l.quantity,
            itemDiscount: l.itemDiscount,
          })),
        }),
      });

      const inv = res.invoice;
      const html = `
        <html><body style="font-family:sans-serif;padding:16px;">
          <h2>VastraFlow Garments — Invoice ${escapeHtml(inv.invoiceNumber)}</h2>
          <p>Customer: ${escapeHtml(inv.customerName)}</p>
          <hr/>
          ${inv.items
            .map(
              (it) =>
                `<div>${escapeHtml(it.name)} (${escapeHtml(it.size)}) x${it.quantity} — ₹${it.lineTotal.toFixed(2)}</div>`
            )
            .join('')}
          <hr/>
          <p>CGST: ₹${inv.totalCgst.toFixed(2)} | SGST: ₹${inv.totalSgst.toFixed(2)} | IGST: ₹${inv.totalIgst.toFixed(2)}</p>
          <h3>Grand Total: ₹${inv.grandTotal.toFixed(2)}</h3>
        </body></html>
      `;

      const { uri } = await Print.printToFileAsync({ html });
      if (await Sharing.isAvailableAsync()) {
        await Sharing.shareAsync(uri);
      }

      setCart([]);
      setBillDiscount('0');
      setStatusMsg(`Invoice ${inv.invoiceNumber} created (₹${inv.grandTotal}).`);
      await loadCatalog(query);
    } catch (err) {
      setStatusMsg(err instanceof Error ? err.message : 'Checkout failed');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <SafeAreaView style={styles.container} edges={["top"]}>
      <View style={styles.searchRow}>
        <TextInput
          style={styles.searchInput}
          placeholder="Search SKU, garment, color..."
          value={query}
          onChangeText={(txt) => {
            setQuery(txt);
            loadCatalog(txt);
          }}
        />
        <Pressable style={styles.scanBtn} onPress={openScanner}>
          <Text style={styles.scanBtnText}>Scan</Text>
        </Pressable>
      </View>

      {statusMsg ? <Text style={styles.statusBanner}>{statusMsg}</Text> : null}

      <FlatList
        data={garments}
        keyExtractor={(item) => item._id}
        style={styles.list}
        contentContainerStyle={{ paddingHorizontal: 12, paddingBottom: 16 }}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={true}
        refreshing={refreshing}
        onRefresh={async () => {
          setRefreshing(true);
          await loadCatalog(query);
          setRefreshing(false);
        }}
        renderItem={({ item }) => (
          <Pressable style={styles.garmentRow} onPress={() => addToCart(item)}>
            <View style={{ flex: 1 }}>
              <Text style={styles.garmentTitle}>
                {item.name} ({item.size})
              </Text>
              <Text style={styles.garmentMeta}>
                {item.sku} · {item.color} · Stock: {item.quantity} · GST{" "}
                {item.gstRate}%
              </Text>
            </View>
            <Text style={styles.priceText}>₹{item.sellingPrice}</Text>
          </Pressable>
        )}
      />

      <View style={styles.checkoutSheet}>
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          style={styles.chipRow}
        >
          <Pressable
            style={[
              styles.modeChip,
              !selectedCustomer && styles.modeChipActive,
            ]}
            onPress={() => setSelectedCustomer(null)}
          >
            <Text
              style={
                !selectedCustomer ? styles.modeTextActive : styles.modeText
              }
            >
              Walk-in
            </Text>
          </Pressable>
          {customers.slice(0, 8).map((c) => (
            <Pressable
              key={c._id}
              style={[
                styles.modeChip,
                selectedCustomer?._id === c._id && styles.modeChipActive,
              ]}
              onPress={() => setSelectedCustomer(c)}
            >
              <Text
                style={
                  selectedCustomer?._id === c._id
                    ? styles.modeTextActive
                    : styles.modeText
                }
              >
                {c.name}
              </Text>
            </Pressable>
          ))}
        </ScrollView>

        <View style={styles.modeRow}>
          {(["UPI", "CASH", "CARD", "UDHARI", "SPLIT"] as const).map((m) => (
            <Pressable
              key={m}
              style={[
                styles.modeChip,
                paymentMode === m && styles.modeChipActive,
              ]}
              onPress={() => setPaymentMode(m)}
            >
              <Text
                style={
                  paymentMode === m ? styles.modeTextActive : styles.modeText
                }
              >
                {m}
              </Text>
            </Pressable>
          ))}
        </View>

        {paymentMode === "SPLIT" ? (
          <View style={styles.splitRow}>
            <TextInput
              style={styles.splitInput}
              keyboardType="numeric"
              value={splitCash}
              onChangeText={setSplitCash}
              placeholder="Cash"
            />
            <TextInput
              style={styles.splitInput}
              keyboardType="numeric"
              value={splitUpi}
              onChangeText={setSplitUpi}
              placeholder="UPI"
            />
            <TextInput
              style={styles.splitInput}
              keyboardType="numeric"
              value={splitCard}
              onChangeText={setSplitCard}
              placeholder="Card"
            />
            <TextInput
              style={styles.splitInput}
              keyboardType="numeric"
              value={splitUdhari}
              onChangeText={setSplitUdhari}
              placeholder="Udhari"
            />
          </View>
        ) : null}

        <View style={styles.summaryRow}>
          <Pressable
            style={styles.taxToggle}
            onPress={() =>
              setTaxType((t) =>
                t === "INTRA_STATE" ? "INTER_STATE" : "INTRA_STATE",
              )
            }
          >
            <Text style={styles.taxToggleText}>
              {taxType === "INTRA_STATE" ? "CGST+SGST" : "IGST"}
            </Text>
          </Pressable>
          <TextInput
            style={styles.discountInput}
            keyboardType="numeric"
            value={billDiscount}
            onChangeText={setBillDiscount}
            placeholder="Disc ₹"
          />
          <Pressable
            style={[
              styles.payBtn,
              (cart.length === 0 || submitting) && styles.payBtnDisabled,
            ]}
            onPress={handleCheckout}
            disabled={cart.length === 0 || submitting}
          >
            <Text style={styles.payBtnText}>
              {submitting
                ? "Billing..."
                : `Bill ₹${grandTotal} (${cart.reduce((s, l) => s + l.quantity, 0)})`}
            </Text>
          </Pressable>
        </View>
      </View>

      <Modal visible={scannerOpen} animationType="slide">
        <SafeAreaView style={{ flex: 1, backgroundColor: "#000" }}>
          <CameraView
            style={{ flex: 1 }}
            barcodeScannerSettings={{
              barcodeTypes: ["ean13", "ean8", "code128", "qr"],
            }}
            onBarcodeScanned={(result) => handleScanBarcode(result.data)}
          />
          <Pressable
            style={styles.closeScanner}
            onPress={() => setScannerOpen(false)}
          >
            <Text style={{ color: "#FFF", fontWeight: "600", fontSize: 16 }}>
              Close Scanner
            </Text>
          </Pressable>
        </SafeAreaView>
      </Modal>
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#F8FAFC' },
  searchRow: { flexDirection: 'row', gap: 8, padding: 12 },
  searchInput: {
    flex: 1,
    minHeight: 44,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#CBD5E1',
    borderRadius: 10,
    paddingHorizontal: 12,
  },
  scanBtn: {
    minHeight: 44,
    minWidth: 72,
    backgroundColor: '#0F172A',
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  scanBtnText: { color: '#FFFFFF', fontWeight: '600' },
  statusBanner: { paddingHorizontal: 12, paddingBottom: 8, color: '#0369A1', fontSize: 13 },
  list: { flex: 1, paddingHorizontal: 12 },
  garmentRow: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FFFFFF',
    padding: 12,
    borderRadius: 12,
    marginBottom: 8,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    minHeight: 58,
  },
  garmentTitle: { fontSize: 15, fontWeight: '600', color: '#0F172A' },
  garmentMeta: { fontSize: 12, color: '#64748B', marginTop: 2 },
  priceText: { fontSize: 15, fontWeight: '700', color: '#0F172A', marginLeft: 8 },
  checkoutSheet: {
    backgroundColor: '#FFFFFF',
    borderTopWidth: 1,
    borderColor: '#E2E8F0',
    padding: 12,
  },
  chipRow: { marginBottom: 8 },
  modeRow: { flexDirection: 'row', gap: 6, marginBottom: 8, flexWrap: 'wrap' },
  modeChip: {
    minHeight: 36,
    paddingHorizontal: 12,
    borderRadius: 8,
    backgroundColor: '#F1F5F9',
    justifyContent: 'center',
    marginRight: 6,
  },
  modeChipActive: { backgroundColor: '#0F172A' },
  modeText: { fontSize: 12, fontWeight: '600', color: '#334155' },
  modeTextActive: { fontSize: 12, fontWeight: '600', color: '#FFFFFF' },
  splitRow: { flexDirection: 'row', gap: 6, marginBottom: 8 },
  splitInput: {
    flex: 1,
    minHeight: 40,
    borderWidth: 1,
    borderColor: '#CBD5E1',
    borderRadius: 8,
    paddingHorizontal: 8,
  },
  summaryRow: { flexDirection: 'row', gap: 8, alignItems: 'center' },
  taxToggle: {
    minHeight: 46,
    paddingHorizontal: 10,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#CBD5E1',
    justifyContent: 'center',
  },
  taxToggleText: { fontSize: 12, fontWeight: '600', color: '#0F172A' },
  discountInput: {
    width: 72,
    minHeight: 46,
    borderWidth: 1,
    borderColor: '#CBD5E1',
    borderRadius: 10,
    paddingHorizontal: 10,
  },
  payBtn: {
    flex: 1,
    minHeight: 46,
    backgroundColor: '#0F172A',
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  payBtnDisabled: { opacity: 0.45 },
  payBtnText: { color: '#FFFFFF', fontWeight: '700', fontSize: 15 },
  closeScanner: {
    minHeight: 54,
    backgroundColor: '#0F172A',
    alignItems: 'center',
    justifyContent: 'center',
  },
});
