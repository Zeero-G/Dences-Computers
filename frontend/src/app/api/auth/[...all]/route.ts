import { authentication } from "@/lib/server";
export const runtime = "nodejs";
export async function GET(request: Request) {
  return authentication().handler(request);
}
export async function POST(request: Request) {
  return authentication().handler(request);
}
