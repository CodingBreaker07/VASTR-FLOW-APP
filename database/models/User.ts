import mongoose, { Document, Model, Schema } from 'mongoose';

export type UserRole = 'OWNER' | 'MANAGER' | 'CASHIER';

export interface IRefreshTokenRecord {
  tokenHash: string;
  familyId: string;
  expiresAt: Date;
  revokedAt?: Date | null;
  deviceInfo?: string;
}

export interface IUser extends Document {
  name: string;
  email: string;
  phone: string;
  role: UserRole;
  passwordHash: string;
  isActive: boolean;
  failedLoginAttempts: number;
  lockUntil?: Date | null;
  lastLoginAt?: Date | null;
  expoPushTokens: string[];
  refreshTokens: IRefreshTokenRecord[];
  createdAt: Date;
  updatedAt: Date;
}

const RefreshTokenSchema = new Schema<IRefreshTokenRecord>(
  {
    tokenHash: { type: String, required: true },
    familyId: { type: String, required: true },
    expiresAt: { type: Date, required: true },
    revokedAt: { type: Date, default: null },
    deviceInfo: { type: String, maxlength: 160 },
  },
  { _id: false }
);

const UserSchema = new Schema<IUser>(
  {
    name: { type: String, required: true, trim: true, minlength: 2, maxlength: 80 },
    email: {
      type: String,
      required: true,
      unique: true,
      lowercase: true,
      trim: true,
      maxlength: 120,
    },
    phone: { type: String, required: true, trim: true, maxlength: 20 },
    role: {
      type: String,
      enum: ['OWNER', 'MANAGER', 'CASHIER'],
      default: 'CASHIER',
      required: true,
    },
    passwordHash: { type: String, required: true, select: false },
    isActive: { type: Boolean, default: true },
    failedLoginAttempts: { type: Number, default: 0, min: 0 },
    lockUntil: { type: Date, default: null },
    lastLoginAt: { type: Date, default: null },
    expoPushTokens: { type: [String], default: [] },
    refreshTokens: { type: [RefreshTokenSchema], default: [], select: false },
  },
  { timestamps: true }
);

export const UserModel: Model<IUser> =
  mongoose.models.User || mongoose.model<IUser>('User', UserSchema);
