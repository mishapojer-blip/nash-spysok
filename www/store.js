// Два сховища з однаковим інтерфейсом: локальне (один телефон) і Firestore (спільне).
(() => {
  const read = (key, fallback) => {
    try { return JSON.parse(localStorage.getItem(key)) ?? fallback; }
    catch { return fallback; }
  };
  const write = (key, value) => localStorage.setItem(key, JSON.stringify(value));
  const newId = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);

  // Скільки разів що купували: { 'молоко': { text: 'Молоко', n: 3 } }.
  const freqKey = text => text.toLowerCase().replace(/^_+|_+$/g, '') || '?';

  function localStore(onItems, onNames, onStatus, onFreq) {
    let items = read('items', {});
    const emit = () => { write('items', items); onItems(Object.values(items)); };
    onNames(read('names', ['', '']));
    onStatus('тільки тут');
    let freq = read('freq', {});
    onFreq(freq);
    emit();
    return {
      add(item) { const id = newId(); items[id] = { ...item, id }; emit(); },
      update(id, patch) { Object.assign(items[id], patch); emit(); },
      remove(ids) { ids.forEach(id => delete items[id]); emit(); },
      setNames(names) { write('names', names); onNames(names); },
      bump(text) {
        const key = freqKey(text);
        freq[key] = { text, n: (freq[key]?.n || 0) + 1 };
        write('freq', freq);
        onFreq(freq);
      },
      close() {},
    };
  }

  let db;
  function firestore() {
    if (!db) {
      firebase.initializeApp(window.FIREBASE_CONFIG);
      db = firebase.firestore();
      // Кеш, щоб список відкривався і працював без інтернету (наприклад, у магазині).
      db.enablePersistence({ synchronizeTabs: true }).catch(() => {});
    }
    return db;
  }

  function cloudStore(code, onItems, onNames, onStatus, onFreq) {
    const home = firestore().collection('households').doc(code);
    const col = home.collection('items');
    const fail = err => onStatus('помилка: ' + err.code);
    const stops = [
      col.onSnapshot({ includeMetadataChanges: true }, snap => {
        onItems(snap.docs.map(d => ({ ...d.data(), id: d.id })));
        onStatus(snap.metadata.fromCache ? 'офлайн'
          : snap.metadata.hasPendingWrites ? 'надсилаю…' : 'синхронізовано');
      }, fail),
      home.onSnapshot(doc => {
        if (!doc.exists) return;
        onNames(doc.data().names || ['', '']);
        onFreq(doc.data().freq || {});
      }, fail),
    ];
    // Записи не чекаємо: без мережі Firestore відправить їх пізніше сам.
    return {
      add(item) { col.doc(newId()).set(item).catch(fail); },
      update(id, patch) { col.doc(id).update(patch).catch(fail); },
      remove(ids) { ids.forEach(id => col.doc(id).delete().catch(fail)); },
      setNames(names) { home.set({ names }, { merge: true }).catch(fail); },
      bump(text) {
        const one = { text, n: firebase.firestore.FieldValue.increment(1) };
        home.set({ freq: { [freqKey(text)]: one } }, { merge: true }).catch(fail);
      },
      close() { stops.forEach(stop => stop()); },
    };
  }

  window.Store = {
    read,
    write,
    configured: () => Boolean(window.FIREBASE_CONFIG && window.firebase),
    newCode() {
      const bytes = crypto.getRandomValues(new Uint8Array(16));
      return Array.from(bytes, b => b.toString(16).padStart(2, '0')).join('');
    },
    open(code, onItems, onNames, onStatus, onFreq) {
      return code && this.configured()
        ? cloudStore(code, onItems, onNames, onStatus, onFreq)
        : localStore(onItems, onNames, onStatus, onFreq);
    },
  };
})();
