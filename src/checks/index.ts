import * as engine from "../../backend";
import { checkBankPdf } from "../../backend/pdf";
import type { ChecksEngine, DocKind, UploadedFile } from "../contracts";

// Connects the checks engine in backend/ to the workflow. The engine takes CSV text and has its own document names.
const ENGINE_KIND: Partial<Record<DocKind, engine.Upload["kind"]>> = {
  bank_statement: "bank",
  purchase_register: "register",
  gstr2b: "gstr2b",
  msme_list: "udyam",
  // sales_register is left out on purpose: the register check needs a GSTIN on every row, and consumer sales have none.
};

/** Bytes that are not UTF-8 become U+FFFD, which the engine rejects with a message for the client. */
const toCsv = (file: UploadedFile) => new TextDecoder().decode(file.bytes);

export const checks: ChecksEngine = {
  checkFile(file, period) {
    const kind = ENGINE_KIND[file.kind];
    if (kind === "bank" && (file.mimeType === "application/pdf" || /\.pdf$/i.test(file.name) ||
        new TextDecoder().decode(file.bytes.subarray(0, 5)) === "%PDF-")) {
      return checkBankPdf(file.bytes, period);
    }
    if (!kind) return [{ check: "received", status: "pass", message: "Received. Your accountant will look at this one." }];
    return engine.checkFile({ kind, csv: toCsv(file) }, period);
  },
  reconcile: (register, gstr2b) => engine.reconcile(toCsv(register), toCsv(gstr2b)),
  buildNudge: engine.buildNudge,
};
