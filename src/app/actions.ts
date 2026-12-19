"use server";

import { server } from "../server";
import type { DocumentNote, IncomingFile, NewClient, NewEngagement } from "../server/engagement";
import { AppError, type ErrorCode } from "../server/errors";
import type { Move, Settle } from "../server/review";

// WARNING: there are no staff logins yet, so `actor` is whatever the caller sends. Once a page imports a staff
// action, anyone who can open that page can call it. Put staff pages behind a login before using real client data.

export type Result<T> = { ok: true; data: T } | { ok: false; code: ErrorCode; message: string };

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

async function readFile(form: FormData): Promise<IncomingFile> {
  const file = form.get("file");
  if (!(file instanceof File)) throw new AppError("invalid", "Choose a file first");
  return { name: file.name, mimeType: file.type || "application/octet-stream", bytes: new Uint8Array(await file.arrayBuffer()) };
}

// Client upload page. The form has one field, "file".
export async function uploadFromClient(token: string, key: string, form: FormData) {
  return run(async () => server().engagements.uploadFromClient(token, key, await readFile(form)));
}

// Staff.
export async function createClient(input: NewClient) {
  return run(async () => server().engagements.createClient(input));
}
export async function openEngagement(input: NewEngagement) {
  return run(async () => server().engagements.open(input));
}
export async function uploadFromFirm(engagementId: string, key: string, actor: string, form: FormData) {
  return run(async () => server().engagements.uploadFromFirm(engagementId, key, await readFile(form), actor));
}
export async function requestDocument(input: DocumentNote) {
  return run(async () => server().engagements.requestDocument(input));
}
export async function confirmDocument(input: DocumentNote) {
  return run(async () => server().engagements.confirmDocument(input));
}
export async function draftNudge(engagementId: string) {
  return run(async () => server().engagements.draftNudge(engagementId));
}
export async function retryReconcile(engagementId: string) {
  return run(async () => server().engagements.retryReconcile(engagementId));
}
export async function moveEngagement(input: Move) {
  return run(async () => server().review.move(input));
}
export async function settleException(input: Settle) {
  return run(async () => server().review.settleException(input));
}
