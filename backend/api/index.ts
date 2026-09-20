import serverless from "serverless-http";
import app from "../server";

const handler = serverless(app);

module.exports = function (req: any, res: any) {
  return handler(req, res);
};

module.exports.maxDuration = 60;
