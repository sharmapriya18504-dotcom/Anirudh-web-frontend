import React from 'react';
import Link from 'next/link';

export default function NotFound() {
  return (
    <section className="container" style={{ padding: '140px 0 80px', textAlign: 'center' }}>
      <h1 className="section-heading">This page is not available</h1>
      <p style={{ margin: '16px 0 28px' }}>The link may be old. The homepage, services, and blog are still here.</p>
      <Link className="btn btn-orange" href="/">Back to homepage</Link>
    </section>
  );
}
