import type { NextRequest } from "next/server";
import { getNeonAuth } from "@/lib/neon/auth";

type Context = { params: Promise<{ path: string[] }> };

async function isDeletionRoute(context: Context) {
  const { path } = await context.params;
  return ["delete-user", "delete-user-callback", "admin/remove-user"].includes(path.join("/"));
}

export async function GET(request: NextRequest, context: Context) {
  if (await isDeletionRoute(context)) return new Response(null, { status: 404 });
  return getNeonAuth().handler().GET(request, context);
}

export async function POST(request: NextRequest, context: Context) {
  if (await isDeletionRoute(context)) return new Response(null, { status: 404 });
  return getNeonAuth().handler().POST(request, context);
}
