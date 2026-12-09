import { LabelDocument } from "@/components/label-document";
export default async function Labels({
  params,
}: {
  params: Promise<{ barcode: string }>;
}) {
  const { barcode } = await params;
  return <LabelDocument barcode={barcode} />;
}
