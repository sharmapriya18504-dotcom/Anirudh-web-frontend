import React from 'react';
import PageView from '../../src/views/AdsLucknowPage.jsx';
import { metadataFor } from '../../src/site/seo.js';

export async function generateMetadata() {
  return metadataFor({
    title: "Google Ads and Meta Ads in Lucknow | Anirudh Kumar",
    description: "Google Ads and Meta ads in Lucknow, set up for enquiries and sales.",
    path: "/ads-lucknow",
  });
}

export default function Page() {
  return <PageView />;
}
