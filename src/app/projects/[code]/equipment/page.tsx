import { EquipmentListPage } from "@/components/EquipmentPages";

export default async function Page({ params }: PageProps<"/projects/[code]/equipment">) {
  return <EquipmentListPage code={decodeURIComponent((await params).code)} />;
}
