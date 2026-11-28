'use client';

import React, { useEffect, useMemo, useState } from 'react';
import { Moon, Sun } from 'lucide-react';
import './admin.css';
import { adminApi, uploadAdminFile } from './api.js';
import { mediaUrl } from '../cms/CmsContext.jsx';
import { sanitizeRichText } from '../lib/sanitizeHtml.js';

const ADMIN_THEME_KEY = 'ak_admin_theme';
const ConfirmContext = React.createContext(() => Promise.resolve(false));

function readAdminTheme() {
  if (typeof window === 'undefined') return 'dark';
  const saved = window.localStorage.getItem(ADMIN_THEME_KEY);
  return saved === 'light' || saved === 'dark' ? saved : 'dark';
}

function applyAdminTheme(theme) {
  document.documentElement.setAttribute('data-admin-theme', theme);
  window.localStorage.setItem(ADMIN_THEME_KEY, theme);
}

function ThemeSwitch({ theme, onToggle }) {
  const next = theme === 'dark' ? 'light' : 'dark';
  const label = `Switch to ${next} mode`;
  const Icon = theme === 'dark' ? Moon : Sun;
  return (
    <button className="admin-theme-switch" type="button" aria-pressed={theme === 'light'} aria-label={label} title={label} onClick={onToggle} suppressHydrationWarning>
      <Icon size={16} strokeWidth={1.75} aria-hidden="true" />
    </button>
  );
}

function useConfirm() {
  return React.useContext(ConfirmContext);
}

function ConfirmProvider({ children }) {
  const [message, setMessage] = useState('');
  const resolver = React.useRef(null);

  const ask = (text) => new Promise((resolve) => {
    resolver.current = resolve;
    setMessage(String(text || 'Please confirm.'));
  });

  const answer = (value) => {
    const resolve = resolver.current;
    resolver.current = null;
    setMessage('');
    if (resolve) resolve(value);
  };

  useEffect(() => {
    if (!message) return undefined;
    const onKey = (event) => {
      if (event.key === 'Escape') answer(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [message]);

  return (
    <ConfirmContext.Provider value={ask}>
      {children}
      {message ? (
        <div className="admin-modal-backdrop" role="presentation" onClick={() => answer(false)}>
          <div className="admin-modal" role="dialog" aria-modal="true" aria-labelledby="admin-confirm-title" onClick={(event) => event.stopPropagation()}>
            <h2 id="admin-confirm-title">Please confirm</h2>
            <p>{message}</p>
            <div className="admin-actions">
              <button className="btn btn-orange" type="button" onClick={() => answer(true)}>Continue</button>
              <button className="btn btn-ghost" type="button" onClick={() => answer(false)}>Cancel</button>
            </div>
          </div>
        </div>
      ) : null}
    </ConfirmContext.Provider>
  );
}

const NAV_GROUPS = [
  ['Content', [
    ['dashboard', 'Dashboard'],
    ['hero', 'Homepage'],
    ['about', 'About'],
    ['services', 'Services'],
    ['skills', 'Skills'],
    ['cases', 'Case Studies'],
    ['steps', 'Working Process'],
    ['pricing', 'Pricing'],
    ['testimonials', 'Testimonials'],
    ['blog', 'Blog'],
    ['faqs', 'FAQ'],
  ]],
  ['Site', [
    ['contact', 'Contact'],
    ['navigation', 'Navigation'],
    ['footer', 'Footer'],
    ['media', 'Media Library'],
    ['appearance', 'Appearance'],
    ['interaction', 'Animations & Sounds'],
    ['seo', 'SEO Settings'],
  ]],
  ['Account', [
    ['messages', 'Messages'],
    ['account', 'Admin Settings'],
  ]],
];

const NAV = NAV_GROUPS.flatMap((group) => group[1]);

const RESOURCE_FIELDS = {
  services: [
    ['title', 'Title'], ['slug', 'Slug'], ['summary', 'Card summary', 'textarea'], ['description', 'Full description', 'textarea'],
    ['details', 'Detail points', 'lines'], ['pills', 'Card labels', 'lines'], ['image', 'Image', 'image'], ['badge', 'Badge'], ['tag', 'Tag'],
    ['link_url', 'Link'], ['seo_title', 'SEO title'], ['seo_description', 'SEO description', 'textarea'],
    ['status', 'Status', 'select', ['published', 'draft', 'unpublished']],
  ],
  skills: [
    ['name', 'Skill'], ['level_label', 'Label'], ['percentage', 'Percentage'], ['is_active', 'Visible', 'check'],
  ],
  steps: [
    ['step_label', 'Step number'], ['title', 'Title'], ['subtitle', 'Subtitle'], ['description', 'Description', 'textarea'],
    ['deliverables', 'Deliverables', 'lines'], ['icon', 'Icon class'], ['is_active', 'Visible', 'check'],
  ],
  testimonials: [
    ['client_name', 'Client name'], ['designation', 'Designation'], ['city', 'City'], ['photo', 'Photo URL'],
    ['review', 'Review', 'textarea'], ['rating', 'Rating'], ['status', 'Status', 'select', ['published', 'draft', 'unpublished']],
  ],
  faqs: [
    ['question', 'Question'], ['answer', 'Answer', 'textarea'], ['is_active', 'Visible', 'check'],
  ],
  navigation: [
    ['label', 'Label'], ['url', 'URL'], ['parent_id', 'Parent id'], ['icon', 'Icon'], ['is_visible', 'Visible', 'check'],
  ],
};

function lines(value) {
  if (Array.isArray(value)) return value.join('\n');
  return value || '';
}

function splitLines(value) {
  return String(value || '').split('\n').map((item) => item.trim()).filter(Boolean);
}

export default function AdminApp() {
  const [me, setMe] = useState(undefined);
  const [view, setView] = useState('dashboard');
  const [menu, setMenu] = useState(false);
  const [toast, setToast] = useState('');
  const [theme, setTheme] = useState('dark');
  const resetToken = useMemo(() => (
    typeof window === 'undefined' ? '' : new URLSearchParams(window.location.search).get('reset') || ''
  ), []);

  const notify = (message) => {
    setToast(message);
    window.setTimeout(() => setToast(''), 2800);
  };

  useEffect(() => {
    const saved = readAdminTheme();
    document.documentElement.setAttribute('data-admin-theme', saved);
    setTheme(saved);
  }, []);

  const toggleTheme = () => {
    const next = theme === 'dark' ? 'light' : 'dark';
    document.documentElement.classList.add('admin-theme-animating');
    applyAdminTheme(next);
    setTheme(next);
    window.setTimeout(() => document.documentElement.classList.remove('admin-theme-animating'), 220);
  };

  useEffect(() => {
    if (resetToken) return;
    adminApi('/me').then((user) => setMe(user?.email ? user : null)).catch(() => setMe(null));
  }, [resetToken]);

  return (
    <div className="admin-root" data-admin-theme={theme} suppressHydrationWarning>
      <ConfirmProvider>
      {me ? (
        <aside className={`admin-side ${menu ? 'open' : ''}`}>
          <div className="admin-brand">
            <span className="admin-mark">AK</span>
            <div>
              <strong>Anirudh Kumar</strong>
              <small>Content studio</small>
            </div>
          </div>
          <div className="admin-nav">
            {NAV_GROUPS.map(([group, items]) => (
              <div className="admin-nav-group" key={group}>
                <p className="admin-nav-label">{group}</p>
                {items.map(([id, label]) => (
                  <button key={id} className={view === id ? 'active' : ''} type="button" aria-current={view === id ? 'page' : undefined} onClick={() => { setView(id); setMenu(false); }}>{label}</button>
                ))}
              </div>
            ))}
          </div>
          <button className="admin-logout" type="button" onClick={async () => { await adminApi('/logout', { method: 'POST' }); setMe(null); }}>Sign out</button>
        </aside>
      ) : null}
      {me && menu ? <button className="admin-backdrop" type="button" aria-label="Close menu" onClick={() => setMenu(false)} /> : null}
      <main className={`admin-main ${me ? 'admin-main-auth' : ''}`}>
        {me ? (
          <div className="admin-top">
            <button className="btn btn-dark admin-menu" type="button" onClick={() => setMenu((open) => !open)}>Menu</button>
            <div className="admin-heading-wrap">
              <p className="admin-kicker">Admin</p>
              <strong className="admin-heading">{NAV.find((item) => item[0] === view)?.[1]}</strong>
            </div>
            <div className="admin-top-actions">
              <span className="admin-user">{me.email}</span>
              <ThemeSwitch theme={theme} onToggle={toggleTheme} />
            </div>
          </div>
        ) : null}
        {me === undefined && !resetToken ? <p className="admin-status">Checking your session…</p> : null}
        {me === null && !resetToken ? <Login onSuccess={setMe} notify={notify} theme={theme} onToggleTheme={toggleTheme} /> : null}
        {resetToken ? <ResetPassword token={resetToken} notify={notify} theme={theme} onToggleTheme={toggleTheme} /> : null}
        {me && view === 'dashboard' ? <Dashboard /> : null}
        {me && RESOURCE_FIELDS[view] ? (
          <ResourceEditor
            name={view}
            fields={RESOURCE_FIELDS[view]}
            notify={notify}
          />
        ) : null}
        {me && view === 'pricing' ? <PricingEditor notify={notify} /> : null}
        {me && view === 'cases' ? <CaseEditor notify={notify} /> : null}
        {me && view === 'blog' ? <BlogEditor notify={notify} /> : null}
        {me && ['hero', 'about', 'contact', 'footer', 'appearance', 'interaction'].includes(view) ? <SettingsEditor name={view} notify={notify} /> : null}
        {me && view === 'media' ? <MediaLibrary notify={notify} /> : null}
        {me && view === 'seo' ? <SeoEditor notify={notify} /> : null}
        {me && view === 'messages' ? <Messages notify={notify} /> : null}
        {me && view === 'account' ? <Account notify={notify} onSignedOut={() => setMe(null)} /> : null}
      </main>
      {toast ? <div className="admin-toast">{toast}</div> : null}
      </ConfirmProvider>
    </div>
  );
}

function Login({ onSuccess, notify, theme, onToggleTheme }) {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const submit = async (event) => {
    event.preventDefault();
    setBusy(true);
    setError('');
    try {
      const admin = await adminApi('/login', { method: 'POST', body: { email, password } });
      onSuccess(admin);
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  const forgot = async () => {
    try {
      const result = await adminApi('/forgot-password', { method: 'POST', body: { email } });
      notify(result.message || 'Check your email.');
    } catch (err) {
      setError(err.message);
    }
  };

  return (
    <div className="admin-login-shell">
      <form className="admin-login admin-form" onSubmit={submit}>
        <div className="admin-login-tools"><ThemeSwitch theme={theme} onToggle={onToggleTheme} /></div>
        <div className="admin-brand">
          <span className="admin-mark">AK</span>
          <div>
            <strong>Anirudh Kumar</strong>
            <small>Content studio</small>
          </div>
        </div>
        <h1>Sign in</h1>
        <p className="admin-lead">Use your admin ID and password.</p>
        <label>ID<input value={email} onChange={(event) => setEmail(event.target.value)} type="text" autoComplete="username" required /></label>
        <label>Password<input value={password} onChange={(event) => setPassword(event.target.value)} type="password" autoComplete="current-password" required /></label>
        {error ? <p className="admin-error">{error}</p> : null}
        <div className="admin-actions">
          <button className="btn btn-orange" type="submit" disabled={busy}>{busy ? 'Signing in…' : 'Sign in'}</button>
          <button className="btn btn-ghost" type="button" onClick={forgot}>Forgot password</button>
        </div>
      </form>
    </div>
  );
}

function ResetPassword({ token, notify, theme, onToggleTheme }) {
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const submit = async (event) => {
    event.preventDefault();
    try {
      await adminApi('/reset-password', { method: 'POST', body: { token, password } });
      notify('Password updated. You can sign in.');
      window.location.href = '/admin';
    } catch (err) {
      setError(err.message);
    }
  };
  return (
    <div className="admin-login-shell">
      <form className="admin-login admin-form" onSubmit={submit}>
        <div className="admin-login-tools"><ThemeSwitch theme={theme} onToggle={onToggleTheme} /></div>
        <div className="admin-brand">
          <span className="admin-mark">AK</span>
          <div>
            <strong>Anirudh Kumar</strong>
            <small>Content studio</small>
          </div>
        </div>
        <h1>Choose a new password</h1>
        <label>New password<input value={password} onChange={(event) => setPassword(event.target.value)} type="password" autoComplete="new-password" minLength={8} required /></label>
        {error ? <p className="admin-error">{error}</p> : null}
        <button className="btn btn-orange" type="submit">Update password</button>
      </form>
    </div>
  );
}

function statusLabel(status) {
  return String(status || '').replaceAll('_', ' ');
}

function BarList({ title, rows }) {
  const items = Array.isArray(rows) ? rows : [];
  const total = items.reduce((sum, item) => sum + Number(item.count || 0), 0);
  const max = Math.max(1, ...items.map((item) => Number(item.count || 0)));
  return (
    <section className="admin-card admin-chart">
      <h2>{title}</h2>
      {total === 0 ? <p className="admin-empty">No data available yet.</p> : (
        <div className="admin-bars">
          {items.map((item) => (
            <div className="admin-bar-row" key={item.status}>
              <span>{statusLabel(item.status)}</span>
              <div className="admin-bar-track" aria-hidden="true"><span style={{ width: `${(Number(item.count) / max) * 100}%` }} /></div>
              <strong>{item.count}</strong>
            </div>
          ))}
        </div>
      )}
    </section>
  );
}

function Doughnut({ title, rows }) {
  const items = Array.isArray(rows) ? rows : [];
  const total = items.reduce((sum, item) => sum + Number(item.count || 0), 0);
  const visible = items.filter((item) => Number(item.count) > 0);
  const colors = ['#ff6b00', '#5c5c5c', '#8a8a8a', '#c4c4c4'];
  const radius = 42;
  const circumference = 2 * Math.PI * radius;
  let angle = -90;
  const slices = visible.map((item, index) => {
    const fraction = Number(item.count) / total;
    const slice = {
      ...item,
      color: colors[index % colors.length],
      dash: `${fraction * circumference} ${circumference}`,
      rotation: angle,
    };
    angle += fraction * 360;
    return slice;
  });
  return (
    <section className="admin-card admin-chart">
      <h2>{title}</h2>
      {total === 0 ? <p className="admin-empty">No data available yet.</p> : (
        <div className="admin-doughnut">
          <svg viewBox="0 0 120 120" role="img" aria-label={title}>
            {slices.map((slice) => (
              <circle key={slice.status} cx="60" cy="60" r={radius} fill="none" stroke={slice.color} strokeWidth="14" strokeDasharray={slice.dash} transform={`rotate(${slice.rotation} 60 60)`}>
                <title>{`${statusLabel(slice.status)}: ${slice.count}`}</title>
              </circle>
            ))}
          </svg>
          <ul>
            {items.map((item) => (
              <li key={item.status}>
                <i style={{ background: Number(item.count) > 0 ? colors[visible.indexOf(item) % colors.length] : 'transparent' }} />
                <span>{statusLabel(item.status)}</span>
                <strong>{item.count}</strong>
              </li>
            ))}
          </ul>
        </div>
      )}
    </section>
  );
}

function EnquiryLine({ rows }) {
  const items = Array.isArray(rows) ? rows : [];
  const total = items.reduce((sum, item) => sum + Number(item.count || 0), 0);
  const max = Math.max(1, ...items.map((item) => Number(item.count || 0)));
  const width = 320;
  const height = 120;
  const step = items.length > 1 ? width / (items.length - 1) : 0;
  const points = items.map((item, index) => {
    const x = items.length === 1 ? width / 2 : index * step;
    const y = height - (Number(item.count) / max) * (height - 16) - 8;
    return `${x},${y}`;
  }).join(' ');
  return (
    <section className="admin-card admin-chart">
      <h2>Enquiries by date</h2>
      {total === 0 ? <p className="admin-empty">No data available yet.</p> : (
        <svg className="admin-line" viewBox={`0 0 ${width} ${height}`} role="img" aria-label="Enquiries by date">
          <polyline points={points} />
          {items.map((item, index) => {
            const x = items.length === 1 ? width / 2 : index * step;
            const y = height - (Number(item.count) / max) * (height - 16) - 8;
            return <circle key={item.date} cx={x} cy={y} r="3"><title>{`${item.date}: ${item.count}`}</title></circle>;
          })}
        </svg>
      )}
    </section>
  );
}

function Dashboard() {
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  useEffect(() => { adminApi('/dashboard').then(setData).catch((err) => setError(err.message)); }, []);
  if (error) return <p className="admin-error">{error}</p>;
  if (!data?.counts || !Array.isArray(data.messages) || !Array.isArray(data.activity)) return <p className="admin-status">Loading dashboard…</p>;
  const cards = [
    ['Blog posts', data.counts.posts],
    ['Published', data.counts.published_posts],
    ['Drafts', data.counts.draft_posts],
    ['Services', data.counts.services],
    ['Case studies', data.counts.case_studies],
    ['Testimonials', data.counts.testimonials],
    ['Enquiries', data.counts.enquiries],
    ['New messages', data.counts.new_enquiries],
  ];
  return (
    <>
      <div className="admin-grid">
        {cards.map(([label, value]) => <article className="admin-card admin-stat" key={label}><span>{label}</span><strong>{value}</strong></article>)}
      </div>
      <div className="admin-chart-grid">
        <Doughnut title="Blog posts by status" rows={data.charts?.posts} />
        <BarList title="Services by status" rows={data.charts?.services} />
        <BarList title="Case studies by status" rows={data.charts?.caseStudies} />
        <BarList title="Testimonials by status" rows={data.charts?.testimonials} />
        <BarList title="Enquiries by status" rows={data.charts?.enquiriesByStatus} />
        <EnquiryLine rows={data.charts?.enquiriesByDate} />
      </div>
      {Array.isArray(data.unavailable) && data.unavailable.length ? (
        <p className="admin-note">{data.unavailable.join(' ')}</p>
      ) : null}
      <div className="admin-sections">
      <section className="admin-card">
        <h2>Latest messages</h2>
        {data.messages.length ? (
          <table className="admin-table">
            <tbody>{data.messages.map((item) => <tr key={item.id}><td>{item.name}</td><td>{item.phone}</td><td>{item.status}</td></tr>)}</tbody>
          </table>
        ) : <p className="admin-empty">No data available yet.</p>}
      </section>
      <section className="admin-card">
        <h2>Recent activity</h2>
        {data.activity.length ? <div className="admin-activity">{data.activity.map((item) => <p key={item.id}><strong>{item.action}</strong> <span>{item.entity}</span> {item.detail || ''}</p>)}</div> : <p className="admin-empty">No data available yet.</p>}
      </section>
      </div>
    </>
  );
}

function ResourceEditor({ name, fields, notify }) {
  const ask = useConfirm();
  const [rows, setRows] = useState(null);
  const [draft, setDraft] = useState(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const load = () => adminApi(`/resources/${name}`).then(setRows).catch((err) => setError(err.message));
  useEffect(() => { load(); }, [name]);

  const save = async (event) => {
    event.preventDefault();
    const body = {};
    for (const field of fields) {
      const [key, , type] = field;
      const value = draft[key];
      body[key] = type === 'lines' ? splitLines(value) : type === 'check' ? Boolean(value) : value;
    }
    setBusy(true);
    setError('');
    try {
      if (draft.id) await adminApi(`/resources/${name}/${draft.id}`, { method: 'PUT', body });
      else await adminApi(`/resources/${name}`, { method: 'POST', body });
      setDraft(null);
      notify('Saved.');
      load();
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  const remove = async (row) => {
    if (!(await ask('Delete this item?'))) return;
    setError('');
    try {
      await adminApi(`/resources/${name}/${row.id}`, { method: 'DELETE' });
      notify('Deleted.');
      load();
    } catch (err) {
      setError(err.message);
    }
  };

  const move = async (index, direction) => {
    const next = rows.slice();
    const target = index + direction;
    if (target < 0 || target >= next.length) return;
    const [item] = next.splice(index, 1);
    next.splice(target, 0, item);
    setError('');
    try {
      await adminApi(`/resources/${name}/reorder`, { method: 'POST', body: { ids: next.map((row) => row.id) } });
      load();
    } catch (err) {
      setError(err.message);
    }
  };

  const stateLabel = (row) => {
    if (row.status) return row.status;
    if (row.is_active === 0 || row.is_active === false || row.is_visible === 0 || row.is_visible === false) return 'hidden';
    return 'live';
  };

  if (error && !rows) return <p>{error}</p>;
  if (!rows) return <p>Loading…</p>;
  return (
    <section className="admin-card">
      <div className="admin-actions" style={{ marginBottom: 12 }}>
        <button className="btn btn-orange" type="button" onClick={() => setDraft(Object.fromEntries(fields.map(([key, , type]) => [key, type === 'check' ? true : ''])))}>Add</button>
      </div>
      {error ? <p>{error}</p> : null}
      {rows.length === 0 ? <p className="admin-empty">Nothing here yet.</p> : (
        <table className="admin-table">
          <tbody>
            {rows.map((row, index) => (
              <tr key={row.id}>
                <td>{row.title || row.name || row.question || row.label || row.client_name}</td>
                <td>{stateLabel(row)}</td>
                <td className="row-actions">
                  <button className="btn btn-ghost" type="button" onClick={() => setDraft({ ...row, ...Object.fromEntries(fields.filter((field) => field[2] === 'lines').map(([key]) => [key, lines(row[key])])) })}>Edit</button>
                  <button className="btn btn-ghost" type="button" onClick={() => move(index, -1)}>Up</button>
                  <button className="btn btn-ghost" type="button" onClick={() => move(index, 1)}>Down</button>
                  <button className="btn btn-dark" type="button" onClick={() => remove(row)}>Delete</button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
      {draft ? <Editor fields={fields} draft={draft} setDraft={setDraft} onSubmit={save} error={error} busy={busy} onCancel={() => setDraft(null)} /> : null}
    </section>
  );
}

function Editor({ fields, draft, setDraft, onSubmit, error, busy, onCancel }) {
  return (
    <form className="admin-form" style={{ marginTop: 16 }} onSubmit={onSubmit}>
      {fields.map(([key, label, type, options]) => (
        <label key={key}>
          {label}
          {type === 'textarea' || type === 'lines' ? (
            <textarea rows={type === 'lines' ? 4 : 5} value={draft[key] || ''} onChange={(event) => setDraft({ ...draft, [key]: event.target.value })} />
          ) : type === 'select' ? (
            <select value={draft[key] || options[0]} onChange={(event) => setDraft({ ...draft, [key]: event.target.value })}>
              {options.map((option) => <option key={option}>{option}</option>)}
            </select>
          ) : type === 'check' ? (
            <input type="checkbox" checked={Boolean(draft[key])} onChange={(event) => setDraft({ ...draft, [key]: event.target.checked })} />
          ) : (
            <input value={draft[key] ?? ''} onChange={(event) => setDraft({ ...draft, [key]: event.target.value })} />
          )}
        </label>
      ))}
      {error ? <p>{error}</p> : null}
      <div className="admin-actions">
        <button className="btn btn-orange" type="submit" disabled={busy}>{busy ? 'Saving…' : 'Save'}</button>
        <button className="btn btn-ghost" type="button" onClick={onCancel}>Cancel</button>
      </div>
    </form>
  );
}

function PricingEditor({ notify }) {
  const ask = useConfirm();
  const [rows, setRows] = useState(null);
  const [draft, setDraft] = useState(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const load = () => adminApi('/pricing').then(setRows).catch((err) => setError(err.message));
  useEffect(() => { load(); }, []);
  const save = async (event) => {
    event.preventDefault();
    const features = [
      ...splitLines(draft.included).map((feature) => ({ feature, included: 1 })),
      ...splitLines(draft.excluded).map((feature) => ({ feature, included: 0 })),
    ];
    const body = { ...draft, features, featured: Boolean(draft.featured) };
    setBusy(true);
    setError('');
    try {
      if (draft.id) await adminApi(`/pricing/${draft.id}`, { method: 'PUT', body });
      else await adminApi('/pricing', { method: 'POST', body });
      setDraft(null);
      notify('Pricing saved.');
      load();
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };
  const remove = async (row) => {
    if (!(await ask('Delete this package?'))) return;
    setError('');
    try {
      await adminApi(`/pricing/${row.id}`, { method: 'DELETE' });
      notify('Package deleted.');
      load();
    } catch (err) {
      setError(err.message);
    }
  };
  if (error && !rows) return <p>{error}</p>;
  if (!rows) return <p>Loading pricing…</p>;
  return (
    <section className="admin-card">
      <button className="btn btn-orange" type="button" onClick={() => setDraft({ name: '', price: '', period: '/month', description: '', cta_label: '', cta_url: '/contact', status: 'published', included: '', excluded: '', featured: false })}>Add package</button>
      {error ? <p>{error}</p> : null}
      <table className="admin-table"><tbody>{rows.map((row) => (
        <tr key={row.id}><td>{row.name}</td><td>{row.price}</td><td>{row.status}</td><td>
          <button className="btn btn-ghost" type="button" onClick={() => setDraft({ ...row, included: lines((row.features || []).filter((item) => item.included).map((item) => item.feature)), excluded: lines((row.features || []).filter((item) => !item.included).map((item) => item.feature)) })}>Edit</button>
          <button className="btn btn-dark" type="button" onClick={() => remove(row)}>Delete</button>
        </td></tr>
      ))}</tbody></table>
      {draft ? (
        <form className="admin-form" onSubmit={save}>
          {['name', 'price', 'period', 'cta_label', 'cta_url'].map((key) => <label key={key}>{key}<input value={draft[key] || ''} onChange={(event) => setDraft({ ...draft, [key]: event.target.value })} required={key === 'name' || key === 'price'} /></label>)}
          <label>Description<textarea value={draft.description || ''} onChange={(event) => setDraft({ ...draft, description: event.target.value })} /></label>
          <label>Included features<textarea value={draft.included || ''} onChange={(event) => setDraft({ ...draft, included: event.target.value })} /></label>
          <label>Excluded features<textarea value={draft.excluded || ''} onChange={(event) => setDraft({ ...draft, excluded: event.target.value })} /></label>
          <label>Status<select value={draft.status} onChange={(event) => setDraft({ ...draft, status: event.target.value })}><option>published</option><option>draft</option><option>unpublished</option></select></label>
          <label>Featured<input type="checkbox" checked={Boolean(draft.featured)} onChange={(event) => setDraft({ ...draft, featured: event.target.checked })} /></label>
          {error ? <p>{error}</p> : null}
          <button className="btn btn-orange" type="submit" disabled={busy}>{busy ? 'Saving…' : 'Save package'}</button>
        </form>
      ) : null}
    </section>
  );
}

function CaseEditor({ notify }) {
  const ask = useConfirm();
  const [rows, setRows] = useState(null);
  const [draft, setDraft] = useState(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const load = () => adminApi('/content/projects').then(setRows).catch((err) => setError(err.message));
  useEffect(() => { load(); }, []);
  const save = async (event) => {
    event.preventDefault();
    let metrics = {};
    try { metrics = draft.metricsText ? JSON.parse(draft.metricsText) : {}; } catch { setError('Metrics must be valid JSON.'); return; }
    const body = {
      project_name: draft.project_name,
      client_name: draft.client_name,
      category: draft.category,
      location: draft.location,
      thumbnail: draft.thumbnail,
      project_url: draft.project_url,
      description: draft.description,
      challenge: draft.challenge,
      strategy: draft.strategy,
      implementation: draft.implementation,
      results: draft.results,
      status: draft.status || 'draft',
      featured: Boolean(draft.featured),
      metrics,
      gallery: splitLines(draft.galleryText).map((url) => ({ url })),
    };
    setBusy(true);
    setError('');
    try {
      if (draft.id) await adminApi(`/content/projects/${draft.id}`, { method: 'PUT', body });
      else await adminApi('/content/projects', { method: 'POST', body });
      setDraft(null);
      notify('Case study saved.');
      load();
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };
  const remove = async (row) => {
    if (!(await ask('Delete this case study?'))) return;
    setError('');
    try {
      await adminApi(`/content/projects/${row.id}`, { method: 'DELETE' });
      notify('Case study deleted.');
      load();
    } catch (err) {
      setError(err.message);
    }
  };
  if (error && !rows) return <p>{error}</p>;
  if (!rows) return <p>Loading case studies…</p>;
  return (
    <section className="admin-card">
      <button className="btn btn-orange" type="button" onClick={() => setDraft({ project_name: '', status: 'draft', featured: false, metricsText: '{}', galleryText: '' })}>Add case study</button>
      {error ? <p>{error}</p> : null}
      {rows.length === 0 ? <p className="admin-empty">No case studies yet.</p> : rows.map((row) => (
        <p key={row.id}>{row.project_name} · {row.status}{row.featured ? ' · featured' : ''}
          <button className="btn btn-ghost" type="button" onClick={() => setDraft({ ...row, metricsText: JSON.stringify(row.metrics || {}, null, 2), galleryText: (row.gallery || []).map((image) => image.url).join('\n') })}>Edit</button>
          <button className="btn btn-dark" type="button" onClick={() => remove(row)}>Delete</button>
        </p>
      ))}
      {draft ? (
        <form className="admin-form" onSubmit={save}>
          {['project_name', 'client_name', 'category', 'location', 'thumbnail', 'project_url'].map((key) => <label key={key}>{key}{key === 'thumbnail' ? <ImageField value={draft.thumbnail || ''} onChange={(url) => setDraft({ ...draft, thumbnail: url })} /> : <input value={draft[key] || ''} onChange={(event) => setDraft({ ...draft, [key]: event.target.value })} required={key === 'project_name'} />}</label>)}
          {['description', 'challenge', 'strategy', 'implementation', 'results'].map((key) => <label key={key}>{key}<textarea value={draft[key] || ''} onChange={(event) => setDraft({ ...draft, [key]: event.target.value })} /></label>)}
          <label>Metrics JSON<textarea rows={6} value={draft.metricsText || ''} onChange={(event) => setDraft({ ...draft, metricsText: event.target.value })} /></label>
          <label>Gallery URLs<textarea value={draft.galleryText || ''} onChange={(event) => setDraft({ ...draft, galleryText: event.target.value })} /></label>
          <label>Status<select value={draft.status || 'draft'} onChange={(event) => setDraft({ ...draft, status: event.target.value })}><option>draft</option><option>published</option><option>unpublished</option></select></label>
          <label>Featured<input type="checkbox" checked={Boolean(draft.featured)} onChange={(event) => setDraft({ ...draft, featured: event.target.checked })} /></label>
          <button className="btn btn-orange" type="submit" disabled={busy}>{busy ? 'Saving…' : 'Save case study'}</button>
        </form>
      ) : null}
    </section>
  );
}

function BlogEditor({ notify }) {
  const ask = useConfirm();
  const [rows, setRows] = useState(null);
  const [query, setQuery] = useState('');
  const [status, setStatus] = useState('');
  const [draft, setDraft] = useState(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const load = () => adminApi(`/content/posts?q=${encodeURIComponent(query)}&status=${encodeURIComponent(status)}`).then(setRows).catch((err) => setError(err.message));
  useEffect(() => { load(); }, [query, status]);
  const open = async (id) => {
    try {
      const post = await adminApi(`/content/posts/${id}`);
      setDraft({
        id: post.id,
        title: post.title || '',
        slug: post.slug || '',
        excerpt: post.excerpt || '',
        content: post.content || '',
        image: post.image || '',
        image_alt: post.image_alt || '',
        category: post.category_name || '',
        tags: post.tags || [],
        author: post.author || '',
        reading_time: post.reading_time || '',
        display_date: post.display_date || '',
        publish_at: post.publish_at || '',
        toc_enabled: post.toc_enabled,
        status: post.status || 'draft',
        seo_title: post.seo_title || '',
        seo_description: post.seo_description || '',
        canonical_url: post.canonical_url || '',
        og_image: post.og_image || '',
      });
      setError('');
    } catch (err) {
      setError(err.message);
    }
  };
  const save = async (event) => {
    event.preventDefault();
    const body = {
      title: draft.title,
      slug: draft.slug,
      excerpt: draft.excerpt,
      content: draft.content,
      image: draft.image,
      image_alt: draft.image_alt,
      category: draft.category,
      tags: splitLines(String(draft.tags || '').replace(/,/g, '\n')),
      author: draft.author,
      reading_time: draft.reading_time,
      display_date: draft.display_date,
      publish_at: draft.publish_at,
      toc_enabled: draft.toc_enabled !== false && draft.toc_enabled !== 0,
      status: draft.status || 'draft',
      seo_title: draft.seo_title,
      seo_description: draft.seo_description,
      canonical_url: draft.canonical_url,
      og_image: draft.og_image,
    };
    setBusy(true);
    setError('');
    try {
      if (draft.id) await adminApi(`/content/posts/${draft.id}`, { method: 'PUT', body });
      else await adminApi('/content/posts', { method: 'POST', body });
      setDraft(null);
      notify('Post saved.');
      load();
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };
  const duplicate = async (row) => {
    setError('');
    try {
      const source = await adminApi(`/content/posts/${row.id}`);
      await adminApi('/content/posts', {
        method: 'POST',
        body: {
          title: `${source.title} copy`,
          slug: `${source.slug}-copy`,
          excerpt: source.excerpt,
          content: source.content,
          image: source.image,
          image_alt: source.image_alt,
          category: source.category_name,
          tags: source.tags,
          author: source.author,
          reading_time: source.reading_time,
          display_date: source.display_date,
          toc_enabled: source.toc_enabled,
          status: 'draft',
          seo_title: source.seo_title,
          seo_description: source.seo_description,
          canonical_url: '',
          og_image: source.og_image,
        },
      });
      notify('Draft copy created.');
      load();
    } catch (err) {
      setError(err.message);
    }
  };
  const remove = async (row) => {
    if (!(await ask('Delete this post?'))) return;
    setError('');
    try {
      await adminApi(`/content/posts/${row.id}`, { method: 'DELETE' });
      notify('Post deleted.');
      load();
    } catch (err) {
      setError(err.message);
    }
  };
  const wrap = (before, after) => {
    const el = document.getElementById('post-content');
    if (!el) return;
    const selected = el.value.slice(el.selectionStart, el.selectionEnd) || 'text';
    const next = `${el.value.slice(0, el.selectionStart)}${before}${selected}${after}${el.value.slice(el.selectionEnd)}`;
    setDraft({ ...draft, content: next });
  };
  if (error && !rows) return <p>{error}</p>;
  if (!rows) return <p>Loading posts…</p>;
  return (
    <section className="admin-card">
      <div className="admin-actions">
        <input placeholder="Search posts" value={query} onChange={(event) => setQuery(event.target.value)} />
        <select value={status} onChange={(event) => setStatus(event.target.value)}><option value="">All</option><option>draft</option><option>published</option><option>unpublished</option><option>scheduled</option></select>
        <button className="btn btn-orange" type="button" onClick={() => setDraft({ title: '', status: 'draft', content: '', tags: '', toc_enabled: true, author: 'Anirudh Kumar' })}>New post</button>
      </div>
      {error ? <p>{error}</p> : null}
      {rows.length === 0 ? <p className="admin-empty">No posts match.</p> : rows.map((row) => (
        <p key={row.id}>{row.title} · {row.status}
          <button className="btn btn-ghost" type="button" onClick={() => open(row.id)}>Edit</button>
          <button className="btn btn-ghost" type="button" onClick={() => duplicate(row)}>Duplicate</button>
          <button className="btn btn-dark" type="button" onClick={() => remove(row)}>Delete</button>
        </p>
      ))}
      {draft ? (
        <form className="admin-form" onSubmit={save}>
          <label>Title<input value={draft.title || ''} onChange={(event) => setDraft({ ...draft, title: event.target.value })} required /></label>
          <label>Slug<input value={draft.slug || ''} onChange={(event) => setDraft({ ...draft, slug: event.target.value })} /></label>
          <label>Excerpt<textarea value={draft.excerpt || ''} onChange={(event) => setDraft({ ...draft, excerpt: event.target.value })} /></label>
          <label>Featured image<ImageField value={draft.image || ''} onChange={(url) => setDraft({ ...draft, image: url })} /></label>
          <label>Image alt<input value={draft.image_alt || ''} onChange={(event) => setDraft({ ...draft, image_alt: event.target.value })} /></label>
          <div className="admin-actions">
            <button className="btn btn-ghost" type="button" onClick={() => wrap('<h2>', '</h2>')}>H2</button>
            <button className="btn btn-ghost" type="button" onClick={() => wrap('<h3>', '</h3>')}>H3</button>
            <button className="btn btn-ghost" type="button" onClick={() => wrap('<strong>', '</strong>')}>Bold</button>
            <button className="btn btn-ghost" type="button" onClick={() => wrap('<em>', '</em>')}>Italic</button>
            <button className="btn btn-ghost" type="button" onClick={() => wrap('<ul><li>', '</li></ul>')}>List</button>
            <button className="btn btn-ghost" type="button" onClick={() => wrap('<a href="/contact">', '</a>')}>Link</button>
            <button className="btn btn-ghost" type="button" onClick={() => wrap('<blockquote>', '</blockquote>')}>Quote</button>
            <button className="btn btn-ghost" type="button" onClick={() => wrap('<pre><code>', '</code></pre>')}>Code</button>
          </div>
          <label>Article<textarea id="post-content" rows={14} value={draft.content || ''} onChange={(event) => setDraft({ ...draft, content: event.target.value })} /></label>
          <label>Show table of contents<input type="checkbox" checked={draft.toc_enabled !== false && draft.toc_enabled !== 0} onChange={(event) => setDraft({ ...draft, toc_enabled: event.target.checked })} /></label>
          {draft.content ? <div className="admin-card" dangerouslySetInnerHTML={{ __html: sanitizeRichText(draft.content) || '' }} /> : null}
          <label>Category<input value={draft.category || draft.category_name || ''} onChange={(event) => setDraft({ ...draft, category: event.target.value })} /></label>
          <label>Tags<input value={Array.isArray(draft.tags) ? draft.tags.join(', ') : (draft.tags || '')} onChange={(event) => setDraft({ ...draft, tags: event.target.value })} /></label>
          <label>Author<input value={draft.author || ''} onChange={(event) => setDraft({ ...draft, author: event.target.value })} /></label>
          <label>Reading time<input value={draft.reading_time || ''} onChange={(event) => setDraft({ ...draft, reading_time: event.target.value })} /></label>
          <label>Display date<input value={draft.display_date || ''} onChange={(event) => setDraft({ ...draft, display_date: event.target.value })} /></label>
          <label>Publish at<input type="datetime-local" value={draft.publish_at ? String(draft.publish_at).replace(' ', 'T').slice(0, 16) : ''} onChange={(event) => setDraft({ ...draft, publish_at: event.target.value })} /></label>
          <label>Status<select value={draft.status || 'draft'} onChange={(event) => setDraft({ ...draft, status: event.target.value })}><option>draft</option><option>published</option><option>unpublished</option><option>scheduled</option></select></label>
          <label>SEO title<input value={draft.seo_title || ''} onChange={(event) => setDraft({ ...draft, seo_title: event.target.value })} /></label>
          <label>Meta description<textarea value={draft.seo_description || ''} onChange={(event) => setDraft({ ...draft, seo_description: event.target.value })} /></label>
          <label>Canonical URL<input value={draft.canonical_url || ''} onChange={(event) => setDraft({ ...draft, canonical_url: event.target.value })} /></label>
          <label>Open Graph image<ImageField value={draft.og_image || ''} onChange={(url) => setDraft({ ...draft, og_image: url })} /></label>
          {error ? <p>{error}</p> : null}
          <button className="btn btn-orange" type="submit" disabled={busy}>{busy ? 'Saving…' : (draft.status === 'published' ? 'Publish' : 'Save')}</button>
        </form>
      ) : null}
    </section>
  );
}

const SETTING_FIELDS = {
  hero: [['eyebrow', 'Eyebrow'], ['heading', 'Heading'], ['highlight', 'Highlighted text'], ['description', 'Description', 'textarea'], ['portrait', 'Portrait', 'image'], ['background_image', 'Background image', 'image'], ['cta_text', 'Primary button'], ['cta_url', 'Primary URL'], ['secondary_text', 'Secondary button'], ['secondary_url', 'Secondary URL']],
  about: [['heading', 'Heading'], ['description', 'Description', 'textarea'], ['image', 'Image', 'image'], ['experience', 'Experience'], ['location', 'Location'], ['bullets', 'Bullet points', 'lines']],
  contact: [['phone', 'Phone'], ['email', 'Email'], ['whatsapp', 'WhatsApp'], ['location', 'Location', 'textarea'], ['hours', 'Hours'], ['cta_text', 'CTA']],
  footer: [['about_text', 'About text', 'textarea'], ['copyright', 'Copyright']],
  appearance: [['accent', 'Accent colour'], ['logo', 'Logo'], ['favicon', 'Favicon'], ['light_bg', 'Light background'], ['dark_bg', 'Dark background'], ['font', 'Font'], ['button_radius', 'Button radius']],
  interaction: [['animations_enabled', 'Animations', 'check'], ['animation_style', 'Style', 'select', ['soft', 'none']], ['intensity', 'Intensity', 'select', ['low', 'normal']], ['hover_enabled', 'Hover effects', 'check'], ['scroll_reveal', 'Scroll reveal', 'check'], ['sound_enabled', 'Sound', 'check'], ['sound_volume', 'Volume 0 to 1'], ['sound_url', 'Sound file URL']],
};

function SettingsEditor({ name, notify }) {
  const [draft, setDraft] = useState(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const path = name === 'hero' ? '/site/hero' : name === 'about' ? '/site/profile' : `/settings/${name}`;
  useEffect(() => {
    setDraft(null);
    setError('');
    adminApi(path).then((row) => {
      const next = { ...row };
      const aliases = {
        background_image: row.backgroundImage,
        cta_text: row.ctaText,
        cta_url: row.ctaUrl,
        secondary_text: row.secondaryText,
        secondary_url: row.secondaryUrl,
        about_text: row.aboutText,
        light_bg: row.lightBg,
        dark_bg: row.darkBg,
        button_radius: row.buttonRadius,
        animations_enabled: row.animationsEnabled,
        animation_style: row.animationStyle,
        hover_enabled: row.hoverEnabled,
        scroll_reveal: row.scrollReveal,
        sound_enabled: row.soundEnabled,
        sound_volume: row.soundVolume,
        sound_url: row.soundUrl,
      };
      Object.entries(aliases).forEach(([key, value]) => {
        if (next[key] == null && value != null) next[key] = value;
      });
      SETTING_FIELDS[name].filter((field) => field[2] === 'lines').forEach(([key]) => { next[key] = lines(next[key]); });
      setDraft(next);
    }).catch((err) => setError(err.message));
  }, [name]);
  if (error && !draft) return <p>{error}</p>;
  if (!draft) return <p>Loading settings…</p>;
  const save = async (event) => {
    event.preventDefault();
    const body = {};
    SETTING_FIELDS[name].forEach(([key, , type]) => {
      if (type === 'lines') body[key] = splitLines(draft[key]);
      else if (type === 'check') body[key] = Boolean(draft[key]);
      else body[key] = draft[key];
    });
    if (name === 'hero' || name === 'about') {
      body.socials = Array.isArray(draft.socials) ? draft.socials : [];
      if (name === 'hero') body.expertise = Array.isArray(draft.expertise) ? draft.expertise : [];
    }
    setBusy(true);
    setError('');
    try {
      await adminApi(path, { method: 'PUT', body });
      notify('Settings saved.');
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };
  return (
    <form className="admin-card admin-form" onSubmit={save}>
      <EditorFields fields={SETTING_FIELDS[name]} draft={draft} setDraft={setDraft} />
      {error ? <p>{error}</p> : null}
      <button className="btn btn-orange" type="submit" disabled={busy}>{busy ? 'Saving…' : 'Save'}</button>
    </form>
  );
}

function EditorFields({ fields, draft, setDraft }) {
  return fields.map(([key, label, type, options]) => (
    <label key={key}>{label}
      {type === 'textarea' || type === 'lines' ? <textarea value={draft[key] || ''} onChange={(event) => setDraft({ ...draft, [key]: event.target.value })} />
        : type === 'select' ? <select value={draft[key] || options[0]} onChange={(event) => setDraft({ ...draft, [key]: event.target.value })}>{options.map((option) => <option key={option}>{option}</option>)}</select>
          : type === 'check' ? <input type="checkbox" checked={Boolean(Number(draft[key]) || draft[key] === true)} onChange={(event) => setDraft({ ...draft, [key]: event.target.checked })} />
            : type === 'image' ? <ImageField value={draft[key] || ''} onChange={(url) => setDraft({ ...draft, [key]: url })} />
            : <input value={draft[key] ?? ''} onChange={(event) => setDraft({ ...draft, [key]: event.target.value })} />}
    </label>
  ));
}

function ImageField({ value, onChange }) {
  const [progress, setProgress] = useState(0);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const upload = async (event) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file || busy) return;
    if (!['image/png', 'image/jpeg', 'image/webp', 'image/gif'].includes(file.type) || file.size > 5 * 1024 * 1024) {
      setError('Use a PNG, JPG, WEBP, or GIF under 5 MB.');
      return;
    }
    setBusy(true);
    setError('');
    setProgress(0);
    try {
      const saved = await uploadAdminFile(file, { onProgress: setProgress });
      onChange(saved.url);
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };
  return (
    <span>
      <input value={value} onChange={(event) => onChange(event.target.value)} />
      <input type="file" accept="image/png,image/jpeg,image/webp,image/gif" onChange={upload} disabled={busy} />
      {busy ? <span className="admin-progress"><span style={{ width: `${progress}%` }} /></span> : null}
      {error ? <small>{error}</small> : null}
    </span>
  );
}

function MediaLibrary({ notify }) {
  const ask = useConfirm();
  const [files, setFiles] = useState(null);
  const [query, setQuery] = useState('');
  const [error, setError] = useState('');
  const [progress, setProgress] = useState(0);
  const [busy, setBusy] = useState(false);
  const load = () => adminApi(`/media?q=${encodeURIComponent(query)}`).then(setFiles).catch((err) => setError(err.message));
  useEffect(() => { load(); }, [query]);
  const sendFile = async (file, replaceId) => {
    if (!file || busy) return;
    if (!['image/png', 'image/jpeg', 'image/webp', 'image/gif'].includes(file.type) || file.size > 5 * 1024 * 1024) {
      setError('Use a PNG, JPG, WEBP, or GIF under 5 MB.');
      return;
    }
    setBusy(true);
    setError('');
    setProgress(0);
    try {
      await uploadAdminFile(file, { onProgress: setProgress, replaceId });
      notify(replaceId ? 'Image replaced.' : 'Image uploaded.');
      await load();
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };
  if (!files && !error) return <p>Loading media…</p>;
  return (
    <section className="admin-card">
      <input placeholder="Search files" value={query} onChange={(event) => setQuery(event.target.value)} />
      <input type="file" accept="image/png,image/jpeg,image/webp,image/gif" disabled={busy} onChange={(event) => { const file = event.target.files?.[0]; event.target.value = ''; sendFile(file); }} />
      {busy ? <div className="admin-progress"><span style={{ width: `${progress}%` }} /></div> : null}
      {error ? <p>{error}</p> : null}
      {files?.length === 0 ? <p className="admin-empty">No files yet.</p> : (
        <div className="admin-grid">
          {(files || []).map((file) => (
            <article key={file.id} className="admin-card">
              <img src={mediaUrl(file.url)} alt={file.alt_text || ''} style={{ width: '100%', height: 120, objectFit: 'cover' }} />
              <p>{file.file_name}</p>
              <p>{file.width || '–'} × {file.height || '–'} · {Math.ceil((file.bytes || 0) / 1024)} KB</p>
              <input defaultValue={file.alt_text || ''} aria-label="Alt text" onBlur={async (event) => {
                if (event.target.value === (file.alt_text || '')) return;
                try {
                  await adminApi(`/media/${file.id}`, { method: 'PUT', body: { file_name: file.file_name, alt_text: event.target.value, folder: file.folder } });
                } catch (err) {
                  setError(err.message);
                }
              }} />
              <input type="file" accept="image/png,image/jpeg,image/webp,image/gif" disabled={busy} onChange={(event) => { const next = event.target.files?.[0]; event.target.value = ''; sendFile(next, file.id); }} />
              <button className="btn btn-dark" type="button" disabled={busy} onClick={async () => {
                if (!(await ask('Delete this image?'))) return;
                try {
                  await adminApi(`/media/${file.id}`, { method: 'DELETE' });
                } catch (err) {
                  if (err.status === 409 && await ask(`${err.message} Continue?`)) await adminApi(`/media/${file.id}?confirm=1`, { method: 'DELETE' });
                  else setError(err.message);
                }
                load();
              }}>Delete</button>
            </article>
          ))}
        </div>
      )}
    </section>
  );
}

function SeoEditor({ notify }) {
  const [rows, setRows] = useState(null);
  const [draft, setDraft] = useState({ path: '/', title: '', description: '', canonical: '', og_title: '', og_description: '', og_image: '', robots: 'index,follow' });
  const load = () => adminApi('/seo').then(setRows);
  useEffect(() => { load(); }, []);
  const save = async (event) => {
    event.preventDefault();
    await adminApi('/seo', { method: 'PUT', body: draft });
    notify('SEO saved.');
    load();
  };
  return (
    <section className="admin-card">
      <form className="admin-form" onSubmit={save}>
        {['path', 'title', 'description', 'canonical', 'og_title', 'og_description', 'og_image', 'robots'].map((key) => (
          <label key={key}>{key}<input value={draft[key] || ''} onChange={(event) => setDraft({ ...draft, [key]: event.target.value })} /></label>
        ))}
        <button className="btn btn-orange" type="submit">Save SEO</button>
      </form>
      {rows?.map((row) => <button key={row.path} className="btn btn-ghost" type="button" onClick={() => setDraft(row)}>{row.path}</button>)}
    </section>
  );
}

function Messages({ notify }) {
  const ask = useConfirm();
  const [rows, setRows] = useState(null);
  const [query, setQuery] = useState('');
  const [status, setStatus] = useState('');
  const [error, setError] = useState('');
  const load = () => adminApi(`/content/enquiries?q=${encodeURIComponent(query)}&status=${encodeURIComponent(status)}`).then(setRows).catch((err) => setError(err.message));
  useEffect(() => { load(); }, [query, status]);
  const update = async (row, body, message) => {
    setError('');
    try {
      await adminApi(`/content/enquiries/${row.id}`, { method: 'PUT', body });
      notify(message);
      load();
    } catch (err) {
      setError(err.message);
    }
  };
  const download = () => {
    const header = ['name', 'phone', 'email', 'service', 'message', 'status', 'notes'];
    const linesOut = [header.join(',')].concat((rows || []).map((row) => header.map((key) => `"${String(row[key] || '').replace(/"/g, '""')}"`).join(',')));
    const blob = new Blob([linesOut.join('\n')], { type: 'text/csv' });
    const link = document.createElement('a');
    link.href = URL.createObjectURL(blob);
    link.download = 'enquiries.csv';
    link.click();
    URL.revokeObjectURL(link.href);
  };
  if (error && !rows) return <p>{error}</p>;
  if (!rows) return <p>Loading messages…</p>;
  return (
    <section className="admin-card">
      <div className="admin-actions">
        <input placeholder="Search" value={query} onChange={(event) => setQuery(event.target.value)} />
        <select value={status} onChange={(event) => setStatus(event.target.value)}><option value="">All</option><option>new</option><option>read</option><option>in_progress</option><option>replied</option><option>closed</option></select>
        <button className="btn btn-dark" type="button" onClick={download}>Export CSV</button>
      </div>
      {error ? <p>{error}</p> : null}
      {rows.length === 0 ? <p className="admin-empty">No enquiries.</p> : rows.map((row) => (
        <article key={row.id} className="admin-card">
          <strong>{row.name}</strong> · {row.phone} · {row.email || 'No email'}
          <p>{row.service ? `${row.service} · ` : ''}{row.message}</p>
          <label>Status<select value={row.status} onChange={(event) => update(row, { status: event.target.value, notes: row.notes }, 'Status updated.')}><option>new</option><option>read</option><option>in_progress</option><option>replied</option><option>closed</option></select></label>
          <label>Internal notes<textarea defaultValue={row.notes || ''} onBlur={(event) => update(row, { status: row.status, notes: event.target.value }, 'Note saved.')} /></label>
          <button className="btn btn-dark" type="button" onClick={async () => {
            if (!(await ask('Delete this enquiry?'))) return;
            setError('');
            try {
              await adminApi(`/content/enquiries/${row.id}`, { method: 'DELETE' });
              notify('Message deleted.');
              load();
            } catch (err) {
              setError(err.message);
            }
          }}>Delete</button>
        </article>
      ))}
    </section>
  );
}

function Account({ notify, onSignedOut }) {
  const [currentPassword, setCurrent] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [profile, setProfile] = useState(null);
  const [sessions, setSessions] = useState([]);
  const loadSessions = () => adminApi('/sessions').then((data) => setSessions(data.sessions || [])).catch((err) => setError(err.message));
  useEffect(() => {
    adminApi('/me').then(setProfile).catch(() => {});
    loadSessions();
  }, []);
  const submit = async (event) => {
    event.preventDefault();
    setError('');
    try {
      const result = await adminApi('/change-password', { method: 'POST', body: { currentPassword, password } });
      setCurrent('');
      setPassword('');
      notify('Password changed. Sign in again on every device.');
      if (result.signedOut) onSignedOut();
    } catch (err) {
      setError(err.message);
    }
  };
  const revoke = async (id) => {
    setError('');
    try {
      const result = await adminApi(`/sessions/${id}`, { method: 'DELETE' });
      if (result.signedOut) onSignedOut();
      else loadSessions();
    } catch (err) {
      setError(err.message);
    }
  };
  const revokeAll = async () => {
    setError('');
    try {
      await adminApi('/sessions/revoke', { method: 'POST', body: {} });
      notify('Signed out on every device.');
      onSignedOut();
    } catch (err) {
      setError(err.message);
    }
  };
  return (
    <section>
      <form className="admin-card admin-form" onSubmit={submit}>
        <h2>Change password</h2>
        {profile?.lastLoginAt ? <p>Last login: {new Date(profile.lastLoginAt).toLocaleString()}</p> : null}
        <label>Current password<input type="password" value={currentPassword} onChange={(event) => setCurrent(event.target.value)} required /></label>
        <label>New password<input type="password" value={password} minLength={8} onChange={(event) => setPassword(event.target.value)} required /></label>
        {error ? <p>{error}</p> : null}
        <button className="btn btn-orange" type="submit">Update password</button>
      </form>
      <section className="admin-card">
        <h2>Active sessions</h2>
        <button className="btn btn-dark" type="button" onClick={revokeAll}>Log out all devices</button>
        {sessions.length === 0 ? <p className="admin-empty">No active sessions.</p> : sessions.map((session) => (
          <p key={session.id}>{session.current ? 'This device' : 'Other device'} · {session.userAgent || 'Unknown device'} · {session.ip || 'Unknown IP'}
            <button className="btn btn-ghost" type="button" onClick={() => revoke(session.id)}>Log out</button>
          </p>
        ))}
      </section>
    </section>
  );
}
