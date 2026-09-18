import { NextRequest, NextResponse } from "next/server";

const BACKEND_URL = process.env.NEXT_PUBLIC_API_URL || "";

async function proxyToBackend(req: NextRequest, subpath: string = "") {
  const cookieHeader = req.headers.get("cookie") || "";
  const authHeader = req.headers.get("authorization") || "";

  const headers: Record<string, string> = {};
  if (cookieHeader) headers["cookie"] = cookieHeader;
  if (authHeader) headers["authorization"] = authHeader;

  const url = `${BACKEND_URL}/api/assets${subpath ? "/" + subpath : ""}${req.nextUrl.search}`;
  const init: RequestInit = {
    method: req.method,
    headers,
    redirect: "manual",
  };

  if (req.method !== "GET" && req.method !== "HEAD") {
    init.body = await req.arrayBuffer();
    const contentType = req.headers.get("content-type");
    if (contentType) headers["content-type"] = contentType;
  }

  const backendRes = await fetch(url, init);
  const body = await backendRes.arrayBuffer();

  const resHeaders = new Headers();
  backendRes.headers.forEach((value, key) => {
    if (key === "transfer-encoding") return;
    resHeaders.set(key, value);
  });

  return new NextResponse(body, {
    status: backendRes.status,
    headers: resHeaders,
  });
}

export async function GET(req: NextRequest) {
  return proxyToBackend(req);
}

export async function POST(req: NextRequest) {
  return proxyToBackend(req);
}
