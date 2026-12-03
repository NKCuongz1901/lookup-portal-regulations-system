import type { NextRequest } from "next/server";
import { proxyBookmarks } from "@/ultis/portalBookmarkProxy";

type Context = { params: Promise<{ kind: string; targetId: string }> };
export async function PUT(request: NextRequest, context: Context) {
  const { kind, targetId } = await context.params;
  return proxyBookmarks(request, `${kind}/${targetId}`, "PUT");
}
export async function DELETE(request: NextRequest, context: Context) {
  const { kind, targetId } = await context.params;
  return proxyBookmarks(request, `${kind}/${targetId}`, "DELETE");
}
