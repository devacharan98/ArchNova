export const DEFAULT_SITE_URL = "http://localhost:3000";

export function resolveSiteOrigin(rawUrl = process.env.NEXT_PUBLIC_SITE_URL): string {
  const candidate = (rawUrl || "").trim();
  if (!candidate) return DEFAULT_SITE_URL;
  try {
    const parsed = new URL(candidate);
    if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
      return DEFAULT_SITE_URL;
    }
    return parsed.origin;
  } catch {
    return DEFAULT_SITE_URL;
  }
}

export const SITE_CONFIG = {
  name: "ArchNova",
  tagline: "Design Beyond Dimensions.",
  description:
    "Transform architectural floor plans into interactive 3D buildings. Visualize, explore, and reshape your designs with ArchNova.",
  version: "0.1.0",
} as const;
