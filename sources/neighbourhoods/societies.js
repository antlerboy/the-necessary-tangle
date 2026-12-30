/* Ordinary details and source links work even if the search enhancement fails. */
(() => {
  'use strict';
  const byId = id => document.getElementById(id);
  const form = byId('directory');
  const normal = s => (s || '').normalize('NFKD').replace(/\p{Mark}/gu,'').toLowerCase()
    .replace(/['’]/g,'').replace(/[^\p{Letter}\p{Number}+]+/gu,' ').trim();
  const fields = ['q','kind','status','region'];
  const groups = [...byId('societies').querySelectorAll('article')].map(card => ({
    card, details:card.querySelector('details'),
    info:normal([card.dataset.aliases,card.querySelector('summary').textContent,card.id].join(' ')),
    resources:[...card.querySelectorAll('[data-kind]')].map(el=>({
      el, kind:el.dataset.kind, text:normal([...el.children].map(t=>t.textContent).join(' '))
    }))
  }));
  function display() {
    const params = new URLSearchParams(location.search);
    const member = params.get('member');
    for (const key of fields) form.elements.namedItem(key).value = params.get(key) || '';
    const {q,kind,status,region} = Object.fromEntries(new FormData(form));
    const tokens = normal(q).split(' ').filter(Boolean);
    let total = 0, links = 0;
    for (const {card,info,resources,details} of groups) {
      const available = (!member || member === card.id) && (!status || status === card.dataset.status)
        && (!region || region === card.dataset.region);
      let count = 0;
      for (const r of resources) {
        r.el.hidden = !available || (kind && r.kind !== kind) || !tokens.every(t=>info.includes(t) || r.text.includes(t));
        if (!r.el.hidden) count++;
      }
      card.hidden = !count;
      if (count) { links += count; total++; }
    }
    for (const {details,card} of groups) {
      details.open = !card.hidden && (total<=4 || !!kind || tokens.length>0);
    }
    byId('found').textContent = `${total} organisation${total===1?'':'s'} · ${links} resource${links===1?'':'s'}`;
    byId('clear').hidden = !location.search;
    byId('noMatches').hidden = total !== 0;
    form.hidden = false;
  }
  function change(params, replace, jump) {
    const path = location.pathname + (params.size ? '?' + params : '') + (jump ? '#matches' : '');
    if (path !== location.pathname + location.search + location.hash) {
      history[replace ? 'replaceState' : 'pushState']({},'',path);
    }
    display();
    if (jump) { byId('matches').focus({preventScroll:true}); byId('matches').scrollIntoView(); }
  }
  const inputs = () => new URLSearchParams([...new FormData(form)].filter(([,v])=>v));
  form.addEventListener('submit',event => {event.preventDefault(); change(inputs(),false,true);});
  form.addEventListener('input',event => {
    if (event.target.name === 'q') change(inputs(),true,false);
  });
  form.addEventListener('change',event => {
    if (event.target.matches('select')) change(inputs(),false,false);
  });
  document.addEventListener('click',event => {
    const anchor = event.target.closest('[data-focus],#clear');
    if (!anchor || event.defaultPrevented || event.button || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    event.preventDefault();
    const id = anchor.dataset.focus;
    change(new URLSearchParams(id ? {member:id} : {}),false,!!id);
    if (!id) form.elements.namedItem('q').focus();
  });
  window.addEventListener('popstate',display);
  display();
})();
