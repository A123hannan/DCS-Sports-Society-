interface HeadEntry {
  sportId: string;
  designation: string;
}

export type HeadCategory = "boys" | "girls" | "other";

export function getHeadCategory(head: HeadEntry): HeadCategory {
  const designation = head.designation.toLowerCase();
  if (/(^|[\s·])boys?(?:[\s·]|$)|\bmen\b/.test(designation)) return "boys";
  if (/(^|[\s·])girls?(?:[\s·]|$)|\bwomen\b/.test(designation)) return "girls";
  if (designation.includes("head")) return "boys";
  return "other";
}

export function isCoHead(head: HeadEntry): boolean {
  return /\bco[\s-]?head\b/i.test(head.designation);
}

function getCategoryRank(head: HeadEntry): number {
  const category = getHeadCategory(head);
  if (category === "boys") return 0;
  if (category === "girls") return 1;
  return 2;
}

function getRoleRank(head: HeadEntry): number {
  if (isCoHead(head)) return 1;
  if (head.designation.toLowerCase().includes("head")) return 0;
  return 2;
}

export function sortHeadsByCategory<T extends HeadEntry>(heads: T[]): T[] {
  return [...heads].sort((a, b) => {
    const categoryDifference = getCategoryRank(a) - getCategoryRank(b);
    if (categoryDifference !== 0) return categoryDifference;
    const sportDifference = a.sportId.localeCompare(b.sportId);
    if (sportDifference !== 0) return sportDifference;
    return getRoleRank(a) - getRoleRank(b);
  });
}
