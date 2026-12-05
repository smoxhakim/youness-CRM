'use client';

import { useState } from 'react';
import dynamic from 'next/dynamic';
import clsx from 'clsx';

// The scanner and its decoder are fetched only when the overlay first opens.
const BarcodeScanner = dynamic(() => import('./barcode-scanner'), { ssr: false });

type ScanButtonProps = {
  /** Receives the scanned or typed code. The overlay closes first unless keepOpen is set. */
  onCode: (code: string) => void;
  label?: string;
  title?: string;
  keepOpen?: boolean;
  className?: string;
  'aria-label'?: string;
};

export function ScanButton({
  onCode,
  label = 'Scan',
  title,
  keepOpen = false,
  className,
  'aria-label': ariaLabel
}: ScanButtonProps) {
  const [open, setOpen] = useState(false);

  return (
    <>
      <button
        type="button"
        aria-label={ariaLabel}
        className={clsx('btn-secondary', className)}
        onClick={() => setOpen(true)}
      >
        {label}
      </button>
      {open && (
        <BarcodeScanner
          title={title}
          onClose={() => setOpen(false)}
          onDetected={(code) => {
            if (!keepOpen) setOpen(false);
            onCode(code);
          }}
        />
      )}
    </>
  );
}
