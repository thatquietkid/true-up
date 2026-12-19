import { z } from "zod";
import type { Db } from "./ports";
import type { Engagement } from "./types";
import { actor, id, parse, text } from "./validate";

const move = z.object({
  engagementId: id,
  action: z.enum(["start", "submit", "send_back", "approve"]),
  actor,
  note: z.string().trim().max(500).optional(),
});
const settle = z.object({ exceptionId: id, decision: z.enum(["resolved", "accepted", "open"]), note: text(500), actor });

export type Move = z.input<typeof move>;
export type Settle = z.input<typeof settle>;

/** The rules (who may approve, open exceptions, allowed moves) live in tu_move and tu_settle_exception. */
export function reviewService({ db }: { db: Db }) {
  return {
    /** start: ready to in prep. submit: to review. send_back: to prep, note needed. approve: not by the preparer. */
    async move(input: Move): Promise<Engagement> {
      const v = parse(move, input);
      return db.call("tu_move", { p_engagement_id: v.engagementId, p_action: v.action, p_actor: v.actor, p_note: v.note ?? null });
    },

    /** resolved: fixed. accepted: left as is, with a reason. open: undo an earlier decision. */
    async settleException(input: Settle): Promise<Engagement> {
      const v = parse(settle, input);
      return db.call("tu_settle_exception", { p_exception_id: v.exceptionId, p_status: v.decision, p_note: v.note, p_actor: v.actor });
    },
  };
}
