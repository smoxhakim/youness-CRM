'use client';

import { useState } from 'react';

// TODO: break into subcomponents: SaleTypeStep, ProductSearchStep, CartReviewStep, CustomerPickerStep
type SaleStep = 'TYPE' | 'PRODUCTS' | 'CUSTOMER' | 'REVIEW' | 'DONE';

export default function NewSalePage() {
  const [step, setStep] = useState<SaleStep>('TYPE');
  const [saleType, setSaleType] = useState<'UNIT' | 'WHOLESALE' | null>(null);
  // TODO: cart state (items[]), customer state, useMutation via TanStack Query for POST /api/sales

  return (
    <main className="min-h-screen pb-20 p-4">
      <h1 className="text-xl font-semibold mb-4">New Sale</h1>

      {step === 'TYPE' && (
        <div className="grid grid-cols-2 gap-4">
          {/* TODO: large touch-target buttons */}
          <button onClick={() => { setSaleType('UNIT'); setStep('PRODUCTS'); }}>
            Unit Sale
          </button>
          <button onClick={() => { setSaleType('WHOLESALE'); setStep('PRODUCTS'); }}>
            Wholesale Sale
          </button>
        </div>
      )}

      {step === 'PRODUCTS' && (
        <div>
          {/* TODO: product search input, variant picker, quantity stepper, add-to-cart */}
          <p>TODO: product/variant search + cart builder ({saleType})</p>
          <button onClick={() => setStep('CUSTOMER')}>Next: Customer</button>
        </div>
      )}

      {step === 'CUSTOMER' && (
        <div>
          {/* TODO: customer search/select or quick-create form */}
          <p>TODO: pick or create customer</p>
          <button onClick={() => setStep('REVIEW')}>Next: Review</button>
        </div>
      )}

      {step === 'REVIEW' && (
        <div>
          {/* TODO: order summary table, subtotal/discount/total, confirm button -> POST /api/sales */}
          <p>TODO: cart review + confirm</p>
          <button onClick={() => setStep('DONE')}>Confirm Sale</button>
        </div>
      )}

      {step === 'DONE' && (
        <div>
          {/* TODO: show View/Download/Print invoice actions */}
          <p>Sale completed. TODO: invoice actions.</p>
        </div>
      )}

      {/* TODO: bottom nav: Home | Products | New Sale | Sales | Profile */}
    </main>
  );
}
