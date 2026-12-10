import type { NextRequest } from "next/server";
import { apiResponse, forwardApi } from "@/services/api-proxy";

async function cart(request: NextRequest, { params }: { params: Promise<{ path?: string[] }> }) {
  const { path = [] } = await params;
  const [action, variant] = path;
  const root = path.length === 0 && ["GET", "DELETE"].includes(request.method);
  const collection = path.length === 1 && ["items", "merge"].includes(action) && request.method === "POST";
  const line = path.length === 2 && action === "items" && /^[^/\\\p{Cc}]{1,128}$/u.test(variant) &&
    variant !== "." && variant !== ".." && ["PATCH", "DELETE"].includes(request.method);
  if (!root && !collection && !line) return apiResponse(404, "Nicht gefunden.");
  // A guest can use the local cart even when the catalogue runs without a backend.
  if (!request.cookies.has("sajed.auth")) return apiResponse(401, "Bitte melden Sie sich an.");
  const suffix = path.map(encodeURIComponent).join("/");
  return forwardApi(request, suffix ? `/api/cart/${suffix}` : "/api/cart");
}

export { cart as GET, cart as POST, cart as PATCH, cart as DELETE };
