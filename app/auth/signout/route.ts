import { revalidatePath } from "next/cache";
import { NextResponse, type NextRequest } from "next/server";
import { sessionClient } from "@/lib/session";

export async function POST(req: NextRequest) {
  const supabase = await sessionClient();
  await supabase.auth.signOut();
  revalidatePath("/", "layout");
  return NextResponse.redirect(new URL("/login", req.url), { status: 302 });
}
