import React from 'react';
import PageView from '../../src/views/ThankYouPage.jsx';
import { metadataFor } from '../../src/site/seo.js';

export async function generateMetadata() {
  const meta = await metadataFor({
    title: "Thank You | Anirudh Kumar",
    description: "Your message has been received. Anirudh Kumar will review it personally.",
    path: "/thank-you",
  });
  return { ...meta, robots: { index: false, follow: false } };
}

export default function Page() {
  return <PageView />;
}
