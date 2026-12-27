/**
 * TableQR — App Router, Shell, Cloud Sync Modal & Staff Login
 */
(function (global) {
  'use strict';

  const ui = {
    cloudModalOpen: false,
    authMode: 'signin' // 'signin' | 'signup'
  };

  function parseRoute() {
    const searchParams = new URLSearchParams(window.location.search);
    const qTable = searchParams.get('table');
    const hash = window.location.hash || '';

    if (hash.startsWith('#/table/')) {
      const rest = hash.slice('#/table/'.length);
      const [codePart, queryPart] = rest.split('?');
      const hp = new URLSearchParams(queryPart || '');
      return {
        view: 'customer',
        tableCode: decodeURIComponent(codePart || 'T-01'),
        sig: hp.get('sig') || '',
        scanned: hp.get('scan') === '1'
      };
    }
    if (hash === '#/kitchen') return { view: 'kitchen' };
    if (hash === '#/admin') return { view: 'admin' };
    if (hash === '#/tables') return { view: 'tables' };

    if (qTable) {
      return {
        view: 'customer',
        tableCode: qTable,
        sig: searchParams.get('sig') || '',
        scanned: true
      };
    }

    // Default landing view: Dine-In Customer Menu website!
    const firstCode = Store.getState().tables[0]?.code || 'T-01';
    return {
      view: 'customer',
      tableCode: firstCode,
      sig: '',
      scanned: false
    };
  }

  function toast(msg, kind = '') {
    const host = document.getElementById('toast-container');
    if (!host) return;
    const el = document.createElement('div');
    el.className = `toast ${kind}`;
    el.textContent = msg;
    host.appendChild(el);
    setTimeout(() => {
      el.style.opacity = '0';
      el.style.transition = 'opacity 0.25s ease';
      setTimeout(() => el.remove(), 260);
    }, 3400);
  }

  function renderCloudModal() {
    const host = document.getElementById('modal-root');
    if (!host) return;
    if (!ui.cloudModalOpen) { host.innerHTML = ''; return; }

    const cs = global.CloudSync.getStatus();
    const { source } = global.CloudSync.getActiveConfig();

    const statusBadge =
      cs.mode === 'cloud'
        ? `<span class="badge badge-sage">● Connected · ${Store.esc(cs.projectId)}</span>`
        : cs.mode === 'connecting'
          ? `<span class="badge badge-amber">Connecting…</span>`
          : cs.mode === 'error'
            ? `<span class="badge badge-danger">Connection Error</span>`
            : `<span class="badge badge-neutral">Local Demo Mode</span>`;

    const staffSection = cs.mode === 'cloud'
      ? cs.staff
        ? `
          <div class="card" style="padding:14px;background:var(--sage-soft);border-color:#b7d9c8;">
            <div class="flex items-center justify-between gap-2 wrap">
              <div>
                <div class="fw-700" style="color:var(--sage);">Signed in as ${Store.esc(cs.staff.displayName)}</div>
                <div class="xs muted">Role: <strong>${Store.esc(cs.staff.role)}</strong> · ${Store.esc(cs.staff.email)}</div>
              </div>
              <button class="btn btn-outline btn-sm" id="btn-staff-logout">Sign Out</button>
            </div>
            ${cs.staff.role === 'admin' ? `
              <div class="flex gap-2 wrap" style="margin-top:12px;">
                <button class="btn btn-dark btn-sm" id="btn-seed-cloud">☁ Upload Demo Menu &amp; Tables to Cloud</button>
              </div>` : ''}
          </div>`
        : cs.staffMissing
          ? `
            <div class="card" style="padding:14px;background:var(--amber-soft);border-color:#f3cf80;">
              <div class="fw-700 small" style="color:var(--amber);">Account created — add Staff role in Firestore</div>
              <p class="xs muted" style="margin:6px 0;">To grant Kitchen/Admin access, create a document in Firebase Console → <strong>Firestore Database → staff</strong> with ID:</p>
              <div class="flex gap-2 items-center">
                <code class="table-url-chip" style="flex:1;">${Store.esc(cs.user?.uid || '')}</code>
                <button class="btn btn-outline btn-sm" id="btn-copy-uid">Copy UID</button>
              </div>
              <p class="xs muted" style="margin:6px 0 10px;">Set fields: <code>role: "admin"</code>, <code>email: "${Store.esc(cs.user?.email || '')}"</code>, <code>displayName: "Owner"</code>, <code>createdAt: &lt;timestamp&gt;</code>. Then click Sign Out &amp; Sign In again.</p>
              <button class="btn btn-outline btn-sm" id="btn-staff-logout">Sign Out</button>
            </div>`
          : `
            <div class="card" style="padding:14px;background:var(--surface-warm);">
              <div class="flex items-center justify-between" style="margin-bottom:10px;">
                <strong class="small">${ui.authMode === 'signin' ? 'Staff Login (Kitchen & Admin)' : 'Create Staff Account'}</strong>
                <button type="button" class="btn btn-ghost btn-sm" id="btn-toggle-auth">${ui.authMode === 'signin' ? 'Need an account?' : 'Back to Sign In'}</button>
              </div>
              <form id="staff-auth-form" class="flex-col gap-2">
                <input class="input" type="email" name="email" placeholder="staff@restaurant.com" required />
                <input class="input" type="password" name="password" placeholder="Password (min 6 chars)" minlength="6" required />
                <button type="submit" class="btn btn-primary btn-sm" style="margin-top:4px;">
                  ${ui.authMode === 'signin' ? 'Sign In as Staff' : 'Create Account'}
                </button>
              </form>
              <div class="xs muted" style="margin-top:8px;">Diners never sign in — they connect automatically via Anonymous Auth when scanning a table QR.</div>
            </div>`
      : '';

    host.innerHTML = `
      <div class="overlay" id="cloud-overlay">
        <div class="modal" role="dialog" aria-modal="true">
          <div class="modal-head">
            <div class="flex items-center gap-2 wrap">
              <h2 class="modal-title">Cloud Sync &amp; Staff Login</h2>
              ${statusBadge}
            </div>
            <button class="btn btn-ghost btn-icon" id="btn-close-cloud">✕</button>
          </div>
          <div class="modal-body flex-col gap-3">
            ${cs.error ? `<div class="alerts-banner" style="margin:0;"><span class="small fw-600" style="color:var(--danger);">${Store.esc(cs.error)}</span></div>` : ''}

            ${staffSection}

            <div class="field">
              <label>Firebase Web App Config ${source === 'file' ? '(loaded from js/firebase-config.js)' : ''}</label>
              <textarea id="fb-config-input" class="textarea mono" style="min-height:120px;font-size:0.78rem;" placeholder='Paste your firebaseConfig object from Firebase Console:\n{\n  apiKey: "...",\n  authDomain: "...",\n  projectId: "...",\n  storageBucket: "...",\n  messagingSenderId: "...",\n  appId: "..."\n}'></textarea>
              <div class="xs muted">
                See <strong>SETUP_FIREBASE.md</strong> for 3-minute setup (create project, enable Firestore + Anonymous &amp; Email Auth, publish <code>firestore.rules</code>).
              </div>
            </div>
          </div>
          <div class="modal-foot" style="justify-content:space-between;flex-wrap:wrap;">
            <div>
              ${source === 'browser' ? `<button class="btn btn-danger btn-sm" id="btn-disconnect-fb">Disconnect</button>` : ''}
            </div>
            <div class="flex gap-2">
              <button class="btn btn-outline" id="btn-close-cloud-2">Close</button>
              <button class="btn btn-dark" id="btn-save-fb">Connect Firebase</button>
            </div>
          </div>
        </div>
      </div>`;

    const close = () => { ui.cloudModalOpen = false; renderCloudModal(); };
    host.querySelector('#btn-close-cloud').addEventListener('click', close);
    host.querySelector('#btn-close-cloud-2').addEventListener('click', close);
    host.querySelector('#cloud-overlay').addEventListener('click', (e) => { if (e.target.id === 'cloud-overlay') close(); });

    host.querySelector('#btn-save-fb').addEventListener('click', () => {
      try {
        const raw = host.querySelector('#fb-config-input').value;
        global.CloudSync.saveConfigAndReload(raw);
      } catch (err) {
        toast(err.message, 'accent');
      }
    });

    const discBtn = host.querySelector('#btn-disconnect-fb');
    if (discBtn) discBtn.addEventListener('click', () => global.CloudSync.disconnectConfig());

    const copyUid = host.querySelector('#btn-copy-uid');
    if (copyUid) {
      copyUid.addEventListener('click', () => {
        navigator.clipboard?.writeText(cs.user?.uid || '')
          .then(() => toast('Copied User UID to clipboard', 'sage'));
      });
    }

    const logoutBtn = host.querySelector('#btn-staff-logout');
    if (logoutBtn) {
      logoutBtn.addEventListener('click', async () => {
        await global.CloudSync.signOutStaff();
        toast('Signed out');
      });
    }

    const seedBtn = host.querySelector('#btn-seed-cloud');
    if (seedBtn) {
      seedBtn.addEventListener('click', async () => {
        try {
          seedBtn.disabled = true;
          seedBtn.textContent = 'Uploading…';
          await global.CloudSync.seedToCloud();
          toast('Uploaded restaurant settings, 8 tables & 12 dishes to Firestore!', 'sage');
          seedBtn.textContent = '✓ Uploaded!';
        } catch (err) {
          toast(err.message, 'accent');
          seedBtn.disabled = false;
          seedBtn.textContent = '☁ Upload Demo Menu & Tables to Cloud';
        }
      });
    }

    const toggleAuth = host.querySelector('#btn-toggle-auth');
    if (toggleAuth) {
      toggleAuth.addEventListener('click', () => {
        ui.authMode = ui.authMode === 'signin' ? 'signup' : 'signin';
        renderCloudModal();
      });
    }

    const authForm = host.querySelector('#staff-auth-form');
    if (authForm) {
      authForm.addEventListener('submit', async (e) => {
        e.preventDefault();
        const fd = new FormData(authForm);
        const email = String(fd.get('email') || '');
        const password = String(fd.get('password') || '');
        try {
          if (ui.authMode === 'signin') {
            await global.CloudSync.signInStaff(email, password);
            toast('Signing in…');
          } else {
            await global.CloudSync.registerStaffAccount(email, password);
            toast('Account created! Add your UID to Firestore staff collection.', 'sage');
          }
        } catch (err) {
          toast(err?.message || 'Authentication failed', 'accent');
        }
      });
    }
  }

  function render() {
    const appEl = document.getElementById('app');
    const mainEl = document.getElementById('main-view');
    const state = Store.getState();
    const route = parseRoute();
    const cs = global.CloudSync ? global.CloudSync.getStatus() : { mode: 'local', staff: null };

    const newOrdersCount = state.orders.filter((o) => !o.paid && o.status === 'placed').length;
    const alertsCount = state.alerts.filter((a) => !a.resolved).length;
    const kdsBadge = newOrdersCount + alertsCount;

    const firstTable = state.tables[0]?.code || 'T-01';
    const customerHref = route.view === 'customer' ? window.location.hash || `#/table/${route.tableCode}` : `#/table/${firstTable}`;

    const isGuest = route.view === 'customer';
    document.body.classList.toggle('staff-mode', !isGuest);

    document.getElementById('nav-brand-name').textContent = state.settings.restaurantName;
    document.getElementById('brand-initial').textContent = (state.settings.restaurantName || 'S').charAt(0).toUpperCase();
    const brandSub = document.querySelector('.brand-sub');
    if (brandSub) brandSub.textContent = isGuest ? 'Dine-In Table Menu' : 'Staff Portal · TableQR';

    const activeTable = isGuest ? (Store.getTableByCode(route.tableCode) || state.tables[0]) : null;
    const cartItems = activeTable ? Store.getCart(activeTable.code) : [];
    const cartCount = cartItems.reduce((s, c) => s + Number(c.qty || 1), 0);

    const brandLink = document.querySelector('.brand');
    if (brandLink) brandLink.href = isGuest ? (window.location.hash || '#/') : '#/tables';

    const syncPill = document.getElementById('cloud-sync-btn');
    if (syncPill) {
      if (isGuest) {
        syncPill.style.display = 'none';
      } else {
        syncPill.style.display = '';
        if (cs.mode === 'cloud') {
          syncPill.innerHTML = `<span class="live-dot"></span> ${cs.staff ? `Staff (${Store.esc(cs.staff.role)})` : 'Cloud Live'}`;
          syncPill.className = 'live-pill';
          syncPill.style.background = '';
          syncPill.style.color = '';
        } else if (cs.mode === 'connecting') {
          syncPill.innerHTML = `Connecting…`;
          syncPill.className = 'live-pill';
          syncPill.style.background = '';
          syncPill.style.color = '';
        } else if (cs.mode === 'error') {
          syncPill.innerHTML = `⚠ Cloud Error`;
          syncPill.className = 'live-pill';
          syncPill.style.background = 'var(--danger-soft)';
          syncPill.style.color = 'var(--danger)';
        } else {
          syncPill.innerHTML = `<span class="live-dot" style="background:var(--amber);"></span> Local Demo · Connect Cloud`;
          syncPill.className = 'live-pill';
          syncPill.style.background = 'var(--bg-alt)';
          syncPill.style.color = 'var(--ink-2)';
        }
      }
    }

    const navEl = document.getElementById('nav-tabs');
    const actionsEl = document.querySelector('.topbar-actions');
    const existingGuestCart = document.getElementById('guest-cart-pill');
    const existingGuestTable = document.getElementById('guest-table-pill');
    if (existingGuestCart) existingGuestCart.remove();
    if (existingGuestTable) existingGuestTable.remove();

    if (isGuest) {
      navEl.style.display = 'none';
      if (actionsEl && activeTable) {
        actionsEl.insertAdjacentHTML(
          'beforeend',
          `<span id="guest-table-pill" class="header-table-badge">📍 ${Store.esc(activeTable.name)}</span>
           <button type="button" id="guest-cart-pill" class="header-cart-btn">
             🛒 <span>${cartCount > 0 ? `Order (${cartCount})` : 'Tray'}</span>
           </button>`
        );
        actionsEl.querySelector('#guest-cart-pill').addEventListener('click', () => {
          CustomerView.openCart();
        });
      }
    } else {
      navEl.style.display = '';
      navEl.innerHTML = `
        <a href="${Store.esc(customerHref)}" class="nav-tab">↗ View Menu</a>
        <a href="#/tables" class="nav-tab ${route.view === 'tables' ? 'active' : ''}">Tables &amp; QR</a>
        <a href="#/kitchen" class="nav-tab ${route.view === 'kitchen' ? 'active' : ''}">
          Kitchen &amp; Alerts ${kdsBadge > 0 ? `<span class="nav-badge">${kdsBadge}</span>` : ''}
        </a>
        <a href="#/admin" class="nav-tab ${route.view === 'admin' ? 'active' : ''}">Menu &amp; Settings</a>
      `;
    }

    mainEl.className = `main ${route.view === 'customer' ? 'customer-mode' : ''}`;
    appEl.dataset.view = route.view;

    const staffGateBanner = (cs.mode === 'cloud' && !cs.staff && route.view !== 'customer')
      ? `<div class="alerts-banner" style="background:var(--amber-soft);border-color:#f3cf80;margin-bottom:18px;">
          <div class="flex items-center justify-between gap-2 wrap">
            <span class="small fw-600" style="color:var(--amber);">🔒 Cloud mode is active — sign in with a Staff account to manage tables, kitchen orders, and menu live.</span>
            <button class="btn btn-dark btn-sm" id="btn-open-login-banner">Staff Sign In</button>
          </div>
        </div>`
      : '';

    if (route.view === 'customer') CustomerView.render(mainEl, route);
    else if (route.view === 'tables') TablesView.render(mainEl);
    else if (route.view === 'kitchen') KitchenView.render(mainEl);
    else if (route.view === 'admin') AdminView.render(mainEl);

    if (staffGateBanner) {
      mainEl.insertAdjacentHTML('afterbegin', staffGateBanner);
      const b = mainEl.querySelector('#btn-open-login-banner');
      if (b) b.addEventListener('click', () => { ui.cloudModalOpen = true; renderCloudModal(); });
    }

    renderCloudModal();
  }

  window.addEventListener('hashchange', render);

  Store.subscribe((_, reason) => {
    render();
    if (reason === 'new-order') {
      const route = parseRoute();
      if (route.view !== 'customer') toast('New table order arrived in Kitchen!', 'accent');
    } else if (reason === 'alert') {
      const route = parseRoute();
      if (route.view !== 'customer') toast('New table service request!', 'accent');
    }
  });

  setInterval(() => {
    const route = parseRoute();
    if (route.view === 'kitchen' || route.view === 'customer') render();
  }, 30000);

  document.addEventListener('DOMContentLoaded', () => {
    const syncBtn = document.getElementById('cloud-sync-btn');
    if (syncBtn) syncBtn.addEventListener('click', () => { ui.cloudModalOpen = true; renderCloudModal(); });

    if (global.CloudSync) {
      global.CloudSync.onStatus(() => render());
      global.CloudSync.init();
    }
    render();
  });

  global.App = {
    render,
    toast,
    openCloudModal: () => { ui.cloudModalOpen = true; renderCloudModal(); }
  };
})(window);
