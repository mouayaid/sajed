import "server-only";

import { NextRequest, NextResponse } from "next/server";
import { orderLocation } from "@/lib/orders";

export function apiResponse(status: number, message: string) {
  return NextResponse.json({ message }, { status, headers: { "cache-control": "private, no-store" } });
}

export async function forwardApi(request: NextRequest, path: string) {
  const origin = process.env.SAJED_API_URL ?? process.env.SAJED_CATALOGUE_API_URL?.replace(/\/api\/catalogue\/?$/, "") ?? "http://localhost:5226";
  const headers = new Headers();
  for (const name of ["content-type", "cookie", "x-csrf-token", "idempotency-key", "x-expected-customer"]) {
    const value = request.headers.get(name);
    if (value) headers.set(name, value);
  }

  let response: Response;
  try {
    response = await fetch(`${origin.replace(/\/$/, "")}${path}`, {
      method: request.method,
      headers,
      body: request.method === "GET" ? undefined : await request.arrayBuffer(),
      cache: "no-store",
      redirect: "manual",
    });
  } catch {
    return apiResponse(502, "Der Server ist momentan nicht erreichbar.");
  }

  const result = new NextResponse(response.body, {
    status: response.status,
    headers: { "content-type": response.headers.get("content-type") ?? "application/json", "cache-control": "private, no-store" },
  });
  const location = path === "/api/orders" && response.status === 201 && response.headers.get("location");
  const localLocation = location && orderLocation(location, response.url);
  if (localLocation) result.headers.set("location", localLocation);
  for (const cookie of response.headers.getSetCookie()) {
    result.headers.append("set-cookie", cookie.replace(/;\s*Domain=[^;]+/i, ""));
  }
  return result;
}
