import React from 'react';
import PageView from '../../src/views/BlogPage.jsx';
import { metadataFor } from '../../src/site/seo.js';

export async function generateMetadata() {
  return metadataFor({
    title: "SEO Blog and Local Guides | Anirudh Kumar",
    description: "Practical SEO guides for Google Maps, clinics, coaching institutes, ads and local businesses in India.",
    path: "/blog",
  });
}

export default function Page() {
  return <PageView />;
}
