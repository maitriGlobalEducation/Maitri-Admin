import mongoose, { Schema, type Model } from "mongoose";

export type LeadActivityType = "MESSAGE_SENT" | "STATUS_CHANGED";

export type ContactChannel = "WHATSAPP" | "SMS" | "EMAIL";

export type ActivityLeadStatus =
  | "new"
  | "contacted"
  | "qualified"
  | "converted"
  | "lost";

export interface LeadActivityDocument extends mongoose.Document {
  leadId: mongoose.Types.ObjectId;
  performedBy: mongoose.Types.ObjectId;

  type: LeadActivityType;

  // Contact activity
  channel?: ContactChannel;

  // Status change activity
  previousStatus?: ActivityLeadStatus;
  newStatus?: ActivityLeadStatus;

  createdAt: Date;
}

const LeadActivitySchema = new Schema<LeadActivityDocument>(
  {
    leadId: {
      type: Schema.Types.ObjectId,
      ref: "Lead",
      required: true,
    },

    performedBy: {
      type: Schema.Types.ObjectId,
      ref: "Admin",
      required: true,
    },

    type: {
      type: String,
      enum: ["MESSAGE_SENT", "STATUS_CHANGED"],
      required: true,
    },

    channel: {
      type: String,
      enum: ["WHATSAPP", "SMS", "EMAIL"],
    },

    previousStatus: {
      type: String,
      enum: ["new", "contacted", "qualified", "converted", "lost"],
    },

    newStatus: {
      type: String,
      enum: ["new", "contacted", "qualified", "converted", "lost"],
    },
  },
  {
    timestamps: {
      createdAt: true,
      updatedAt: false,
    },
    collection: "lead_activities",
  },
);

// Optimized for fetching one lead's activity history.
LeadActivitySchema.index({ leadId: 1, createdAt: -1 });

const LeadActivity: Model<LeadActivityDocument> =
  (mongoose.models.LeadActivity as Model<LeadActivityDocument> | undefined) ??
  mongoose.model<LeadActivityDocument>("LeadActivity", LeadActivitySchema);

export default LeadActivity;
