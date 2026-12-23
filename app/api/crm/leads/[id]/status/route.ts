import { NextRequest, NextResponse } from "next/server";
import mongoose from "mongoose";
import Lead from "@/models/Lead";
import LeadActivity from "@/models/LeadActivity";
import { getAuthenticatedAdmin } from "@/lib/auth";
import { hasPermission } from "@/lib/permissions";
import { AdminRole } from "@/models/Admin";
import { connectDB } from "@/lib/mongodb";

const validStatuses = [
  "new",
  "contacted",
  "qualified",
  "converted",
  "lost",
] as const;

type LeadStatus = (typeof validStatuses)[number];

type RouteContext = {
  params: Promise<{ id: string }>;
};

export async function PATCH(request: NextRequest, { params }: RouteContext) {
  const admin = await getAuthenticatedAdmin();

  if (!admin) {
    return NextResponse.json(
      { success: false, message: "Authentication required." },
      { status: 401 },
    );
  }

  if (!hasPermission(admin.role as AdminRole, "crm:access")) {
    return NextResponse.json(
      {
        success: false,
        message: "You do not have permission to access the CRM.",
      },
      { status: 403 },
    );
  }

  const { id } = await params;

  if (!mongoose.Types.ObjectId.isValid(id)) {
    return NextResponse.json(
      { success: false, message: "Invalid lead ID." },
      { status: 400 },
    );
  }

  let body: { status?: unknown };

  try {
    body = await request.json();
  } catch {
    return NextResponse.json(
      { success: false, message: "Invalid request body." },
      { status: 400 },
    );
  }

  const requestedStatus = body.status;

  if (
    typeof requestedStatus !== "string" ||
    !validStatuses.includes(requestedStatus as LeadStatus)
  ) {
    return NextResponse.json(
      { success: false, message: "Invalid lead status." },
      { status: 400 },
    );
  }

  await connectDB();

  const lead = await Lead.findById(id).select("_id status assignedTo");

  if (!lead) {
    return NextResponse.json(
      { success: false, message: "Lead not found." },
      { status: 404 },
    );
  }

  const canViewAll = hasPermission(
    admin.role as AdminRole,
    "crm:view-all-leads",
  );

  const isAssignedToAdmin = lead.assignedTo?.toString() === admin.id;

  if (!canViewAll && !isAssignedToAdmin) {
    return NextResponse.json(
      { success: false, message: "You do not have access to this lead." },
      { status: 403 },
    );
  }

  const previousStatus = String(lead.status).toLowerCase() as LeadStatus;
  const newStatus = requestedStatus as LeadStatus;

  if (previousStatus === newStatus) {
    return NextResponse.json({
      success: true,
      message: "Lead status is already up to date.",
      data: { status: newStatus, unchanged: true },
    });
  }

  const session = await mongoose.startSession();

  try {
    await session.withTransaction(async () => {
      await Lead.updateOne(
        { _id: id, status: lead.status },
        { $set: { status: newStatus } },
        { session },
      );

      await LeadActivity.create(
        [
          {
            leadId: id,
            performedBy: admin.id,
            type: "STATUS_CHANGED",
            previousStatus,
            newStatus,
          },
        ],
        { session },
      );
    });
  } finally {
    await session.endSession();
  }

  return NextResponse.json({
    success: true,
    message: "Lead status updated successfully.",
    data: { status: newStatus },
  });
}
