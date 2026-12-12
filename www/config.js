// Налаштування проєкту Firebase (Project settings -> Your apps -> Web app).
// Це не секрет: доступ до списку захищений кодом списку та правилами firestore.rules.
// Якщо тут null, застосунок працює без синхронізації.
window.FIREBASE_CONFIG = {
  apiKey: 'AIzaSyBSZaNgJlAjIeplmsL02-TtqFngl4ueE4k',
  authDomain: 'nash-spysok.firebaseapp.com',
  projectId: 'nash-spysok',
  storageBucket: 'nash-spysok.firebasestorage.app',
  messagingSenderId: '588456812554',
  appId: '1:588456812554:web:7f4bcbc0a743519ae1fff3',
};

// Репозиторій GitHub "власник/назва", звідки Android перевіряє оновлення.
window.GITHUB_REPO = 'mishapojer-blip/nash-spysok';
