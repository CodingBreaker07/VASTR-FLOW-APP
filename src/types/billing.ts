export type InvoiceTheme = 'classic' | 'modern' | 'thermal';
export type DocumentType = 'TAX_INVOICE' | 'BILL_OF_SUPPLY' | 'ESTIMATE' | 'CREDIT_NOTE';
export type PaymentMode = 'UPI' | 'CASH' | 'BANK' | 'CARD' | 'SPLIT';
export type PaymentStatus = 'PAID' | 'PARTIAL' | 'UNPAID';
export type PartyType = 'CUSTOMER' | 'SUPPLIER';
export type GstRate = 0 | 5 | 12 | 18;

export interface BusinessProfile {
  businessName: string;
  tagline: string;
  businessCategory: string;
  ownerName: string;
  phone: string;
  alternatePhone?: string;
  email: string;
  address: string;
  state: string;
  stateCode: string;
  gstin: string;
  panNumber?: string;
  udyamNumber?: string;
  upiId: string;
  upiQrImage?: string;
  useCustomUpiQr?: boolean;
  bankAccountHolder?: string;
  bankName: string;
  accountNo: string;
  ifsc: string;
  logoImage?: string;
  signatureImage?: string;
  invoicePrefix: string;
  defaultDueDays: number;
  defaultTerms: string;
  signatureLabel: string;
  defaultTheme: InvoiceTheme;
}

export interface Party {
  id: string;
  name: string;
  phone: string;
  type: PartyType;
  gstin?: string;
  address: string;
  state: string;
  stateCode: string;
  /** Positive = To Collect (Customer owes you / Udhari). Negative = To Pay (You owe supplier). */
  balance: number;
  creditLimit: number;
  totalVolume: number;
  lastActivityAt: string;
}

export interface InventoryItem {
  id: string;
  name: string;
  sku: string;
  barcode: string;
  category: string;
  brand: string;
  size: string;
  color: string;
  unit: 'PCS' | 'SET' | 'MTR' | 'BOX';
  hsnCode: string;
  gstRate: GstRate;
  purchasePrice: number;
  salePrice: number;
  mrp: number;
  stock: number;
  lowStockAlert: number;
}

export interface InvoiceLineItem {
  itemId?: string;
  name: string;
  sku: string;
  size: string;
  hsnCode: string;
  unit: string;
  qty: number;
  rate: number;
  purchasePrice: number;
  discountPercent: number;
  discountAmount: number;
  taxableValue: number;
  gstRate: GstRate;
  cgst: number;
  sgst: number;
  igst: number;
  amount: number;
}

export interface EInvoiceMeta {
  enabled: boolean;
  irn: string;
  ackNo: string;
  ackDate: string;
}

export interface Invoice {
  id: string;
  invoiceNumber: string;
  docType: DocumentType;
  invoiceDate: string;
  dueDate: string;
  partyId?: string;
  partyName: string;
  partyPhone?: string;
  partyAddress?: string;
  partyGstin?: string;
  placeOfSupply: string;
  placeOfSupplyCode: string;
  taxMode: 'INTRA_STATE' | 'INTER_STATE';
  taxInclusive: boolean;
  items: InvoiceLineItem[];
  additionalChargeLabel?: string;
  additionalChargeAmount: number;
  overallDiscount: number;
  subtotal: number;
  taxableTotal: number;
  cgstTotal: number;
  sgstTotal: number;
  igstTotal: number;
  roundOff: number;
  grandTotal: number;
  estimatedProfit: number;
  paymentStatus: PaymentStatus;
  paymentMode: PaymentMode;
  amountReceived: number;
  balanceDue: number;
  eInvoice: EInvoiceMeta;
  notes?: string;
  terms: string;
  theme: InvoiceTheme;
  createdAt: string;
}

export interface PaymentEntry {
  id: string;
  receiptNo: string;
  date: string;
  type: 'PAYMENT_IN' | 'PAYMENT_OUT';
  partyId: string;
  partyName: string;
  amount: number;
  mode: Exclude<PaymentMode, 'SPLIT'>;
  referenceNo?: string;
  note?: string;
  linkedInvoiceNo?: string;
}

export type GirviItemCategory =
  | 'Gold Jewellery'
  | 'Silver Jewellery'
  | 'Mobile / Electronics'
  | 'Watch / Accessories'
  | 'Vehicle / Papers'
  | 'Utensils / Metal'
  | 'Other';

export type GirviStatus = 'ACTIVE' | 'RELEASED' | 'OVERDUE';

export interface GirviPaymentRecord {
  id: string;
  date: string;
  amount: number;
  paymentFor: 'INTEREST' | 'PRINCIPAL' | 'FULL_SETTLEMENT';
  mode: Exclude<PaymentMode, 'SPLIT'>;
  note?: string;
}

export interface GirviRecord {
  id: string;
  girviNumber: string;
  startDate: string;
  dueDate: string;
  borrowerName: string;
  guardianName?: string;
  borrowerPhone: string;
  borrowerAddress: string;
  idProofType: 'Aadhaar' | 'PAN' | 'Voter ID' | 'Driving License' | 'Other';
  idProofNumber?: string;
  witnessName?: string;
  witnessPhone?: string;
  itemCategory: GirviItemCategory;
  itemName: string;
  itemDescription: string;
  purityOrModel?: string;
  grossWeightGrams?: number;
  netWeightGrams?: number;
  estimatedValue: number;
  packetLocation?: string;
  principalAmount: number;
  monthlyInterestRate: number;
  principalRepaid: number;
  interestPaid: number;
  status: GirviStatus;
  releasedDate?: string;
  itemPhotos: string[];
  borrowerPhoto?: string;
  thumbImprintImage?: string;
  biometricThumb?: {
    verified: boolean;
    verifiedAt: string;
    credentialId: string;
    method: 'MOBILE_FINGERPRINT';
  };
  borrowerSignatureImage?: string;
  payments: GirviPaymentRecord[];
  notes?: string;
  createdAt: string;
}

export interface StoreState {
  business: BusinessProfile;
  parties: Party[];
  items: InventoryItem[];
  invoices: Invoice[];
  payments: PaymentEntry[];
  girviRecords: GirviRecord[];
  nextInvoiceSeq: number;
  nextReceiptSeq: number;
  nextGirviSeq: number;
}
