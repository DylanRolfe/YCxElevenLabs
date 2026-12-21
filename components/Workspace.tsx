"use client";

import Link from "next/link";
import { useEffect, useState, type FormEvent } from "react";
import { AppShell } from "@/components/AppShell";
import { StatusBadge } from "@/components/StatusBadge";
import { Button, Card, ErrorNote, inputClass } from "@/components/ui";
import type { Catalog } from "@/lib/catalog";
import type { Lead } from "@/lib/types";

type Row = Lead & { product_id: string | null };

export function Workspace() {
  const [catalog, setCatalog] = useState<Catalog | null>(null);
  const [leads, setLeads] = useState<Row[]>([]);
  const [productId, setProductId] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loaded, setLoaded] = useState(false);

  async function load() {
    const res = await fetch("/api/workspace");
    const body = await res.json();
    if (!res.ok) throw new Error(body.error || "Could not load workspace");
    const nextLeads = (body.leads ?? []) as Row[];
    setCatalog(body.catalog);
    setLeads(nextLeads);
    setProductId((current) => {
      if (current) return current;
      const withLeads = body.catalog?.products?.find((product: { id: string }) =>
        nextLeads.some((lead) => lead.product_id === product.id),
      );
      return withLeads?.id ?? body.catalog?.products?.[0]?.id ?? null;
    });
  }

  useEffect(() => {
    load()
      .catch((e) => setError(e instanceof Error ? e.message : String(e)))
      .finally(() => setLoaded(true));
  }, []);

  const searchStarted = catalog?.searchStartedAt
    ? Date.parse(catalog.searchStartedAt)
    : 0;
  const stillSearching = Boolean(
    catalog?.searching && searchStarted && Date.now() - searchStarted < 6 * 60 * 1000,
  );

  const watching = busy === "upload" || stillSearching;

  useEffect(() => {
    if (!watching) return;
    const timer = setInterval(() => {
      if (busy !== "upload" && searchStarted && Date.now() - searchStarted >= 6 * 60 * 1000) {
        setCatalog((current) => (current ? { ...current, searching: false } : current));
        return;
      }
      load().catch((e) => setError(e instanceof Error ? e.message : String(e)));
    }, 3000);
    return () => clearInterval(timer);
  }, [watching, searchStarted, busy]);

  function onUpload(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    void upload(new FormData(event.currentTarget));
  }

  async function upload(formData: FormData) {
    setError(null);
    setBusy("upload");
    try {
      const res = await fetch("/api/onboard", { method: "POST", body: formData });
      const body = await res.json();
      if (!res.ok) throw new Error(body.error || "Upload failed");
      await load();
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(null);
    }
  }

  async function confirm(leadId: string) {
    setError(null);
    setBusy(leadId);
    try {
      const res = await fetch("/api/send", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ leadId, approve: true }),
      });
      const body = await res.json();
      if (!res.ok) throw new Error(body.error || "Send failed");
      await load();
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(null);
    }
  }

  const products = catalog?.products ?? [];
  const visible = leads.filter((lead) => lead.product_id === productId);

  return (
    <AppShell
      crumbs={[{ label: "Workspace" }]}
      active="overview"
      workspace={catalog?.companyName}
    >
      <div className="mx-auto max-w-6xl space-y-6">
        <header>
          <h1 className="text-3xl font-medium tracking-tight">
            {catalog ? catalog.companyName : "Your sales workspace"}
          </h1>
          <p className="mt-1 text-sm text-muted">
            {catalog
              ? catalog.summary
              : "Upload a document about the company and a document about the products. Everything after that is prepared for you."}
          </p>
        </header>
        <ErrorNote message={error} />

        {!loaded ? (
          <p className="text-sm text-muted">Loading...</p>
        ) : products.length === 0 ? (
          <Card title="Two documents" subtitle="Company background, then the products you sell.">
            <form onSubmit={onUpload} className="space-y-4">
              <label className="block text-sm">
                Company document
                <input className={`${inputClass} mt-1`} type="file" name="company" accept=".pdf,.docx,.txt,.md,text/plain,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document" required />
              </label>
              <label className="block text-sm">
                Product document
                <input className={`${inputClass} mt-1`} type="file" name="product" accept=".pdf,.docx,.txt,.md,text/plain,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document" required />
              </label>
              <Button type="submit" disabled={busy === "upload"}>
                {busy === "upload" ? "Finding leads..." : "Start"}
              </Button>
            </form>
          </Card>
        ) : (
          <>
            <div className="flex gap-2 overflow-x-auto">
              {products.map((product) => (
                <button
                  key={product.id}
                  onClick={() => setProductId(product.id)}
                  className={`rounded-full border px-3 py-1.5 text-sm whitespace-nowrap ${
                    product.id === productId ? "border-ink bg-ink text-canvas" : "border-line"
                  }`}
                >
                  {product.name}
                </button>
              ))}
            </div>
            <Card title="Leads" subtitle={products.find((p) => p.id === productId)?.description}>
              {(stillSearching || busy === "upload") && (
                <p className="mb-3 text-sm text-muted">Finding leads. This usually takes a minute or two.</p>
              )}
              {visible.length === 0 ? (
                <p className="text-sm text-muted">
                  {stillSearching || busy === "upload"
                    ? "Still looking up buyers for this product."
                    : "No buyers came back for this product."}
                </p>
              ) : (
                <ul className="divide-y divide-line">
                  {visible.map((lead) => (
                    <li key={lead.id} className="flex flex-wrap items-center gap-3 py-3">
                      <div className="min-w-0 flex-1">
                        <Link href={`/lead/${lead.id}`} className="font-medium">
                          {lead.company || "Unknown company"}
                        </Link>
                        <p className="truncate text-xs text-muted">{lead.company_summary}</p>
                      </div>
                      <StatusBadge status={lead.status} />
                      {lead.status === "drafted" && (
                        <Button onClick={() => confirm(lead.id)} disabled={busy !== null}>
                          {busy === lead.id ? "Sending..." : "Confirm and send"}
                        </Button>
                      )}
                    </li>
                  ))}
                </ul>
              )}
            </Card>
          </>
        )}
      </div>
    </AppShell>
  );
}
