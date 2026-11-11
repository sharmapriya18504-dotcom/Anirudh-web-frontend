import React from 'react';
import PageView from '../../src/views/SmmLucknowPage.jsx';
import { metadataFor } from '../../src/site/seo.js';

export async function generateMetadata() {
  return metadataFor({
    title: "Social Media Marketing in Lucknow | Anirudh Kumar",
    description: "Social media marketing in Lucknow for Instagram and LinkedIn, planned and published with Anirudh Kumar.",
    path: "/smm-lucknow",
  });
}

export default function Page() {
  return <PageView />;
}
