import { EquipmentSummaryPage } from "@/components/EquipmentPages";

export default async function Page({ params }: PageProps<"/projects/[code]/equipment/summary">) {
  return <EquipmentSummaryPage code={decodeURIComponent((await params).code)} />;
}
