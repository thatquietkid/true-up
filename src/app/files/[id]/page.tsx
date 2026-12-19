import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { StaffHeader } from "@/components/staff";
import { AppError } from "@/server/errors";
import { staffPage } from "../../guard";
import { FileView } from "./view";

export const metadata: Metadata = { title: "Client file" };

export default async function FilePage({ params }: { params: Promise<{ id: string }> }) {
  const { staff, engagements } = await staffPage();
  const file = await engagements.get((await params).id).catch((error) => {
    if (error instanceof AppError && (error.code === "not_found" || error.code === "invalid")) notFound();
    throw error;
  });
  return <FileView file={file} role={staff.role} me={staff.name} header={<StaffHeader staff={staff} />} />;
}
