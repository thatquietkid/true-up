import type { ItemStatus } from "@/server/types";

/**
 * The landing page's demo: one made-up client, one document, from the reminder to a file that is ready.
 * What True-up says in it is checked against the real thing in tests/story.test.ts.
 */
export const STEPS = [
  { title: "Send one WhatsApp message", text: "True-up writes it for you and lists only what is missing. Your client taps the link. There is no app to install and no password." },
  { title: "Let True-up check what comes back", text: "It reads each document while the client is still on the page. If something is wrong, it tells them what to fix, so your staff do not have to call." },
  { title: "Start when the file is complete", text: "Your board changes by itself. Until every document has passed, the file stays in Waiting and nobody can begin work on it." },
] as const;

export type Beat = {
  step: 0 | 1 | 2;
  screen: "chat" | "upload";
  /** How long it stays, in milliseconds. */
  hold: number;
  register: ItemStatus;
  ready: boolean;
  message?: string[];
  /** The client's finger is on the link or the button. */
  pressing?: boolean;
  checking?: boolean;
  file?: string;
  answer?: string;
};

export const BEATS: Beat[] = [
  { step: 0, screen: "chat", hold: 3400, register: "missing", ready: false, message: ["Hi! Please upload the remaining documents:", "• Purchase register"] },
  { step: 0, screen: "chat", hold: 1100, register: "missing", ready: false, pressing: true },
  { step: 1, screen: "upload", hold: 1500, register: "missing", ready: false },
  { step: 1, screen: "upload", hold: 1300, register: "missing", ready: false, checking: true, file: "november-bills.csv" },
  { step: 1, screen: "upload", hold: 4200, register: "issue", ready: false, file: "november-bills.csv", answer: "Row 3: This supplier invoice appears twice. Check the duplicate entry." },
  { step: 1, screen: "upload", hold: 1300, register: "missing", ready: false, checking: true, file: "november-bills-fixed.csv" },
  { step: 2, screen: "upload", hold: 5200, register: "ok", ready: true, file: "november-bills-fixed.csv" },
];
