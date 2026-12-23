import { fail, ok } from "@/lib/api/response";
import { assertCronSecret } from "@/lib/cron-auth";
import { enforceRateLimit } from "@/lib/rate-limit";
import { runScheduledMaintenance } from "@/services/maintenance.service";

export const dynamic = "force-dynamic";

async function handle(request: Request) {
  try {
    assertCronSecret(request);
    enforceRateLimit("cron:reminders", { limit: 30, windowMs: 60_000 });
    const result = await runScheduledMaintenance();
    console.info(
      JSON.stringify({
        event: "cron.reminders",
        ...result,
        timestamp: new Date().toISOString(),
      }),
    );
    return ok(result, "Job pengingat dan pembersihan selesai.");
  } catch (error) {
    return fail(error);
  }
}

export async function GET(request: Request) {
  return handle(request);
}

export async function POST(request: Request) {
  return handle(request);
}
