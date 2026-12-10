import { EquipmentEditPage } from "@/components/EquipmentPages";

export default async function Page({ params }: PageProps<"/projects/[code]/equipment/new">) {
  return <EquipmentEditPage code={decodeURIComponent((await params).code)} />;
}
