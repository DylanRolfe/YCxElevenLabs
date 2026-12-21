"use client";

import { useCallback, useEffect, useState } from "react";
import { Button, Card, ErrorNote, inputClass } from "@/components/ui";
import type { MailMessage } from "@/lib/catalog";

export function EmailThread({ leadId }: { leadId: string }) {
  const [messages, setMessages] = useState<MailMessage[]>([]);
  const [reply, setReply] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    const res = await fetch(`/api/thread?leadId=${leadId}`);
    const body = await res.json();
    if (!res.ok) throw new Error(body.error || "Could not load the thread");
    setMessages(body.messages ?? []);
  }, [leadId]);

  useEffect(() => {
    load().catch((e) => setError(e instanceof Error ? e.message : String(e)));
  }, [load]);

  async function saveReply() {
    setBusy(true);
    setError(null);
    try {
      const res = await fetch("/api/thread", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ leadId, body: reply }),
      });
      const body = await res.json();
      if (!res.ok) throw new Error(body.error || "Could not draft a follow-up");
      setMessages(body.messages ?? []);
      setReply("");
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  }

  async function sendDraft(message: MailMessage) {
    setBusy(true);
    setError(null);
    try {
      const res = await fetch("/api/thread/send", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ leadId, messageId: message.id }),
      });
      const body = await res.json();
      if (!res.ok) throw new Error(body.error || "Could not send the follow-up");
      setMessages(body.messages ?? []);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Card title="Email thread" subtitle="Paste their reply. The agent drafts the next email. You confirm it.">
      <ErrorNote message={error} />
      <ol className="space-y-3">
        {messages.map((message) => (
          <li key={message.id} className="rounded-lg border border-line p-3 text-sm">
            <p className="text-xs text-muted">
              {message.direction === "inbound" ? "Their reply" : "Your email"} · {message.status}
            </p>
            <p className="mt-1 font-medium">{message.subject}</p>
            <p className="mt-1 whitespace-pre-wrap">{message.body}</p>
            {message.status === "draft" && (
              <Button className="mt-2" onClick={() => sendDraft(message)} disabled={busy}>
                Confirm follow-up
              </Button>
            )}
          </li>
        ))}
      </ol>
      <textarea
        className={`${inputClass} mt-4`}
        rows={4}
        value={reply}
        onChange={(e) => setReply(e.target.value)}
        placeholder="Paste the reply you received"
      />
      <Button className="mt-2" onClick={saveReply} disabled={busy || reply.trim() === ""}>
        {busy ? "Working..." : "Draft follow-up"}
      </Button>
    </Card>
  );
}
