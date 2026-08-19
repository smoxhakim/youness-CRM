'use client';

import { useParams } from 'next/navigation';
import { SaleDetail } from '@/components/sale-detail';

export default function EmployeeSaleDetailPage() {
  const { id } = useParams<{ id: string }>();
  return <SaleDetail saleId={id} backHref="/sales" backLabel="My sales" />;
}
