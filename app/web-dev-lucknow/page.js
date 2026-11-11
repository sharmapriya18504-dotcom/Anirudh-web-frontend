import React from 'react';
import PageView from '../../src/views/WebDevLucknowPage.jsx';
import { metadataFor } from '../../src/site/seo.js';

export async function generateMetadata() {
  return metadataFor({
    title: "Website Development in Lucknow | Anirudh Kumar",
    description: "Fast, mobile-first websites in Lucknow, built to turn visitors into enquiries.",
    path: "/web-dev-lucknow",
  });
}

export default function Page() {
  return <PageView />;
}
