import React from 'react';
import PageView from '../../src/views/WhyChooseUsPage.jsx';
import { metadataFor } from '../../src/site/seo.js';

export async function generateMetadata() {
  return metadataFor({
    title: "Why Work with Anirudh Kumar",
    description: "Work directly with Anirudh Kumar. No junior handover, month-to-month engagements, and reports tied to enquiries.",
    path: "/why-choose-us",
  });
}

export default function Page() {
  return <PageView />;
}
