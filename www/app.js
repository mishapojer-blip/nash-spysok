(() => {
  const $ = id => document.getElementById(id);
  const titles = { shop: 'Покупки', work: 'Справи' };
  const hints = { shop: 'Що купити? Можна списком', work: 'Що зробити? Можна списком' };

  let items = [];
  let names = ['', ''];
  let list = Store.read('list', 'shop');
  let who = '';
  let code = Store.read('code', '');
  let store;

  function connect() {
    store?.close();
    items = [];
    store = Store.open(code,
      next => { items = next; render(); },
      next => { names = next; render(); },
      text => { $('status').textContent = text; });
    render();
  }

  function el(tag, props, ...children) {
    const node = Object.assign(document.createElement(tag), props);
    node.append(...children);
    return node;
  }

  function row(item) {
    const check = el('input', { type: 'checkbox', checked: item.done });
    check.onchange = () => store.update(item.id, { done: check.checked });
    const label = el('label', {}, check, el('span', { textContent: item.text }));
    if (item.who) label.append(el('em', { textContent: item.who }));
    const del = el('button', { textContent: '✕', ariaLabel: 'Видалити' });
    del.onclick = () => store.remove([item.id]);
    return el('li', { className: item.done ? 'done' : '' }, label, del);
  }

  function render() {
    $('title').textContent = titles[list];
    $('text').placeholder = hints[list];

    const shown = items.filter(i => i.list === list)
      .sort((a, b) => a.done - b.done || b.created - a.created);
    $('list').replaceChildren(...shown.map(row));
    $('empty').hidden = shown.length > 0;
    $('clearDone').hidden = !shown.some(i => i.done);

    document.querySelectorAll('nav button').forEach(button => {
      const open = items.filter(i => i.list === button.dataset.list && !i.done).length;
      button.classList.toggle('active', button.dataset.list === list);
      button.querySelector('b').textContent = open || '';
    });

    // Для кого справа. Показуємо лише коли вписані імена.
    const people = list === 'work' ? names.filter(Boolean) : [];
    if (!people.includes(who)) who = '';
    $('who').replaceChildren(...(people.length ? ['', ...people] : []).map(name => {
      const chip = el('button', { type: 'button', textContent: name || 'Спільне' });
      chip.className = name === who ? 'active' : '';
      chip.onclick = () => { who = name; render(); };
      return chip;
    }));
  }

  $('addForm').onsubmit = event => {
    event.preventDefault();
    // Кожен рядок стає окремим пунктом, тож можна вставити цілий список.
    const lines = $('text').value.split('\n').map(line => line.trim().slice(0, 200)).filter(Boolean);
    if (!lines.length) return;
    const now = Date.now();
    // Нові пункти зверху, тому першому рядку даємо найбільший час, щоб порядок зберігся.
    lines.forEach((text, i) =>
      store.add({ list, text, who: list === 'work' ? who : '', done: false, created: now - i }));
    $('text').value = '';
    fit();
    $('text').focus();
  };

  // Поле росте разом із текстом (висоту обмежено в style.css).
  function fit() {
    const field = $('text');
    field.style.height = 'auto';
    field.style.height = field.value ? field.scrollHeight + 2 + 'px' : '';
  }
  $('text').oninput = fit;

  document.querySelectorAll('nav button').forEach(button => {
    button.onclick = () => { list = button.dataset.list; Store.write('list', list); render(); };
  });

  $('clearDone').onclick = () =>
    store.remove(items.filter(i => i.list === list && i.done).map(i => i.id));

  // --- Налаштування та приєднання ---

  function renderSync() {
    const configured = Store.configured();
    $('notConfigured').hidden = configured;
    $('notJoined').hidden = !configured || Boolean(code);
    $('joined').hidden = !configured || !code;
    $('myCode').textContent = code;
  }

  function join(next) {
    // Те, що вже було записано на цьому телефоні, переносимо у спільний список.
    const mine = Object.values(Store.read('items', {}));
    code = next;
    Store.write('code', code);
    connect();
    mine.forEach(({ id, ...item }) => store.add(item));
    Store.write('items', {});
    renderSync();
  }

  $('openSettings').onclick = () => {
    [$('name1').value, $('name2').value] = names;
    renderSync();
    $('settings').showModal();
  };
  $('closeSettings').onclick = () => $('settings').close();
  $('name1').onchange = $('name2').onchange = () =>
    store.setNames([$('name1').value.trim(), $('name2').value.trim()]);
  $('create').onclick = () => {
    const mine = names;
    join(Store.newCode());
    store.setNames(mine);
  };
  $('join').onclick = () => {
    const next = $('code').value.trim().toLowerCase();
    if (!/^[0-9a-f]{32}$/.test(next)) return alert('Код має бути з 32 символів. Скопіюй його повністю.');
    join(next);
  };
  $('copy').onclick = async () => {
    try { await navigator.clipboard.writeText(code); $('copy').textContent = 'Скопійовано ✓'; }
    catch { getSelection().selectAllChildren($('myCode')); }
  };
  $('leave').onclick = () => {
    if (!confirm('Від\'єднати цей телефон? Спільний список у другої половинки залишиться.')) return;
    code = '';
    Store.write('code', code);
    connect();
    renderSync();
  };

  // --- Оновлення ---

  const native = Boolean(window.Capacitor?.isNativePlatform());
  $('version').textContent = window.APP_VERSION || 'розробка';

  async function checkUpdate() {
    try {
      const res = await fetch(`https://api.github.com/repos/${window.GITHUB_REPO}/releases/latest`);
      if (!res.ok) return;
      const release = await res.json();
      const latest = Number(release.tag_name.replace(/^v/, ''));
      const apk = release.assets.find(a => a.name.endsWith('.apk'));
      if (!apk || latest <= window.APP_VERSION) return;
      const button = el('button', { textContent: `Є нова версія ${latest} — завантажити` });
      button.onclick = () => window.open(apk.browser_download_url, '_blank');
      $('update').replaceChildren(button);
      $('update').hidden = false;
    } catch { /* немає мережі — перевіримо наступного разу */ }
  }

  if (native) {
    checkUpdate();
    document.addEventListener('visibilitychange', () => { if (!document.hidden) checkUpdate(); });
  } else if ('serviceWorker' in navigator) {
    navigator.serviceWorker.register('sw.js');
  }

  connect();
})();
