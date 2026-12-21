import { NextResponse } from "next/server";
import { z } from "zod";
import { getThread, saveThread, type MailMessage } from "@/lib/catalog";
import { readTag } from "@/lib/owner";
import { requireUserId } from "@/lib/session";
import { getLead } from "@/lib/supabase-server";

async function owned(userId: string, leadId: string) {
  const lead = await getLead(leadId);
  if (!lead) return null;
  const tag = readTag(lead.company_summary);
  if (tag && tag.userId !== userId) return null;
  return lead;
}

async function followUp(leadId: string, history: MailMessage[]): Promise<string> {
  const key = process.env.DEEPSEEK_API_KEY;
  if (!key) return "Thanks for the reply. Would a one-minute call with our AI assistant be useful?";
  const res = await fetch("https://api.deepseek.com/chat/completions", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${key}`,
    },
    body: JSON.stringify({
      model: process.env.DEEPSEEK_MODEL || "deepseek-chat",
      max_tokens: 400,
      messages: [
        {
          role: "system",
          content:
            "Write the next short plain-text email in this sales thread. Under 90 words. Answer what they said. Keep one ask. Do not invent facts.",
        },
        {
          role: "user",
          content: history
            .map((message) => `${message.direction}: ${message.body}`)
            .join("\n\n"),
        },
      ],
    }),
  });
  if (!res.ok) throw new Error(`DeepSeek HTTP ${res.status}`);
  const data = await res.json();
  return String(data.choices?.[0]?.message?.content ?? "").trim();
}

export async function GET(req: Request) {
  const userId = await requireUserId();
  if (!userId) return NextResponse.json({ error: "Sign in required." }, { status: 401 });
  const leadId = new URL(req.url).searchParams.get("leadId");
  if (!leadId || !(await owned(userId, leadId))) {
    return NextResponse.json({ error: "Lead not found." }, { status: 404 });
  }
  return NextResponse.json({ messages: await getThread(userId, leadId) });
}

const Reply = z.object({ leadId: z.string().uuid(), body: z.string().min(1) });

export async function POST(req: Request) {
  const userId = await requireUserId();
  if (!userId) return NextResponse.json({ error: "Sign in required." }, { status: 401 });
  const parsed = Reply.safeParse(await req.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ error: "Send the lead id and their reply." }, { status: 400 });
  }
  const lead = await owned(userId, parsed.data.leadId);
  if (!lead) return NextResponse.json({ error: "Lead not found." }, { status: 404 });

  const history = await getThread(userId, lead.id);
  const inbound: MailMessage = {
    id: crypto.randomUUID(),
    direction: "inbound",
    subject: lead.email_subject ?? "",
    body: parsed.data.body.trim(),
    status: "sent",
    createdAt: new Date().toISOString(),
  };
  const draftBody = await followUp(lead.id, [...history, inbound]);
  const draft: MailMessage = {
    id: crypto.randomUUID(),
    direction: "outbound",
    subject: `Re: ${lead.email_subject ?? "following up"}`,
    body: draftBody,
    status: "draft",
    createdAt: new Date().toISOString(),
  };
  const messages = [...history, inbound, draft];
  await saveThread(userId, lead.id, messages);
  return NextResponse.json({ messages });
}
