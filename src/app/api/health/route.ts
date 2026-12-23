import { connection, NextResponse } from "next/server";
import { SITE_CONFIG } from "@/lib/archnova/siteConfig";

export async function GET() {
  await connection();
  return NextResponse.json(
    {
      status: "ok",
      app: SITE_CONFIG.name,
      version: SITE_CONFIG.version,
      environment: process.env.NEXT_PUBLIC_APP_ENV || "production",
      timestamp: new Date().toISOString(),
    },
    {
      status: 200,
      headers: {
        "Cache-Control": "no-store, max-age=0",
      },
    }
  );
}
