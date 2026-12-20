import 'dotenv/config';
import mongoose from 'mongoose';
import { connectDatabase, disconnectDatabase } from '../config/connection.js';

async function applyCollectionValidators(): Promise<void> {
  await connectDatabase();
  const db = mongoose.connection.db;
  if (!db) {
    throw new Error('Database handle unavailable');
  }

  const validators: Record<string, object> = {
    garments: {
      $jsonSchema: {
        bsonType: 'object',
        required: ['sku', 'name', 'category', 'size', 'purchasePrice', 'sellingPrice', 'quantity'],
        properties: {
          sku: { bsonType: 'string' },
          quantity: { bsonType: ['int', 'double', 'long'], minimum: 0 },
          purchasePrice: { bsonType: ['int', 'double', 'long'], minimum: 0 },
          sellingPrice: { bsonType: ['int', 'double', 'long'], minimum: 0 },
          gstRate: { enum: [0, 5, 12, 18] },
        },
      },
    },
    customers: {
      $jsonSchema: {
        bsonType: 'object',
        required: ['name', 'phone'],
        properties: {
          udhariBalance: { bsonType: ['int', 'double', 'long'], minimum: 0 },
          creditLimit: { bsonType: ['int', 'double', 'long'], minimum: 0 },
        },
      },
    },
    invoices: {
      $jsonSchema: {
        bsonType: 'object',
        required: ['invoiceNumber', 'grandTotal', 'paymentMode', 'status'],
        properties: {
          grandTotal: { bsonType: ['int', 'double', 'long'], minimum: 0 },
          paidAmount: { bsonType: ['int', 'double', 'long'], minimum: 0 },
          udhariAmount: { bsonType: ['int', 'double', 'long'], minimum: 0 },
        },
      },
    },
  };

  const existing = await db.listCollections().toArray();
  const existingNames = new Set(existing.map((c) => c.name));

  for (const [name, validator] of Object.entries(validators)) {
    if (!existingNames.has(name)) {
      await db.createCollection(name, { validator, validationLevel: 'moderate' });
    } else {
      await db.command({ collMod: name, validator, validationLevel: 'moderate' });
    }
    console.log(`Applied DB-level JSON schema validator on "${name}"`);
  }

  await disconnectDatabase();
}

applyCollectionValidators().catch((err) => {
  console.error('Migration failed:', err);
  process.exit(1);
});
