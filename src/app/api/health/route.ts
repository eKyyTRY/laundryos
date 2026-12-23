import { NextResponse } from "next/server";

export const dynamic = "force-dynamic";

export async function GET() {
  return NextResponse.json(
    {
      success: true,
      message: "Layanan berjalan.",
      data: {
        status: "ok",
        environment:
          process.env.NEXT_PUBLIC_APP_ENV ?? process.env.NODE_ENV ?? "development",
        timestamp: new Date().toISOString(),
      },
      meta: null,
    },
    {
      status: 200,
      headers: { "Cache-Control": "no-store" },
    },
  );
}
