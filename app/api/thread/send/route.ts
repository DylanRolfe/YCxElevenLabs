import { NextResponse } from "next/server";
import nodemailer from "nodemailer";
import { z } from "zod";
import { getThread, saveThread } from "@/lib/catalog";
import { readTag } from "@/lib/owner";
import { requireUserId } from "@/lib/session";
import { getLead } from "@/lib/supabase-server";

const Body = z.object({ leadId: z.string().uuid(), messageId: z.string() });

export async function POST(req: Request) {
  const userId = await requireUserId();
  if (!userId) return NextResponse.json({ error: "Sign in required." }, { status: 401 });
  const parsed = Body.safeParse(await req.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ error: "Missing follow-up." }, { status: 400 });
  }
  const lead = await getLead(parsed.data.leadId);
  const tag = readTag(lead?.company_summary ?? null);
  if (!lead || (tag && tag.userId !== userId)) {
    return NextResponse.json({ error: "Lead not found." }, { status: 404 });
  }
  const messages = await getThread(userId, lead.id);
  const message = messages.find((item) => item.id === parsed.data.messageId);
  if (!message || message.status !== "draft") {
    return NextResponse.json({ error: "That follow-up is not waiting for confirmation." }, { status: 409 });
  }

  const user = process.env.GMAIL_USER;
  const pass = process.env.GMAIL_APP_PASSWORD;
  if (user && pass) {
    if (!lead.contact_email) {
      return NextResponse.json({ error: "Lead has no contact email." }, { status: 400 });
    }
    const transport = nodemailer.createTransport({ service: "gmail", auth: { user, pass } });
    await transport.sendMail({
      from: `"${(lead.seller_name || "Rehearsal Rep").replace(/"/g, "")}" <${user}>`,
      to: lead.contact_email,
      subject: message.subject,
      text: message.body,
    });
  }

  const next = messages.map((item) =>
    item.id === message.id ? { ...item, status: "sent" as const } : item,
  );
  await saveThread(userId, lead.id, next);
  return NextResponse.json({ messages: next, mock: !user || !pass });
}
