import serverless from "serverless-http";
import app from "../server";

const handler = serverless(app);

export default async function(req: Request, res: Response) {
  return handler(req, res);
}

export const config = {
  maxDuration: 60,
};
