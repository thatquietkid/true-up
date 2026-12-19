import "server-only";
import { checks } from "../checks";
import { engagementService } from "./engagement";
import { reviewService } from "./review";
import { connect, settings } from "./supabase";

function create() {
  const { db, files } = connect();
  return { db, engagements: engagementService({ db, files, checks, appUrl: () => settings().appUrl, firm: () => settings().firm }), review: reviewService({ db }) };
}

let instance: ReturnType<typeof create> | undefined;

/** Created on first use, so a build does not need the environment variables. */
export const server = () => (instance ??= create());
