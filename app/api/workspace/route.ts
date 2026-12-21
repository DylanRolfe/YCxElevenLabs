import { NextResponse } from "next/server";
import { getCatalog } from "@/lib/catalog";
import { readTag, visibleSummary } from "@/lib/owner";
import { requireUserId } from "@/lib/session";
import { serverSupabase } from "@/lib/supabase-server";
import type { Lead } from "@/lib/types";

export async function GET() {
  const userId = await requireUserId();
  if (!userId) {
    return NextResponse.json({ error: "Sign in required." }, { status: 401 });
  }
  try {
    return await workspaceResponse(userId);
  } catch (error) {
    const message = error instanceof Error ? error.message : "Could not load workspace.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

async function workspaceResponse(userId: string) {
  const catalog = await getCatalog(userId);
  const { data, error } = await serverSupabase()
    .from("leads")
    .select("*")
    .order("created_at", { ascending: false })
    .limit(200);
  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
  const leads = ((data ?? []) as Lead[])
    .filter((lead) => readTag(lead.company_summary)?.userId === userId)
    .map((lead) => ({
      ...lead,
      company_summary: visibleSummary(lead.company_summary),
      product_id: readTag(lead.company_summary)?.productId ?? null,
    }));
  return NextResponse.json({ catalog, leads });
}
