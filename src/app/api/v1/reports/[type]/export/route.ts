import { getApiAuth, getQueryObject } from "@/lib/api/handler";
import { fail } from "@/lib/api/response";
import { exportReport } from "@/services/report.service";

type RouteContext = { params: Promise<{ type: string }> };

export async function GET(request: Request, { params }: RouteContext) {
  try {
    const { type } = await params;
    const context = await getApiAuth("reports.export");
    const file = await exportReport(type, getQueryObject(request), context);

    return new Response(new Uint8Array(file.buffer), {
      status: 200,
      headers: {
        "Content-Type": file.contentType,
        "Content-Disposition": `attachment; filename="${file.filename}"`,
        "Cache-Control": "no-store",
        "X-Content-Type-Options": "nosniff",
      },
    });
  } catch (error) {
    return fail(error);
  }
}
