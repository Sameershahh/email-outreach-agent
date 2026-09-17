/**
 * Catch-all API route that handles all backend requests.
 * Loads each route lazily — only the requested route module is imported.
 */
import { NextRequest, NextResponse } from "next/server";

type RouteLoader = () => Promise<{ default: any }>;

const LAZY_ROUTES: Record<string, RouteLoader> = {
  "/auth":      () => import("@/lib/backend/routes/auth"),
  "/gmail":     () => import("@/lib/backend/routes/gmail"),
  "/campaigns":  () => import("@/lib/backend/routes/campaigns"),
  "/templates":  () => import("@/lib/backend/routes/templates"),
  "/assets":     () => import("@/lib/backend/routes/assets"),
  "/leads/import": () => import("@/lib/backend/routes/leads-import"),
  "/leads":      () => import("@/lib/backend/routes/leads"),
  "/ai":         () => import("@/lib/backend/routes/ai"),
  "/analytics":  () => import("@/lib/backend/routes/analytics"),
  "/approvals":  () => import("@/lib/backend/routes/approvals"),
  "/followups":  () => import("@/lib/backend/routes/followups"),
  "/cron":       () => import("@/lib/backend/routes/cron"),
  "/emails":     () => import("@/lib/backend/routes/emails"),
};

async function fileToMulter(file: File): Promise<any> {
  const arrayBuffer = await file.arrayBuffer();
  const buffer = Buffer.from(arrayBuffer);
  return {
    fieldname: "file",
    originalname: file.name,
    encoding: "7bit",
    mimetype: file.type,
    size: file.size,
    buffer,
    destination: "",
    filename: file.name,
    path: "",
    stream: null,
  };
}

async function handler(req: NextRequest, { params }: { params: { path: string[] } }) {
  try {
    const pathSegments = params.path || [];
    const apiPath = "/" + pathSegments.join("/");

    let matchedPrefix = "";
    let loader: RouteLoader | null = null;

    // Find the matching route (longest prefix wins)
    for (const [prefix, routeLoader] of Object.entries(LAZY_ROUTES)) {
      if (apiPath === prefix || apiPath.startsWith(prefix + "/")) {
        if (prefix.length > matchedPrefix.length) {
          matchedPrefix = prefix;
          loader = routeLoader;
        }
      }
    }

    if (!loader) {
      return NextResponse.json({ error: `API route not found: ${apiPath}` }, { status: 404 });
    }

    // Lazily import ONLY the needed route module
    let matchedRouter: any;
    try {
      const mod = await loader();
      matchedRouter = mod.default;
    } catch (importErr: any) {
      console.error(`[API] Failed to load route module for ${matchedPrefix}:`, importErr.message);
      return NextResponse.json({ error: "Internal server error" }, { status: 500 });
    }

    // Parse request body
    let body: any = undefined;
    const contentType = req.headers.get("content-type") || "";

    if (req.method !== "GET" && req.method !== "HEAD") {
      try {
        if (contentType.includes("multipart/form-data")) {
          const formData = await req.formData();
          const parsed: Record<string, any> = {};
          const fileEntries: [string, File][] = [];

          formData.forEach((value, key) => {
            if (value instanceof File) {
              fileEntries.push([key, value]);
            } else {
              parsed[key] = value;
            }
          });

          for (const [key, file] of fileEntries) {
            parsed[key] = await fileToMulter(file);
            if (key === "file") {
              parsed._multerFile = parsed[key];
            }
          }

          body = parsed;
        } else if (contentType.includes("application/json")) {
          body = await req.json();
        } else if (contentType.includes("application/x-www-form-urlencoded")) {
          const text = await req.text();
          body = Object.fromEntries(new URLSearchParams(text));
        } else {
          const text = await req.text();
          body = text || undefined;
        }
      } catch {
        body = undefined;
      }
    }

    // Parse cookies
    const cookieHeader = req.headers.get("cookie") || "";
    const cookies: Record<string, string> = {};
    cookieHeader.split(";").forEach((c) => {
      const [key, ...val] = c.split("=");
      if (key) cookies[key.trim()] = val.join("=").trim();
    });

    // Parse query params
    const url = new URL(req.url);
    const query: Record<string, string> = {};
    url.searchParams.forEach((v, k) => { query[k] = v; });

    const relativePath = apiPath.slice(matchedPrefix.length) || "/";
    const relativeSegments = relativePath.split("/").filter(Boolean);

    const headers: Record<string, string> = {};
    req.headers.forEach((v, k) => { headers[k] = v; });

    // Build mock Express request
    const mockReq: any = {
      method: req.method,
      url: apiPath,
      path: apiPath,
      headers,
      body,
      query,
      params: {},
      cookies,
      userId: undefined,
      _read() {},
      get(header: string) { return headers[header.toLowerCase()]; },
    };

    if (body?._multerFile) {
      mockReq.file = body._multerFile;
      delete body._multerFile;
    }

    // Extract params for dynamic routes
    if (relativeSegments.length > 0) {
      if (matchedPrefix === "/leads" && relativeSegments.length === 1 && relativeSegments[0] !== "batch-delete" && relativeSegments[0] !== "import") {
        mockReq.params.id = relativeSegments[0];
      } else if (matchedPrefix === "/campaigns" && relativeSegments.length === 1) {
        mockReq.params.id = relativeSegments[0];
      } else if (matchedPrefix === "/assets") {
        if (relativeSegments.length >= 1 && relativeSegments[0] !== "download") {
          mockReq.params.id = relativeSegments[0];
        }
      } else if (matchedPrefix === "/templates" && relativeSegments.length === 1) {
        mockReq.params.id = relativeSegments[0];
      } else if (matchedPrefix === "/emails" && relativeSegments.length === 1) {
        mockReq.params.id = relativeSegments[0];
      } else if (matchedPrefix === "/ai" && relativeSegments.length === 1) {
        mockReq.params.id = relativeSegments[0];
      }
    }

    // Build mock Express response
    let statusCode = 200;
    let responseBody: any = null;
    const responseHeaders: Record<string, string> = {};
    const setCookies: string[] = [];

    const mockRes: any = {
      statusCode: 200,
      setHeader(name: string, value: string) {
        responseHeaders[name.toLowerCase()] = value;
        return mockRes;
      },
      getHeader(name: string) { return responseHeaders[name.toLowerCase()]; },
      status(code: number) { statusCode = code; mockRes.statusCode = code; return mockRes; },
      json(data: any) { responseBody = data; return mockRes; },
      send(data: any) { responseBody = data; return mockRes; },
      end(data?: any) { if (data) responseBody = data; return mockRes; },
      cookie(name: string, value: string, options?: any) {
        let cookieStr = `${name}=${value}`;
        if (options?.httpOnly) cookieStr += "; HttpOnly";
        if (options?.secure) cookieStr += "; Secure";
        if (options?.sameSite) cookieStr += `; SameSite=${options.sameSite}`;
        if (options?.path) cookieStr += `; Path=${options.path}`;
        if (options?.maxAge) cookieStr += `; Max-Age=${options.maxAge}`;
        setCookies.push(cookieStr);
        return mockRes;
      },
      redirect(targetUrl: string) {
        statusCode = 302;
        responseHeaders["location"] = targetUrl;
        return mockRes;
      },
      writeHead(code: number, hdrs?: Record<string, string>) {
        statusCode = code;
        if (hdrs) Object.assign(responseHeaders, hdrs);
        return mockRes;
      },
    };

    // Call Express route handler
    try {
      await matchedRouter(mockReq, mockRes, () => {});
    } catch (err: any) {
      console.error(`[API] Error in ${apiPath}:`, err.message);
      statusCode = 500;
      responseBody = { error: "Internal server error" };
    }

    // Handle redirect
    if (statusCode === 302 && responseHeaders["location"]) {
      const res = NextResponse.redirect(new URL(responseHeaders["location"], req.url), 302);
      for (const sc of setCookies) {
        res.headers.append("set-cookie", sc);
      }
      return res;
    }

    // Build response with proper Set-Cookie handling
    const finalHeaders = new Headers(responseHeaders);
    for (const sc of setCookies) {
      finalHeaders.append("set-cookie", sc);
    }

    if (responseBody !== null && responseBody !== undefined) {
      return NextResponse.json(responseBody, { status: statusCode, headers: finalHeaders });
    }

    return new NextResponse(null, { status: statusCode, headers: finalHeaders });
  } catch (error: any) {
    console.error("[API] Catch-all error:", error.message);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}

export { handler as GET, handler as POST, handler as PATCH, handler as DELETE, handler as PUT, handler as OPTIONS };
