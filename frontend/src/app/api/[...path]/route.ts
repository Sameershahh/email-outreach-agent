import { NextRequest, NextResponse } from "next/server";

const BACKEND_URL = process.env.NEXT_PUBLIC_API_URL || "";

async function proxyRequest(req: NextRequest, path: string) {
  const url = `${BACKEND_URL}/api/${path}`;

  const headers = new Headers();
  req.headers.forEach((value, key) => {
    if (key === "host") return;
    headers.set(key, value);
  });

  const init: RequestInit = {
    method: req.method,
    headers,
    redirect: "manual",
  };

  if (req.method !== "GET" && req.method !== "HEAD") {
    init.body = await req.arrayBuffer();
  }

  const backendRes = await fetch(url, init);

  const resHeaders = new Headers();
  backendRes.headers.forEach((value, key) => {
    if (key === "transfer-encoding") return;
    resHeaders.set(key, value);
  });

  const body = await backendRes.arrayBuffer();

  return new NextResponse(body, {
    status: backendRes.status,
    statusText: backendRes.statusText,
    headers: resHeaders,
  });
}

export async function GET(req: NextRequest, { params }: { params: { path: string[] } }) {
  const path = (params.path || []).join("/");
  return proxyRequest(req, path);
}

export async function POST(req: NextRequest, { params }: { params: { path: string[] } }) {
  const path = (params.path || []).join("/");
  return proxyRequest(req, path);
}

export async function PATCH(req: NextRequest, { params }: { params: { path: string[] } }) {
  const path = (params.path || []).join("/");
  return proxyRequest(req, path);
}

export async function DELETE(req: NextRequest, { params }: { params: { path: string[] } }) {
  const path = (params.path || []).join("/");
  return proxyRequest(req, path);
}

export async function PUT(req: NextRequest, { params }: { params: { path: string[] } }) {
  const path = (params.path || []).join("/");
  return proxyRequest(req, path);
}
