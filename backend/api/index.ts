const app = require("../server").default;

module.exports = async (req, res) => {
  return app(req, res);
};

module.exports.maxDuration = 60;
