import type { MetadataRoute } from "next";
import { JOURNAL } from "@/lib/journal";

const BASE = "https://benjaminbrown.co";

export default function sitemap(): MetadataRoute.Sitemap {
  const pages: [string, number][] = [
    ["", 1],
    ["/work", 0.9],
    ["/work/warrantyos", 0.8],
    ["/work/taskbox", 0.8],
    ["/work/govscape", 0.8],
    ["/work/wilbolaw", 0.8],
    ["/work/thundernote", 0.8],
    ["/work/ascra", 0.6],
    ["/work/ghost-mode", 0.6],
    ["/method", 0.9],
    ["/one-percent", 0.9],
    ["/about", 0.7],
    ["/founders", 0.7],
    ["/first-read", 0.8],
    ["/journal", 0.6],
    ["/contact", 0.8],
    ["/privacy", 0.2],
    ["/terms", 0.2],
  ];
  return [
    ...pages.map(([p, priority]) => ({ url: BASE + p, changeFrequency: "monthly" as const, priority })),
    ...JOURNAL.map((e) => ({ url: `${BASE}/journal/${e.slug}`, changeFrequency: "yearly" as const, priority: 0.5 })),
  ];
}
