import React from 'react';
import PageView from '../../src/views/MarketingKanpurPage.jsx';
import { metadataFor } from '../../src/site/seo.js';

export async function generateMetadata() {
  return metadataFor({
    title: "Digital Marketing in Kanpur | Anirudh Kumar",
    description: "Digital marketing for Kanpur businesses, covering search, Maps, ads and websites.",
    path: "/marketing-kanpur",
  });
}

export default function Page() {
  return <PageView />;
}
