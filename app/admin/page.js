import React from 'react';
import AdminApp from '../../src/admin/AdminApp.jsx';

export const metadata = {
  title: 'Admin',
  robots: { index: false, follow: false },
};

export default function Page() {
  return <AdminApp />;
}
