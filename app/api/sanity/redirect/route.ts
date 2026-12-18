import { createClient } from "@sanity/client";
import {
  isValidSignature,
  SIGNATURE_HEADER_NAME,
} from "@sanity/webhook";
import { revalidateTag } from "next/cache";
import { NextRequest, NextResponse } from "next/server";
import {
  recordPostSlugChange,
  RedirectConflictError,
} from "@/lib/sanity-redirects";

export const maxDuration = 30;

interface SlugChangePayload {
  _id?: unknown;
  oldSlug?: unknown;
  newSlug?: unknown;
}

function isSlugChangePayload(value: unknown): value is SlugChangePayload {
  return typeof value === "object" && value !== null && "_id" in value;
}

export async function POST(request: NextRequest) {
  const secret = process.env.SANITY_REDIRECT_WEBHOOK_SECRET;
  const writeToken = process.env.SANITY_API_WRITE_TOKEN;

  if (!secret || !writeToken) {
    console.error("Sanity redirect webhook is missing server configuration");
    return NextResponse.json(
      { message: "Sanity redirect webhook is not configured" },
      { status: 500 },
    );
  }

  const rawBody = await request.text();
  const signature = request.headers.get(SIGNATURE_HEADER_NAME);
  if (!signature || !(await isValidSignature(rawBody, signature, secret))) {
    return NextResponse.json({ message: "Invalid webhook signature" }, { status: 401 });
  }

  let payload: unknown;
  try {
    payload = JSON.parse(rawBody);
  } catch {
    return NextResponse.json({ message: "Invalid JSON payload" }, { status: 400 });
  }

  if (!isSlugChangePayload(payload) || typeof payload._id !== "string") {
    return NextResponse.json({ message: "Missing post document ID" }, { status: 400 });
  }

  if (typeof payload.oldSlug !== "string" || !payload.oldSlug) {
    return NextResponse.json({
      recorded: false,
      message: "No previous slug was provided",
    });
  }

  if (typeof payload.newSlug !== "string" || !payload.newSlug) {
    return NextResponse.json({
      recorded: false,
      message: "No destination slug was provided",
    });
  }

  const client = createClient({
    projectId: process.env.SANITY_PROJECT_ID || "2pzbpxyu",
    dataset: process.env.SANITY_DATASET || "production",
    apiVersion: "2025-08-15",
    useCdn: false,
    perspective: "published",
    token: writeToken,
  });

  try {
    const recorded = await recordPostSlugChange(
      client,
      payload._id,
      payload.oldSlug,
    );
    if (!recorded) {
      return NextResponse.json({
        recorded: false,
        message: "No published post was found; no redirect was created",
      });
    }
    revalidateTag("sanity-posts", { expire: 0 });
    revalidateTag("sanity-redirects", { expire: 0 });

    return NextResponse.json({ recorded: true });
  } catch (error) {
    if (error instanceof RedirectConflictError) {
      console.error("Sanity slug redirect conflict:", error.message);
      return NextResponse.json(
        { message: "Slug change conflicts with an existing post or redirect" },
        { status: 409 },
      );
    }

    console.error("Failed to record Sanity slug redirect:", error);
    return NextResponse.json(
      { message: "Failed to record Sanity slug redirect" },
      { status: 500 },
    );
  }
}
