// Owner and product ids ride on company_summary so the existing leads table
// can stay as it is. The marker is stripped before anything is shown or drafted.

const MARK = "\n\n<!--rr:";
const END = "-->";

export function tagLead(
  summary: string | null,
  userId: string,
  productId: string,
): string {
  return `${visibleSummary(summary)}${MARK}${userId}:${productId}${END}`;
}

export function readTag(
  summary: string | null,
): { userId: string; productId: string } | null {
  if (!summary) return null;
  const start = summary.lastIndexOf(MARK);
  if (start === -1) return null;
  const end = summary.indexOf(END, start);
  if (end === -1) return null;
  const [userId, productId] = summary.slice(start + MARK.length, end).split(":");
  if (!userId || !productId) return null;
  return { userId, productId };
}

export function visibleSummary(summary: string | null): string {
  if (!summary) return "";
  const start = summary.lastIndexOf(MARK);
  return (start === -1 ? summary : summary.slice(0, start)).trim();
}
