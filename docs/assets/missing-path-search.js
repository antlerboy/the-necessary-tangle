(() => {
  'use strict';
  const params = new URLSearchParams(location.hash.slice(1));
  if (document.documentElement.dataset.missingPath === 'true') {
    let path = location.pathname;
    try { path = decodeURIComponent(path); } catch (_) { /* Keep a malformed path readable. */ }
    const query = path.replace(/\.[a-z0-9]{1,8}$/i, '').replace(/[\/_-]+/g, ' ').trim().slice(0, 200);
    const destination = new URL('/', location.origin);
    destination.hash = new URLSearchParams({ view: 'browse', q: query }).toString();
    location.replace(destination.href);
    return;
  }
  if (params.get('view') !== 'browse' || !params.has('q')) return;
  const input = document.getElementById('browseSearch');
  if (!input) return;
  let query = params.get('q').slice(0, 200);
  const compact = text => String(text).normalize('NFKD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]/g, '');
  const match = (window.TANGLE_DATA?.nodes || []).find(node => node.public_visibility === 'public' && compact(node.label) === compact(query));
  if (match) query = match.label;
  input.value = query;
  input.dispatchEvent(new Event('input', { bubbles: true }));
  input.focus();
})();
