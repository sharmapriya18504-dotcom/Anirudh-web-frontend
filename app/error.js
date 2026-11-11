'use client';

import React from 'react';

export default function Error({ reset }) {
  return (
    <section className="container" style={{ padding: '140px 0 80px', textAlign: 'center' }}>
      <h1 className="section-heading">This page could not be loaded</h1>
      <p style={{ margin: '16px 0 28px' }}>The content request failed. You can try again.</p>
      <button className="btn btn-orange" type="button" onClick={() => reset()}>Try again</button>
    </section>
  );
}
