import { timingSafeEqual } from "node:crypto";
import { checkBankPdf } from "../pdf";
import { checkFile, reconcile, type Period } from "../index";

function reply(body: unknown, status = 200) {
  return Response.json(body, { status, headers: { "Cache-Control": "no-store" } });
}

function period(value: unknown): value is Period {
  return !!value && typeof value === "object" &&
    "start" in value && typeof value.start === "string" &&
    "end" in value && typeof value.end === "string";
}

export default {
  async fetch(request: Request): Promise<Response> {
    const key = process.env.TRUEUP_API_KEY;
    const configured = !!key && key.length >= 32;
    if (request.method === "GET")
      return reply({ service: "true-up", status: "ok", configured });
    if (request.method !== "POST") return reply({ error: "Use GET or POST" }, 405);
    if (!configured) return reply({ error: "Checks unavailable" }, 503);
    const expected = Buffer.from("Bearer " + key);
    const supplied = Buffer.from(request.headers.get("authorization") ?? "");
    if (expected.length !== supplied.length || !timingSafeEqual(expected, supplied))
      return reply({ error: "Unauthorized" }, 401);
    if (request.headers.get("content-type")?.split(";")[0].trim() !== "application/json")
      return reply({ error: "Send JSON" }, 415);

    const bytes = await request.arrayBuffer();
    if (bytes.byteLength > 4_000_000) return reply({ error: "Request too large" }, 413);
    const invalid = () => reply({ error: "Check the action and input fields" }, 400);
    let data;
    try {
      data = JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(bytes));
    } catch {
      return invalid();
    }
    if (data?.action === "check" && data.file?.pdfBase64 !== undefined) {
      const { pdfBase64, kind, csv, statementPeriod } = data.file;
      if (kind !== "bank" || !period(data.period) || typeof pdfBase64 !== "string" ||
          !pdfBase64 || csv !== undefined || statementPeriod !== undefined) return invalid();
      const pdf = Buffer.from(pdfBase64, "base64");
      if (pdf.toString("base64") !== pdfBase64) return invalid();
      return reply(await checkBankPdf(pdf, data.period));
    }
    if (data?.action === "reconcile" && typeof data.register === "string" &&
        typeof data.gstr2b === "string")
      return reply(reconcile(data.register, data.gstr2b));
    if (data?.action === "check" && period(data.period) &&
        typeof data.file?.csv === "string" &&
        ["bank", "register", "gstr2b", "udyam"].includes(data.file.kind) &&
        (data.file.statementPeriod === undefined || period(data.file.statementPeriod)))
      return reply(checkFile(data.file, data.period));
    return invalid();
  },
};
