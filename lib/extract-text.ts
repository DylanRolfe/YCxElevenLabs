import mammoth from "mammoth";
import { extractText, getDocumentProxy } from "unpdf";
import { BRIEF_MAX_BYTES, BRIEF_MAX_CHARS } from "@/lib/brief";

const MAX_PAGES = 60;

function tidy(text: string): string {
  return text
    .replace(/\r\n?/g, "\n")
    .replace(/[ \t]+\n/g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

const DOCX_TYPE = "application/vnd.openxmlformats-officedocument.wordprocessingml.document";

/** Pull plain text from a PDF, Word (.docx), or text upload. */
export async function textFromFile(file: File): Promise<string> {
  if (file.size === 0) throw new Error("That file is empty.");
  if (file.size > BRIEF_MAX_BYTES) {
    throw new Error("That file is over 10 MB. Upload a smaller one.");
  }
  const name = file.name.toLowerCase();
  const isPdf = file.type === "application/pdf" || name.endsWith(".pdf");
  const isDocx = file.type === DOCX_TYPE || name.endsWith(".docx");
  const isText =
    file.type.startsWith("text/") || name.endsWith(".txt") || name.endsWith(".md");
  if (!isPdf && !isDocx && !isText) {
    throw new Error("Upload a PDF, a Word document (.docx), or a plain text file.");
  }

  let text: string;
  if (isDocx) {
    const result = await mammoth.extractRawText({ buffer: Buffer.from(await file.arrayBuffer()) });
    text = tidy(result.value);
  } else if (isPdf) {
    let pdf;
    try {
      pdf = await getDocumentProxy(new Uint8Array(await file.arrayBuffer()));
    } catch {
      throw new Error("That PDF could not be opened.");
    }
    if (pdf.numPages > MAX_PAGES) {
      throw new Error(`That PDF has ${pdf.numPages} pages. Keep it under ${MAX_PAGES}.`);
    }
    const result = await extractText(pdf, { mergePages: true });
    const raw = result.text as string | string[];
    text = tidy(Array.isArray(raw) ? raw.join("\n") : raw);
  } else {
    text = tidy(await file.text());
  }
  if (!text) throw new Error(`${file.name} has no readable text.`);
  return text.slice(0, BRIEF_MAX_CHARS);
}
