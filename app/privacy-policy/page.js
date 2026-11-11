import React from 'react';
import PageView from '../../src/views/PrivacyPolicyPage.jsx';
import { metadataFor } from '../../src/site/seo.js';

export async function generateMetadata() {
  return metadataFor({
    title: "Privacy Policy | Anirudh Kumar",
    description: "How Anirudh Kumar handles information sent through this website and the contact form.",
    path: "/privacy-policy",
  });
}

export default function Page() {
  return <PageView />;
}
