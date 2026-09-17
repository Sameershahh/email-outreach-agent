/**
 * Catch-all API route that handles all backend requests.
 * Converts Next.js serverless calls into Express-compatible requests.
 */
import { NextRequest, NextResponse } from "next/server";

async function loadRoutes() {
  const authRoutes = await import("@/lib/backend/routes/auth");
  const gmailRoutes = await import("@/lib/backend/routes/gmail");
  const campaignRoutes = await import("@/lib/backend/routes/campaigns");
  const templateRoutes = await import("@/lib/backend/routes/templates");
  const assetRoutes = await import("@/lib/backend/routes/assets");
  const leadRoutes = await import("@/lib/backend/routes/leads");
  const leadImportRoutes = await import("@/lib/backend/routes/leads-import");
  const aiRoutes = await import("@/lib/backend/routes/ai");
  const analyticsRoutes = await import("@/lib/backend/routes/analytics");
  const approvalRoutes = await import("@/lib/backend/routes/approvals");
  const followupRoutes = await import("@/lib/backend/routes/followups");
  const cronRoutes = await import("@/lib/backend/routes/cron");
  const emailRoutes = await import("@/lib/backend/routes/emails");

  return {
    auth: authRoutes.default,
    gmail: gmailRoutes.default,
    campaigns: campaignRoutes.default,
    templates: templateRoutes.default,
    assets: assetRoutes.default,
    leads: leadRoutes.default,
    leadsImport: leadImportRoutes.default,
    ai: aiRoutes.default,
    analytics: analyticsRoutes.default,
    approvals: approvalRoutes.default,
    followups: followupRoutes.default,
    cron: cronRoutes.default,
    emails: emailRoutes.default,
  };
}

const ROUTE_MAP: Record<string, string> = {
  "/auth": "auth",
  "/gmail": "gmail",
  "/campaigns": "campaigns",
  "/templates": "templates",
  "/assets": "assets",
  "/leads/import": "leadsImport",
  "/leads": "leads",
  "/ai": "ai",
  "/analytics": "analytics",
  "/approvals": "approvals",
  "/followups": "followups",
  "/cron": "cron",
  "/emails": "emails",
};

/**
 * Convert a Web File to a multer-compatible object
 */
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
    const routes = await loadRoutes();
    const pathSegments = params.path || [];
    const apiPath = "/" + pathSegments.join("/");

    let matchedRouter: any = null;
    let matchedPrefix = "";

    for (const [prefix, routerName] of Object.entries(ROUTE_MAP)) {
      if (apiPath === prefix || apiPath.startsWith(prefix + "/")) {
        matchedRouter = routes[routerName as keyof typeof routes];
        matchedPrefix = prefix;
        break;
      }
    }

    if (!matchedRouter) {
      return NextResponse.json({ error: `API route not found: ${apiPath}` }, { status: 404 });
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

          // Convert files to multer-compatible format
          for (const [key, file] of fileEntries) {
            parsed[key] = await fileToMulter(file);
            // Also set req.file for single-file upload routes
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

    // Set req.file for multer-compatible routes (assets upload, leads import)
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
      // Add Set-Cookie headers individually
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
