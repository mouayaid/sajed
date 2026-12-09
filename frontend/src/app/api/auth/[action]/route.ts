import { NextRequest, NextResponse } from "next/server";

function backendOrigin() {
  return process.env.SAJED_API_URL ?? process.env.SAJED_CATALOGUE_API_URL?.replace(/\/api\/catalogue\/?$/, "") ?? "http://localhost:5226";
}

export async function GET(request: NextRequest, context: { params: Promise<{ action: string }> }) {
  return forward(request, await context.params);
}

export async function POST(request: NextRequest, context: { params: Promise<{ action: string }> }) {
  return forward(request, await context.params);
}

async function forward(request: NextRequest, { action }: { action: string }) {
  if (!/^[a-z-]+$/.test(action)) return NextResponse.json({ message: "Nicht gefunden." }, { status: 404 });
  const response = await fetch(`${backendOrigin()}/api/auth/${action}`, {
    method: request.method,
    headers: {
      "content-type": request.headers.get("content-type") ?? "application/json",
      cookie: request.headers.get("cookie") ?? "",
      ...(request.headers.get("x-csrf-token") ? { "x-csrf-token": request.headers.get("x-csrf-token")! } : {}),
      "x-sajed-auth-proxy": "1",
    },
    body: request.method === "GET" ? undefined : await request.text(),
    cache: "no-store",
  });
  const result = new NextResponse(response.body, { status: response.status, headers: { "content-type": response.headers.get("content-type") ?? "application/json", "cache-control": "no-store" } });
  const setCookie = response.headers.getSetCookie?.() ?? [];
  for (const cookie of setCookie) result.headers.append("set-cookie", cookie.replace(/Domain=[^;]+;?\s*/i, ""));
  return result;
}
