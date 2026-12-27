/**
 * TableQR — Firebase Cloud Firestore & Auth Real-Time Sync Adapter
 * Uses official Firebase Modular Web SDK v11 via gstatic CDN (zero build step).
 * Gracefully falls back to Local Demo Mode whenever no config is provided.
 */
(function (global) {
  'use strict';

  const CONFIG_STORAGE_KEY = 'tableqr_firebase_config_v1';
  const SDK_VERSION = '11.1.0';
  const CDN = `https://www.gstatic.com/firebasejs/${SDK_VERSION}`;

  const status = {
    mode: 'local', // 'local' | 'connecting' | 'cloud' | 'error'
    error: '',
    projectId: '',
    user: null,         // { uid, email, isAnonymous }
    staff: null,        // { uid, email, role, displayName } | null
    staffMissing: false,
    hasMenuData: true,
    hasTableData: true
  };

  let fb = null; // { app, auth, db, mods }
  let unsubs = [];
  let publicTableCache = {};
  let listenersReady = false;
  let initialOrdersLoaded = false;
  let initialAlertsLoaded = false;

  const statusListeners = new Set();
  function emitStatus() {
    for (const fn of statusListeners) {
      try { fn({ ...status }); } catch (_) {}
    }
  }

  function hasValidConfig(cfg) {
    return Boolean(cfg && cfg.apiKey && cfg.projectId && cfg.appId);
  }

  function getActiveConfig() {
    if (hasValidConfig(global.TABLEQR_FIREBASE_CONFIG)) {
      return { cfg: global.TABLEQR_FIREBASE_CONFIG, source: 'file' };
    }
    try {
      const saved = JSON.parse(localStorage.getItem(CONFIG_STORAGE_KEY) || 'null');
      if (hasValidConfig(saved)) return { cfg: saved, source: 'browser' };
    } catch (_) {}
    return { cfg: null, source: 'none' };
  }

  function parsePastedConfig(raw) {
    const text = String(raw || '').trim();
    if (!text) return null;
    // Try direct JSON first
    try {
      const j = JSON.parse(text);
      if (hasValidConfig(j)) return j;
    } catch (_) {}
    // Parse JS object literal snippet pasted from Firebase Console
    const pick = (key) => {
      const re = new RegExp(`["']?${key}["']?\\s*:\\s*["']([^"']+)["']`);
      const m = text.match(re);
      return m ? m[1].trim() : '';
    };
    const cfg = {
      apiKey: pick('apiKey'),
      authDomain: pick('authDomain'),
      projectId: pick('projectId'),
      storageBucket: pick('storageBucket'),
      messagingSenderId: pick('messagingSenderId'),
      appId: pick('appId'),
      measurementId: pick('measurementId')
    };
    if (!cfg.measurementId) delete cfg.measurementId;
    return hasValidConfig(cfg) ? cfg : null;
  }

  function clearUnsubs() {
    for (const u of unsubs) {
      try { u(); } catch (_) {}
    }
    unsubs = [];
    listenersReady = false;
    initialOrdersLoaded = false;
    initialAlertsLoaded = false;
  }

  async function loadModules() {
    const [appMod, authMod, fsMod] = await Promise.all([
      import(`${CDN}/firebase-app.js`),
      import(`${CDN}/firebase-auth.js`),
      import(`${CDN}/firebase-firestore.js`)
    ]);
    return { appMod, authMod, fsMod };
  }

  async function init() {
    const { cfg } = getActiveConfig();
    if (!cfg) {
      status.mode = 'local';
      status.projectId = '';
      status.error = '';
      emitStatus();
      return false;
    }

    status.mode = 'connecting';
    status.projectId = cfg.projectId;
    status.error = '';
    emitStatus();

    try {
      const mods = await loadModules();
      const existingApps = mods.appMod.getApps();
      const app = existingApps.length
        ? existingApps[0]
        : mods.appMod.initializeApp(cfg);
      const auth = mods.authMod.getAuth(app);
      const db = mods.fsMod.getFirestore(app);
      fb = { app, auth, db, mods };

      Store.attachCloud(cloudAdapter);

      mods.authMod.onAuthStateChanged(auth, async (user) => {
        if (!user) {
          status.user = null;
          status.staff = null;
          status.staffMissing = false;
          emitStatus();
          // Automatically sign in anonymously so diners can order frictionlessly
          try {
            await mods.authMod.signInAnonymously(auth);
          } catch (err) {
            status.error = 'Enable Anonymous Sign-In in Firebase Console -> Authentication -> Sign-in method.';
            status.mode = 'error';
            emitStatus();
          }
          return;
        }

        status.user = {
          uid: user.uid,
          email: user.email || '',
          isAnonymous: user.isAnonymous
        };
        status.staff = null;
        status.staffMissing = false;

        if (!user.isAnonymous) {
          try {
            const staffSnap = await mods.fsMod.getDoc(mods.fsMod.doc(db, 'staff', user.uid));
            if (staffSnap.exists()) {
              const d = staffSnap.data();
              if (d.role === 'admin' || d.role === 'kitchen') {
                status.staff = {
                  uid: user.uid,
                  email: d.email || user.email || '',
                  role: d.role,
                  displayName: d.displayName || user.email || 'Staff'
                };
              } else {
                status.staffMissing = true;
              }
            } else {
              status.staffMissing = true;
            }
          } catch (e) {
            status.staffMissing = true;
          }
        }

        status.mode = 'cloud';
        status.error = '';
        emitStatus();
        setupListeners();
      });

      return true;
    } catch (err) {
      status.mode = 'error';
      status.error = err?.message || 'Failed to initialize Firebase SDK.';
      emitStatus();
      return false;
    }
  }

  function setupListeners() {
    if (!fb || !status.user) return;
    clearUnsubs();
    const { db, mods: { fsMod } } = fb;
    const isStaff = Boolean(status.staff);

    // 1. Restaurant settings (public read)
    unsubs.push(
      fsMod.onSnapshot(
        fsMod.doc(db, 'config', 'restaurant'),
        (snap) => {
          if (snap.exists()) {
            Store.hydrateFromCloud({ settingsPatch: snap.data() }, 'cloud-settings');
          }
        },
        (err) => console.warn('config listener:', err.message)
      )
    );

    // 2. Menu catalog (public read)
    unsubs.push(
      fsMod.onSnapshot(
        fsMod.collection(db, 'menu'),
        (snap) => {
          status.hasMenuData = !snap.empty;
          const menu = snap.docs
            .map((d) => ({ id: d.id, ...d.data() }))
            .sort((a, b) => (a.category || '').localeCompare(b.category || '') || (a.name || '').localeCompare(b.name || ''));
          if (menu.length > 0 || isStaff) {
            Store.hydrateFromCloud({ menu }, 'cloud-menu');
          }
          emitStatus();
        },
        (err) => console.warn('menu listener:', err.message)
      )
    );

    // 3. Tables (staff sees all tables incl. tokens; diners look up publicTables/{code} on demand)
    if (isStaff) {
      unsubs.push(
        fsMod.onSnapshot(
          fsMod.collection(db, 'tables'),
          (snap) => {
            status.hasTableData = !snap.empty;
            const tables = snap.docs
              .map((d) => ({ id: d.id, ...d.data() }))
              .sort((a, b) => String(a.code || '').localeCompare(String(b.code || '')));
            Store.hydrateFromCloud({ tables }, 'cloud-tables');
            emitStatus();
          },
          (err) => console.warn('tables listener:', err.message)
        )
      );
    }

    // 4. Orders (staff sees all; diners see only their own customerUid orders)
    const ordersQuery = isStaff
      ? fsMod.collection(db, 'orders')
      : fsMod.query(
          fsMod.collection(db, 'orders'),
          fsMod.where('customerUid', '==', status.user.uid)
        );

    unsubs.push(
      fsMod.onSnapshot(
        ordersQuery,
        (snap) => {
          const orders = snap.docs
            .map((d) => ({ id: d.id, ...d.data() }))
            .sort((a, b) => Number(b.createdAt || 0) - Number(a.createdAt || 0));
          const hasNew = initialOrdersLoaded && snap.docChanges().some((c) => c.type === 'added' && c.doc.data().status === 'placed');
          const statusChanged = initialOrdersLoaded && snap.docChanges().some((c) => c.type === 'modified');
          initialOrdersLoaded = true;
          Store.hydrateFromCloud(
            { orders },
            hasNew ? 'new-order' : statusChanged ? 'order-status' : 'cloud-orders',
            hasNew && isStaff ? 'order' : null
          );
        },
        (err) => console.warn('orders listener:', err.message)
      )
    );

    // 5. Alerts (staff sees all; diners see only their own)
    const alertsQuery = isStaff
      ? fsMod.collection(db, 'alerts')
      : fsMod.query(
          fsMod.collection(db, 'alerts'),
          fsMod.where('customerUid', '==', status.user.uid)
        );

    unsubs.push(
      fsMod.onSnapshot(
        alertsQuery,
        (snap) => {
          const alerts = snap.docs
            .map((d) => ({ id: d.id, ...d.data() }))
            .sort((a, b) => Number(b.createdAt || 0) - Number(a.createdAt || 0));
          const hasNew = initialAlertsLoaded && snap.docChanges().some((c) => c.type === 'added' && !c.doc.data().resolved);
          initialAlertsLoaded = true;
          Store.hydrateFromCloud(
            { alerts },
            hasNew ? 'alert' : 'cloud-alerts',
            hasNew && isStaff ? 'alert' : null
          );
        },
        (err) => console.warn('alerts listener:', err.message)
      )
    );

    listenersReady = true;
  }

  async function fetchPublicTable(tableCode) {
    if (!fb || !tableCode) return null;
    const code = String(tableCode).trim().toUpperCase();
    if (publicTableCache[code]) return publicTableCache[code];
    try {
      const { db, mods: { fsMod } } = fb;
      const snap = await fsMod.getDoc(fsMod.doc(db, 'publicTables', code));
      if (snap.exists()) {
        const data = snap.data();
        publicTableCache[code] = data;
        return data;
      }
    } catch (_) {}
    return null;
  }

  // Adapter called by Store mutations when cloud mode is active
  const cloudAdapter = {
    isConnected: () => status.mode === 'cloud' && Boolean(fb),
    isStaff: () => Boolean(status.staff),
    getUid: () => status.user?.uid || '',
    fetchPublicTable,

    async saveSettings(settings) {
      const { db, mods: { fsMod } } = fb;
      const payload = {
        restaurantName: String(settings.restaurantName || 'Saffron & Ember'),
        tagline: String(settings.tagline || ''),
        currency: String(settings.currency || '₹'),
        taxRate: Number(settings.taxRate || 0),
        serviceCharge: Number(settings.serviceCharge || 0),
        baseUrl: String(settings.baseUrl || ''),
        accent: String(settings.accent || '#c84b31'),
        updatedAt: Date.now()
      };
      await fsMod.setDoc(fsMod.doc(db, 'config', 'restaurant'), payload, { merge: true });
    },

    async saveTable(table) {
      const { db, mods: { fsMod } } = fb;
      const batch = fsMod.writeBatch(db);
      batch.set(fsMod.doc(db, 'tables', table.id), {
        code: table.code,
        name: table.name,
        zone: table.zone,
        seats: Number(table.seats),
        token: table.token,
        active: true,
        createdAt: table.createdAt || Date.now()
      });
      // Public lookup doc (NO token exposed!)
      batch.set(fsMod.doc(db, 'publicTables', table.code.toUpperCase()), {
        tableId: table.id,
        code: table.code.toUpperCase(),
        name: table.name,
        zone: table.zone,
        seats: Number(table.seats)
      });
      await batch.commit();
      publicTableCache[table.code.toUpperCase()] = {
        tableId: table.id, code: table.code.toUpperCase(), name: table.name, zone: table.zone, seats: Number(table.seats)
      };
    },

    async deleteTable(table) {
      const { db, mods: { fsMod } } = fb;
      const batch = fsMod.writeBatch(db);
      batch.delete(fsMod.doc(db, 'tables', table.id));
      batch.delete(fsMod.doc(db, 'publicTables', String(table.code).toUpperCase()));
      await batch.commit();
      delete publicTableCache[String(table.code).toUpperCase()];
    },

    async saveMenuItem(item) {
      const { db, mods: { fsMod } } = fb;
      const { id, ...data } = item;
      await fsMod.setDoc(fsMod.doc(db, 'menu', id), {
        ...data,
        price: Number(data.price || 0),
        veg: Boolean(data.veg),
        spicy: Boolean(data.spicy),
        chefPick: Boolean(data.chefPick),
        available: data.available !== false,
        addons: Array.isArray(data.addons) ? data.addons : [],
        createdAt: data.createdAt || Date.now()
      }, { merge: true });
    },

    async deleteMenuItem(id) {
      const { db, mods: { fsMod } } = fb;
      await fsMod.deleteDoc(fsMod.doc(db, 'menu', id));
    },

    async createOrder(order) {
      const { db, mods: { fsMod } } = fb;
      const { id, ...data } = order;
      await fsMod.setDoc(fsMod.doc(db, 'orders', id), {
        ...data,
        customerUid: status.user?.uid || '',
        createdAt: Date.now(),
        updatedAt: Date.now()
      });
    },

    async updateOrder(orderId, patch) {
      const { db, mods: { fsMod } } = fb;
      await fsMod.updateDoc(fsMod.doc(db, 'orders', orderId), {
        ...patch,
        updatedAt: Date.now()
      });
    },

    async settleTableBill(tableId, orders, alerts, tipAmount = 0) {
      const { db, mods: { fsMod } } = fb;
      const batch = fsMod.writeBatch(db);
      const now = Date.now();
      orders.forEach((o) => {
        if (o.tableId === tableId && !o.paid) {
          batch.update(fsMod.doc(db, 'orders', o.id), {
            paid: true, status: 'served', tipAmount: Number(tipAmount || 0), updatedAt: now
          });
        }
      });
      alerts.forEach((a) => {
        if (a.tableId === tableId && !a.resolved) {
          batch.update(fsMod.doc(db, 'alerts', a.id), { resolved: true });
        }
      });
      await batch.commit();
    },

    async createAlert(alert) {
      const { db, mods: { fsMod } } = fb;
      const { id, ...data } = alert;
      await fsMod.setDoc(fsMod.doc(db, 'alerts', id), {
        ...data,
        customerUid: status.user?.uid || '',
        resolved: false,
        createdAt: Date.now()
      });
    },

    async resolveAlert(alertId) {
      const { db, mods: { fsMod } } = fb;
      await fsMod.updateDoc(fsMod.doc(db, 'alerts', alertId), { resolved: true });
    }
  };

  async function seedToCloud() {
    if (!fb || !status.staff || status.staff.role !== 'admin') {
      throw new Error('Sign in as an Admin staff account first.');
    }
    const localSeed = Store.getSeedState();
    const { db, mods: { fsMod } } = fb;

    const batch = fsMod.writeBatch(db);
    batch.set(fsMod.doc(db, 'config', 'restaurant'), {
      restaurantName: localSeed.settings.restaurantName,
      tagline: localSeed.settings.tagline,
      currency: localSeed.settings.currency,
      taxRate: Number(localSeed.settings.taxRate),
      serviceCharge: Number(localSeed.settings.serviceCharge),
      baseUrl: window.location.protocol.startsWith('http')
        ? window.location.origin + window.location.pathname
        : localSeed.settings.baseUrl,
      accent: localSeed.settings.accent || '#c84b31',
      updatedAt: Date.now()
    });

    for (const t of localSeed.tables) {
      batch.set(fsMod.doc(db, 'tables', t.id), {
        code: t.code, name: t.name, zone: t.zone, seats: t.seats, token: t.token, active: true, createdAt: Date.now()
      });
      batch.set(fsMod.doc(db, 'publicTables', t.code.toUpperCase()), {
        tableId: t.id, code: t.code.toUpperCase(), name: t.name, zone: t.zone, seats: t.seats
      });
    }

    for (const m of localSeed.menu) {
      const { id, ...rest } = m;
      batch.set(fsMod.doc(db, 'menu', id), { ...rest, createdAt: Date.now() });
    }

    await batch.commit();
  }

  async function signInStaff(email, password) {
    if (!fb) throw new Error('Connect Firebase first.');
    await fb.mods.authMod.signInWithEmailAndPassword(fb.auth, email.trim(), password);
  }

  async function registerStaffAccount(email, password) {
    if (!fb) throw new Error('Connect Firebase first.');
    const cred = await fb.mods.authMod.createUserWithEmailAndPassword(fb.auth, email.trim(), password);
    return cred.user;
  }

  async function signOutStaff() {
    if (!fb) return;
    await fb.mods.authMod.signOut(fb.auth);
    // onAuthStateChanged will automatically re-sign-in anonymously for diner preview
  }

  function saveConfigAndReload(raw) {
    const parsed = parsePastedConfig(raw);
    if (!parsed) {
      throw new Error('Could not find apiKey, projectId, and appId. Paste the full firebaseConfig object from Firebase Console.');
    }
    localStorage.setItem(CONFIG_STORAGE_KEY, JSON.stringify(parsed));
    window.location.reload();
  }

  function disconnectConfig() {
    localStorage.removeItem(CONFIG_STORAGE_KEY);
    window.location.reload();
  }

  global.CloudSync = {
    init,
    getStatus: () => ({ ...status }),
    getActiveConfig,
    parsePastedConfig,
    onStatus: (fn) => { statusListeners.add(fn); return () => statusListeners.delete(fn); },
    fetchPublicTable,
    signInStaff,
    registerStaffAccount,
    signOutStaff,
    seedToCloud,
    saveConfigAndReload,
    disconnectConfig
  };
})(window);
