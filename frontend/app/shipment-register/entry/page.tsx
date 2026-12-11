// File: frontend/app/shipment-register/entry/page.tsx
'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import ShipmentWizard from '../ShipmentWizard';

export default function ShipmentEntryPage() {
  const [no, setNo] = useState<string | null>(null);
  useEffect(() => setNo(new URLSearchParams(window.location.search).get('no') ?? ''), []);
  if (no === null) return null;

  return (
    <main style={{ fontFamily: 'var(--font-family, inherit)', width: '100%', padding: 4 }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12 }}>
        <h1>{no ? `Edit shipment ${no}` : 'New shipment'}</h1>
        
        <Link href="/shipment-register/history" style={{ padding: '6px 12px', borderRadius: 6, background: 'rgb(3, 101, 206)', color: 'white', fontSize: 'var(--font-size-body,14px)' }}>
          View history
        </Link>
      </div>
      <ShipmentWizard key={no} shipmentNo={no || undefined} />
    </main>
  );
}