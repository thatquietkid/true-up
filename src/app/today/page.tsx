import type { Metadata } from "next";
import { drawPangolin } from "@/brand/pangolin";
import { Art } from "@/components/brand";
import { StaffHeader } from "@/components/staff";
import { staffPage } from "../guard";
import { TodayBoard } from "./board";

export const metadata: Metadata = { title: "Today" };
const { body } = drawPangolin({ cols: 180, rows: 44 });

export default async function TodayPage() {
  const { staff, engagements } = await staffPage();
  const [board, clients] = await Promise.all([engagements.today(), engagements.listClients()]);
  return (
    <main className="min-h-dvh">
      <TodayBoard board={board} clients={clients.map(({ id, name }) => ({ id, name }))} me={staff.name}
        header={<StaffHeader staff={staff} />}
        art={<Art body={body} className="absolute top-[4.75rem] left-[56vw] -z-10 text-[0.8vw] max-lg:hidden" />} />
    </main>
  );
}
