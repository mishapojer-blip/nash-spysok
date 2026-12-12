// Два сховища з однаковим інтерфейсом: локальне (один телефон) і Firestore (спільне).
(() => {
  const read = (key, fallback) => {
    try { return JSON.parse(localStorage.getItem(key)) ?? fallback; }
    catch { return fallback; }
  };
  const write = (key, value) => localStorage.setItem(key, JSON.stringify(value));
  const newId = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);

  function localStore(onItems, onNames, onStatus) {
    let items = read('items', {});
    const emit = () => { write('items', items); onItems(Object.values(items)); };
    onNames(read('names', ['', '']));
    onStatus('тільки тут');
    emit();
    return {
      add(item) { const id = newId(); items[id] = { ...item, id }; emit(); },
      update(id, patch) { Object.assign(items[id], patch); emit(); },
      remove(ids) { ids.forEach(id => delete items[id]); emit(); },
      setNames(names) { write('names', names); onNames(names); },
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

  function cloudStore(code, onItems, onNames, onStatus) {
    const home = firestore().collection('households').doc(code);
    const col = home.collection('items');
    const fail = err => onStatus('помилка: ' + err.code);
    const stops = [
      col.onSnapshot({ includeMetadataChanges: true }, snap => {
        onItems(snap.docs.map(d => ({ ...d.data(), id: d.id })));
        onStatus(snap.metadata.fromCache ? 'офлайн'
          : snap.metadata.hasPendingWrites ? 'надсилаю…' : 'синхронізовано');
      }, fail),
      home.onSnapshot(doc => { if (doc.exists) onNames(doc.data().names || ['', '']); }, fail),
    ];
    // Записи не чекаємо: без мережі Firestore відправить їх пізніше сам.
    return {
      add(item) { col.doc(newId()).set(item).catch(fail); },
      update(id, patch) { col.doc(id).update(patch).catch(fail); },
      remove(ids) { ids.forEach(id => col.doc(id).delete().catch(fail)); },
      setNames(names) { home.set({ names }, { merge: true }).catch(fail); },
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
    open(code, onItems, onNames, onStatus) {
      return code && this.configured()
        ? cloudStore(code, onItems, onNames, onStatus)
        : localStore(onItems, onNames, onStatus);
    },
  };
})();
