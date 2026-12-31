/**
 * TableQR — Store, Persistence, Seed Data & Real-Time Cross-Tab Sync
 */
(function (global) {
  'use strict';

  const STORAGE_KEY = 'tableqr_state_v1';
  const CHANNEL_NAME = 'tableqr_live_sync_v1';

  const esc = (str) =>
    String(str ?? '').replace(/[&<>"']/g, (m) => ({
      '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
    })[m]);

  const uid = (prefix = 'id') =>
    `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;

  const randToken = (len = 6) => {
    const chars = 'abcdefghjkmnpqrstuvwxyz23456789';
    let out = '';
    for (let i = 0; i < len; i++) out += chars[Math.floor(Math.random() * chars.length)];
    return out;
  };

  function defaultBaseUrl() {
    if (window.location.protocol.startsWith('http')) {
      return window.location.origin + window.location.pathname;
    }
    return 'https://saffronandember.menu/';
  }

  function createSeedState() {
    const now = Date.now();
    return {
      settings: {
        restaurantName: 'Saffron & Ember',
        tagline: 'Wood-fired seasonal kitchen & craft bar',
        logoUrl: '',
        openingHours: 'Open daily 11:30 AM – 11:00 PM',
        phone: '',
        address: '',
        currency: '₹',
        taxRate: 5,
        serviceCharge: 5,
        parcelCharge: 20,
        upiId: '',
        upiName: '',
        whatsappNumber: '',
        promoCode: '',
        promoDiscountPct: 0,
        promoMinOrder: 0,
        freeParcelOver: 0,
        specialBanner: '',
        isOpen: true,
        closedMessage: 'We are currently paused or closed for new QR orders. Please check our opening hours or speak with our staff.',
        googleReviewUrl: '',
        baseUrl: defaultBaseUrl(),
        soundEnabled: true,
        accent: '#c84b31',
        nextOrderNo: 104
      },
      tables: [
        { id: 't1', code: 'T-01', name: 'Table 1', zone: 'Window', seats: 2, token: 'w1a9k2' },
        { id: 't2', code: 'T-02', name: 'Table 2', zone: 'Window', seats: 4, token: 'w2m4p8' },
        { id: 't3', code: 'T-03', name: 'Table 3', zone: 'Main Hall', seats: 4, token: 'h3r7x5' },
        { id: 't4', code: 'T-04', name: 'Table 4', zone: 'Main Hall', seats: 6, token: 'h4d2q9' },
        { id: 't5', code: 'T-05', name: 'Table 5', zone: 'Patio', seats: 4, token: 'p5n8v3' },
        { id: 't6', code: 'T-06', name: 'Table 6', zone: 'Patio', seats: 2, token: 'p6b3z7' },
        { id: 't7', code: 'T-07', name: 'Chef Booth', zone: 'Main Hall', seats: 6, token: 'c7k5f4' },
        { id: 't8', code: 'T-08', name: 'Private Room', zone: 'Lounge', seats: 10, token: 'l8s6t2' }
      ],
      menu: [
        {
          id: 'm1', name: 'Burrata & Heirloom Bruschetta', category: 'Starters',
          price: 420, veg: true, spicy: false, chefPick: true, prepTime: '10 min', available: true,
          emoji: '🧀', image: '',
          description: 'Creamy Apulian burrata over charred sourdough with roasted tomatoes, basil oil & aged balsamic.',
          addons: [{ name: 'Extra Burrata', price: 140 }, { name: 'Truffle Honey Drizzle', price: 90 }, { name: 'Gluten-Free Toast', price: 60 }]
        },
        {
          id: 'm2', name: 'Crispy Lotus Stem & Chili', category: 'Starters',
          price: 360, veg: true, spicy: true, chefPick: false, prepTime: '12 min', available: true,
          emoji: '🌶️', image: '',
          description: 'Crackling honey-tossed lotus stem ribbons finished with toasted sesame, scallions & smoked chili.',
          addons: [{ name: 'Extra Spicy Glaze', price: 30 }, { name: 'Crushed Peanuts', price: 40 }]
        },
        {
          id: 'm3', name: 'Charred Garlic Prawns', category: 'Starters',
          price: 540, veg: false, spicy: true, chefPick: false, prepTime: '14 min', available: true,
          emoji: '🍤', image: '',
          description: 'Wild tiger prawns blistered in chili-garlic butter with lemon zest and toasted brioche.',
          addons: [{ name: 'Extra Brioche', price: 80 }, { name: 'Herb Aioli Dip', price: 60 }]
        },
        {
          id: 'm4', name: 'Wood-Fired Margherita', category: 'Pizza',
          price: 520, veg: true, spicy: false, chefPick: true, prepTime: '15 min', available: true,
          emoji: '🍕', image: '',
          description: '48-hour fermented dough, San Marzano tomatoes, fior di latte mozzarella & sweet garden basil.',
          addons: [{ name: 'Buffalo Mozzarella', price: 130 }, { name: 'Fresh Burrata Crown', price: 160 }, { name: 'Chili Oil Side', price: 40 }]
        },
        {
          id: 'm5', name: 'Smoked Pepperoni & Hot Honey', category: 'Pizza',
          price: 640, veg: false, spicy: true, chefPick: true, prepTime: '16 min', available: true,
          emoji: '🔥', image: '',
          description: 'Crisp cupped pepperoni, smoked provolone, charred oregano & wildflower hot honey finish.',
          addons: [{ name: 'Extra Pepperoni', price: 140 }, { name: 'Pickled Jalapeños', price: 50 }]
        },
        {
          id: 'm6', name: 'Saffron & Herb Butter Rigatoni', category: 'Mains',
          price: 590, veg: true, spicy: false, chefPick: true, prepTime: '18 min', available: true,
          emoji: '🍝', image: '',
          description: 'Bronze-die rigatoni glazed in velvety Kashmiri saffron cream, aged parmesan & cracked pepper.',
          addons: [{ name: 'Grilled Chicken', price: 150 }, { name: 'Sautéed Mushrooms', price: 90 }, { name: 'Truffle Shavings', price: 180 }]
        },
        {
          id: 'm7', name: 'Pan-Seared Crispy Salmon', category: 'Mains',
          price: 890, veg: false, spicy: false, chefPick: true, prepTime: '22 min', available: true,
          emoji: '🐟', image: '',
          description: 'Golden-skin Atlantic salmon over whipped herb potatoes, charred asparagus & blistered lemon.',
          addons: [{ name: 'Extra Asparagus', price: 120 }, { name: 'Saffron Beurre Blanc', price: 90 }]
        },
        {
          id: 'm8', name: 'Ember Roasted Mushroom Risotto', category: 'Mains',
          price: 560, veg: true, spicy: false, chefPick: false, prepTime: '20 min', available: true,
          emoji: '🍄', image: '',
          description: 'Arborio rice slow-cooked in porcini broth with crispy maitake mushrooms, thyme & pecorino.',
          addons: [{ name: 'Poached Farm Egg', price: 70 }, { name: 'Truffle Oil', price: 110 }]
        },
        {
          id: 'm9', name: 'Blood Orange Rosemary Spritz', category: 'Drinks',
          price: 280, veg: true, spicy: false, chefPick: true, prepTime: '5 min', available: true,
          emoji: '🍊', image: '',
          description: 'Fresh pressed blood orange, sparkling botanical tonic, smoked rosemary sprig over crystal ice.',
          addons: [{ name: 'Make it Double Citrus', price: 60 }, { name: 'Less Sweet', price: 0 }]
        },
        {
          id: 'm10', name: 'Cold Brew Tonic & Yuzu', category: 'Drinks',
          price: 260, veg: true, spicy: false, chefPick: false, prepTime: '4 min', available: true,
          emoji: '☕', image: '',
          description: '18-hour single-origin cold brew layered over chilled yuzu tonic and orange peel.',
          addons: [{ name: 'Extra Espresso Shot', price: 70 }, { name: 'Vanilla Cold Foam', price: 60 }]
        },
        {
          id: 'm11', name: 'Classic Espresso Tiramisu', category: 'Desserts',
          price: 380, veg: true, spicy: false, chefPick: true, prepTime: '6 min', available: true,
          emoji: '🍰', image: '',
          description: 'Espresso-soaked savoiardi layered with whipped mascarpone mousse and bitter Valrhona cocoa.',
          addons: [{ name: 'Extra Espresso Pour', price: 80 }, { name: 'Vanilla Bean Gelato', price: 110 }]
        },
        {
          id: 'm12', name: 'Warm Cardamom Pistachio Cake', category: 'Desserts',
          price: 390, veg: true, spicy: false, chefPick: false, prepTime: '10 min', available: true,
          emoji: '🍮', image: '',
          description: 'Fragrant olive oil sponge baked to order with roasted Iranian pistachios and saffron cream.',
          addons: [{ name: 'Salted Caramel Scoop', price: 100 }]
        }
      ],
      orders: [
        {
          id: 'ord_seed_1',
          orderNo: 101,
          tableId: 't2',
          tableCode: 'T-02',
          tableName: 'Table 2',
          guestName: 'Aarav',
          status: 'preparing',
          note: 'Serve bruschetta first please',
          createdAt: now - 9 * 60 * 1000,
          updatedAt: now - 4 * 60 * 1000,
          paid: false,
          items: [
            { menuId: 'm1', name: 'Burrata & Heirloom Bruschetta', price: 420, qty: 1, spice: 'Mild', addons: [], note: '' },
            { menuId: 'm4', name: 'Wood-Fired Margherita', price: 520, qty: 1, spice: 'Mild', addons: [{ name: 'Chili Oil Side', price: 40 }], note: 'Well done crust' }
          ]
        },
        {
          id: 'ord_seed_2',
          orderNo: 102,
          tableId: 't5',
          tableCode: 'T-05',
          tableName: 'Table 5',
          guestName: 'Meera',
          status: 'placed',
          note: '',
          createdAt: now - 2 * 60 * 1000,
          updatedAt: now - 2 * 60 * 1000,
          paid: false,
          items: [
            { menuId: 'm6', name: 'Saffron & Herb Butter Rigatoni', price: 590, qty: 2, spice: 'Medium', addons: [], note: '' },
            { menuId: 'm9', name: 'Blood Orange Rosemary Spritz', price: 280, qty: 2, spice: 'Standard', addons: [], note: 'No ice in one' }
          ]
        },
        {
          id: 'ord_seed_3',
          orderNo: 103,
          tableId: 't3',
          tableCode: 'T-03',
          tableName: 'Table 3',
          guestName: 'Rohan',
          status: 'ready',
          note: '',
          createdAt: now - 16 * 60 * 1000,
          updatedAt: now - 1 * 60 * 1000,
          paid: false,
          items: [
            { menuId: 'm7', name: 'Pan-Seared Crispy Salmon', price: 890, qty: 1, spice: 'Mild', addons: [], note: '' },
            { menuId: 'm11', name: 'Classic Espresso Tiramisu', price: 380, qty: 1, spice: 'Standard', addons: [], note: '' }
          ]
        }
      ],
      alerts: [
        {
          id: 'al_seed_1',
          tableId: 't5',
          tableCode: 'T-05',
          tableName: 'Table 5',
          type: 'water',
          message: 'Requested chilled water carafe',
          createdAt: now - 90 * 1000,
          resolved: false
        }
      ]
    };
  }

  let state = loadState();
  let cloud = null;
  const listeners = new Set();
  const channel = typeof BroadcastChannel !== 'undefined' ? new BroadcastChannel(CHANNEL_NAME) : null;

  function loadState() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed && parsed.settings && Array.isArray(parsed.tables) && Array.isArray(parsed.menu)) {
          return parsed;
        }
      }
    } catch (_) { /* ignore */ }
    const seed = createSeedState();
    saveRaw(seed);
    return seed;
  }

  function saveRaw(next) {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
    } catch (_) { /* quota */ }
  }

  function emit(reason) {
    for (const fn of listeners) {
      try { fn(state, reason); } catch (e) { console.error(e); }
    }
  }

  function commit(reason = 'update', sound = null) {
    saveRaw(state);
    if (channel) {
      try { channel.postMessage({ reason, sound, ts: Date.now() }); } catch (_) {}
    }
    if (sound) playChime(sound);
    emit(reason);
  }

  if (channel) {
    channel.addEventListener('message', (ev) => {
      state = loadState();
      if (ev.data && ev.data.sound) playChime(ev.data.sound);
      emit(ev.data?.reason || 'remote');
    });
  }

  window.addEventListener('storage', (ev) => {
    if (ev.key === STORAGE_KEY) {
      state = loadState();
      emit('storage');
    }
  });

  // Rich hospitality Web Audio synthesizer (shared context + harmonic bell + soft echo)
  let sharedAudioCtx = null;
  function getAudioCtx() {
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return null;
    if (!sharedAudioCtx) sharedAudioCtx = new AudioCtx();
    if (sharedAudioCtx.state === 'suspended') {
      sharedAudioCtx.resume().catch(() => {});
    }
    return sharedAudioCtx;
  }

  // Unlock audio automatically on first tap/key so alerts ring reliably
  if (typeof window !== 'undefined') {
    const unlockAudio = () => {
      try { getAudioCtx(); } catch (_) {}
      window.removeEventListener('pointerdown', unlockAudio);
      window.removeEventListener('keydown', unlockAudio);
    };
    window.addEventListener('pointerdown', unlockAudio, { passive: true, once: true });
    window.addEventListener('keydown', unlockAudio, { passive: true, once: true });
  }

  function ringBellNote(ctx, freq, startTime, duration, volume, brightness = 0.26) {
    // Fundamental warm sine
    const osc1 = ctx.createOscillator();
    const g1 = ctx.createGain();
    osc1.type = 'sine';
    osc1.frequency.setValueAtTime(freq, startTime);
    g1.gain.setValueAtTime(0.0001, startTime);
    g1.gain.linearRampToValueAtTime(volume, startTime + 0.012);
    g1.gain.exponentialRampToValueAtTime(0.0001, startTime + duration);
    osc1.connect(g1);
    g1.connect(ctx.destination);
    osc1.start(startTime);
    osc1.stop(startTime + duration + 0.04);

    // 2× octave shimmer overtone
    const osc2 = ctx.createOscillator();
    const g2 = ctx.createGain();
    osc2.type = 'sine';
    osc2.frequency.setValueAtTime(freq * 2, startTime);
    g2.gain.setValueAtTime(0.0001, startTime);
    g2.gain.linearRampToValueAtTime(volume * brightness, startTime + 0.008);
    g2.gain.exponentialRampToValueAtTime(0.0001, startTime + duration * 0.65);
    osc2.connect(g2);
    g2.connect(ctx.destination);
    osc2.start(startTime);
    osc2.stop(startTime + duration * 0.7);

    // 3× soft bell sparkle
    const osc3 = ctx.createOscillator();
    const g3 = ctx.createGain();
    osc3.type = 'triangle';
    osc3.frequency.setValueAtTime(freq * 3, startTime);
    g3.gain.setValueAtTime(0.0001, startTime);
    g3.gain.linearRampToValueAtTime(volume * 0.07, startTime + 0.006);
    g3.gain.exponentialRampToValueAtTime(0.0001, startTime + duration * 0.35);
    osc3.connect(g3);
    g3.connect(ctx.destination);
    osc3.start(startTime);
    osc3.stop(startTime + duration * 0.4);
  }

  function playSequence(ctx, seq) {
    const base = ctx.currentTime + 0.01;
    seq.forEach((n) => {
      ringBellNote(ctx, n.f, base + n.t, n.d, n.v, n.b ?? 0.26);
      // Gentle warm echo tail for boutique hospitality feel
      if (n.echo) {
        ringBellNote(ctx, n.f, base + n.t + 0.24, n.d * 0.8, n.v * 0.24, 0.18);
      }
    });
  }

  const CHIME_PRESETS = {
    // Boutique concierge desk double-bell (warm, sparkling, impossible to miss)
    waiter: [
      { f: 659.25, t: 0.00, d: 0.55, v: 0.18, b: 0.32, echo: true }, // E5
      { f: 987.77, t: 0.13, d: 0.62, v: 0.19, b: 0.34, echo: true }, // B5
      { f: 1318.51, t: 0.27, d: 0.85, v: 0.20, b: 0.30, echo: true }, // E6
      { f: 987.77, t: 0.52, d: 0.55, v: 0.13, b: 0.24 },             // B5
      { f: 1318.51, t: 0.66, d: 0.90, v: 0.16, b: 0.28 }             // E6 resolve
    ],
    // Crystalline water-drop arpeggio (fresh, light & pleasant)
    water: [
      { f: 783.99, t: 0.00, d: 0.38, v: 0.15, b: 0.38 },             // G5
      { f: 987.77, t: 0.10, d: 0.42, v: 0.16, b: 0.40 },             // B5
      { f: 1174.66, t: 0.20, d: 0.48, v: 0.17, b: 0.42, echo: true }, // D6
      { f: 1567.98, t: 0.31, d: 0.72, v: 0.18, b: 0.36, echo: true }  // G6
    ],
    // Classy register / service sparkle (bright major triad)
    bill: [
      { f: 1046.50, t: 0.00, d: 0.48, v: 0.16, b: 0.36 },            // C6
      { f: 1318.51, t: 0.11, d: 0.56, v: 0.17, b: 0.36 },            // E6
      { f: 1567.98, t: 0.22, d: 0.65, v: 0.18, b: 0.36, echo: true }, // G6
      { f: 2093.00, t: 0.35, d: 0.85, v: 0.15, b: 0.22, echo: true }  // C7
    ],
    // Rich warm kitchen pass chord bell
    order: [
      { f: 349.23, t: 0.00, d: 0.65, v: 0.16, b: 0.20 },             // F4
      { f: 440.00, t: 0.09, d: 0.68, v: 0.17, b: 0.24 },             // A4
      { f: 523.25, t: 0.18, d: 0.72, v: 0.18, b: 0.28 },             // C5
      { f: 698.46, t: 0.29, d: 0.90, v: 0.20, b: 0.30, echo: true }, // F5
      { f: 880.00, t: 0.40, d: 0.95, v: 0.18, b: 0.28, echo: true }  // A5
    ],
    // Cheerful Order Ready celebration ding-dong
    ready: [
      { f: 783.99, t: 0.00, d: 0.45, v: 0.17, b: 0.30 },             // G5
      { f: 1046.50, t: 0.14, d: 0.55, v: 0.19, b: 0.32, echo: true }, // C6
      { f: 1318.51, t: 0.28, d: 0.85, v: 0.19, b: 0.30, echo: true }  // E6
    ]
  };
  CHIME_PRESETS.alert = CHIME_PRESETS.waiter;

  function playChime(kind = 'order', force = false) {
    if (!force && !state.settings.soundEnabled) return;
    try {
      const ctx = getAudioCtx();
      if (!ctx) return;
      playSequence(ctx, CHIME_PRESETS[kind] || CHIME_PRESETS.waiter);
    } catch (_) { /* autoplay blocked */ }
  }

  function formatMoney(amount) {
    const sym = state.settings.currency || '₹';
    const num = Number(amount || 0);
    return `${sym}${num % 1 === 0 ? num.toFixed(0) : num.toFixed(2)}`;
  }

  function timeAgo(ts) {
    const secs = Math.max(0, Math.floor((Date.now() - ts) / 1000));
    if (secs < 45) return 'just now';
    const mins = Math.floor(secs / 60);
    if (mins < 60) return `${mins}m ago`;
    const hrs = Math.floor(mins / 60);
    return `${hrs}h ${mins % 60}m ago`;
  }

  function getItemUnitPrice(it) {
    const addonSum = (it.addons || []).reduce((a, ad) => a + Number(ad.price || 0), 0);
    const parcelFee = it.isParcel ? Number(it.parcelCharge || 0) : 0;
    return Number(it.price || 0) + addonSum + parcelFee;
  }

  function calcOrderSubtotal(order) {
    return (order.items || []).reduce((sum, it) => {
      return sum + getItemUnitPrice(it) * Number(it.qty || 1);
    }, 0);
  }

  function calcTotals(subtotal, discountAmount = 0) {
    const netSub = Math.max(0, Number(subtotal || 0) - Number(discountAmount || 0));
    const tax = (netSub * Number(state.settings.taxRate || 0)) / 100;
    const service = (netSub * Number(state.settings.serviceCharge || 0)) / 100;
    return {
      subtotal: Number(subtotal || 0),
      discount: Math.max(0, Number(discountAmount || 0)),
      netSubtotal: netSub,
      tax,
      service,
      total: netSub + tax + service
    };
  }

  function calcPromoDiscount(subtotal, enteredCode) {
    const s = state.settings;
    const code = String(s.promoCode || '').trim().toUpperCase();
    const pct = Number(s.promoDiscountPct || 0);
    const minOrd = Number(s.promoMinOrder || 0);
    if (!code || pct <= 0) return { applied: false, amount: 0, code: '' };
    const matches = enteredCode && String(enteredCode).trim().toUpperCase() === code;
    if (!matches || subtotal < minOrd) return { applied: false, amount: 0, code };
    return { applied: true, amount: Math.round((subtotal * pct) / 100), code, pct };
  }

  function getTableUrl(table) {
    let base = (state.settings.baseUrl || defaultBaseUrl()).trim();
    if (!base) base = defaultBaseUrl();
    base = base.split('#')[0].split('?')[0];
    if (!base.endsWith('/') && !base.toLowerCase().endsWith('.html')) {
      base += '/';
    }
    return `${base}?table=${encodeURIComponent(table.code)}&sig=${encodeURIComponent(table.token)}`;
  }

  function getTableByCode(code) {
    const norm = String(code || '').trim().toUpperCase();
    return state.tables.find((t) => t.code.toUpperCase() === norm || t.id === code) || null;
  }

  function getTableStatus(tableId) {
    const activeAlerts = state.alerts.filter((a) => a.tableId === tableId && !a.resolved);
    if (activeAlerts.some((a) => a.type === 'bill')) return { key: 'bill', label: 'Bill Requested', cls: 'badge-amber' };
    if (activeAlerts.length > 0) return { key: 'alert', label: 'Waiter Called', cls: 'badge-accent' };
    const activeOrders = state.orders.filter((o) => o.tableId === tableId && !o.paid && !o.cancelled);
    if (activeOrders.some((o) => o.status === 'ready')) return { key: 'ready', label: 'Order Ready', cls: 'badge-sage' };
    if (activeOrders.length > 0) return { key: 'occupied', label: 'Occupied', cls: 'badge-blue' };
    return { key: 'available', label: 'Available', cls: 'badge-neutral' };
  }

  function getTableOpenTotal(tableId) {
    const orders = state.orders.filter((o) => o.tableId === tableId && !o.paid && !o.cancelled);
    const sub = orders.reduce((s, o) => s + calcOrderSubtotal(o), 0);
    const disc = orders.reduce((s, o) => s + Number(o.discountAmount || 0), 0);
    return calcTotals(sub, disc).total;
  }

  // Cart storage per table (kept in localStorage separately so drafts don't clobber kitchen)
  const cartKey = (tableCode) => `tableqr_cart_${tableCode}`;
  function getCart(tableCode) {
    try {
      return JSON.parse(localStorage.getItem(cartKey(tableCode)) || '[]');
    } catch (_) { return []; }
  }
  function saveCart(tableCode, items) {
    try {
      localStorage.setItem(cartKey(tableCode), JSON.stringify(items));
    } catch (_) {}
  }

  // Actions
  const isCloudLive = () => Boolean(cloud && cloud.isConnected());
  const nextCloudOrderNo = () => 1000 + Math.floor((Date.now() / 100) % 8999);

  function runCloud(promise) {
    if (!promise || typeof promise.catch !== 'function') return;
    promise.catch((err) => {
      console.error('Cloud sync error:', err);
      if (global.App && global.App.toast) {
        global.App.toast(err?.message || 'Cloud sync failed — check permissions or network.', 'accent');
      }
    });
  }

  const Store = {
    getState: () => state,
    getSeedState: createSeedState,
    attachCloud(adapter) { cloud = adapter; },
    hydrateFromCloud(patch, reason = 'cloud', sound = null) {
      if (patch.settingsPatch) {
        state.settings = { ...state.settings, ...patch.settingsPatch };
      }
      if (Array.isArray(patch.menu)) state.menu = patch.menu;
      if (Array.isArray(patch.tables)) state.tables = patch.tables;
      if (Array.isArray(patch.orders)) state.orders = patch.orders;
      if (Array.isArray(patch.alerts)) state.alerts = patch.alerts;
      if (sound) playChime(sound);
      emit(reason);
    },
    subscribe: (fn) => { listeners.add(fn); return () => listeners.delete(fn); },
    esc, uid, randToken, formatMoney, timeAgo,
    calcOrderSubtotal, getItemUnitPrice, calcTotals, calcPromoDiscount,
    getTableUrl, getTableByCode, getTableStatus, getTableOpenTotal,
    getCart, saveCart, playChime,

    updateSettings(patch) {
      state.settings = { ...state.settings, ...patch };
      if (isCloudLive() && cloud.isStaff()) {
        runCloud(cloud.saveSettings(state.settings));
      }
      commit('settings');
    },

    addTable({ code, name, zone, seats }) {
      const cleanCode = code.trim().toUpperCase();
      if (state.tables.some((t) => t.code.toUpperCase() === cleanCode)) {
        throw new Error(`Table code "${cleanCode}" already exists.`);
      }
      const table = {
        id: uid('t'),
        code: cleanCode,
        name: name.trim() || cleanCode,
        zone: zone.trim() || 'Main Hall',
        seats: Math.max(1, Number(seats) || 4),
        token: randToken(6),
        createdAt: Date.now()
      };
      state.tables.push(table);
      if (isCloudLive() && cloud.isStaff()) {
        runCloud(cloud.saveTable(table));
      }
      commit('tables');
      return table;
    },

    bulkAddTables({ prefix, start, count, zone, seats }) {
      const created = [];
      for (let i = 0; i < count; i++) {
        const num = start + i;
        const pad = String(num).padStart(2, '0');
        const code = `${prefix}${pad}`.toUpperCase();
        if (state.tables.some((t) => t.code.toUpperCase() === code)) continue;
        const t = {
          id: uid('t'),
          code,
          name: `Table ${num}`,
          zone: zone || 'Main Hall',
          seats: Math.max(1, Number(seats) || 4),
          token: randToken(6),
          createdAt: Date.now()
        };
        state.tables.push(t);
        if (isCloudLive() && cloud.isStaff()) {
          runCloud(cloud.saveTable(t));
        }
        created.push(t);
      }
      commit('tables');
      return created;
    },

    updateTable(id, patch) {
      const idx = state.tables.findIndex((t) => t.id === id);
      if (idx === -1) return;
      state.tables[idx] = { ...state.tables[idx], ...patch };
      if (isCloudLive() && cloud.isStaff()) {
        runCloud(cloud.saveTable(state.tables[idx]));
      }
      commit('tables');
    },

    regenerateToken(id) {
      const t = state.tables.find((x) => x.id === id);
      if (!t) return null;
      t.token = randToken(6);
      if (isCloudLive() && cloud.isStaff()) {
        runCloud(cloud.saveTable(t));
      }
      commit('tables');
      return t;
    },

    deleteTable(id) {
      const target = state.tables.find((t) => t.id === id);
      state.tables = state.tables.filter((t) => t.id !== id);
      state.alerts = state.alerts.filter((a) => a.tableId !== id);
      if (isCloudLive() && cloud.isStaff() && target) {
        runCloud(cloud.deleteTable(target));
      }
      commit('tables');
    },

    addMenuItem(item) {
      const created = { id: uid('m'), available: true, addons: [], createdAt: Date.now(), ...item };
      state.menu.unshift(created);
      if (isCloudLive() && cloud.isStaff()) {
        runCloud(cloud.saveMenuItem(created));
      }
      commit('menu');
      return created;
    },

    updateMenuItem(id, patch) {
      const idx = state.menu.findIndex((m) => m.id === id);
      if (idx === -1) return;
      state.menu[idx] = { ...state.menu[idx], ...patch };
      if (isCloudLive() && cloud.isStaff()) {
        runCloud(cloud.saveMenuItem(state.menu[idx]));
      }
      commit('menu');
    },

    deleteMenuItem(id) {
      state.menu = state.menu.filter((m) => m.id !== id);
      if (isCloudLive() && cloud.isStaff()) {
        runCloud(cloud.deleteMenuItem(id));
      }
      commit('menu');
    },

    placeOrder({ table, tableToken, guestName, note, items, promoCode, discountAmount }) {
      const clonedItems = items.map((it) => ({ ...it }));
      const rawSub = clonedItems.reduce((s, it) => s + getItemUnitPrice(it) * Number(it.qty || 1), 0);
      const freeParcelMin = Number(state.settings.freeParcelOver || 0);
      const parcelFeeTotal = clonedItems.reduce((s, it) => s + (it.isParcel ? Number(it.parcelCharge || 0) * Number(it.qty || 1) : 0), 0);
      const waiveParcel = freeParcelMin > 0 && rawSub >= freeParcelMin && parcelFeeTotal > 0;
      if (waiveParcel) {
        clonedItems.forEach((it) => { if (it.isParcel) it.parcelCharge = 0; });
      }
      const sub = waiveParcel ? Math.max(0, rawSub - parcelFeeTotal) : rawSub;
      const disc = Math.max(0, Number(discountAmount || 0));
      const totals = calcTotals(sub, disc);
      const orderNo = isCloudLive() ? nextCloudOrderNo() : state.settings.nextOrderNo++;
      const order = {
        id: uid('ord'),
        orderNo,
        tableId: table.tableId || table.id,
        tableCode: table.code,
        tableName: table.name,
        tableToken: tableToken || table.token || '',
        guestName: (guestName || '').trim(),
        note: (note || '').trim(),
        status: 'placed',
        createdAt: Date.now(),
        updatedAt: Date.now(),
        paid: false,
        cancelled: false,
        cancelReason: '',
        promoCode: promoCode || '',
        discountAmount: totals.discount,
        subtotal: totals.subtotal,
        tax: totals.tax,
        service: totals.service,
        total: totals.total,
        items: clonedItems
      };
      state.orders.unshift(order);
      saveCart(table.code, []);
      if (isCloudLive()) {
        runCloud(cloud.createOrder(order));
      }
      commit('new-order', 'order');
      return order;
    },

    cancelOrder(orderId, reason, actorEmail) {
      const ord = state.orders.find((o) => o.id === orderId);
      if (!ord) return;
      ord.cancelled = true;
      ord.cancelReason = String(reason || 'Cancelled by staff').trim();
      ord.cancelledAt = Date.now();
      ord.cancelledBy = actorEmail || 'admin';
      ord.updatedAt = Date.now();
      if (isCloudLive() && cloud.isStaff()) {
        runCloud(cloud.updateOrder(orderId, {
          cancelled: true,
          cancelReason: ord.cancelReason,
          cancelledAt: new Date().toISOString(),
          cancelledBy: ord.cancelledBy
        }));
      }
      commit('order-cancelled');
    },

    updateOrderStatus(orderId, status) {
      const ord = state.orders.find((o) => o.id === orderId);
      if (!ord) return;
      ord.status = status;
      ord.updatedAt = Date.now();
      if (isCloudLive() && cloud.isStaff()) {
        runCloud(cloud.updateOrder(orderId, { status }));
      }
      commit('order-status', status === 'ready' ? 'alert' : null);
    },

    settleTableBill(tableId, tipAmount = 0, paymentMethod = 'cash') {
      const ordersCopy = state.orders.slice();
      const alertsCopy = state.alerts.slice();
      const pm = ['cash', 'upi', 'card', 'other'].includes(paymentMethod) ? paymentMethod : 'cash';
      state.orders.forEach((o) => {
        if (o.tableId === tableId && !o.paid && !o.cancelled) {
          o.paid = true;
          o.status = 'served';
          o.tipAmount = tipAmount;
          o.paymentMethod = pm;
          o.paidAt = Date.now();
        }
      });
      state.alerts.forEach((a) => {
        if (a.tableId === tableId && !a.resolved) a.resolved = true;
      });
      if (isCloudLive() && cloud.isStaff()) {
        runCloud(cloud.settleTableBill(tableId, ordersCopy, alertsCopy, tipAmount, pm));
      }
      commit('bill-settled');
    },

    sendAlert(table, type, message, tableToken) {
      const tableId = table.tableId || table.id;
      const existingSame = state.alerts.filter((a) => a.tableId === tableId && a.type === type && !a.resolved);
      const latest = existingSame.reduce((acc, cur) => (!acc || cur.createdAt > acc.createdAt ? cur : acc), null);
      // Only guard accidental < 4s double-taps; repeat pings after 4s always push a fresh Realtime alert to staff!
      if (latest && (Date.now() - Number(latest.createdAt || 0)) < 4000) {
        return { sent: false, cooldown: true, count: existingSame.length };
      }
      const pingNo = existingSame.length + 1;
      const msgText = pingNo > 1 ? `${message} (reminder #${pingNo})` : message;
      const alertObj = {
        id: uid('al'),
        tableId,
        tableCode: table.code,
        tableName: table.name,
        tableToken: tableToken || table.token || '',
        type,
        message: msgText,
        createdAt: Date.now(),
        resolved: false
      };
      state.alerts.unshift(alertObj);
      if (isCloudLive()) {
        runCloud(cloud.createAlert(alertObj));
      }
      commit('alert', ['water', 'bill', 'waiter'].includes(type) ? type : 'waiter');
      return { sent: true, count: pingNo, alert: alertObj };
    },

    resolveAlert(alertId) {
      const al = state.alerts.find((a) => a.id === alertId);
      if (!al) return;
      const { tableId, type } = al;
      const matching = state.alerts.filter((a) => a.tableId === tableId && a.type === type && !a.resolved);
      matching.forEach((a) => { a.resolved = true; });
      if (isCloudLive() && cloud.isStaff()) {
        if (cloud.resolveAlertsForTableType) {
          runCloud(cloud.resolveAlertsForTableType(tableId, type));
        } else {
          runCloud(cloud.resolveAlert(alertId));
        }
      }
      commit('alert-resolved');
    },

    resetDemoData() {
      state = createSeedState();
      commit('reset');
    }
  };

  global.Store = Store;
})(window);
