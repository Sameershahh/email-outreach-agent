const serverless = require("serverless-http");
const app = require("../server").default;

const handler = serverless(app);

module.exports = async (request, response) => {
  return handler(request, response);
};

module.exports.maxDuration = 60;
