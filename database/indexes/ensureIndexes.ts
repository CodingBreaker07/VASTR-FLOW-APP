import 'dotenv/config';
import { connectDatabase, disconnectDatabase } from '../config/connection.js';
import {
  AuditLogModel,
  CustomerModel,
  GarmentModel,
  InvoiceModel,
  LowStockAlertModel,
  StockMovementModel,
  StoreSettingsModel,
  UdhariEntryModel,
  UserModel,
} from '../models/index.js';

async function ensureAllIndexes(): Promise<void> {
  await connectDatabase();
  const models = [
    UserModel,
    GarmentModel,
    CustomerModel,
    InvoiceModel,
    UdhariEntryModel,
    StockMovementModel,
    LowStockAlertModel,
    AuditLogModel,
    StoreSettingsModel,
  ];

  for (const model of models) {
    await model.syncIndexes();
    console.log(`Synced indexes for ${model.modelName}`);
  }

  await disconnectDatabase();
}

ensureAllIndexes().catch((err) => {
  console.error('Failed to sync indexes:', err);
  process.exit(1);
});
