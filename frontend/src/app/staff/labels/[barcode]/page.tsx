import { LabelDocument } from "@/components/label-document";
export default async function Labels({
  params,
  searchParams,
}: {
  params: Promise<{ barcode: string }>;
  searchParams: Promise<{ shop?: string; lot?: string }>;
}) {
  const { barcode } = await params;
  const { shop, lot } = await searchParams;
  return <LabelDocument barcode={barcode} shop={shop} lot={lot} />;
}
