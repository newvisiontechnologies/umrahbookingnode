import { Schema, model, Types } from 'mongoose';
import { AGENT_STATUSES } from '@umrah/shared';

const agentSchema = new Schema(
  {
    user: { type: Types.ObjectId, ref: 'User', required: true, unique: true },
    agencyName: { type: String, required: true },
    ownerName: { type: String, required: true },
    cnic: { type: String, required: true },
    phone: { type: String, required: true },
    email: String,
    city: { type: String, required: true },
    officeAddress: { type: String, required: true },
    licenceNo: { type: String, required: true },
    ntn: String,
    logo: String,
    documents: [{ name: String, file: String }],
    status: { type: String, enum: AGENT_STATUSES, default: 'pending', index: true },
    rejectReason: String,
    priceLevel: { type: Types.ObjectId, ref: 'PriceLevel' },
  },
  { timestamps: true },
);
export const AgentModel = model('Agent', agentSchema);

const priceLevelSchema = new Schema(
  { name: { type: String, required: true, unique: true }, isDefault: { type: Boolean, default: false } },
  { timestamps: true },
);
export const PriceLevelModel = model('PriceLevel', priceLevelSchema);
