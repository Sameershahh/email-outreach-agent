/**
 * Express-to-Next.js Adapter
 * Wraps Express routes to work inside Next.js API routes (serverless).
 * All business logic stays in the existing Express route files.
 */
import { NextRequest, NextResponse } from "next/server";

// Minimal Express-like types (no actual Express import needed)
interface ExpressRequest {
  method: string;
  url: string;
  path: string;
  headers: Record<string, string>;
  body?: any;
  query: Record<string, string>;
  params: Record<string, string>;
  cookies: Record<string, string>;
  userId?: string;
  get(header: string): string | undefined;
}

interface ExpressResponse {
  statusCode: number;
  setHeader(name: string, value: string): ExpressResponse;
  getHeader(name: string): string | undefined;
  status(code: number): ExpressResponse;
  json(data: any): ExpressResponse;
  send(data: any): ExpressResponse;
  end(data?: any): ExpressResponse;
  cookie(name: string, value: string, options?: any): ExpressResponse;
  redirect(url: string): ExpressResponse;
}

type ExpressNext = () => void;
type ExpressRoute = (req: ExpressRequest, res: ExpressResponse, next: ExpressNext) => void;

/**
 * Create a mock Express response that captures the output
 */
function createMockResponse(): { res: ExpressResponse; getBody: () => any; getHeaders: () => Record<string, string>; getStatusCode: () => number; getCookies: () => string[] } {
  let statusCode = 200;
  let body: any = null;
  const headers: Record<string, string> = {};
  const setCookies: string[] = [];

  const res: ExpressResponse = {
    statusCode,
    setHeader(name: string, value: string) {
      headers[name.toLowerCase()] = value;
      return res;
    },
    getHeader(name: string) {
      return headers[name.toLowerCase()];
    },
    status(code: number) {
      statusCode = code;
      res.statusCode = code;
      return res;
    },
    json(data: any) {
      body = data;
      return res;
    },
    send(data: any) {
      body = data;
      return res;
    },
    end(data?: any) {
      if (data) body = data;
      return res;
    },
    cookie(name: string, value: string, options?: any) {
      let cookieStr = `${name}=${value}`;
      if (options?.httpOnly) cookieStr += "; HttpOnly";
      if (options?.secure) cookieStr += "; Secure";
      if (options?.sameSite) cookieStr += `; SameSite=${options.sameSite}`;
      if (options?.path) cookieStr += `; Path=${options.path}`;
      if (options?.maxAge) cookieStr += `; Max-Age=${options.maxAge}`;
      setCookies.push(cookieStr);
      return res;
    },
    redirect(url: string) {
      statusCode = 302;
      headers["location"] = url;
      return res;
    },
  };

  return {
    res,
    getBody: () => body,
    getHeaders: () => headers,
    getStatusCode: () => statusCode,
    getCookies: () => setCookies,
  };
}

export type { ExpressRequest, ExpressResponse, ExpressNext, ExpressRoute };
export { createMockResponse };
