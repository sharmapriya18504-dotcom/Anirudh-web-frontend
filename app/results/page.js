import React from 'react';
import PageView from '../../src/views/ResultsPage.jsx';
import { metadataFor } from '../../src/site/seo.js';

export async function generateMetadata() {
  return metadataFor({
    title: "SEO Results | Anirudh Kumar",
    description: "How Anirudh Kumar approaches SEO results for clinics, manufacturers, coaching institutes and local businesses.",
    path: "/results",
  });
}

export default function Page() {
  return <PageView />;
}
