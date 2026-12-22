import type { NextRequest } from "next/server";
import { isOrderNumber } from "@/lib/orders";
import { apiResponse, forwardApi } from "@/services/api-proxy";

export async function POST(request: NextRequest, { params }: RouteContext<"/api/orders/[orderNumber]/cancel">) {
  if (!request.cookies.has("sajed.auth")) return apiResponse(401, "Bitte melden Sie sich an.");
  const { orderNumber } = await params;
  if (!isOrderNumber(orderNumber)) return apiResponse(404, "Die Bestellung wurde nicht gefunden.");
  return forwardApi(request, `/api/orders/${orderNumber}/cancel`);
}
