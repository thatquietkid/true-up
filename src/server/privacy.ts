import { createHash } from "node:crypto";

export type Firm = { name: string; contact: string };

/**
 * What a client reads before their first upload. Covers the DPDP Rules 2025 (rule 3) and sections 5 and 6 of the Act:
 * the data, the purpose, withdrawing, other rights, complaints, and a contact. Have a lawyer read it before real use.
 */
export type PrivacyNotice = {
  version: string;
  language: "en";
  title: string;
  data: string[];
  purpose: string;
  withdraw: string;
  rights: string;
  complain: string;
  contact: string;
};

/** The version comes from the words themselves, so any change asks clients to agree again. */
export function privacyNotice(firm: Firm): PrivacyNotice {
  const words = {
    language: "en" as const,
    title: `How ${firm.name} uses your documents`,
    data: [
      "Your name, and your phone number if you gave it to us",
      "Bank statements, including account details and transactions",
      "Sales and purchase registers, including the names and GSTINs of the people you trade with",
      "Income, tax, loan and supplier documents on your checklist",
    ],
    purpose: `${firm.name} collects these to check that they are complete and to prepare the tax returns and audits you have asked for. They are not used for anything else.`,
    withdraw: "You can withdraw at any time from this link, in one step. We then stop using your documents and delete them, except where the law says we must keep them. Work already done stays valid.",
    rights: `You can ask to see, correct or delete your information, name someone to act for you, or raise a concern. Write to ${firm.contact}.`,
    complain: "If we do not settle your concern, you can complain to the Data Protection Board of India.",
    contact: firm.contact,
  };
  return { version: createHash("sha256").update(JSON.stringify(words)).digest("hex").slice(0, 12), ...words };
}
