import path from 'path';
import { fileURLToPath, pathToFileURL } from 'url';
import { query } from './db.js';
import { migrate } from './migrate.js';
import { insertRow, slugify } from './util.js';

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '../..');

function json(value) {
  return JSON.stringify(value);
}

const services = [
  { title: 'SEO (Search Engine Optimization)', summary: 'Rank on Google Page #1 when buyers in your city search for your exact services.', description: 'Get your website to rank on Google Page #1 when prospects search for your exact services. Core Web Vitals fixes, high-intent keyword targeting, and ethical authority building.', image: '/images/service-seo.jpg', badge: 'Organic Search', tag: 'Google Page #1', link_url: '/seo-lucknow', pills: ['Core Web Vitals', 'Commercial Keywords', 'Authority Links'], details: ['Technical SEO (Crawlability, Core Web Vitals, Sub-1.5s Speed)', 'On-Page Optimization (Title tags, Schema markup, Search Intent)', 'Authority Link Building (Ethical, White-Hat High-DA Links)'] },
  { title: 'Local SEO & Google Business Profile', summary: 'Dominate Google Maps and "near me" searches so local customers call you before competitors.', description: 'Show up in Google Maps and nearby search results so local customers call you before your competitors down the street.', image: '/images/service-local.jpg', badge: 'Local 3-Pack', tag: 'Google Maps', link_url: '/seo-expert-kanpur', pills: ['Map 3-Pack Ranking', 'Directory Citations', 'Review Funnels'], details: ['Google Business Profile Setup, Claim & Reinstatement', 'Map 3-Pack Rank Tracking Across Target Neighborhoods', 'Local Citation Consistency & Review Generation System'] },
  { title: 'Google Ads & Meta Performance Ads', summary: 'High-converting ad campaigns engineered for phone inquiries and sales, not vanity clicks.', description: 'High-converting paid advertising engineered to generate measurable business revenue. Complete tracking so you know exactly what every rupee returns.', image: '/images/service-ads.jpg', badge: 'Performance Media', tag: 'Verified ROAS', link_url: '/ads-lucknow', pills: ['High-Intent Search Ads', 'Meta Retargeting', 'Zero Budget Waste'], details: ['High-Intent Google Search Ads Targeting Active Buyers', 'Meta Ads (Facebook & Instagram) Retargeting Funnels', 'GA4 Server-Side Conversion Tracking & Negative Keywords'] },
  { title: 'Social Media Marketing (SMM)', summary: 'Consistent, brand-building content across Instagram and LinkedIn that earns customer trust.', description: 'Consistent, brand-building content across Instagram, LinkedIn, and Facebook that builds trust and turns followers into qualified business enquiries.', image: '/images/service-social.jpg', badge: 'Brand Recall', tag: 'High Retention', link_url: '/smm-lucknow', pills: ['Short-Form Video', 'Visual Templates', 'Audience Nurturing'], details: ['Short-Form Video (Reels) & Visual Identity Templates', '30-Day Strategic Content Calendar Planning', 'Lead Nurturing & Community Engagement Frameworks'] },
  { title: 'Website Development & Landing Pages', summary: 'Ultra-fast, mobile-first websites designed from day one to turn visitors into booked inquiries.', description: 'Ultra-fast, mobile-first websites and conversion landing pages engineered to convert incoming organic and paid visitors into booked appointments.', image: '/images/service-web.jpg', badge: 'Fast & SEO-Ready', tag: '<1.5s PageSpeed', link_url: '/web-dev-lucknow', pills: ['Sub-1.5s Load Time', 'Mobile-First Architecture', 'Conversion Layout'], details: ['Sub-1.5s Load Times & 90+ Mobile Core Web Vitals', 'Modern Lightweight Architecture (0 Bloated Plugins)', 'Conversion-Focused Layouts & Structured SEO Data'] },
  { title: 'Growth Advisory & SEO Consulting', summary: 'Direct strategy sessions to audit your marketing funnel, fix bottlenecks, and scale revenue.', description: 'Not ready for a full retainer? Book a direct strategic session with Anirudh. I review your marketing funnel, audit bottlenecks, and deliver a prioritized 90-day action plan.', image: '/images/service-growth.jpg', badge: '1-on-1 Guidance', tag: '90-Day Blueprint', link_url: '/seo-consultant', pills: ['Funnel Architecture', 'Competitor Gap Review', 'Direct Strategy'], details: ['Complete Digital Architecture & Competitor Gap Audit', 'Wasted Ad Spend Diagnostic & Organic Leak Fixes', 'Prioritized 90-Day Execution Roadmap for Your Budget'] },
];

const cases = [
  {
    project_name: 'Multi-Specialty Healthcare Clinic',
    category: 'Healthcare Clinic',
    location: 'Lucknow',
    thumbnail: '/images/case-clinic.jpg',
    description: 'Procedure page optimization and local citation clean-up for high-intent medical queries.',
    metrics: { heroMetric: '+287%', heroMetricLabel: 'Patient Calls Growth', beforeAfter: '8 calls/mo ➔ 31 calls/mo', highlights: ['Top 3 Google Maps Pack', '12 Keywords Page #1'] },
  },
  {
    project_name: 'Cotton Apparel & Textile Manufacturer',
    category: 'Manufacturing & B2B',
    location: 'Kanpur',
    thumbnail: '/images/case-textile.jpg',
    description: 'Restructured high-intent Google Search and Meta Ads to capture wholesale buyers.',
    metrics: { heroMetric: '7.2x', heroMetricLabel: 'Verified Ad ROAS', beforeAfter: '1.5x ROAS ➔ 7.2x Verified ROAS', highlights: ['₹15L+ Monthly Trade', '45+ B2B Accounts'] },
  },
  {
    project_name: 'Competitive Exam Coaching Institute',
    category: 'Education & Admissions',
    location: 'Lucknow & NCR',
    thumbnail: '/images/case-coaching.jpg',
    description: 'Targeted competitive exam keywords across UP to fill student batches ahead of admissions.',
    metrics: { heroMetric: '#1 Rank', heroMetricLabel: 'Google Maps 3-Pack', beforeAfter: 'Page 4 ➔ #1 Google Maps 3-Pack', highlights: ['1,280 Clicks / Month', '100% Batches Filled'] },
  },
];

const steps = [
  ['01', 'Free SEO & Health Audit', 'Zero Cost • 24-48 Hours Turnaround', 'I perform an in-depth review of your website architecture, Google Search Console data, Google Business Profile, PageSpeed, and top local competitors in your niche.', ['Technical health & crawl error report', 'Local competitor keyword gap checklist', 'PageSpeed & Core Web Vitals diagnostic', 'Actionable priority roadmap'], 'bi-search'],
  ['02', 'Custom Action Plan', 'Budget Aligned • Transparent Scope', 'No generic packages. You receive a structured roadmap custom-built for your business goals, target locations (Lucknow, Kanpur, Noida or Pan-India), and budget.', ['High-intent keyword target list', 'Content calendar & location page structure', 'Expected timeline for first visible rankings', 'Transparent quote with month-to-month flexibility'], 'bi-clipboard2-check-fill'],
  ['03', 'Precision Execution', 'Hands-On • Ethical White-Hat Work', 'I personally execute all technical on-page fixes, schema markup, Google Maps optimization, localized landing pages, content updates, and paid advertising campaigns.', ['Meta tags, titles, headings & schema implementation', 'Google Business Profile category & citation tuning', 'Content publishing & internal linking hubs', 'Conversion tracking & lead webhook setup'], 'bi-gear-wide-connected'],
  ['04', 'Track & Continual Optimization', 'Data-Driven • Weekly Monitoring', 'SEO is never set-and-forget. I continuously monitor keyword positions, user behavior, click-through rates, and algorithmic changes to double down on what works.', ['Search Console impressions & clicks analysis', 'A/B testing on ad copies and landing page CTAs', 'Elimination of low-performing budget drains', 'Rapid adjustments to competitor movements'], 'bi-graph-up-arrow'],
  ['05', 'Plain-Language Report & Scale', 'No Jargon • Direct Review Call', 'You get a clean, easy-to-read PDF report showing exact rankings, calls received, and leads generated. No vanity metrics — only numbers that affect your revenue.', ['Monthly PDF report with plain-language summary', 'Direct WhatsApp & voice call review with Anirudh', 'Next-month growth & expansion objectives', 'Seamless scaling with zero lock-in contracts'], 'bi-award-fill'],
];

const plans = [
  ['Starter', '₹8,000', 'For small businesses and startups building their online presence.', 'Get Started with Starter', 0, ['On-page SEO (up to 10 pages)', 'Google Business Profile setup', '2 blog posts per month', 'Monthly report', 'WhatsApp support'], ['Ad management', 'Social media management']],
  ['Professional', '₹18,000', 'For growing businesses that need SEO and ads together.', 'Get Started with Professional', 1, ['Complete SEO (20+ pages)', 'Social media management (2 platforms)', 'Meta Ads management', 'Google Ads setup', '4 blog posts per month', 'Weekly reporting', 'Priority WhatsApp support'], []],
  ['Enterprise', '₹35,000', 'For established brands that want full-scale digital marketing.', "Let's Talk Enterprise", 0, ['Everything in Professional', 'Social media management (4 platforms)', 'Meta Ads and Google Ads', '8 blog posts per month with content strategy', 'YouTube SEO and management', 'Website development included', 'Me as your dedicated point of contact'], []],
];

const faqs = [
  ['How is working with you different from an agency?', 'You deal with me directly. I plan the strategy and do the work myself, so there is no handover to juniors and no confusion between sales and delivery.'],
  ['How long does SEO take to show results?', "Usually the first improvements are visible in 2 to 3 months, and stronger results come in 4 to 6 months. It depends on competition, your website's current condition and your niche. I will give you an honest estimate after the audit."],
  ['What is included in the free SEO audit?', 'I check your technical health, on-page SEO, speed, Google Business Profile, top competitors and keyword opportunities. You receive a clear, actionable report with the biggest problems and how to fix them.'],
  ['Do I have to sign a long-term contract?', 'No. Work is month-to-month. If I am not delivering measurable value, you can leave anytime.'],
  ['What kind of businesses do you work with?', 'I work with healthcare clinics and doctors, coaching and education institutes, real estate consultants, e-commerce/D2C brands, local service businesses, and manufacturing/B2B suppliers across Lucknow, Kanpur, Noida and India.'],
  ['How will I get updates and reports?', 'Through WhatsApp for quick day-to-day questions and a monthly PDF report with numbers explained in plain language, not confusing jargon.'],
  ['Can you build or redesign my website too?', 'Yes. I build fast, mobile-friendly websites and conversion-focused landing pages with SEO built in from day one.'],
  ['How do we get started?', 'Request the free audit using the form below or message me directly on WhatsApp (+91 86046 25862). I will review your site and reply within 24 hours guaranteed.'],
];

const testimonials = [
  ['Dr. Rahul Mishra', 'Clinic Founder', 'Gomti Nagar, Lucknow', 'Anirudh ne hamare clinic ki Google ranking completely transform kar di. Pehle page 4 par the, ab page 1 par aate hain. Appointments 3 guna ho gayi. Direct baat hoti hai, koi junior nahi — bilkul genuine person hai.'],
  ['Priya Sharma', 'Garments Brand Co-Founder', 'Kanpur City', 'Meta Ads ke baare mein humein clarity nahi thi. Anirudh ne clear funnel banaya aur hamare products ki wholesale inquiries 5x ho gayi. ROAS 7x se zyada aa raha hai. Best ROI investment!'],
  ['Amit Verma', 'Institute Director', 'Hazratganj, Lucknow', 'Hamari coaching ke admissions bohot slow the. Anirudh Kumar ka SEO aur Google Business Profile combination kamaal ka tha. 4 mahine mein Hazratganj ke top searches mein aa gaye.'],
];

await migrate();
const [existing] = await query('SELECT COUNT(*) AS total FROM services');
if (existing.total > 0) {
  console.log('Content is already seeded. Nothing was duplicated.');
  process.exit(0);
}

await insertRow('hero_content', {
  id: 1,
  eyebrow: 'SEO EXPERT & DIGITAL MARKETER',
  heading: 'SEO Expert & Digital Marketer for',
  highlight: 'Growing Businesses',
  description: 'Hi, I\'m <strong>Anirudh Kumar</strong>. I help businesses get found on <span style="color:#FF6B00;font-weight:600">Google</span>, <span style="color:#FF6B00;font-weight:600">Maps</span> and social media, and turn that visibility into real <span style="color:#FF6B00;font-weight:600">enquiries and sales</span>. I work remotely across India and on-site in Lucknow, Kanpur and Noida.',
  portrait: '/Untitled design (12).png',
  background_image: null,
  cta_text: 'Get My Free SEO Audit',
  cta_url: '#audit',
  secondary_text: 'Chat on WhatsApp',
  secondary_url: 'https://wa.me/918604625862?text=Hi%20Anirudh!%20I%20need%20digital%20marketing%20help%20for%20my%20business.',
  socials: json([
    { label: 'LinkedIn', url: 'https://www.linkedin.com/in/anirudhkumar' },
    { label: 'Instagram', url: 'https://www.instagram.com/anirudhkumar' },
    { label: 'WhatsApp', url: 'https://wa.me/918604625862' },
  ]),
  expertise: json(['Technical SEO', 'Local SEO', 'Google Ads', 'Meta Ads', 'Websites']),
});

await insertRow('about_content', {
  id: 1,
  heading: 'Direct Freelance Partner, Not An Agency Bureaucracy',
  description: 'I help clinics, manufacturers, coaching institutes, and growing businesses across Lucknow, Kanpur, Noida, and India dominate search rankings and generate predictable revenue. I keep my client list intentionally small so every project receives my direct attention.',
  image: '/Untitled design (12).png',
  bullets: json(['Direct senior execution', 'Revenue-focused SEO', 'Plain-language reports', 'Month-to-month retainers']),
  experience: '5+ years',
  location: 'Lucknow, Kanpur, Noida, and remote across India',
  socials: json([{ label: 'WhatsApp', url: 'https://wa.me/918604625862' }]),
});

for (let index = 0; index < services.length; index += 1) {
  const item = services[index];
  await insertRow('services', {
    title: item.title,
    slug: slugify(item.title),
    summary: item.summary,
    description: item.description,
    details: json(item.details),
    image: item.image,
    icon: null,
    badge: item.badge,
    tag: item.tag,
    link_url: item.link_url,
    pills: json(item.pills),
    seo_title: item.title,
    seo_description: item.summary,
    sort_order: index + 1,
    status: 'published',
  });
}

const skillNames = ['Technical SEO', 'Local SEO', 'Google Ads', 'Meta Ads', 'Social Media', 'Websites', 'Content'];
for (let index = 0; index < skillNames.length; index += 1) {
  await insertRow('skills', { name: skillNames[index], level_label: 'Core service', percentage: null, sort_order: index + 1, is_active: 1 });
}

for (let index = 0; index < cases.length; index += 1) {
  const item = cases[index];
  const id = await insertRow('case_studies', {
    ...item,
    slug: slugify(item.project_name),
    client_name: null,
    challenge: null,
    strategy: null,
    implementation: null,
    results: item.description,
    metrics: json(item.metrics),
    project_url: null,
    featured: index === 0 ? 1 : 0,
    sort_order: index + 1,
    status: 'published',
  });
  await insertRow('case_study_images', { case_study_id: id, url: item.thumbnail, alt_text: item.project_name, sort_order: 1 });
}

for (let index = 0; index < steps.length; index += 1) {
  const [step, title, subtitle, description, deliverables, icon] = steps[index];
  await insertRow('process_steps', {
    step_label: step,
    title,
    subtitle,
    description,
    deliverables: json(deliverables),
    icon,
    sort_order: index + 1,
    is_active: 1,
  });
}

for (let index = 0; index < plans.length; index += 1) {
  const [name, price, description, cta, featured, included, excluded] = plans[index];
  const id = await insertRow('pricing_plans', {
    name,
    slug: slugify(name),
    price,
    period: '/month',
    description,
    cta_label: cta,
    cta_url: '/contact',
    featured,
    sort_order: index + 1,
    status: 'published',
  });
  let order = 1;
  for (const feature of included) {
    await insertRow('pricing_features', { plan_id: id, feature, included: 1, sort_order: order });
    order += 1;
  }
  for (const feature of excluded) {
    await insertRow('pricing_features', { plan_id: id, feature, included: 0, sort_order: order });
    order += 1;
  }
}

for (let index = 0; index < testimonials.length; index += 1) {
  const [client, designation, city, review] = testimonials[index];
  await insertRow('testimonials', {
    client_name: client,
    designation,
    city,
    photo: null,
    review,
    rating: 5,
    sort_order: index + 1,
    status: 'published',
  });
}

const { BLOGS } = await import(pathToFileURL(path.join(root, 'src/data/blogs.js')).href);
for (const post of BLOGS) {
  let [category] = await query('SELECT id FROM blog_categories WHERE slug = ?', [slugify(post.category)]);
  if (!category) {
    const categoryId = await insertRow('blog_categories', { name: post.category, slug: slugify(post.category) });
    category = { id: categoryId };
  }
  const parsed = new Date(post.date);
  const postId = await insertRow('blog_posts', {
    title: post.title,
    slug: post.slug,
    excerpt: post.excerpt,
    content: post.content,
    image: post.image,
    image_alt: post.title,
    author: post.author || 'Anirudh Kumar',
    category_id: category.id,
    reading_time: post.readTime,
    display_date: post.date,
    toc_enabled: 1,
    toc_overrides: null,
    seo_title: post.title,
    seo_description: post.excerpt,
    canonical_url: null,
    og_image: post.image,
    status: 'published',
    publish_at: Number.isNaN(parsed.getTime()) ? null : parsed.toISOString().slice(0, 19).replace('T', ' '),
  });
  for (const tag of post.tags || []) {
    let [row] = await query('SELECT id FROM blog_tags WHERE slug = ?', [slugify(tag)]);
    if (!row) {
      const tagId = await insertRow('blog_tags', { name: tag, slug: slugify(tag) });
      row = { id: tagId };
    }
    await query('INSERT INTO blog_post_tags (post_id, tag_id) VALUES (?, ?)', [postId, row.id]);
  }
}

for (let index = 0; index < faqs.length; index += 1) {
  await insertRow('faqs', { question: faqs[index][0], answer: faqs[index][1], sort_order: index + 1, is_active: 1 });
}

const nav = [
  ['Home', '/', 1],
  ['About', '/about', 2],
  ['Services', '/services', 3],
  ['Case Studies', '/case-studies', 4],
  ['Pricing', '/pricing', 5],
  ['Blog', '/blog', 6],
  ['Contact', '/contact', 7],
];
let servicesId = null;
for (const [label, url, order] of nav) {
  const id = await insertRow('navigation_items', { label, url, icon: null, parent_id: null, sort_order: order, is_visible: 1 });
  if (url === '/services') servicesId = id;
}
const children = [
  ['All 6 Services Overview', '/services'],
  ['Lucknow SEO (On-Site)', '/seo-expert-lucknow'],
  ['Kanpur SEO (On-Site)', '/seo-expert-kanpur'],
  ['Noida SEO (On-Site / Hybrid)', '/seo-expert-noida'],
  ['Remote SEO (Pan-India)', '/remote-seo-services'],
];
for (let index = 0; index < children.length; index += 1) {
  await insertRow('navigation_items', {
    label: children[index][0],
    url: children[index][1],
    icon: null,
    parent_id: servicesId,
    sort_order: index + 1,
    is_visible: 1,
  });
}

await insertRow('footer_settings', {
  id: 1,
  about_text: 'Freelance SEO Expert & Digital Marketer. Remote across India. On-site in Lucknow, Kanpur and Noida.',
  copyright: `© ${new Date().getFullYear()} Anirudh Kumar. All rights reserved.`,
  socials: json([
    { label: 'LinkedIn', url: 'https://www.linkedin.com/in/anirudhkumar' },
    { label: 'Instagram', url: 'https://www.instagram.com/anirudhkumar' },
    { label: 'Twitter', url: 'https://twitter.com/anirudhkumar' },
    { label: 'WhatsApp', url: 'https://wa.me/918604625862' },
  ]),
  columns: json([]),
});

await insertRow('contact_settings', {
  id: 1,
  phone: '+91 86046 25862',
  email: 'anirudhkumarseo@gmail.com',
  whatsapp: '+91 86046 25862',
  location: 'On-site in Lucknow, Kanpur and Noida. Remote across India.',
  hours: 'Replies within 24 hours',
  socials: json([{ label: 'WhatsApp', url: 'https://wa.me/918604625862' }]),
  form_labels: json({ name: 'Your Name', phone: 'Phone / WhatsApp', submit: 'Send My Request to Anirudh' }),
  cta_text: 'Request Your Free 15-Minute Audit',
});

await insertRow('appearance_settings', {
  id: 1,
  accent: '#FF6B00',
  logo: '/Untitled design (12).png',
  favicon: null,
  light_bg: '#FFFFFF',
  dark_bg: '#111111',
  font: null,
  button_radius: null,
});

await insertRow('interaction_settings', {
  id: 1,
  animations_enabled: 1,
  animation_style: 'soft',
  intensity: 'normal',
  hover_enabled: 1,
  scroll_reveal: 1,
  sound_enabled: 1,
  sound_volume: 1,
  sound_url: null,
});

await query(
  `INSERT INTO seo_pages (path, title, description, robots) VALUES (?, ?, ?, 'index,follow')`,
  ['/', 'Anirudh Kumar | SEO Expert & Digital Marketer', 'SEO and digital marketing for growing businesses in Lucknow, Kanpur, Noida, and across India.']
);

console.log('Seeded the live website content into MySQL.');

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  process.exit(0);
}
