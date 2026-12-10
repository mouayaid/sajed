import type { NextRequest } from "next/server";
import { apiResponse, forwardApi } from "@/services/api-proxy";

export async function GET(request: NextRequest, context: { params: Promise<{ action: string }> }) {
  return forward(request, await context.params);
}

export async function POST(request: NextRequest, context: { params: Promise<{ action: string }> }) {
  return forward(request, await context.params);
}

async function forward(request: NextRequest, { action }: { action: string }) {
  if (!/^[a-z-]+$/.test(action)) return apiResponse(404, "Nicht gefunden.");
  return forwardApi(request, `/api/auth/${action}`);
}
