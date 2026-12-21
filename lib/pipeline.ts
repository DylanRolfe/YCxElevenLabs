// Turns two uploaded documents into a company, products, leads, and drafts.
// The model writes the Fiber search query. Public web mentions become the
// reason the email is specific to that shop.

import { z } from "zod";
import { draftWithDeepSeek } from "@/app/api/draft/deepseek";
import { findLeadsWithFiber } from "@/app/api/find/fiber";
import { saveCatalog, type Catalog, type ProductRecord } from "@/lib/catalog";
import { tagLead } from "@/lib/owner";
import { serverSupabase } from "@/lib/supabase-server";

const Parsed = z.object({
  company_name: z.string().min(1),
  summary: z.string().min(1),
  products: z
    .array(
      z.object({
        name: z.string().min(1),
        description: z.string().min(1),
        buyer_query: z.string().min(1),
      }),
    )
    .min(1)
    .max(4),
});

const LEADS_PER_PRODUCT = 3;

async function deepseekJson(system: string, user: string): Promise<unknown> {
  const key = process.env.DEEPSEEK_API_KEY;
  if (!key) throw new Error("DeepSeek is not configured.");
  const res = await fetch("https://api.deepseek.com/chat/completions", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${key}`,
    },
    body: JSON.stringify({
      model: process.env.DEEPSEEK_MODEL || "deepseek-chat",
      response_format: { type: "json_object" },
      max_tokens: 1200,
      messages: [
        { role: "system", content: system },
        { role: "user", content: user.slice(0, 24000) },
      ],
    }),
  });
  if (!res.ok) throw new Error(`DeepSeek HTTP ${res.status}`);
  const data = await res.json();
  const text: string = data.choices?.[0]?.message?.content ?? "{}";
  return JSON.parse(text);
}

async function parseDocs(companyText: string, productText: string) {
  const raw = await deepseekJson(
    "You turn a company's documents into a sales catalog. Reply with JSON only: {\"company_name\": string, \"summary\": string, \"products\": [{\"name\": string, \"description\": string, \"buyer_query\": string}]}. buyer_query is a Fiber people-search sentence naming the kind of business that would buy that product. Use only facts from the documents. At most 4 products.",
    `COMPANY DOCUMENT:\n${companyText}\n\nPRODUCT DOCUMENT:\n${productText}`,
  );
  const parsed = Parsed.safeParse(raw);
  if (!parsed.success) throw new Error("Could not read products from those documents.");
  return parsed.data;
}

/** Public mentions (reviews, forums). Empty when the search is blocked. */
async function publicMentions(company: string): Promise<string> {
  const query = `${company} review yelp OR google`;
  try {
    const res = await fetch(
      `https://html.duckduckgo.com/html/?q=${encodeURIComponent(query)}`,
      {
        headers: { "User-Agent": "RehearsalRep/1.0" },
        signal: AbortSignal.timeout(8000),
      },
    );
    if (!res.ok) return "";
    const html = await res.text();
    const bits = [...html.matchAll(/class="result__snippet"[^>]*>(.*?)<\/a>/g)]
      .map((match) => match[1].replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim())
      .filter(Boolean)
      .slice(0, 5);
    return bits.join("\n");
  } catch {
    return "";
  }
}

async function usageAngle(
  product: ProductRecord,
  company: string,
  mentions: string,
): Promise<string> {
  if (!mentions) {
    return `${company} looks like a buyer for ${product.name}. No public review mentioned a specific gap.`;
  }
  const raw = await deepseekJson(
    "You connect a product to something a business publicly said. Reply with JSON {\"angle\": string}. One sentence. Use only the mentions. If nothing applies, say there is no specific public complaint to lean on.",
    `Product: ${product.name}. ${product.description}\nBusiness: ${company}\nMentions:\n${mentions}`,
  );
  const angle = z.object({ angle: z.string() }).safeParse(raw);
  return angle.success ? angle.data.angle : mentions.slice(0, 240);
}

export async function runPipeline(
  userId: string,
  companyText: string,
  productText: string,
): Promise<{ companyName: string; products: number; leads: number }> {
  const parsed = await parseDocs(companyText, productText);
  const products: ProductRecord[] = parsed.products.map((product) => ({
    id: crypto.randomUUID(),
    name: product.name,
    description: product.description,
    buyerQuery: product.buyer_query,
  }));
  const catalog: Catalog = {
    companyName: parsed.company_name,
    summary: parsed.summary,
    products,
  };
  await saveCatalog(userId, {
    ...catalog,
    searching: true,
    searchStartedAt: new Date().toISOString(),
  });

  let leads = 0;
  try {
  for (const product of products) {
    const found = process.env.FIBER_API_KEY
      ? await findLeadsWithFiber(product.buyerQuery, LEADS_PER_PRODUCT, product.buyerQuery)
      : [];
    for (const hit of found) {
      const mentions = hit.company ? await publicMentions(hit.company) : "";
      const angle = hit.company
        ? await usageAngle(product, hit.company, mentions)
        : product.description;
      const draftLead = {
        status: "drafted" as const,
        seller_name: catalog.companyName,
        seller_pitch: `${product.name}. ${product.description}`,
        company: hit.company ?? null,
        contact_name: hit.contact_name ?? null,
        contact_title: hit.contact_title ?? null,
        contact_email: hit.contact_email ?? null,
        company_summary: [hit.company_summary, `Why this account: ${angle}`]
          .filter(Boolean)
          .join("\n"),
      };
      let email = { subject: `A note for ${hit.company ?? "you"}`, body: "" };
      if (process.env.DEEPSEEK_API_KEY) {
        email = await draftWithDeepSeek({
          ...draftLead,
          id: "pending",
          panel_objections: null,
          predicted_objection: null,
          email_final: null,
          email_subject: null,
          email_draft: null,
          call_need: null,
          call_objection: null,
          call_next_step: null,
          call_interest: null,
          call_summary: null,
          created_at: new Date().toISOString(),
        });
      }
      const { error } = await serverSupabase().from("leads").insert({
        ...draftLead,
        company_summary: tagLead(draftLead.company_summary, userId, product.id),
        email_subject: email.subject,
        email_draft: email.body,
      });
      if (error) throw new Error(error.message);
      leads += 1;
    }
  }
  return { companyName: catalog.companyName, products: products.length, leads };
  } finally {
    await saveCatalog(userId, { ...catalog, searching: false });
  }
}
