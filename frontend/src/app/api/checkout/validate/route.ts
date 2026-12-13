import type { NextRequest } from "next/server";
import { apiResponse, forwardApi } from "@/services/api-proxy";

export function POST(request: NextRequest) {
  if (!request.cookies.has("sajed.auth")) return apiResponse(401, "Bitte melden Sie sich an.");
  return forwardApi(request, "/api/checkout/validate");
}
