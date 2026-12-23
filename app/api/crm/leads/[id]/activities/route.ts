import { NextRequest, NextResponse } from "next/server";
import mongoose from "mongoose";

import { connectDB } from "@/lib/mongodb";
import { getAuthenticatedAdmin } from "@/lib/auth";
import { hasPermission } from "@/lib/permissions";

import Lead from "@/models/Lead";
import LeadActivity from "@/models/LeadActivity";
import { AdminRole } from "@/models/Admin";

interface RouteContext {
  params: Promise<{
    id: string;
  }>;
}

const validChannels = ["WHATSAPP", "SMS", "EMAIL"] as const;

type ContactChannel = (typeof validChannels)[number];

// Verify that the admin is allowed to access this particular lead.
async function canAccessLead(leadId: string, adminId: string, role: string) {
  const lead = await Lead.findById(leadId).select("_id assignedTo").lean();

  if (!lead) {
    return { allowed: false, notFound: true };
  }

  // Admins with view-all permission can access any lead.
  if (hasPermission(role as AdminRole, "crm:view-all-leads")) {
    return { allowed: true, notFound: false };
  }

  // Other admins can access only their assigned leads.
  const isAssignedToCurrentAdmin = lead.assignedTo?.toString() === adminId;

  return {
    allowed: isAssignedToCurrentAdmin,
    notFound: false,
  };
}

// GET: Fetch a lead's activity history.
export async function GET(request: NextRequest, { params }: RouteContext) {
  try {
    const currentAdmin = await getAuthenticatedAdmin();

    if (!currentAdmin) {
      return NextResponse.json(
        { success: false, message: "Unauthorized." },
        { status: 401 },
      );
    }

    if (!hasPermission(currentAdmin.role, "crm:access")) {
      return NextResponse.json(
        { success: false, message: "CRM access denied." },
        { status: 403 },
      );
    }

    const { id } = await params;

    if (!mongoose.isValidObjectId(id)) {
      return NextResponse.json(
        { success: false, message: "Invalid lead ID." },
        { status: 400 },
      );
    }

    await connectDB();

    const access = await canAccessLead(id, currentAdmin.id, currentAdmin.role);

    if (access.notFound) {
      return NextResponse.json(
        { success: false, message: "Lead not found." },
        { status: 404 },
      );
    }

    if (!access.allowed) {
      return NextResponse.json(
        { success: false, message: "You cannot access this lead." },
        { status: 403 },
      );
    }

    const searchParams = request.nextUrl.searchParams;

    const requestedPage = Number(searchParams.get("page")) || 1;
    const requestedLimit = Number(searchParams.get("limit")) || 25;

    const page = Math.max(1, requestedPage);
    const limit = Math.min(100, Math.max(1, requestedLimit));

    const activities = await LeadActivity.find({ leadId: id })
      .sort({ createdAt: -1, _id: -1 })
      .skip((page - 1) * limit)
      .limit(limit + 1)
      .populate("performedBy", "username")
      .lean();

    const hasMore = activities.length > limit;

    return NextResponse.json({
      success: true,
      data: {
        activities: activities.slice(0, limit),
        page,
        limit,
        hasMore,
      },
    });
  } catch (error) {
    console.error("Fetch lead activities error:", error);

    return NextResponse.json(
      {
        success: false,
        message: "Failed to fetch lead activities.",
      },
      { status: 500 },
    );
  }
}

// POST: Record a confirmed message sent.
export async function POST(request: NextRequest, { params }: RouteContext) {
  try {
    const currentAdmin = await getAuthenticatedAdmin();

    if (!currentAdmin) {
      return NextResponse.json(
        { success: false, message: "Unauthorized." },
        { status: 401 },
      );
    }

    if (!hasPermission(currentAdmin.role, "crm:access")) {
      return NextResponse.json(
        { success: false, message: "CRM access denied." },
        { status: 403 },
      );
    }

    const { id } = await params;

    if (!mongoose.isValidObjectId(id)) {
      return NextResponse.json(
        { success: false, message: "Invalid lead ID." },
        { status: 400 },
      );
    }

    let body: { channel?: unknown };

    try {
      body = await request.json();
    } catch {
      return NextResponse.json(
        { success: false, message: "Invalid request body." },
        { status: 400 },
      );
    }

    const channel = body?.channel;

    if (channel !== "WHATSAPP" && channel !== "SMS" && channel !== "EMAIL") {
      return NextResponse.json(
        { success: false, message: "Invalid contact channel." },
        { status: 400 },
      );
    }

    await connectDB();

    const access = await canAccessLead(id, currentAdmin.id, currentAdmin.role);

    if (access.notFound) {
      return NextResponse.json(
        { success: false, message: "Lead not found." },
        { status: 404 },
      );
    }

    if (!access.allowed) {
      return NextResponse.json(
        { success: false, message: "You cannot access this lead." },
        { status: 403 },
      );
    }

    const activity = await LeadActivity.create({
      leadId: new mongoose.Types.ObjectId(id),
      performedBy: new mongoose.Types.ObjectId(currentAdmin.id),
      type: "MESSAGE_SENT",
      channel,
    });

    return NextResponse.json(
      {
        success: true,
        message: "Contact activity recorded successfully.",
        data: activity,
      },
      { status: 201 },
    );
  } catch (error) {
    console.error("Create lead activity error:", error);

    return NextResponse.json(
      {
        success: false,
        message: "Failed to record contact activity.",
      },
      { status: 500 },
    );
  }
}
