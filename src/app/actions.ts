"use server";

import { server } from "../server";
import type { Agreement, DocumentNote, IncomingFile, NewClient, NewEngagement } from "../server/engagement";
import { AppError, type ErrorCode } from "../server/errors";
import type { Move, Settle } from "../server/review";
import { checkSampleStatement } from "../server/sample";
import { assertMayMove, type Staff } from "../server/staff";
import { session, staffServer } from "./session";

export type Result<T> = { ok: true; data: T } | { ok: false; code: ErrorCode; message: string };

/** Staff actions take the person from their session, never from the request. */
type FromStaff<T> = Omit<T, "actor">;

async function run<T>(work: () => Promise<T>): Promise<Result<T>> {
  try {
    return { ok: true, data: await work() };
  } catch (error) {
    if (!(error instanceof AppError) || error.code === "unavailable") console.error(error);
    return error instanceof AppError
      ? { ok: false, code: error.code, message: error.message }
      : { ok: false, code: "unavailable", message: "Something went wrong. Please try again." };
  }
}

/** Every action below "Staff" must go through this. A test calls each one signed out. */
const asStaff = <T>(work: (app: Awaited<ReturnType<typeof staffServer>>) => Promise<T>) => run(async () => work(await staffServer()));

async function readFile(form: FormData): Promise<IncomingFile> {
  const file = form.get("file");
  if (!(file instanceof File)) throw new AppError("invalid", "Choose a file first");
  return { name: file.name, mimeType: file.type || "application/octet-stream", bytes: new Uint8Array(await file.arrayBuffer()) };
}

// Anyone.
/** The landing page's built-in statement. Takes no file and stores nothing. */
export async function checkSample(which: "short" | "whole") {
  return run(() => checkSampleStatement(which));
}
export async function signIn({ email, password }: { email: string; password: string }): Promise<Result<Staff>> {
  return run(async () => (await session()).signIn(String(email).trim(), String(password)));
}
export async function signOut() {
  return run(async () => (await session()).signOut());
}
/** Everything the client upload page shows, including the privacy notice. */
export async function clientPage(token: string) {
  return run(() => server().engagements.clientView(token));
}
export async function giveConsent(token: string, input: Agreement) {
  return run(() => server().engagements.giveConsent(token, input));
}
export async function withdrawConsent(token: string) {
  return run(() => server().engagements.withdrawConsent(token));
}
/** Client upload page. The link's token is the only credential. The form has one field, "file". */
export async function uploadFromClient(token: string, key: string, form: FormData) {
  return run(async () => server().engagements.uploadFromClient(token, key, await readFile(form)));
}

// Staff.
export async function createClient(input: NewClient) {
  return asStaff(({ engagements }) => engagements.createClient(input));
}
export async function openEngagement(input: FromStaff<NewEngagement>) {
  return asStaff(({ staff, engagements }) => engagements.open({ ...input, actor: staff.name }));
}
export async function uploadFromFirm(engagementId: string, key: string, form: FormData) {
  return asStaff(async ({ staff, engagements }) => engagements.uploadFromFirm(engagementId, key, await readFile(form), staff.name));
}
export async function requestDocument(input: FromStaff<DocumentNote>) {
  return asStaff(({ staff, engagements }) => engagements.requestDocument({ ...input, actor: staff.name }));
}
export async function confirmDocument(input: FromStaff<DocumentNote>) {
  return asStaff(({ staff, engagements }) => engagements.confirmDocument({ ...input, actor: staff.name }));
}
export async function draftNudge(engagementId: string) {
  return asStaff(({ engagements }) => engagements.draftNudge(engagementId));
}
export async function retryReconcile(engagementId: string) {
  return asStaff(({ engagements }) => engagements.retryReconcile(engagementId));
}
export async function moveEngagement(input: FromStaff<Move>) {
  return asStaff(async ({ staff, review }) => {
    assertMayMove(staff, input.action);
    return review.move({ ...input, actor: staff.name });
  });
}
export async function settleException(input: FromStaff<Settle>) {
  return asStaff(({ staff, review }) => review.settleException({ ...input, actor: staff.name }));
}
