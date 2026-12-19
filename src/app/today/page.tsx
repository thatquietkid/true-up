import type { Metadata } from "next";
import { StaffHeader } from "@/components/staff";
import { staffPage } from "../guard";
import { TodayBoard } from "./board";

export const metadata: Metadata = { title: "Today" };

export default async function TodayPage() {
  const { staff, engagements } = await staffPage();
  const [board, clients] = await Promise.all([engagements.today(), engagements.listClients()]);
  return (
    <main className="min-h-dvh">
      <TodayBoard board={board} clients={clients.map(({ id, name }) => ({ id, name }))} me={staff.name}
        header={<StaffHeader staff={staff} />} />
    </main>
  );
}
