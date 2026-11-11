import React, { createContext, useContext, useEffect, useState } from 'react';
import { applySoundSettings } from '../lib/uiSound.js';

const CmsContext = createContext(null);

export function CmsProvider({ initial = null, children }) {
  const [content, setContent] = useState(initial);
  const [status, setStatus] = useState(initial?.hero ? 'ready' : 'loading');

  useEffect(() => {
    if (initial?.hero) return undefined;
    const base = process.env.NEXT_PUBLIC_API_URL || '';
    let ignore = false;
    fetch(`${base}/api/public/content`, { headers: { Accept: 'application/json' } })
      .then((response) => (response.ok ? response.json() : null))
      .then((data) => {
        if (ignore) return;
        if (data && data.hero) {
          setContent(data);
          setStatus('ready');
        } else {
          setStatus('error');
        }
      })
      .catch(() => {
        if (!ignore) setStatus('error');
      });
    return () => {
      ignore = true;
    };
  }, [initial]);

  useEffect(() => {
    if (!content) return;
    applySoundSettings({
      enabled: content.interaction?.sound_enabled,
      volume: content.interaction?.sound_volume,
    });
    if (Number(content.interaction?.animations_enabled) === 0 || content.interaction?.animation_style === 'none') {
      document.documentElement.dataset.animations = 'off';
    } else {
      delete document.documentElement.dataset.animations;
    }
    if (/^#[0-9a-fA-F]{6}$/.test(content.appearance?.accent || '')) {
      document.documentElement.style.setProperty('--accent', content.appearance.accent);
    }
  }, [content]);

  return <CmsContext.Provider value={{ ...content, status }}>{children}</CmsContext.Provider>;
}

export function CmsNotice() {
  const cms = useCms();
  if (!cms || cms.status === 'ready') return null;
  return (
    <p className="container" style={{ margin: '8px auto 0', color: 'var(--text2)', textAlign: 'center' }}>
      {cms.status === 'error' ? 'Live content could not be loaded. The saved page is still shown.' : 'Loading the latest content…'}
    </p>
  );
}

export function useCms() {
  return useContext(CmsContext);
}

export function usePublishedPosts(fallback) {
  const cms = useCms();
  if (!Array.isArray(cms?.posts)) return fallback;
  return cms.posts.map((post) => ({
    id: post.id,
    slug: post.slug,
    title: post.title,
    category: post.category_name || 'Blog',
    date: post.display_date || '',
    readTime: post.reading_time || '',
    image: mediaUrl(post.image),
    imageAlt: post.image_alt || post.title,
    excerpt: post.excerpt || '',
    content: post.content || '',
    author: post.author,
    tags: post.tags || [],
    tocEnabled: post.toc_enabled !== 0,
  }));
}

export function mediaUrl(url) {
  if (!url) return '';
  if (/^https?:\/\//.test(url) || url.startsWith('/images/') || url.startsWith('/Untitled')) return url;
  return `${process.env.NEXT_PUBLIC_API_URL || ''}${url}`;
}
