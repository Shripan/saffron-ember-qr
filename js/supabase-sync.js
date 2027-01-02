/**
 * TableQR — Supabase (PostgreSQL + Auth + Realtime) Sync Adapter
 * Uses official @supabase/supabase-js v2 via jsDelivr CDN (zero build step).
 * Gracefully falls back to Local Demo Mode whenever no Supabase credentials are set.
 */
(function (global) {
  'use strict';

  const CONFIG_STORAGE_KEY = 'tableqr_supabase_config_v1';
  const CDN_URL = 'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2/+esm';

  const DEFAULT_SLUG = 'grill-aroma';
  const DEFAULT_RESTAURANT_ID = '00000000-0000-0000-0000-000000000001';

  function detectInitialSlug() {
    try {
      const qs = new URLSearchParams(window.location.search || '');
      const fromQuery = (qs.get('r') || qs.get('restaurant') || '').trim().toLowerCase();
      if (fromQuery) {
        sessionStorage.setItem('tableqr_active_slug', fromQuery);
        return fromQuery;
      }
      const h = window.location.hash || '';
      const m = h.match(/^#\/r\/([a-z0-9-]+)/i);
      if (m && m[1]) {
        const s = m[1].toLowerCase();
        sessionStorage.setItem('tableqr_active_slug', s);
        return s;
      }
      const saved = (sessionStorage.getItem('tableqr_active_slug') || '').trim().toLowerCase();
      if (saved) return saved;
    } catch (_) {}
    return DEFAULT_SLUG;
  }

  const status = {
    provider: 'supabase',
    mode: 'local', // 'local' | 'connecting' | 'cloud' | 'error'
    error: '',
    projectId: '',
    restaurantSlug: detectInitialSlug(),
    restaurant: { id: DEFAULT_RESTAURANT_ID, slug: DEFAULT_SLUG, name: 'GRILL AROMA', status: 'active', plan: 'enterprise' },
    restaurantCode: '',
    platformSettings: { name: 'Dine Flow', logoUrl: '', tagline: 'Smart Table Ordering Platform' },
    restaurantNotFound: false,
    isSuperAdmin: false,
    myRestaurantSlug: '',
    wrongRestaurant: false,
    restaurantsList: [], // Populated only for Super Admin
    user: null,         // { uid, email, isAnonymous }
    staff: null,        // { uid, email, role, displayName, restaurantId } | null
    staffList: [],      // Populated only for Admin users (Auth-linked accounts)
    teamList: [],       // Staff added directly by Owner in Settings (public.restaurant_team)
    staffRequests: [],  // Pending staff approval requests (Admin only)
    feedbackList: [],   // Admin-only customer ratings & comments
    popularDishIds: [], // Top ordered dish IDs (#6)
    staffMissing: false,
    passwordRecovery: false,
    hasMenuData: true,
    hasTableData: true
  };

  function currentRestaurantId() {
    return status.restaurant?.id || DEFAULT_RESTAURANT_ID;
  }

  // Detect Supabase recovery link BEFORE the SDK clears the URL hash
  if (typeof window !== 'undefined' && /type=recovery\b/i.test(window.location.hash + window.location.search)) {
    status.passwordRecovery = true;
  }

  let supabase = null;
  let realtimeChannels = [];
  let publicTableCache = {};
  let initialOrdersLoaded = false;
  let initialAlertsLoaded = false;
  let fastAlertPollTimer = null;
  let alertReminderTimer = null;
  let lastSeenAlertIds = new Set();
  let lastAlertsSig = '';
  let lastOrdersSig = '';

  function notifyStaffForAlertRow(row) {
    if (!row) return;
    const icon = row.type === 'water' ? '💧' : row.type === 'bill' ? '🧾' : '🔔';
    const label = row.type === 'water' ? 'requested water' : row.type === 'bill' ? 'requested the bill' : 'called a waiter';
    const title = `${icon} ${row.table_name || row.table_code || 'Table'} ${label}!`;
    Store.playChime('alert');
    try { if (navigator.vibrate) navigator.vibrate([220, 90, 220, 90, 220]); } catch (_) {}
    if (global.App && global.App.toast) global.App.toast(title, 'accent');
    try {
      if (typeof Notification !== 'undefined' && Notification.permission === 'granted') {
        new Notification(`${Store.getState().settings.restaurantName || 'Restaurant'}`, {
          body: row.message ? `${title} — ${row.message}` : title
        });
      }
    } catch (_) {}
  }

  async function fetchAlertsFast() {
    if (!supabase || !status.user) return;
    const isStaff = Boolean(status.staff);
    const rid = currentRestaurantId();
    const { data: alRows, error } = await supabase
      .from('restaurant_service_alerts')
      .select('*')
      .eq('restaurant_id', rid)
      .order('created_at', { ascending: false })
      .limit(80);
    if (error || !Array.isArray(alRows)) return;

    const freshActive = alRows.filter((r) => !r.resolved && !lastSeenAlertIds.has(r.id));
    if (initialAlertsLoaded && isStaff && freshActive.length > 0) {
      notifyStaffForAlertRow(freshActive[0]);
    }
    lastSeenAlertIds = new Set(alRows.filter((r) => !r.resolved).map((r) => r.id));
    initialAlertsLoaded = true;

    const sig = alRows.map((r) => `${r.id}:${r.resolved ? 1 : 0}:${r.created_at || ''}`).join('|');
    if (sig === lastAlertsSig) return; // Skip no-op DOM re-render (eliminates 5s page flicker!)
    lastAlertsSig = sig;
    Store.hydrateFromCloud({ alerts: alRows.map(fromAlertRow) }, 'cloud-alerts');
  }

  async function fetchOrdersFast() {
    if (!supabase || !status.user) return;
    const rid = currentRestaurantId();
    const { data: ordRows, error } = await supabase
      .from('restaurant_orders')
      .select('*')
      .eq('restaurant_id', rid)
      .order('created_at', { ascending: false });
    if (error || !Array.isArray(ordRows)) return;
    initialOrdersLoaded = true;
    const sig = ordRows.map((r) => `${r.id}:${r.status}:${r.paid ? 1 : 0}:${r.cancelled ? 1 : 0}:${r.updated_at || ''}`).join('|');
    if (sig === lastOrdersSig) return; // Skip no-op DOM re-render!
    lastOrdersSig = sig;
    Store.hydrateFromCloud({ orders: ordRows.map(fromOrderRow) }, 'cloud-orders');
  }

  function startAlertTimers() {
    if (fastAlertPollTimer) clearInterval(fastAlertPollTimer);
    if (alertReminderTimer) clearInterval(alertReminderTimer);

    // Lightweight 5s fast alert sync (catches dropped mobile WebSockets immediately)
    fastAlertPollTimer = setInterval(() => {
      if (typeof document !== 'undefined' && document.visibilityState !== 'visible') return;
      if (supabase && status.user) fetchAlertsFast().catch(() => {});
    }, 5000);

    // 8s repeating chime reminder for staff while any waiter/water/bill request is unanswered
    alertReminderTimer = setInterval(() => {
      if (!status.staff) return;
      const open = Store.getState().alerts.filter((a) => !a.resolved);
      if (!open.length) return;
      if (!Store.getState().settings.soundEnabled) return;
      Store.playChime('alert');
      try { if (navigator.vibrate) navigator.vibrate([160, 80, 160]); } catch (_) {}
    }, 8000);
  }

  const statusListeners = new Set();
  function emitStatus() {
    for (const fn of statusListeners) {
      try { fn({ ...status }); } catch (_) {}
    }
  }

  function hasValidConfig(cfg) {
    return Boolean(cfg && cfg.url && cfg.anonKey && /^https?:\/\//i.test(cfg.url.trim()));
  }

  function extractProjectRef(url) {
    try {
      const host = new URL(url).hostname;
      return host.split('.')[0] || host;
    } catch (_) {
      return url;
    }
  }

  function getActiveConfig() {
    if (hasValidConfig(global.TABLEQR_SUPABASE_CONFIG)) {
      return { cfg: global.TABLEQR_SUPABASE_CONFIG, source: 'file' };
    }
    try {
      const saved = JSON.parse(localStorage.getItem(CONFIG_STORAGE_KEY) || 'null');
      if (hasValidConfig(saved)) return { cfg: saved, source: 'browser' };
    } catch (_) {}
    return { cfg: null, source: 'none' };
  }

  function parseConfigInput(urlInput, keyInput) {
    const url = String(urlInput || '').trim().replace(/\/+$/, '');
    const anonKey = String(keyInput || '').trim();
    if (!hasValidConfig({ url, anonKey })) return null;
    return { url, anonKey };
  }

  // Row mappers (snake_case SQL <-> camelCase app state)
  const fromConfigRow = (r) => ({
    restaurantName: r.restaurant_name,
    tagline: r.tagline,
    logoUrl: r.logo_url || '',
    openingHours: r.opening_hours || 'Open daily 11:30 AM – 11:00 PM',
    phone: r.phone || '',
    address: r.address || '',
    currency: r.currency,
    taxRate: Number(r.tax_rate),
    serviceCharge: Number(r.service_charge),
    parcelCharge: r.parcel_charge != null ? Number(r.parcel_charge) : 20,
    upiId: r.upi_id || '',
    upiName: r.upi_name || '',
    whatsappNumber: r.whatsapp_number || '',
    promoCode: r.promo_code || '',
    promoDiscountPct: Number(r.promo_discount_pct || 0),
    promoMinOrder: Number(r.promo_min_order || 0),
    freeParcelOver: Number(r.free_parcel_over || 0),
    specialBanner: r.special_banner || '',
    isOpen: r.is_open !== false,
    closedMessage: r.closed_message || 'We are currently paused or closed for new QR orders. Please check our opening hours or speak with our staff.',
    googleReviewUrl: r.google_review_url || '',
    baseUrl: r.base_url,
    accent: r.accent || '#c84b31'
  });

  const fromTableRow = (r) => ({
    id: r.id,
    code: r.code,
    name: r.name,
    zone: r.zone,
    seats: Number(r.seats),
    token: r.token,
    active: r.active !== false,
    createdAt: r.created_at ? new Date(r.created_at).getTime() : Date.now()
  });

  const fromMenuRow = (r) => ({
    id: r.id,
    name: r.name,
    category: r.category,
    price: Number(r.price),
    veg: Boolean(r.veg),
    spicy: Boolean(r.spicy),
    chefPick: Boolean(r.chef_pick),
    prepTime: r.prep_time || '15 min',
    available: r.available !== false,
    emoji: r.emoji || '🍽️',
    description: r.description || '',
    image: r.image || '',
    addons: Array.isArray(r.addons) ? r.addons : [],
    comboUpsell: Boolean(r.combo_upsell),
    halfAvailable: Boolean(r.half_available),
    halfPrice: r.half_price != null ? Number(r.half_price) : null,
    createdAt: r.created_at ? new Date(r.created_at).getTime() : Date.now()
  });

  const toMenuRow = (item) => ({
    id: item.id,
    name: item.name,
    category: item.category,
    price: Number(item.price || 0),
    veg: Boolean(item.veg),
    spicy: Boolean(item.spicy),
    chef_pick: Boolean(item.chefPick),
    combo_upsell: Boolean(item.comboUpsell),
    prep_time: item.prepTime || '15 min',
    available: item.available !== false,
    emoji: item.emoji || '🍽️',
    description: item.description || '',
    image: item.image || '',
    addons: Array.isArray(item.addons) ? item.addons : [],
    half_available: Boolean(item.halfAvailable),
    half_price: item.halfPrice != null && item.halfPrice !== '' ? Number(item.halfPrice) : null
  });

  const fromOrderRow = (r) => ({
    id: r.id,
    orderNo: Number(r.order_no),
    tableId: r.table_id,
    tableCode: r.table_code,
    tableName: r.table_name,
    tableToken: r.table_token,
    guestName: r.guest_name || '',
    note: r.note || '',
    status: r.status,
    items: Array.isArray(r.items) ? r.items : [],
    subtotal: Number(r.subtotal || 0),
    tax: Number(r.tax || 0),
    service: Number(r.service || 0),
    total: Number(r.total || 0),
    discountAmount: Number(r.discount_amount || 0),
    promoCode: r.promo_code || '',
    cancelled: Boolean(r.cancelled),
    cancelReason: r.cancel_reason || '',
    cancelledAt: r.cancelled_at ? new Date(r.cancelled_at).getTime() : null,
    cancelledBy: r.cancelled_by || '',
    paymentMethod: r.payment_method || (r.paid ? 'cash' : 'unpaid'),
    paid: Boolean(r.paid),
    tipAmount: Number(r.tip_amount || 0),
    customerUid: r.customer_uid,
    createdAt: r.created_at ? new Date(r.created_at).getTime() : Date.now(),
    updatedAt: r.updated_at ? new Date(r.updated_at).getTime() : Date.now()
  });

  const fromAlertRow = (r) => ({
    id: r.id,
    tableId: r.table_id,
    tableCode: r.table_code,
    tableName: r.table_name,
    tableToken: r.table_token,
    type: r.type,
    message: r.message,
    resolved: Boolean(r.resolved),
    customerUid: r.customer_uid,
    createdAt: r.created_at ? new Date(r.created_at).getTime() : Date.now()
  });

  function clearChannels() {
    if (fastAlertPollTimer) { clearInterval(fastAlertPollTimer); fastAlertPollTimer = null; }
    if (alertReminderTimer) { clearInterval(alertReminderTimer); alertReminderTimer = null; }
    if (!supabase) return;
    for (const ch of realtimeChannels) {
      try { supabase.removeChannel(ch); } catch (_) {}
    }
    realtimeChannels = [];
    initialOrdersLoaded = false;
    initialAlertsLoaded = false;
    lastSeenAlertIds = new Set();
    lastAlertsSig = '';
    lastOrdersSig = '';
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
    status.projectId = extractProjectRef(cfg.url);
    status.error = '';
    emitStatus();

    try {
      const mod = await import(CDN_URL);
      supabase = mod.createClient(cfg.url.trim(), cfg.anonKey.trim(), {
        auth: { persistSession: true, autoRefreshToken: true }
      });

      Store.attachCloud(cloudAdapter);
      fetchPlatformSettings().catch(() => {});

      supabase.auth.onAuthStateChange((event, session) => {
        if (event === 'PASSWORD_RECOVERY') {
          status.passwordRecovery = true;
          status.mode = 'cloud';
          emitStatus();
        }
        handleSession(session);
      });

      const { data: { session }, error: sessErr } = await supabase.auth.getSession();
      if (sessErr) throw sessErr;

      if (!session) {
        const { data: anonData, error: anonErr } = await supabase.auth.signInAnonymously();
        if (anonErr) {
          // Keep cloud mode active so Staff Email/Password login and public menu still work!
          status.mode = 'cloud';
          status.user = null;
          status.anonDisabled = true;
          status.error = '';
          emitStatus();
          await loadAll();
          return true;
        }
        status.anonDisabled = false;
        await handleSession(anonData.session);
      } else {
        await handleSession(session);
      }

      return true;
    } catch (err) {
      status.mode = 'error';
      status.error = err?.message || 'Failed to initialize Supabase SDK.';
      emitStatus();
      return false;
    }
  }

  async function resolveCurrentRestaurant() {
    if (!supabase) return null;
    const slug = status.restaurantSlug || DEFAULT_SLUG;
    const { data, error } = await supabase.rpc('get_public_restaurant_by_slug', { p_slug: slug });
    if (!error && Array.isArray(data) && data[0]) {
      status.restaurant = data[0];
      status.restaurantNotFound = false;
      return status.restaurant;
    }
    if (slug === DEFAULT_SLUG) {
      status.restaurant = { id: DEFAULT_RESTAURANT_ID, slug: DEFAULT_SLUG, name: 'GRILL AROMA', status: 'active', plan: 'enterprise' };
      status.restaurantNotFound = false;
      return status.restaurant;
    }
    status.restaurantNotFound = true;
    return null;
  }

  function isManager() {
    const r = status.staff?.role;
    return Boolean(status.isSuperAdmin || r === 'owner' || r === 'admin');
  }

  let lastUidHandled = null;
  async function handleSession(session) {
    await resolveCurrentRestaurant();
    if (!session || !session.user) {
      status.user = null;
      status.staff = null;
      status.isSuperAdmin = false;
      status.myRestaurantSlug = '';
      status.wrongRestaurant = false;
      status.staffMissing = false;
      emitStatus();
      return;
    }

    const user = session.user;
    if (lastUidHandled === user.id && status.mode === 'cloud') return;
    lastUidHandled = user.id;

    const isAnon = Boolean(user.is_anonymous || !user.email);
    status.user = {
      uid: user.id,
      email: user.email || '',
      isAnonymous: isAnon
    };
    status.staff = null;
    status.isSuperAdmin = false;
    status.myRestaurantSlug = '';
    status.wrongRestaurant = false;
    status.staffMissing = false;

    if (!isAnon) {
      const { data: sa } = await supabase
        .from('restaurant_super_admins')
        .select('user_id')
        .eq('user_id', user.id)
        .maybeSingle();
      if (sa && sa.user_id) {
        status.isSuperAdmin = true;
      }

      const rid = currentRestaurantId();
      const { data: prof } = await supabase
        .from('restaurant_staff')
        .select('user_id, restaurant_id, email, display_name, role')
        .eq('user_id', user.id)
        .maybeSingle();

      if (status.isSuperAdmin) {
        status.staff = {
          uid: user.id,
          email: user.email || '',
          role: 'admin', // Platform Admin has full edit access everywhere
          isPlatformAdmin: true,
          displayName: prof?.display_name || user.email || 'Platform Admin',
          restaurantId: rid
        };
        await fetchAllRestaurants();
      } else if (prof && (prof.role === 'owner' || prof.role === 'admin' || prof.role === 'kitchen')) {
        if (prof.restaurant_id === rid) {
          status.staff = {
            uid: prof.user_id,
            email: prof.email || user.email || '',
            role: prof.role === 'admin' ? 'owner' : prof.role,
            isPlatformAdmin: false,
            displayName: prof.display_name || user.email || 'Owner',
            restaurantId: prof.restaurant_id
          };
        } else {
          // Signed-in owner/staff belongs to a DIFFERENT restaurant!
          status.wrongRestaurant = true;
          const { data: mySlug } = await supabase.rpc('get_my_restaurant_slug');
          if (mySlug) status.myRestaurantSlug = mySlug;
        }
      } else {
        status.staffMissing = true;
      }
    }

    status.mode = 'cloud';
    status.error = '';
    emitStatus();

    await loadAll();
    subscribeRealtime();
  }

  async function loadAll() {
    if (!supabase) return;
    await Promise.all([resolveCurrentRestaurant(), fetchPlatformSettings()]);
    if (status.restaurantNotFound) { emitStatus(); return; }
    const rid = currentRestaurantId();
    const isStaff = Boolean(status.staff);
    const patch = {};

    // 1. Config
    const { data: cfgRow } = await supabase
      .from('restaurant_config')
      .select('*')
      .eq('restaurant_id', rid)
      .maybeSingle();
    if (cfgRow) patch.settingsPatch = fromConfigRow(cfgRow);

    // 2. Menu
    const { data: menuRows } = await supabase
      .from('restaurant_menu_items')
      .select('*')
      .eq('restaurant_id', rid)
      .order('category', { ascending: true })
      .order('name', { ascending: true });
    if (Array.isArray(menuRows)) {
      status.hasMenuData = menuRows.length > 0;
      patch.menu = menuRows.map(fromMenuRow);
    }

    // 3. Tables & Staff Directory (staff sees tables; only Admin sees all staff list)
    if (isStaff) {
      const { data: tblRows } = await supabase
        .from('restaurant_tables')
        .select('*')
        .eq('restaurant_id', rid)
        .order('code', { ascending: true });
      if (Array.isArray(tblRows)) {
        status.hasTableData = tblRows.length > 0;
        patch.tables = tblRows.map(fromTableRow);
      }
      if (isManager()) {
        await fetchRestaurantCode();
        await fetchTeamList();
        await fetchStaffList();
        await fetchStaffRequests();
        await fetchFeedback();
      } else {
        status.restaurantCode = '';
        status.teamList = [];
        status.staffList = [];
        status.staffRequests = [];
        status.feedbackList = [];
      }
    }

    // Load auto bestseller badges (#6) for everyone
    await fetchPopularDishes();

    // 4. Orders (RLS automatically filters to customer_uid for diners, all for staff)
    if (status.user) {
      const { data: ordRows } = await supabase
        .from('restaurant_orders')
        .select('*')
        .eq('restaurant_id', rid)
        .order('created_at', { ascending: false });
      if (Array.isArray(ordRows)) {
        initialOrdersLoaded = true;
        lastOrdersSig = ordRows.map((r) => `${r.id}:${r.status}:${r.paid ? 1 : 0}:${r.cancelled ? 1 : 0}:${r.updated_at || ''}`).join('|');
        patch.orders = ordRows.map(fromOrderRow);
      }

      // 5. Alerts
      const { data: alRows } = await supabase
        .from('restaurant_service_alerts')
        .select('*')
        .eq('restaurant_id', rid)
        .order('created_at', { ascending: false });
      if (Array.isArray(alRows)) {
        lastSeenAlertIds = new Set(alRows.filter((r) => !r.resolved).map((r) => r.id));
        lastAlertsSig = alRows.map((r) => `${r.id}:${r.resolved ? 1 : 0}:${r.created_at || ''}`).join('|');
        initialAlertsLoaded = true;
        patch.alerts = alRows.map(fromAlertRow);
      }
    }

    // Single batched hydration = ONE smooth render instead of 5 flickering rebuilds!
    if (Object.keys(patch).length > 0) {
      Store.hydrateFromCloud(patch, 'cloud-sync');
    } else {
      emitStatus();
    }
  }

  function subscribeRealtime() {
    if (!supabase) return;
    clearChannels();
    const isStaff = Boolean(status.staff);

    const rid = currentRestaurantId();
    const isMyTenant = (p) => {
      const nRid = p?.new?.restaurant_id;
      const oRid = p?.old?.restaurant_id;
      if (!nRid && !oRid) return true;
      return nRid === rid || oRid === rid;
    };

    const ch = supabase
      .channel(`tableqr-live-${rid}`)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'restaurants' }, async (payload) => {
        if (payload.new?.id === rid && payload.new?.status) {
          status.restaurant = { ...status.restaurant, status: payload.new.status, plan: payload.new.plan || status.restaurant.plan };
          emitStatus();
        }
        if (status.isSuperAdmin) await fetchAllRestaurants();
      })
      .on('postgres_changes', { event: '*', schema: 'public', table: 'restaurant_config' }, (p) => { if (isMyTenant(p)) loadAll(); })
      .on('postgres_changes', { event: '*', schema: 'public', table: 'restaurant_menu_items' }, (p) => { if (isMyTenant(p)) loadAll(); })
      .on('postgres_changes', { event: '*', schema: 'public', table: 'restaurant_tables' }, (p) => { if (isStaff && isMyTenant(p)) loadAll(); })
      .on('postgres_changes', { event: '*', schema: 'public', table: 'restaurant_orders' }, async (payload) => {
        if (!isMyTenant(payload)) return;
        if (payload.eventType === 'INSERT' && isStaff && initialOrdersLoaded) {
          Store.playChime('order');
          if (global.App && global.App.toast) global.App.toast('New table order arrived in Kitchen!', 'accent');
        }
        // #7 Customer Order Ready sound + vibration + toast!
        if (payload.eventType === 'UPDATE' && !isStaff && payload.new?.status === 'ready' && payload.old?.status !== 'ready') {
          Store.playChime('alert');
          try { if (navigator.vibrate) navigator.vibrate([220, 100, 220]); } catch (_) {}
          if (global.App && global.App.toast) {
            global.App.toast(`🍽️ Your Order #${payload.new.order_no || ''} is Ready to Serve!`, 'sage');
          }
          try {
            if (typeof Notification !== 'undefined' && Notification.permission === 'granted') {
              new Notification(`${Store.getState().settings.restaurantName}`, {
                body: `Your Order #${payload.new.order_no || ''} is Ready to Serve!`
              });
            }
          } catch (_) {}
        }
        await fetchOrdersFast();
      })
      .on('postgres_changes', { event: '*', schema: 'public', table: 'restaurant_feedback' }, async (p) => {
        if (isManager() && isMyTenant(p)) await fetchFeedback();
      })
      .on('postgres_changes', { event: '*', schema: 'public', table: 'restaurant_service_alerts' }, async (payload) => {
        if (!isMyTenant(payload)) return;
        // Alert IMMEDIATELY before waiting on network round-trips!
        if (payload.eventType === 'INSERT' && isStaff && initialAlertsLoaded) {
          if (payload.new?.id) lastSeenAlertIds.add(payload.new.id);
          notifyStaffForAlertRow(payload.new);
        } else if (payload.eventType === 'UPDATE' && !isStaff && payload.new?.resolved === true && payload.old?.resolved === false) {
          if (global.App && global.App.toast) {
            const lbl = payload.new.type === 'water' ? 'water request' : payload.new.type === 'bill' ? 'bill request' : 'waiter call';
            global.App.toast(`✓ Staff received your ${lbl} and is on the way!`, 'sage');
          }
        }
        await fetchAlertsFast();
      })
      .on('postgres_changes', { event: '*', schema: 'public', table: 'restaurant_staff_requests' }, async (payload) => {
        if (isManager() && isMyTenant(payload)) {
          await fetchStaffRequests();
          if (payload.eventType === 'INSERT' && global.App && global.App.toast) {
            global.App.toast('New staff approval request received!', 'accent');
          }
        }
      })
      .subscribe();

    realtimeChannels.push(ch);
    startAlertTimers();
  }

  async function fetchStaffRequests() {
    if (!supabase || !isManager()) {
      status.staffRequests = [];
      return [];
    }
    const { data, error } = await supabase
      .from('restaurant_staff_requests')
      .select('id, user_id, email, display_name, requested_role, status, created_at')
      .eq('restaurant_id', currentRestaurantId())
      .eq('status', 'pending')
      .order('created_at', { ascending: false });
    if (!error && Array.isArray(data)) {
      const next = data.map((r) => ({
        id: r.id,
        userId: r.user_id,
        email: r.email,
        displayName: r.display_name,
        requestedRole: r.requested_role || 'kitchen',
        status: r.status,
        createdAt: r.created_at ? new Date(r.created_at).getTime() : Date.now()
      }));
      const changed = JSON.stringify(next.map((r) => `${r.id}:${r.status}:${r.requestedRole}`)) !== JSON.stringify((status.staffRequests || []).map((r) => `${r.id}:${r.status}:${r.requestedRole}`));
      status.staffRequests = next;
      if (changed) emitStatus();
    }
    return status.staffRequests;
  }

  async function approveStaffRequest(requestId, role = 'kitchen') {
    if (!supabase || !isManager()) {
      throw new Error('Only Restaurant Owner or Platform Admin can approve staff requests.');
    }
    const { error } = await supabase.rpc('approve_restaurant_staff_request', {
      p_request_id: requestId,
      p_role: (role === 'owner' || role === 'admin') ? 'owner' : 'kitchen'
    });
    if (error) throw error;
    await fetchStaffRequests();
    await fetchStaffList();
  }

  async function rejectStaffRequest(requestId) {
    if (!supabase || !isManager()) {
      throw new Error('Only Restaurant Owner or Platform Admin can reject staff requests.');
    }
    const { error } = await supabase
      .from('restaurant_staff_requests')
      .update({ status: 'rejected' })
      .eq('id', requestId);
    if (error) throw error;
    await fetchStaffRequests();
  }

  async function submitStaffRequest({ userId, email, displayName, requestedRole }) {
    if (!supabase) throw new Error('Connect Supabase first.');
    const { error } = await supabase.from('restaurant_staff_requests').insert({
      restaurant_id: currentRestaurantId(),
      user_id: userId || null,
      email: String(email || '').trim().toLowerCase(),
      display_name: String(displayName || '').trim() || 'Staff',
      requested_role: (requestedRole === 'owner' || requestedRole === 'admin') ? 'owner' : 'kitchen',
      status: 'pending'
    });
    // Ignore duplicate key errors (request already pending for this email)
    if (error && error.code !== '23505') throw error;
  }

  async function fetchStaffList() {
    if (!supabase || !isManager()) {
      status.staffList = [];
      return [];
    }
    const { data, error } = await supabase
      .from('restaurant_staff')
      .select('user_id, email, display_name, role, created_at')
      .eq('restaurant_id', currentRestaurantId())
      .order('created_at', { ascending: true });
    if (!error && Array.isArray(data)) {
      const next = data.map((r) => ({
        userId: r.user_id,
        email: r.email,
        displayName: r.display_name || r.email,
        role: r.role,
        createdAt: r.created_at ? new Date(r.created_at).getTime() : Date.now()
      }));
      const changed = JSON.stringify(next.map((r) => `${r.userId}:${r.role}:${r.displayName}`)) !== JSON.stringify((status.staffList || []).map((r) => `${r.userId}:${r.role}:${r.displayName}`));
      status.staffList = next;
      if (changed) emitStatus();
    }
    return status.staffList;
  }

  async function saveStaffMember({ userId, email, displayName, role }) {
    if (!supabase || !isManager()) {
      throw new Error('Only Restaurant Owner or Platform Admin can manage staff accounts.');
    }
    const { error } = await supabase.from('restaurant_staff').upsert({
      user_id: String(userId || '').trim(),
      restaurant_id: currentRestaurantId(),
      email: String(email || '').trim().toLowerCase(),
      display_name: String(displayName || '').trim() || 'Staff',
      role: (role === 'owner' || role === 'admin') ? 'owner' : 'kitchen'
    });
    if (error) throw error;
    await fetchStaffList();
  }

  async function removeStaffMember(userId) {
    if (!supabase || !isManager()) {
      throw new Error('Only Restaurant Owner or Platform Admin can remove staff accounts.');
    }
    if (userId === status.user?.uid) {
      throw new Error('You cannot remove your own Admin account.');
    }
    const { error } = await supabase.from('restaurant_staff').delete().eq('user_id', userId);
    if (error) throw error;
    await fetchStaffList();
  }

  async function fetchPopularDishes() {
    if (!supabase) return [];
    const { data, error } = await supabase.rpc('get_popular_restaurant_dishes_v2', { p_restaurant_id: currentRestaurantId(), p_limit: 3 });
    if (!error && Array.isArray(data)) {
      const next = data.map((r) => r.menu_id).filter(Boolean);
      const changed = JSON.stringify(next) !== JSON.stringify(status.popularDishIds || []);
      status.popularDishIds = next;
      if (changed) emitStatus();
    }
    return status.popularDishIds;
  }

  async function fetchFeedback() {
    if (!supabase || !isManager()) {
      status.feedbackList = [];
      return [];
    }
    const { data, error } = await supabase
      .from('restaurant_feedback')
      .select('id, table_code, rating, comment, created_at')
      .eq('restaurant_id', currentRestaurantId())
      .order('created_at', { ascending: false })
      .limit(100);
    if (!error && Array.isArray(data)) {
      const next = data.map((r) => ({
        id: r.id,
        tableCode: r.table_code,
        rating: Number(r.rating),
        comment: r.comment || '',
        createdAt: r.created_at ? new Date(r.created_at).getTime() : Date.now()
      }));
      const changed = JSON.stringify(next.map((r) => `${r.id}:${r.rating}:${r.comment}`)) !== JSON.stringify((status.feedbackList || []).map((r) => `${r.id}:${r.rating}:${r.comment}`));
      status.feedbackList = next;
      if (changed) emitStatus();
    }
    return status.feedbackList;
  }

  async function submitFeedback({ tableCode, rating, comment }) {
    if (!supabase) throw new Error('Connect Supabase first.');
    const row = {
      restaurant_id: currentRestaurantId(),
      table_code: String(tableCode || 'T-01').toUpperCase(),
      rating: Math.min(5, Math.max(1, Number(rating) || 5)),
      comment: String(comment || '').trim().slice(0, 400)
    };
    if (status.user?.uid) row.customer_uid = status.user.uid;
    const { error } = await supabase.from('restaurant_feedback').insert(row);
    if (error) throw error;
    if (isManager()) await fetchFeedback();
  }

  async function deleteFeedback(id) {
    if (!supabase || !isManager()) return;
    const { error } = await supabase.from('restaurant_feedback').delete().eq('id', id);
    if (error) throw error;
    await fetchFeedback();
  }

  async function fetchPublicTable(tableCode) {
    if (!supabase || !tableCode) return null;
    const code = String(tableCode).trim().toUpperCase();
    const slug = status.restaurantSlug || DEFAULT_SLUG;
    const cacheKey = `${slug}__${code}`;
    if (publicTableCache[cacheKey]) return publicTableCache[cacheKey];
    const { data, error } = await supabase.rpc('get_public_restaurant_table_by_slug', { p_slug: slug, p_code: code });
    if (!error && Array.isArray(data) && data[0]) {
      const t = { ...data[0], tableId: data[0].id };
      publicTableCache[cacheKey] = t;
      return t;
    }
    return null;
  }

  const cloudAdapter = {
    isConnected: () => status.mode === 'cloud' && Boolean(supabase),
    isStaff: () => Boolean(status.staff),
    getUid: () => status.user?.uid || '',
    fetchPublicTable,

    async saveSettings(settings) {
      const { error } = await supabase.from('restaurant_config').upsert({
        restaurant_id: currentRestaurantId(),
        restaurant_name: String(settings.restaurantName || 'Restaurant'),
        tagline: String(settings.tagline || ''),
        logo_url: String(settings.logoUrl || ''),
        opening_hours: String(settings.openingHours || 'Open daily 11:30 AM – 11:00 PM'),
        phone: String(settings.phone || ''),
        address: String(settings.address || ''),
        currency: String(settings.currency || '₹'),
        tax_rate: Number(settings.taxRate || 0),
        service_charge: Number(settings.serviceCharge || 0),
        parcel_charge: Number(settings.parcelCharge ?? 20),
        upi_id: String(settings.upiId || '').trim(),
        upi_name: String(settings.upiName || '').trim(),
        whatsapp_number: String(settings.whatsappNumber || '').trim(),
        promo_code: String(settings.promoCode || '').trim().toUpperCase(),
        promo_discount_pct: Number(settings.promoDiscountPct || 0),
        promo_min_order: Number(settings.promoMinOrder || 0),
        free_parcel_over: Number(settings.freeParcelOver || 0),
        special_banner: String(settings.specialBanner || '').trim(),
        is_open: settings.isOpen !== false,
        closed_message: String(settings.closedMessage || '').trim(),
        google_review_url: String(settings.googleReviewUrl || '').trim(),
        base_url: String(settings.baseUrl || ''),
        accent: String(settings.accent || '#c84b31')
      }, { onConflict: 'restaurant_id' });
      if (error) throw error;
    },

    async saveTable(table) {
      const { error } = await supabase.from('restaurant_tables').upsert({
        id: table.id,
        restaurant_id: currentRestaurantId(),
        code: String(table.code).toUpperCase(),
        name: table.name,
        zone: table.zone,
        seats: Number(table.seats),
        token: table.token,
        active: true
      });
      if (error) throw error;
      delete publicTableCache[String(table.code).toUpperCase()];
    },

    async deleteTable(table) {
      const { error } = await supabase.from('restaurant_tables').delete().eq('id', table.id);
      if (error) throw error;
      delete publicTableCache[String(table.code).toUpperCase()];
    },

    async saveMenuItem(item) {
      const { error } = await supabase.from('restaurant_menu_items').upsert({ ...toMenuRow(item), restaurant_id: currentRestaurantId() });
      if (error) throw error;
    },

    async deleteMenuItem(id) {
      const { error } = await supabase.from('restaurant_menu_items').delete().eq('id', id);
      if (error) throw error;
    },

    async createOrder(order) {
      if (!status.user?.uid) {
        throw new Error('Enable "Anonymous Sign-Ins" in Supabase Auth Providers so guests can place orders.');
      }
      const { error } = await supabase.from('restaurant_orders').insert({
        id: order.id,
        restaurant_id: currentRestaurantId(),
        table_id: order.tableId,
        table_code: order.tableCode,
        table_name: order.tableName,
        table_token: order.tableToken,
        guest_name: order.guestName || '',
        note: order.note || '',
        status: 'placed',
        items: order.items,
        subtotal: Number(order.subtotal || 0),
        tax: Number(order.tax || 0),
        service: Number(order.service || 0),
        total: Number(order.total || 0),
        discount_amount: Number(order.discountAmount || 0),
        promo_code: order.promoCode || '',
        cancelled: false,
        cancel_reason: '',
        paid: false,
        tip_amount: 0,
        customer_uid: status.user?.uid
      });
      if (error) throw error;
    },

    async updateOrder(orderId, patch) {
      const dbPatch = {};
      if (patch.status != null) dbPatch.status = patch.status;
      if (patch.paid != null) dbPatch.paid = Boolean(patch.paid);
      if (patch.tipAmount != null) dbPatch.tip_amount = Number(patch.tipAmount);
      if (patch.cancelled != null) dbPatch.cancelled = Boolean(patch.cancelled);
      if (patch.cancelReason != null) dbPatch.cancel_reason = String(patch.cancelReason);
      if (patch.cancelledAt != null) dbPatch.cancelled_at = patch.cancelledAt;
      if (patch.cancelledBy != null) dbPatch.cancelled_by = String(patch.cancelledBy);
      const { error } = await supabase.from('restaurant_orders').update(dbPatch).eq('id', orderId);
      if (error) throw error;
    },

    async settleTableBill(tableId, _orders, _alerts, tipAmount = 0, paymentMethod = 'cash') {
      const pm = ['cash', 'upi', 'card', 'other'].includes(paymentMethod) ? paymentMethod : 'cash';
      const { error: oErr } = await supabase
        .from('restaurant_orders')
        .update({ paid: true, status: 'served', tip_amount: Number(tipAmount || 0), payment_method: pm, paid_at: new Date().toISOString() })
        .eq('table_id', tableId)
        .eq('paid', false)
        .eq('cancelled', false);
      if (oErr) throw oErr;
      const { error: aErr } = await supabase
        .from('restaurant_service_alerts')
        .update({ resolved: true })
        .eq('table_id', tableId)
        .eq('resolved', false);
      if (aErr) throw aErr;
    },

    async createAlert(alert) {
      if (!status.user?.uid) {
        throw new Error('Enable "Anonymous Sign-Ins" in Supabase Auth Providers so guests can call staff.');
      }
      const { error } = await supabase.from('restaurant_service_alerts').insert({
        id: alert.id,
        restaurant_id: currentRestaurantId(),
        table_id: alert.tableId,
        table_code: alert.tableCode,
        table_name: alert.tableName,
        table_token: alert.tableToken,
        type: alert.type,
        message: alert.message,
        resolved: false,
        customer_uid: status.user?.uid
      });
      if (error) throw error;
    },

    async resolveAlert(alertId) {
      const { error } = await supabase.from('restaurant_service_alerts').update({ resolved: true }).eq('id', alertId);
      if (error) throw error;
    },

    async resolveAlertsForTableType(tableId, type) {
      const { error } = await supabase
        .from('restaurant_service_alerts')
        .update({ resolved: true })
        .eq('table_id', tableId)
        .eq('type', type)
        .eq('resolved', false);
      if (error) throw error;
    }
  };

  async function seedToCloud() {
    if (!supabase || !isManager()) {
      throw new Error('Sign in as Restaurant Owner or Platform Admin first.');
    }
    const seed = Store.getSeedState();
    await cloudAdapter.saveSettings({
      ...seed.settings,
      baseUrl: window.location.protocol.startsWith('http')
        ? window.location.origin + window.location.pathname
        : seed.settings.baseUrl
    });
    const { error: tErr } = await supabase.from('restaurant_tables').upsert(
      seed.tables.map((t) => ({ id: t.id, code: t.code, name: t.name, zone: t.zone, seats: t.seats, token: t.token, active: true }))
    );
    if (tErr) throw tErr;
    const { error: mErr } = await supabase.from('restaurant_menu_items').upsert(seed.menu.map(toMenuRow));
    if (mErr) throw mErr;
    await loadAll();
  }

  async function fetchRestaurantCode() {
    if (!supabase || !isManager()) {
      status.restaurantCode = '';
      return '';
    }
    const { data, error } = await supabase.rpc('get_restaurant_code_for_admin', {
      p_restaurant_id: currentRestaurantId()
    });
    if (!error && typeof data === 'string') {
      status.restaurantCode = data;
    }
    return status.restaurantCode;
  }

  async function fetchTeamList() {
    if (!supabase || !isManager()) {
      status.teamList = [];
      return [];
    }
    const { data, error } = await supabase
      .from('restaurant_team')
      .select('id, name, role, phone, email, shift, active, staff_code, user_id, created_at')
      .eq('restaurant_id', currentRestaurantId())
      .order('created_at', { ascending: false });
    if (!error && Array.isArray(data)) {
      const next = data.map((r) => ({
        id: r.id,
        name: r.name,
        role: r.role || 'Kitchen Staff',
        phone: r.phone || '',
        email: r.email || '',
        shift: r.shift || '',
        staffCode: r.staff_code || '',
        hasLogin: Boolean(r.user_id),
        active: r.active !== false,
        createdAt: r.created_at ? new Date(r.created_at).getTime() : Date.now()
      }));
      const changed = JSON.stringify(next) !== JSON.stringify(status.teamList || []);
      status.teamList = next;
      if (changed) emitStatus();
    }
    return status.teamList;
  }

  async function addTeamMember({ name, role, phone, email, shift, password }) {
    if (!supabase || !isManager()) {
      throw new Error('Only Restaurant Owner or Platform Admin can add staff.');
    }
    const cleanName = String(name || '').trim();
    if (!cleanName) throw new Error('Staff name is required.');
    const cleanPw = String(password || '');
    if (cleanPw && cleanPw.length < 6) {
      throw new Error('Staff password must be at least 6 characters.');
    }
    const { data, error } = await supabase.rpc('create_restaurant_staff_member', {
      p_restaurant_id: currentRestaurantId(),
      p_name: cleanName,
      p_role: String(role || 'Kitchen Staff').trim(),
      p_phone: String(phone || '').trim(),
      p_email: String(email || '').trim().toLowerCase(),
      p_shift: String(shift || '').trim(),
      p_password: cleanPw
    });
    if (error) throw error;
    await fetchTeamList();
    const row = Array.isArray(data) ? data[0] : null;
    return {
      id: row?.id || '',
      staffCode: row?.staff_code || '',
      name: row?.name || cleanName,
      role: row?.role || String(role || 'Kitchen Staff'),
      hasLogin: cleanPw.length >= 6
    };
  }

  async function setTeamMemberPassword(id, newPassword) {
    if (!supabase || !isManager()) {
      throw new Error('Only Restaurant Owner or Platform Admin can update staff password.');
    }
    const pw = String(newPassword || '');
    if (pw.length < 6) throw new Error('Password must be at least 6 characters.');
    const { data, error } = await supabase.rpc('set_restaurant_staff_password', {
      p_team_id: id,
      p_new_password: pw
    });
    if (error) throw error;
    await fetchTeamList();
    return data;
  }

  async function updateTeamMember(id, patch) {
    if (!supabase || !isManager()) {
      throw new Error('Only Restaurant Owner or Platform Admin can update staff.');
    }
    if (patch.active != null) {
      const { error } = await supabase.rpc('toggle_restaurant_staff_active', {
        p_team_id: id,
        p_active: Boolean(patch.active)
      });
      if (error) throw error;
      await fetchTeamList();
      return;
    }
    const dbPatch = {};
    if (patch.name != null) dbPatch.name = String(patch.name).trim();
    if (patch.role != null) dbPatch.role = String(patch.role).trim();
    if (patch.phone != null) dbPatch.phone = String(patch.phone).trim();
    if (patch.email != null) dbPatch.email = String(patch.email).trim().toLowerCase();
    if (patch.shift != null) dbPatch.shift = String(patch.shift).trim();
    const { error } = await supabase.from('restaurant_team').update(dbPatch).eq('id', id);
    if (error) throw error;
    await fetchTeamList();
  }

  async function removeTeamMember(id) {
    if (!supabase || !isManager()) {
      throw new Error('Only Restaurant Owner or Platform Admin can remove staff.');
    }
    const { error } = await supabase.rpc('remove_restaurant_staff_member', {
      p_team_id: id
    });
    if (error) throw error;
    await fetchTeamList();
  }

  async function signInStaff(email, password) {
    if (!supabase) throw new Error('Connect Supabase first.');
    lastUidHandled = null;
    const { error } = await supabase.auth.signInWithPassword({ email: email.trim(), password });
    if (error) throw error;
  }

  async function signInRestaurantByCode(restaurantCode, password) {
    if (!supabase) throw new Error('Connect Supabase first.');
    const cleanCode = String(restaurantCode || '').trim().toUpperCase();
    if (cleanCode.length < 5) {
      throw new Error('Enter your valid Unique Restaurant ID (e.g., GRL-1001).');
    }
    const { data, error } = await supabase.rpc('get_restaurant_login_info', { p_code: cleanCode });
    if (error) throw error;
    const row = Array.isArray(data) ? data[0] : null;
    if (!row || !row.login_email) {
      throw new Error(`Login ID "${cleanCode}" not found. Check your Restaurant or Staff ID and try again.`);
    }
    if (row.status === 'disabled') {
      throw new Error('This staff account is currently Off Duty. Ask your Restaurant Owner to activate it.');
    }
    // Switch active tenant slug before handling the session so owner opens their own restaurant
    status.restaurantSlug = row.slug || DEFAULT_SLUG;
    try { sessionStorage.setItem('tableqr_active_slug', status.restaurantSlug); } catch (_) {}
    lastUidHandled = null;
    const { error: authErr } = await supabase.auth.signInWithPassword({
      email: row.login_email,
      password
    });
    if (authErr) throw authErr;
    return { slug: row.slug, name: row.name, code: cleanCode };
  }

  async function registerClientRestaurant({ restaurantName, ownerName, email, password }) {
    if (!supabase) throw new Error('Connect Supabase first.');
    const cleanName = String(restaurantName || '').trim();
    const cleanOwner = String(ownerName || '').trim();
    const cleanEmail = String(email || '').trim().toLowerCase();
    if (cleanName.length < 2) throw new Error('Enter a valid restaurant name.');
    if (!cleanEmail || !cleanEmail.includes('@')) throw new Error('Enter a valid owner email address.');
    if (!password || password.length < 6) throw new Error('Password must be at least 6 characters.');

    lastUidHandled = null;
    const { data, error } = await supabase.auth.signUp({
      email: cleanEmail,
      password,
      options: {
        data: {
          display_name: cleanOwner || `${cleanName} Owner`,
          restaurant_name: cleanName
        }
      }
    });
    if (error) throw error;
    const userId = data?.user?.id;
    if (!userId) {
      throw new Error('Could not create account. Please try again with a different email.');
    }

    const { data: regData, error: regErr } = await supabase.rpc('register_client_restaurant', {
      p_user_id: userId,
      p_email: cleanEmail,
      p_owner_name: cleanOwner || `${cleanName} Owner`,
      p_restaurant_name: cleanName,
      p_starter_tables: 4
    });
    if (regErr) throw regErr;
    const created = Array.isArray(regData) ? regData[0] : null;
    if (!created || !created.restaurant_code) {
      throw new Error('Restaurant created, but could not retrieve Unique Restaurant ID.');
    }

    status.restaurantSlug = created.slug;
    try { sessionStorage.setItem('tableqr_active_slug', created.slug); } catch (_) {}

    // Auto-sign in cleanly if signUp didn't return an active session (e.g., email confirm setting)
    let signedIn = Boolean(data?.session);
    if (!signedIn) {
      const { error: siErr } = await supabase.auth.signInWithPassword({ email: cleanEmail, password });
      if (!siErr) signedIn = true;
    }

    return {
      id: created.id,
      slug: created.slug,
      name: created.name,
      restaurantCode: created.restaurant_code,
      email: cleanEmail,
      signedIn
    };
  }

  async function registerStaffAccount(email, password, displayName, requestedRole = 'kitchen') {
    if (!supabase) throw new Error('Connect Supabase first.');
    lastUidHandled = null;
    const { data, error } = await supabase.auth.signUp({
      email: email.trim(),
      password,
      options: {
        data: displayName ? { display_name: displayName.trim() } : undefined
      }
    });
    if (error) throw error;
    // Queue the Admin Approval request immediately (Admin approves right inside Settings!)
    await submitStaffRequest({
      userId: data.user?.id || null,
      email: email.trim(),
      displayName: displayName || email.trim(),
      requestedRole
    });
    return data;
  }

  async function signOutStaff() {
    if (!supabase) return;
    lastUidHandled = null;
    clearChannels();
    await supabase.auth.signOut();
    const { data } = await supabase.auth.signInAnonymously();
    if (data?.session) await handleSession(data.session);
  }

  function saveConfigAndReload(url, anonKey) {
    const parsed = parseConfigInput(url, anonKey);
    if (!parsed) {
      throw new Error('Enter a valid Supabase Project URL (https://xxx.supabase.co) and Anon Public Key.');
    }
    localStorage.setItem(CONFIG_STORAGE_KEY, JSON.stringify(parsed));
    window.location.reload();
  }

  function disconnectConfig() {
    localStorage.removeItem(CONFIG_STORAGE_KEY);
    window.location.reload();
  }

  async function uploadDishImage(blob, dishId) {
    if (!supabase || !status.staff) {
      throw new Error('Sign in as Staff or Admin to upload dish photos.');
    }
    const ext = blob.type === 'image/png' ? 'png' : blob.type === 'image/webp' ? 'webp' : 'jpg';
    const path = `dishes/${dishId || 'dish'}-${Date.now()}.${ext}`;
    const { error } = await supabase.storage
      .from('restaurant-dishes')
      .upload(path, blob, { contentType: blob.type || 'image/jpeg', upsert: true });
    if (error) throw error;
    const { data } = supabase.storage.from('restaurant-dishes').getPublicUrl(path);
    return data.publicUrl;
  }

  async function resetStaffPassword(email) {
    if (!supabase) throw new Error('Connect Supabase first.');
    // Omit hash fragment so Supabase doesn't produce a double-hash (#/login#access_token=...)
    const { error } = await supabase.auth.resetPasswordForEmail(email.trim(), {
      redirectTo: window.location.origin + window.location.pathname
    });
    if (error) throw error;
  }

  async function updateStaffPassword(newPassword) {
    if (!supabase) throw new Error('Connect Supabase first.');
    const { error } = await supabase.auth.updateUser({ password: newPassword });
    if (error) throw error;
    status.passwordRecovery = false;
    try {
      if (window.location.hash && window.location.hash.includes('access_token=')) {
        window.history.replaceState(null, '', window.location.pathname + '#/admin');
      }
    } catch (_) {}
    emitStatus();
  }

  function clearPasswordRecovery() {
    status.passwordRecovery = false;
    emitStatus();
  }

  // Account Security: Step 1 — Verify CURRENT/PREVIOUS Owner Email via real Supabase OTP
  async function requestCurrentEmailOtp() {
    if (!supabase || !status.user || status.user.isAnonymous) {
      throw new Error('Sign in with your Restaurant Owner or Platform Admin account first.');
    }
    const curEmail = String(status.user.email || '').trim().toLowerCase();
    if (!curEmail || !curEmail.includes('@')) {
      throw new Error('No current email address found on this account.');
    }
    const { error } = await supabase.auth.signInWithOtp({
      email: curEmail,
      options: { shouldCreateUser: false }
    });
    if (error) throw error;
    return curEmail;
  }

  async function verifyCurrentEmailOtp(otpToken) {
    if (!supabase || !status.user || status.user.isAnonymous) {
      throw new Error('Sign in first.');
    }
    const curEmail = String(status.user.email || '').trim().toLowerCase();
    const cleanOtp = String(otpToken || '').replace(/\D+/g, '');
    if (cleanOtp.length < 6) {
      throw new Error('Enter the 6-digit OTP code sent to your current email.');
    }
    const { error } = await supabase.auth.verifyOtp({
      email: curEmail,
      token: cleanOtp,
      type: 'email'
    });
    if (error) throw error;
    return curEmail;
  }

  // Account Security: Step 2 — Change Restaurant Owner Email with OTP on NEW email
  async function requestEmailChangeOtp(newEmail) {
    if (!supabase || !status.user || status.user.isAnonymous) {
      throw new Error('Sign in with your Restaurant Owner or Platform Admin account first.');
    }
    const clean = String(newEmail || '').trim().toLowerCase();
    if (!clean || !clean.includes('@')) {
      throw new Error('Enter a valid new email address.');
    }
    if (clean === String(status.user.email || '').toLowerCase()) {
      throw new Error('New email must be different from your current email.');
    }
    const { error } = await supabase.auth.updateUser({ email: clean });
    if (error) throw error;
    return clean;
  }

  async function verifyEmailChangeOtp(newEmail, otpToken) {
    if (!supabase || !status.user || status.user.isAnonymous) {
      throw new Error('Sign in first.');
    }
    const cleanEmail = String(newEmail || '').trim().toLowerCase();
    const cleanOtp = String(otpToken || '').replace(/\D+/g, '');
    if (cleanOtp.length < 6) {
      throw new Error('Enter the 6-digit OTP code from your email.');
    }
    const { data, error } = await supabase.auth.verifyOtp({
      email: cleanEmail,
      token: cleanOtp,
      type: 'email_change'
    });
    if (error) throw error;
    // Sync verified email to public.restaurant_staff & public.restaurants.owner_email
    const { data: syncedEmail, error: syncErr } = await supabase.rpc('sync_my_owner_email');
    if (syncErr) throw syncErr;
    const finalEmail = syncedEmail || data?.user?.email || cleanEmail;
    status.user = { ...status.user, email: finalEmail };
    if (status.staff) status.staff = { ...status.staff, email: finalEmail };
    emitStatus();
    if (status.isSuperAdmin) await fetchAllRestaurants();
    await fetchStaffList();
    return finalEmail;
  }

  // Account Security: Change Restaurant Owner Password with Email OTP (reauthenticate nonce)
  async function requestPasswordChangeOtp() {
    if (!supabase || !status.user || status.user.isAnonymous) {
      throw new Error('Sign in with your Restaurant Owner or Platform Admin account first.');
    }
    const { error } = await supabase.auth.reauthenticate();
    if (error) throw error;
    return status.user.email || '';
  }

  async function verifyPasswordChangeOtp(otpToken, newPassword) {
    if (!supabase || !status.user || status.user.isAnonymous) {
      throw new Error('Sign in first.');
    }
    const cleanOtp = String(otpToken || '').replace(/\D+/g, '');
    if (cleanOtp.length < 6) {
      throw new Error('Enter the 6-digit OTP code sent to your current email.');
    }
    if (!newPassword || newPassword.length < 6) {
      throw new Error('New password must be at least 6 characters.');
    }
    const { error } = await supabase.auth.updateUser({
      password: newPassword,
      nonce: cleanOtp
    });
    if (error) throw error;
    return true;
  }

  async function uploadBrandingLogo(blob) {
    if (!supabase || !status.staff) {
      throw new Error('Sign in as Staff or Admin to upload a website logo.');
    }
    const ext = blob.type === 'image/png' ? 'png' : blob.type === 'image/webp' ? 'webp' : 'jpg';
    const path = `branding/logo-${Date.now()}.${ext}`;
    const { error } = await supabase.storage
      .from('restaurant-dishes')
      .upload(path, blob, { contentType: blob.type || 'image/png', upsert: true });
    if (error) throw error;
    const { data } = supabase.storage.from('restaurant-dishes').getPublicUrl(path);
    return data.publicUrl;
  }

  async function fetchPlatformSettings() {
    if (!supabase) return status.platformSettings;
    const { data, error } = await supabase
      .from('platform_settings')
      .select('platform_name, platform_logo_url, platform_tagline')
      .eq('id', 1)
      .maybeSingle();
    if (!error && data) {
      const next = {
        name: data.platform_name || 'Dine Flow',
        logoUrl: data.platform_logo_url || '',
        tagline: data.platform_tagline || 'Smart Table Ordering Platform'
      };
      const changed = JSON.stringify(next) !== JSON.stringify(status.platformSettings);
      status.platformSettings = next;
      if (changed) emitStatus();
    }
    return status.platformSettings;
  }

  async function uploadPlatformLogo(blob) {
    if (!supabase || !status.isSuperAdmin) {
      throw new Error('Only Platform Admin can upload the platform logo.');
    }
    const ext = blob.type === 'image/png' ? 'png' : blob.type === 'image/webp' ? 'webp' : 'jpg';
    const path = `platform/logo-${Date.now()}.${ext}`;
    const { error } = await supabase.storage
      .from('restaurant-dishes')
      .upload(path, blob, { contentType: blob.type || 'image/png', upsert: true });
    if (error) throw error;
    const { data } = supabase.storage.from('restaurant-dishes').getPublicUrl(path);
    return data.publicUrl;
  }

  async function savePlatformSettings({ name, logoUrl, tagline }) {
    if (!supabase || !status.isSuperAdmin) {
      throw new Error('Only Platform Admin can update platform branding.');
    }
    const cleanName = String(name || 'Dine Flow').trim() || 'Dine Flow';
    const cleanLogo = String(logoUrl || '').trim();
    const cleanTag = String(tagline || 'Smart Table Ordering Platform').trim();
    const { error } = await supabase
      .from('platform_settings')
      .upsert({
        id: 1,
        platform_name: cleanName,
        platform_logo_url: cleanLogo,
        platform_tagline: cleanTag,
        updated_at: new Date().toISOString()
      }, { onConflict: 'id' });
    if (error) throw error;
    status.platformSettings = { name: cleanName, logoUrl: cleanLogo, tagline: cleanTag };
    emitStatus();
    return status.platformSettings;
  }

  async function fetchAllRestaurants() {
    if (!supabase || !status.isSuperAdmin) {
      status.restaurantsList = [];
      return [];
    }
    const { data, error } = await supabase.rpc('get_saas_restaurants_overview');
    if (!error && Array.isArray(data)) {
      status.restaurantsList = data.map((r) => ({
        id: r.id,
        slug: r.slug,
        name: r.name,
        restaurantCode: r.restaurant_code || '',
        ownerEmail: r.owner_email || '',
        plan: r.plan || 'pro',
        status: r.status || 'active',
        createdAt: r.created_at ? new Date(r.created_at).getTime() : Date.now(),
        tableCount: Number(r.table_count || 0),
        menuCount: Number(r.menu_count || 0),
        orderCount: Number(r.order_count || 0)
      }));
      emitStatus();
    }
    return status.restaurantsList;
  }

  async function createRestaurant({ slug, name, ownerEmail, plan, starterTables }) {
    if (!supabase || !status.isSuperAdmin) throw new Error('Only Super Admin can create restaurants.');
    const { data, error } = await supabase.rpc('create_saas_restaurant', {
      p_slug: String(slug || '').trim().toLowerCase(),
      p_name: String(name || '').trim(),
      p_owner_email: String(ownerEmail || '').trim().toLowerCase(),
      p_plan: plan || 'pro',
      p_starter_tables: Number(starterTables || 4)
    });
    if (error) throw error;
    await fetchAllRestaurants();
    return data;
  }

  async function updateRestaurant(id, patch) {
    if (!supabase || !status.isSuperAdmin) throw new Error('Only Super Admin can update restaurants.');
    const dbPatch = {};
    if (patch.status) dbPatch.status = patch.status;
    if (patch.plan) dbPatch.plan = patch.plan;
    if (patch.name) dbPatch.name = patch.name;
    const { error } = await supabase.from('restaurants').update(dbPatch).eq('id', id);
    if (error) throw error;
    await fetchAllRestaurants();
  }

  async function assignRestaurantOwner(restaurantId, ownerEmail) {
    if (!supabase || !status.isSuperAdmin) throw new Error('Only Platform Admin can assign restaurant owners.');
    const { data, error } = await supabase.rpc('assign_restaurant_owner', {
      p_restaurant_id: restaurantId,
      p_owner_email: String(ownerEmail || '').trim().toLowerCase()
    });
    if (error) throw error;
    await fetchAllRestaurants();
    return data;
  }

  async function deleteRestaurant(restaurantId) {
    if (!supabase || !status.isSuperAdmin) throw new Error('Only Platform Admin can remove restaurants.');
    const { data, error } = await supabase.rpc('delete_saas_restaurant', {
      p_restaurant_id: restaurantId
    });
    if (error) throw error;
    await fetchAllRestaurants();
    return data;
  }

  function switchRestaurant(slug, hash = '#/admin') {
    const clean = String(slug || DEFAULT_SLUG).trim().toLowerCase();
    try { sessionStorage.setItem('tableqr_active_slug', clean); } catch (_) {}
    const qs = clean === DEFAULT_SLUG ? '' : `?r=${encodeURIComponent(clean)}`;
    window.location.href = `${window.location.pathname}${qs}${hash}`;
  }

  global.CloudSync = {
    init,
    getStatus: () => ({ ...status }),
    getActiveConfig,
    onStatus: (fn) => { statusListeners.add(fn); return () => statusListeners.delete(fn); },
    fetchPublicTable,
    fetchAllRestaurants,
    createRestaurant,
    updateRestaurant,
    assignRestaurantOwner,
    deleteRestaurant,
    switchRestaurant,
    fetchPopularDishes,
    fetchFeedback,
    submitFeedback,
    deleteFeedback,
    fetchStaffList,
    fetchTeamList,
    addTeamMember,
    setTeamMemberPassword,
    updateTeamMember,
    removeTeamMember,
    fetchRestaurantCode,
    fetchStaffRequests,
    approveStaffRequest,
    rejectStaffRequest,
    submitStaffRequest,
    saveStaffMember,
    removeStaffMember,
    uploadDishImage,
    uploadBrandingLogo,
    fetchPlatformSettings,
    uploadPlatformLogo,
    savePlatformSettings,
    signInStaff,
    signInRestaurantByCode,
    registerClientRestaurant,
    registerStaffAccount,
    resetStaffPassword,
    updateStaffPassword,
    clearPasswordRecovery,
    requestCurrentEmailOtp,
    verifyCurrentEmailOtp,
    requestEmailChangeOtp,
    verifyEmailChangeOtp,
    requestPasswordChangeOtp,
    verifyPasswordChangeOtp,
    signOutStaff,
    seedToCloud,
    saveConfigAndReload,
    disconnectConfig
  };
})(window);
