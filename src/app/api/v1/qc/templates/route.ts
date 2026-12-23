import { created, fail, ok } from "@/lib/api/response";
import { getApiAuth, readJsonBody } from "@/lib/api/handler";
import {
  listQcTemplates,
  saveQcTemplate,
} from "@/services/quality-control.service";

export async function GET() {
  try {
    const context = await getApiAuth("qc.view");
    const templates = await listQcTemplates(context);
    return ok(templates, "Daftar template QC berhasil diambil.");
  } catch (error) {
    return fail(error);
  }
}

export async function POST(request: Request) {
  try {
    const context = await getApiAuth("settings.manage");
    const body = await readJsonBody(request);
    const template = await saveQcTemplate(body, context);
    return created(template, "Template QC berhasil dibuat.");
  } catch (error) {
    return fail(error);
  }
}

export async function PATCH(request: Request) {
  try {
    const context = await getApiAuth("settings.manage");
    const body = await readJsonBody(request);
    const template = await saveQcTemplate(body, context);
    return ok(template, "Template QC berhasil diperbarui.");
  } catch (error) {
    return fail(error);
  }
}
