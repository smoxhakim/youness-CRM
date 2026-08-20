'use client';

import { useParams } from 'next/navigation';
import { SaleDetail } from '@/components/sale-detail';

export default function AdminSaleDetailPage() {
  const { id } = useParams<{ id: string }>();
  return <SaleDetail saleId={id} backHref="/admin/sales" backLabel="Sales" />;
}
