import app from "./server";

module.exports = function (req: any, res: any) {
  return app(req, res);
};

module.exports.maxDuration = 60;
