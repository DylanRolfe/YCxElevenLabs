// Per-user company, products, and email threads.
// Stored in a private Storage bucket because this project cannot add tables
// from here. Leads themselves stay in the existing `leads` table.

export type ProductRecord = {
  id: string;
  name: string;
  description: string;
  buyerQuery: string;
};

export type Catalog = {
  companyName: string;
  summary: string;
  products: ProductRecord[];
  /** True while buyer lookup for this upload is still running. */
  searching?: boolean;
  searchStartedAt?: string;
};

export type MailMessage = {
  id: string;
  direction: "outbound" | "inbound";
  subject: string;
  body: string;
  status: "draft" | "sent";
  createdAt: string;
};

const BUCKET = "workspace";

function config() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL?.replace(/\/+$/, "");
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) throw new Error("Supabase service key is not configured.");
  return { url, key };
}

async function storage(
  path: string,
  method: string,
  body?: string,
): Promise<Response> {
  const { url, key } = config();
  return fetch(`${url}/storage/v1/${path}`, {
    method,
    headers: {
      apikey: key,
      Authorization: `Bearer ${key}`,
      ...(body ? { "Content-Type": "application/json", "x-upsert": "true" } : {}),
    },
    body,
  });
}

async function ensureBucket(): Promise<void> {
  const res = await storage("bucket", "POST", JSON.stringify({
    id: BUCKET,
    name: BUCKET,
    public: false,
  }));
  // 400/403 means the bucket is already there and this key cannot create one.
  if (res.ok || res.status === 400 || res.status === 403 || res.status === 409) return;
  const text = await res.text();
  if (/already exists/i.test(text)) return;
  throw new Error(`Could not prepare storage (${res.status}).`);
}

async function readJson<T>(objectPath: string): Promise<T | null> {
  await ensureBucket();
  const res = await storage(`object/${BUCKET}/${objectPath}`, "GET");
  if (res.status === 404 || res.status === 400) return null;
  if (!res.ok) throw new Error(`Could not read saved data (${res.status}).`);
  const text = await res.text();
  if (!text) return null;
  return JSON.parse(text) as T;
}

async function writeJson(objectPath: string, value: unknown): Promise<void> {
  await ensureBucket();
  const res = await storage(
    `object/${BUCKET}/${objectPath}`,
    "POST",
    JSON.stringify(value),
  );
  if (!res.ok) {
    throw new Error(`Could not save data (${res.status}).`);
  }
}

export function getCatalog(userId: string): Promise<Catalog | null> {
  return readJson<Catalog>(`users/${userId}/catalog.json`);
}

export function saveCatalog(userId: string, catalog: Catalog): Promise<void> {
  return writeJson(`users/${userId}/catalog.json`, catalog);
}

export async function getThread(
  userId: string,
  leadId: string,
): Promise<MailMessage[]> {
  return (await readJson<MailMessage[]>(`users/${userId}/threads/${leadId}.json`)) ?? [];
}

export async function saveThread(
  userId: string,
  leadId: string,
  messages: MailMessage[],
): Promise<void> {
  await writeJson(`users/${userId}/threads/${leadId}.json`, messages);
}
