import { BillDocument } from "@/components/bill-document";
export default async function BillPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  return <BillDocument id={id} />;
}
