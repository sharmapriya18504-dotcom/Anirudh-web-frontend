import React from 'react';
import PageView from '../../src/views/CaseStudiesPage.jsx';
import { metadataFor } from '../../src/site/seo.js';

export async function generateMetadata() {
  return metadataFor({
    title: "SEO Case Studies | Anirudh Kumar",
    description: "Case studies from Anirudh Kumar for clinics, manufacturers and coaching institutes.",
    path: "/case-studies",
  });
}

export default function Page() {
  return <PageView />;
}
