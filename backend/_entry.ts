import serverless from "serverless-http";
import app from "./server";

const handler = serverless(app, {
  request: (req: any, event: any) => {
    // Vercel rewrites change req.url to the destination path (/api).
    // Restore the original URL so Express routing works correctly.
    const originalPath = event?.rawPath || event?.requestContext?.http?.path;
    if (originalPath) {
      req.url = originalPath;
      if (event?.rawQueryString) {
        req.url += "?" + event.rawQueryString;
      }
    }
  },
});

module.exports = function (req: any, res: any) {
  return handler(req, res);
};

module.exports.maxDuration = 60;
