function csrfToken() {
  const row = document.cookie.split('; ').find((item) => item.startsWith('ak_csrf='));
  return row ? decodeURIComponent(row.split('=').slice(1).join('=')) : '';
}

export async function adminApi(path, { method = 'GET', body, form } = {}) {
  const headers = { Accept: 'application/json' };
  if (method !== 'GET') {
    const token = csrfToken();
    if (token) headers['X-CSRF-Token'] = token;
  }
  let payload;
  if (form) payload = form;
  else if (body !== undefined) {
    headers['Content-Type'] = 'application/json';
    payload = JSON.stringify(body);
  }
  const base = process.env.NEXT_PUBLIC_API_URL || '';
  const response = await fetch(`${base}/api/admin${path}`, {
    method,
    credentials: 'include',
    headers,
    body: payload,
  });
  if (response.status === 204) return null;
  const type = response.headers.get('content-type') || '';
  const text = await response.text();
  let data = null;
  if (text && type.includes('application/json')) {
    try {
      data = JSON.parse(text);
    } catch {
      data = null;
    }
  }
  if (data === null) {
    const error = new Error('The admin API is not running.');
    error.status = response.status;
    throw error;
  }
  if (!response.ok) {
    const error = new Error(data.error || 'Request failed.');
    error.status = response.status;
    throw error;
  }
  return data;
}

export function uploadAdminFile(file, { onProgress, replaceId } = {}) {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    const form = new FormData();
    form.append('file', file);
    xhr.open('POST', `${process.env.NEXT_PUBLIC_API_URL || ''}/api/admin/media${replaceId ? `/${replaceId}/replace` : ''}`);
    xhr.withCredentials = true;
    xhr.setRequestHeader('Accept', 'application/json');
    const token = csrfToken();
    if (token) xhr.setRequestHeader('X-CSRF-Token', token);
    xhr.upload.onprogress = (event) => {
      if (onProgress && event.lengthComputable) onProgress(Math.round((event.loaded / event.total) * 100));
    };
    xhr.onerror = () => reject(Object.assign(new Error('Upload failed.'), { status: 0 }));
    xhr.onload = () => {
      let data = null;
      try { data = JSON.parse(xhr.responseText); } catch { data = null; }
      if (!data) {
        reject(Object.assign(new Error('The admin API is not running.'), { status: xhr.status }));
        return;
      }
      if (xhr.status < 200 || xhr.status >= 300) {
        reject(Object.assign(new Error(data.error || 'Upload failed.'), { status: xhr.status }));
        return;
      }
      resolve(data);
    };
    xhr.send(form);
  });
}
