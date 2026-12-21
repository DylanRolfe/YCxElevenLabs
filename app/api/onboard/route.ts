import { NextResponse } from "next/server";
import { textFromFile } from "@/lib/extract-text";
import { runPipeline } from "@/lib/pipeline";
import { requireUserId } from "@/lib/session";

export const maxDuration = 300;

export async function POST(req: Request) {
  const userId = await requireUserId();
  if (!userId) {
    return NextResponse.json({ error: "Sign in required." }, { status: 401 });
  }
  try {
    const form = await req.formData();
    const company = form.get("company");
    const product = form.get("product");
    if (!(company instanceof File) || !(product instanceof File)) {
      return NextResponse.json(
        { error: "Upload a company document and a product document." },
        { status: 400 },
      );
    }
    const [companyText, productText] = await Promise.all([
      textFromFile(company),
      textFromFile(product),
    ]);
    const result = await runPipeline(userId, companyText, productText);
    return NextResponse.json(result);
  } catch (e) {
    console.error("[onboard]", e);
    return NextResponse.json(
      { error: e instanceof Error ? e.message : String(e) },
      { status: 500 },
    );
  }
}
