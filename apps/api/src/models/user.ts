import { Schema, model, type InferSchemaType, type HydratedDocument } from 'mongoose';
import { USER_TYPES } from '@umrah/shared';

const userSchema = new Schema(
  {
    name: { type: String, required: true, trim: true },
    mobile: { type: String, required: true, unique: true, trim: true },
    email: { type: String, trim: true, lowercase: true, sparse: true },
    passwordHash: { type: String, select: false },
    type: { type: String, enum: USER_TYPES, required: true, default: 'customer' },
    /** A built-in role (super_admin, sales, accounts, operations, content) or one made by Super Admin. */
    role: { type: String },
    status: { type: String, enum: ['active', 'blocked'], default: 'active' },
    lastLoginAt: Date,
  },
  { timestamps: true },
);

export type User = InferSchemaType<typeof userSchema>;
export type UserDoc = HydratedDocument<User>;
export const UserModel = model('User', userSchema);

const otpSchema = new Schema({
  mobile: { type: String, required: true, index: true },
  codeHash: { type: String, required: true },
  expiresAt: { type: Date, required: true },
  attempts: { type: Number, default: 0 },
});
otpSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });
export const OtpModel = model('Otp', otpSchema);
