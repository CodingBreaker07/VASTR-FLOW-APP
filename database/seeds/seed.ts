import 'dotenv/config';
import argon2 from 'argon2';
import { connectDatabase, disconnectDatabase } from '../config/connection.js';
import {
  CustomerModel,
  GarmentModel,
  InvoiceModel,
  LowStockAlertModel,
  StoreSettingsModel,
  UdhariEntryModel,
  UserModel,
} from '../models/index.js';

function daysAgo(days: number): Date {
  return new Date(Date.now() - days * 86_400_000);
}

async function seed(): Promise<void> {
  const ownerPassword = process.env.SEED_OWNER_PASSWORD;
  const staffPassword = process.env.SEED_STAFF_PASSWORD;
  const ownerEmail = process.env.SEED_OWNER_EMAIL || 'owner@vastraflow.local';
  const staffEmail = process.env.SEED_STAFF_EMAIL || 'cashier@vastraflow.local';

  if (!ownerPassword || ownerPassword.length < 10 || !staffPassword || staffPassword.length < 10) {
    throw new Error(
      'SEED_OWNER_PASSWORD and SEED_STAFF_PASSWORD (min 10 chars) must be set in environment before seeding.'
    );
  }

  await connectDatabase();

  await StoreSettingsModel.findOneAndUpdate(
    { storeKey: 'PRIMARY' },
    {
      storeName: 'VastraFlow Garments & Apparel',
      gstin: '27AABCV1234F1Z5',
      stateCode: '27',
      address: '42 Textile Market Road, Lower Parel, Mumbai 400013',
      phone: '+91 98200 11223',
      defaultLowStockThreshold: 5,
      categoryThresholds: {
        Shirts: 6,
        Kurtis: 5,
        Denim: 4,
        Kids: 5,
        Sarees: 3,
      },
      invoicePrefix: 'VF',
      nextInvoiceSeq: 1004,
      defaultUdhariDueDays: 15,
    },
    { upsert: true, new: true }
  );

  const ownerHash = await argon2.hash(ownerPassword, { type: argon2.argon2id });
  const staffHash = await argon2.hash(staffPassword, { type: argon2.argon2id });

  const owner = await UserModel.findOneAndUpdate(
    { email: ownerEmail },
    {
      name: 'Rajesh Sharma',
      email: ownerEmail,
      phone: '+91 98200 11223',
      role: 'OWNER',
      passwordHash: ownerHash,
      isActive: true,
    },
    { upsert: true, new: true }
  );

  await UserModel.findOneAndUpdate(
    { email: staffEmail },
    {
      name: 'Anita Verma',
      email: staffEmail,
      phone: '+91 98200 44556',
      role: 'CASHIER',
      passwordHash: staffHash,
      isActive: true,
    },
    { upsert: true, new: true }
  );

  const garmentsData = [
    {
      sku: 'VF-SHT-101-L',
      barcode: '8901234500101',
      name: 'Linen Mandarin Collar Shirt',
      category: 'Shirts',
      brand: 'LoomCraft',
      lotNumber: 'LOT-26-A1',
      size: 'L',
      color: 'Ivory White',
      design: 'Solid Slub Weave',
      hsnCode: '6205',
      gstRate: 12 as const,
      purchasePrice: 680,
      sellingPrice: 1299,
      mrp: 1499,
      quantity: 18,
      lowStockThreshold: 6,
    },
    {
      sku: 'VF-KRT-204-M',
      barcode: '8901234500204',
      name: 'Chanderi Embroidered Kurti',
      category: 'Kurtis',
      brand: 'NoorWeave',
      lotNumber: 'LOT-26-K4',
      size: 'M',
      color: 'Indigo Blue',
      design: 'Floral Zari Yoke',
      hsnCode: '6206',
      gstRate: 5 as const,
      purchasePrice: 540,
      sellingPrice: 995,
      mrp: 1195,
      quantity: 3,
      lowStockThreshold: 5,
    },
    {
      sku: 'VF-DNM-309-32',
      barcode: '8901234500309',
      name: 'Selvedge Tapered Denim',
      category: 'Denim',
      brand: 'IndigoMill',
      lotNumber: 'LOT-26-D2',
      size: '32',
      color: 'Raw Indigo',
      design: 'Stretch Rinse',
      hsnCode: '6203',
      gstRate: 12 as const,
      purchasePrice: 950,
      sellingPrice: 1799,
      mrp: 1999,
      quantity: 2,
      lowStockThreshold: 4,
    },
    {
      sku: 'VF-SRE-412-FS',
      barcode: '8901234500412',
      name: 'Kanjeevaram Silk Blend Saree',
      category: 'Sarees',
      brand: 'VastraHeritage',
      lotNumber: 'LOT-26-S8',
      size: 'Free Size',
      color: 'Crimson & Gold',
      design: 'Temple Zari Border',
      hsnCode: '5007',
      gstRate: 5 as const,
      purchasePrice: 2100,
      sellingPrice: 3490,
      mrp: 3990,
      quantity: 9,
      lowStockThreshold: 3,
    },
    {
      sku: 'VF-KID-505-S',
      barcode: '8901234500505',
      name: 'Organic Cotton Festive Kurta Set',
      category: 'Kids',
      brand: 'LittleLoom',
      lotNumber: 'LOT-26-C3',
      size: 'S',
      color: 'Saffron Ochre',
      design: 'Block Print',
      hsnCode: '6209',
      gstRate: 5 as const,
      purchasePrice: 380,
      sellingPrice: 749,
      mrp: 899,
      quantity: 14,
      lowStockThreshold: 5,
    },
  ];

  const garments = [];
  for (const g of garmentsData) {
    const doc = await GarmentModel.findOneAndUpdate({ sku: g.sku }, g, { upsert: true, new: true });
    garments.push(doc);
    if (doc.quantity <= doc.lowStockThreshold) {
      await LowStockAlertModel.findOneAndUpdate(
        { garmentId: doc._id, status: 'ACTIVE' },
        {
          garmentId: doc._id,
          sku: doc.sku,
          garmentName: doc.name,
          category: doc.category,
          size: doc.size,
          currentQty: doc.quantity,
          threshold: doc.lowStockThreshold,
          status: 'ACTIVE',
          notifiedAt: new Date(),
        },
        { upsert: true, new: true }
      );
    }
  }

  const customer1 = await CustomerModel.findOneAndUpdate(
    { phone: '+91 98111 22334' },
    {
      name: 'Meera Boutique Traders',
      phone: '+91 98111 22334',
      address: '18 MG Road, Pune 411001',
      gstin: '27AAACM9876K1Z2',
      stateCode: '27',
      udhariBalance: 6450,
      creditLimit: 30000,
      totalSpend: 18450,
      totalOrders: 4,
      lastPurchaseAt: daysAgo(40),
    },
    { upsert: true, new: true }
  );

  const customer2 = await CustomerModel.findOneAndUpdate(
    { phone: '+91 97654 33221' },
    {
      name: 'Karan Mehta',
      phone: '+91 97654 33221',
      address: 'Sector 14, Vashi, Navi Mumbai',
      stateCode: '27',
      udhariBalance: 2200,
      creditLimit: 15000,
      totalSpend: 7400,
      totalOrders: 2,
      lastPurchaseAt: daysAgo(22),
    },
    { upsert: true, new: true }
  );

  const existingInv = await InvoiceModel.findOne({ invoiceNumber: 'VF-1001' });
  if (!existingInv && garments[0] && garments[3]) {
    const inv1 = await InvoiceModel.create({
      invoiceNumber: 'VF-1001',
      type: 'SALE',
      customerId: customer1._id,
      customerName: customer1.name,
      customerPhone: customer1.phone,
      customerGstin: customer1.gstin,
      taxType: 'INTRA_STATE',
      items: [
        {
          garmentId: garments[3]._id,
          sku: garments[3].sku,
          name: garments[3].name,
          category: garments[3].category,
          size: garments[3].size,
          color: garments[3].color,
          hsnCode: garments[3].hsnCode,
          quantity: 2,
          purchasePrice: garments[3].purchasePrice,
          unitPrice: garments[3].sellingPrice,
          itemDiscount: 0,
          taxableValue: 6647.62,
          gstRate: 5,
          cgstAmount: 166.19,
          sgstAmount: 166.19,
          igstAmount: 0,
          lineTotal: 6980,
        },
      ],
      subtotal: 6980,
      itemDiscountTotal: 0,
      billDiscount: 0,
      taxableTotal: 6647.62,
      totalCgst: 166.19,
      totalSgst: 166.19,
      totalIgst: 0,
      roundOff: 0,
      grandTotal: 6980,
      estimatedProfit: 2447.62,
      paymentMode: 'SPLIT',
      paymentBreakdown: { cash: 530, upi: 0, card: 0, udhari: 6450 },
      paidAmount: 530,
      udhariAmount: 6450,
      udhariDueDate: daysAgo(35),
      status: 'PARTIAL',
      cashierId: owner._id,
      createdAt: daysAgo(50),
    });

    await UdhariEntryModel.create({
      customerId: customer1._id,
      invoiceId: inv1._id,
      type: 'DEBIT_SALE',
      amount: 6450,
      remainingDue: 6450,
      dueDate: daysAgo(35),
      status: 'OVERDUE',
      note: 'Credit balance from wholesale saree order',
      createdBy: owner._id,
      createdAt: daysAgo(50),
    });

    const inv2 = await InvoiceModel.create({
      invoiceNumber: 'VF-1002',
      type: 'SALE',
      customerId: customer2._id,
      customerName: customer2.name,
      customerPhone: customer2.phone,
      taxType: 'INTRA_STATE',
      items: [
        {
          garmentId: garments[0]._id,
          sku: garments[0].sku,
          name: garments[0].name,
          category: garments[0].category,
          size: garments[0].size,
          color: garments[0].color,
          hsnCode: garments[0].hsnCode,
          quantity: 2,
          purchasePrice: garments[0].purchasePrice,
          unitPrice: garments[0].sellingPrice,
          itemDiscount: 0,
          taxableValue: 2319.64,
          gstRate: 12,
          cgstAmount: 139.18,
          sgstAmount: 139.18,
          igstAmount: 0,
          lineTotal: 2598,
        },
      ],
      subtotal: 2598,
      itemDiscountTotal: 0,
      billDiscount: 0,
      taxableTotal: 2319.64,
      totalCgst: 139.18,
      totalSgst: 139.18,
      totalIgst: 0,
      roundOff: 0,
      grandTotal: 2598,
      estimatedProfit: 959.64,
      paymentMode: 'SPLIT',
      paymentBreakdown: { cash: 0, upi: 398, card: 0, udhari: 2200 },
      paidAmount: 398,
      udhariAmount: 2200,
      udhariDueDate: daysAgo(19),
      status: 'PARTIAL',
      cashierId: owner._id,
      createdAt: daysAgo(34),
    });

    await UdhariEntryModel.create({
      customerId: customer2._id,
      invoiceId: inv2._id,
      type: 'DEBIT_SALE',
      amount: 2200,
      remainingDue: 2200,
      dueDate: daysAgo(19),
      status: 'OVERDUE',
      note: 'Promised settlement on salary day',
      createdBy: owner._id,
      createdAt: daysAgo(34),
    });
  }

  console.log('Seed completed cleanly.');
  await disconnectDatabase();
}

seed().catch((err) => {
  console.error('Seed failed:', err);
  process.exit(1);
});
