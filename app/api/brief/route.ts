// POST /api/brief  (multipart form, field `file`)
// Reads the text out of a company brief (PDF, Word, .txt, or .md) and returns it.
// Nothing is stored here: the dashboard keeps the text with the seller brief
// and copies it onto each new lead.

import { NextResponse } from "next/server";
import { textFromFile } from "@/lib/extract-text";

export const maxDuration = 30;

function fail(error: string, status: number) {
  return NextResponse.json({ error }, { status });
}

export async function POST(req: Request) {
  try {
    const form = await req.formData().catch(() => null);
    const file = form?.get("file");
    if (!(file instanceof File)) {
      return fail("Choose a file to upload.", 400);
    }
    const text = await textFromFile(file);
    return NextResponse.json({
      fileName: file.name,
      pages: null,
      truncated: false,
      text,
    });
  } catch (e) {
    console.error("[brief]", e);
    return fail(e instanceof Error ? e.message : String(e), 500);
  }
}
