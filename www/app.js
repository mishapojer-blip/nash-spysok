(() => {
  const $ = id => document.getElementById(id);
  const hints = { shop: 'Додати в покупки…', work: 'Додати в справи…' };
  const empty = { shop: 'Купувати нічого', work: 'Справ немає' };

  let items = [];
  let names = ['', ''];
  let freq = {};
  let inStore = Store.read('inStore', false);
  let list = Store.read('list', 'shop');
  let who = '';
  // Блок (окремий список усередині розділу), куди зараз додаємо; '' = без назви.
  const current = Store.read('group', {});
  const folded = new Set(Store.read('folded', []));
  let code = Store.read('code', '');
  let store;

  function connect() {
    store?.close();
    items = [];
    freq = {};
    store = Store.open(code,
      next => { items = next; render(); },
      next => { names = next; render(); },
      text => { $('status').textContent = text; },
      next => { freq = next; render(); });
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
    del.onclick = () => remove(item);
    const li = el('li', { className: item.done ? 'done' : '' }, label, del);
    swipeable(li, () => remove(item));
    return li;
  }

  // Свайп вліво видаляє пункт.
  function swipeable(li, onDelete) {
    let x, y, dx = 0, moved = false;
    li.onpointerdown = e => { if (document.body.classList.contains('store')) return; x = e.clientX; y = e.clientY; dx = 0; moved = false; };
    li.onpointermove = e => {
      if (x === undefined) return;
      if (!moved) {
        const across = Math.abs(e.clientX - x), down = Math.abs(e.clientY - y);
        if (across < 10 || across < down) return; // це дотик або гортання списку
        moved = true;
        li.setPointerCapture(e.pointerId);
      }
      dx = Math.min(0, e.clientX - x);
      li.style.transform = `translateX(${dx}px)`;
      li.classList.toggle('deleting', -dx > li.offsetWidth * .35);
    };
    li.onpointerup = () => {
      x = undefined;
      if (li.classList.contains('deleting')) return onDelete();
      li.style.transform = '';
    };
    li.onpointercancel = () => { x = undefined; li.style.transform = ''; li.classList.remove('deleting'); };
    // щоб свайп не поставив заодно галочку
    li.addEventListener('click', e => { if (moved) { e.preventDefault(); e.stopPropagation(); moved = false; } }, true);
  }

  // Свайпнути можна випадково, тому кілька секунд даємо повернути.
  let undoTimer;
  function remove(item) {
    store.remove([item.id]);
    const button = el('button', { type: 'button', textContent: `Видалено «${item.text}». Повернути` });
    button.onclick = () => {
      const { id, ...copy } = item;
      store.add(copy);
      $('undo').hidden = true;
    };
    $('undo').replaceChildren(button);
    $('undo').hidden = false;
    clearTimeout(undoTimer);
    undoTimer = setTimeout(() => { $('undo').hidden = true; }, 5000);
  }

  function render() {
    document.body.dataset.list = list; // колір розділу, див. style.css
    $('empty').textContent = empty[list];
    $('text').placeholder = hints[list];

    const shown = items.filter(i => i.list === list)
      .sort((a, b) => a.done - b.done || b.created - a.created);
    renderList(shown);
    renderFrequent();

    const shopping = list === 'shop';
    $('storeMode').hidden = !shopping;
    $('storeMode').textContent = inStore ? '✓ Вийти з магазину' : '🛍 У магазині';
    document.body.classList.toggle('store', shopping && inStore);
    keepAwake(shopping && inStore);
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

  const groupOf = item => item.group || '';

  // Пункти, розкладені по блоках. Блок із найновішим пунктом зверху, безіменний внизу.
  function renderList(shown) {
    const blocks = new Map();
    [...shown].sort((a, b) => b.created - a.created).forEach(item => {
      if (!blocks.has(groupOf(item))) blocks.set(groupOf(item), []);
      blocks.get(groupOf(item)).push(item);
    });
    const named = [...blocks.keys()].filter(Boolean);
    const order = blocks.has('') ? [...named, ''] : named;

    $('list').replaceChildren(...order.map(name => {
      const rows = blocks.get(name).sort((a, b) => a.done - b.done || b.created - a.created);
      const section = el('section', {}, el('ul', {}, ...rows.map(row)));
      if (!named.length) return section; // блоків ще немає: звичайний список
      const key = list + '/' + name;
      const left = rows.filter(i => !i.done).length;
      const head = el('button', { type: 'button', className: 'head' },
        el('span', { textContent: (folded.has(key) ? '▸ ' : '▾ ') + (name || 'Загальне') }),
        el('b', { textContent: left ? String(left) : '✓' }));
      head.onclick = () => {
        folded.has(key) ? folded.delete(key) : folded.add(key);
        Store.write('folded', [...folded]);
        render();
      };
      section.firstChild.hidden = folded.has(key);
      const plus = el('button', { type: 'button', className: 'plus', textContent: '＋', ariaLabel: 'Додати в ' + (name || 'Загальне') });
      plus.onclick = () => { pick(name); $('text').focus(); };
      section.prepend(el('div', { className: 'head-row' }, head, plus));
      return section;
    }));

    // Кнопки вибору блоку над полем вводу.
    const picked = current[list] || '';
    const names = [...new Set(items.filter(i => i.list === list).map(groupOf).concat(picked))].filter(Boolean);
    const chip = (text, active, onclick) =>
      el('button', { type: 'button', textContent: text, className: active ? 'active' : '', onclick });
    $('groups').replaceChildren(
      ...(names.length ? [chip('Загальне', !picked, () => pick(''))] : []),
      ...names.map(name => chip(name, name === picked, () => pick(name))),
      chip('＋ Новий список', false, () => {
        $('groupName').value = '';
        $('newGroup').returnValue = '';
        $('newGroup').showModal();
      }));
  }

  // Те, що купують найчастіше і чого зараз немає серед некуплених.
  function renderFrequent() {
    const open = new Set(items.filter(i => i.list === 'shop' && !i.done).map(i => i.text.toLowerCase()));
    const top = list !== 'shop' ? [] : Object.values(freq)
      .filter(f => f.text && !open.has(f.text.toLowerCase()))
      .sort((a, b) => b.n - a.n)
      .slice(0, 10);
    $('frequent').replaceChildren(...top.map(f =>
      el('button', { type: 'button', textContent: '+ ' + f.text, onclick: () => add([f.text]) })));
  }

  // Додає пункти у вибраний блок поточного розділу.
  function add(lines) {
    const group = current[list] || '';
    folded.delete(list + '/' + group);
    const now = Date.now();
    // Нові пункти зверху, тому першому рядку даємо найбільший час, щоб порядок зберігся.
    lines.forEach((text, i) => {
      store.add({ list, text, group, who: list === 'work' ? who : '', done: false, created: now - i });
      if (list === 'shop') store.bump(text);
    });
  }

  // Екран не гасне: в APK це плагін, у браузері й на iPhone — Wake Lock.
  let awake = false, wakeLock = null;
  async function keepAwake(on) {
    if (on === awake) return;
    awake = on;
    try {
      const plugin = window.Capacitor?.Plugins?.KeepAwake;
      if (plugin) await (on ? plugin.keepAwake() : plugin.allowSleep());
      else if (on) wakeLock = await navigator.wakeLock?.request('screen');
      else await wakeLock?.release();
    } catch { /* телефон не дозволив: режим працює і без цього */ }
  }
  // Браузер знімає блокування, коли застосунок згорнули: просимо знову.
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden && awake) { awake = false; keepAwake(true); }
  });

  $('storeMode').onclick = () => { inStore = !inStore; Store.write('inStore', inStore); render(); };

  function pick(name) {
    current[list] = name;
    Store.write('group', current);
    folded.delete(list + '/' + name);
    render();
  }

  $('newGroup').onclose = () => {
    const name = $('groupName').value.trim();
    if ($('newGroup').returnValue === 'ok' && name) { pick(name); $('text').focus(); }
  };

  $('addForm').onsubmit = event => {
    event.preventDefault();
    // Кожен рядок стає окремим пунктом, тож можна вставити цілий список.
    const lines = $('text').value.split('\n').map(line => line.trim().slice(0, 200)).filter(Boolean);
    if (!lines.length) return;
    // Перший рядок із двокрапкою («Ліки:») називає блок для решти.
    if (lines.length > 1 && lines[0].endsWith(':')) pick(lines.shift().slice(0, -1).trim().slice(0, 40));
    add(lines);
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
