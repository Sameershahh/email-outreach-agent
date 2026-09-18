import serverless from "serverless-http";
import app from "../server";

const handler = serverless(app);

export default async function(request: any, response: any) {
  return handler(request, response);
}

export const maxDuration = 60;
