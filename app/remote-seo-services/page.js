import React from 'react';
import PageView from '../../src/views/RemoteSeoPage.jsx';
import { metadataFor } from '../../src/site/seo.js';

export async function generateMetadata() {
  return metadataFor({
    title: "Remote SEO Services across India | Anirudh Kumar",
    description: "Remote SEO and digital marketing for businesses across India, with on-site work in Lucknow, Kanpur and Noida.",
    path: "/remote-seo-services",
  });
}

export default function Page() {
  return <PageView />;
}
