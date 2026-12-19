import "server-only";
import { redirect } from "next/navigation";
import { AppError } from "../server/errors";
import { staffServer } from "./session";

/** For staff pages: their data, or the sign-in page. */
export async function staffPage() {
  try {
    return await staffServer();
  } catch (error) {
    if (error instanceof AppError && (error.code === "signed_out" || error.code === "forbidden")) redirect("/sign-in");
    throw error;
  }
}
