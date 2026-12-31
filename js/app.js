/**
 * TableQR — App Router, Shell, Cloud Sync Modal & Staff Login
 */
(function (global) {
  'use strict';

  const ui = {
    cloudModalOpen: false,
    authMode: 'signin', // 'signin' | 'signup'
    loginRoleHint: 'platform', // 'platform' | 'restaurant'
    loginTab: 'signin', // 'signin' | 'signup'
    loginRestaurantId: '',
    createdRestaurant: null, // { id, slug, name, restaurantCode, email, signedIn }
    redirectAfterLogin: null,
    loginError: '',
    loginNotice: '',
    installPrompt: null
  };

  const LOGIN_PORTALS = {
    platform: {
      icon: '⚡',
      label: 'Platform Admin',
      shortLabel: 'Platform Admin',
      tag: 'Master Console',
      heading: 'Platform Admin Login',
      sub: 'Your master account with full control over all client restaurants, plans & settings.',
      placeholder: 'admin@platform.com',
      btnLabel: 'Sign In as Platform Admin →',
      allowSignup: false,
      heroDesc: 'Master access across all client restaurants, plans, owners & onboarding.'
    },
    restaurant: {
      icon: '👑',
      label: 'Restaurant Login',
      shortLabel: 'Restaurant Login',
      tag: 'Unique ID + Password',
      heading: 'Restaurant Login',
      sub: 'Sign in with your Unique Restaurant ID and account password. Staff are added inside Settings.',
      placeholder: 'e.g., GRL-1001',
      btnLabel: 'Sign In to Restaurant →',
      allowSignup: true,
      heroDesc: 'Owner portal using your Unique Restaurant ID. Add & manage staff inside Settings.'
    }
  };

  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault();
    ui.installPrompt = e;
    if (global.App && global.App.render) global.App.render();
  });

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
    if (hash === '#/reset-password' || /type=recovery\b/i.test(hash + window.location.search)) {
      return { view: 'recovery' };
    }
    if (hash === '#/superadmin') return { view: 'superadmin' };
    if (hash === '#/login') return { view: 'login' };
    if (hash === '#/kitchen') return { view: 'kitchen' };
    if (hash === '#/admin') return { view: 'admin' };
    if (hash === '#/tables') return { view: 'tables' };

    if (qTable) {
      return {
        view: 'customer',
        tableCode: qTable.trim().toUpperCase(),
        sig: searchParams.get('sig') || '',
        scanned: true
      };
    }

    // Restore scanned table session if diner refreshed/clicked logo without query params
    try {
      const savedScan = JSON.parse(sessionStorage.getItem('tableqr_active_scan') || 'null');
      if (savedScan && savedScan.tableCode) {
        return {
          view: 'customer',
          tableCode: savedScan.tableCode,
          sig: savedScan.sig || '',
          scanned: true
        };
      }
    } catch (_) {}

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
                <div class="xs muted">Role: <strong>${cs.isSuperAdmin ? 'Platform Admin' : (cs.staff.role === 'owner' ? 'Restaurant Owner' : cs.staff.role)}</strong> · ${Store.esc(cs.staff.email)}</div>
              </div>
              <button class="btn btn-outline btn-sm" id="btn-staff-logout">Sign Out</button>
            </div>
            ${(cs.isSuperAdmin || cs.staff.role === 'owner' || cs.staff.role === 'admin') ? `
              <div class="flex gap-2 wrap" style="margin-top:12px;">
                <button class="btn btn-dark btn-sm" id="btn-seed-cloud">☁ Upload Demo Menu &amp; Tables to Cloud</button>
              </div>` : ''}
          </div>`
        : cs.staffMissing
          ? `
            <div class="card" style="padding:14px;background:var(--amber-soft);border-color:#f3cf80;">
              <div class="fw-700 small" style="color:var(--amber);">Account created — grant Staff role in Supabase SQL</div>
              <p class="xs muted" style="margin:6px 0;">Paste &amp; run this in <strong>Supabase Dashboard → SQL Editor</strong>:</p>
              <textarea readonly id="staff-sql-snippet" class="textarea mono" style="min-height:84px;font-size:0.74rem;margin-bottom:8px;">insert into public.restaurant_staff (user_id, email, display_name, role)
values ('${Store.esc(cs.user?.uid || '')}', '${Store.esc(cs.user?.email || '')}', 'Owner', 'admin')
on conflict (user_id) do update set role = 'admin';</textarea>
              <div class="flex gap-2 wrap">
                <button class="btn btn-dark btn-sm" id="btn-copy-uid">Copy SQL</button>
                <button class="btn btn-outline btn-sm" id="btn-staff-logout">Sign Out</button>
              </div>
              <p class="xs muted" style="margin:8px 0 0;">After running the SQL, click Sign Out &amp; Sign In again.</p>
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
              <h2 class="modal-title">Supabase SQL &amp; Staff Login</h2>
              ${statusBadge}
            </div>
            <button class="btn btn-ghost btn-icon" id="btn-close-cloud">✕</button>
          </div>
          <div class="modal-body flex-col gap-3">
            ${cs.error ? `<div class="alerts-banner" style="margin:0;"><span class="small fw-600" style="color:var(--danger);">${Store.esc(cs.error)}</span></div>` : ''}

            ${staffSection}

            <div class="field">
              <label>Supabase Project URL ${source === 'file' ? '(loaded from js/supabase-config.js)' : ''}</label>
              <input id="sb-url-input" class="input mono" style="font-size:0.84rem;" placeholder="https://your-project-ref.supabase.co" value="${Store.esc(global.CloudSync.getActiveConfig().cfg?.url || '')}" />
            </div>
            <div class="field">
              <label>Supabase Anon Public Key</label>
              <textarea id="sb-key-input" class="textarea mono" style="min-height:80px;font-size:0.76rem;" placeholder="eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9..."></textarea>
              <div class="xs muted">
                Run <strong>supabase/schema.sql</strong> in Supabase SQL Editor, enable <strong>Anonymous Sign-Ins</strong> in Auth → Providers, then connect above. See <strong>SETUP_SUPABASE.md</strong> for full steps.
              </div>
            </div>
          </div>
          <div class="modal-foot" style="justify-content:space-between;flex-wrap:wrap;">
            <div>
              ${source === 'browser' ? `<button class="btn btn-danger btn-sm" id="btn-disconnect-fb">Disconnect</button>` : ''}
            </div>
            <div class="flex gap-2">
              <button class="btn btn-outline" id="btn-close-cloud-2">Close</button>
              <button class="btn btn-dark" id="btn-save-fb">Connect Supabase</button>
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
        const url = host.querySelector('#sb-url-input').value;
        const key = host.querySelector('#sb-key-input').value;
        global.CloudSync.saveConfigAndReload(url, key);
      } catch (err) {
        toast(err.message, 'accent');
      }
    });

    const discBtn = host.querySelector('#btn-disconnect-fb');
    if (discBtn) discBtn.addEventListener('click', () => global.CloudSync.disconnectConfig());

    const copyUid = host.querySelector('#btn-copy-uid');
    if (copyUid) {
      copyUid.addEventListener('click', () => {
        const sql = host.querySelector('#staff-sql-snippet')?.value || '';
        navigator.clipboard?.writeText(sql)
          .then(() => toast('Copied SQL snippet to clipboard', 'sage'));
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
          toast('Uploaded restaurant settings, 8 tables & 12 dishes to Supabase!', 'sage');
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
            toast('Account created! Run the SQL snippet to grant Admin role.', 'sage');
          }
        } catch (err) {
          toast(err?.message || 'Authentication failed', 'accent');
        }
      });
    }
  }

  function renderStaffLoginPage(mainEl, cs, route) {
    const state = Store.getState();
    const isSignedInNonStaff = cs.mode === 'cloud' && cs.staffMissing && !ui.createdRestaurant;
    const isConnecting = cs.mode === 'connecting';
    const backHref = `#/table/${Store.esc(state.tables[0]?.code || 'T-01')}`;
    const portalKey = LOGIN_PORTALS[ui.loginRoleHint] ? ui.loginRoleHint : 'platform';
    const portal = LOGIN_PORTALS[portalKey];
    if (!portal.allowSignup && ui.loginTab === 'signup') ui.loginTab = 'signin';

    mainEl.className = 'main';
    mainEl.innerHTML = `
      <section class="login-shell" aria-label="Platform Admin and Restaurant Login">
        <aside class="login-hero">
          <div>
            <span class="badge" style="background:rgba(255,255,255,0.14);color:#faf6f0;margin-bottom:14px;">🔒 Portal Sign-In</span>
            <h1 style="font-family:var(--font-display);font-size:1.95rem;line-height:1.1;margin:0 0 10px;">${Store.esc(state.settings.restaurantName)}</h1>
            <p style="margin:0;color:rgba(250,246,240,0.78);font-size:0.9rem;">Customers order openly from the QR menu — no login required. Choose your portal below to continue.</p>

            <div class="login-role-list">
              ${['platform', 'restaurant'].map((k) => {
                const p = LOGIN_PORTALS[k];
                const isAct = portalKey === k;
                const accentStyle = isAct
                  ? (k === 'platform'
                    ? 'border-color:rgba(245,158,11,0.68);background:rgba(245,158,11,0.18);'
                    : 'border-color:rgba(200,75,49,0.72);background:rgba(200,75,49,0.20);')
                  : '';
                return `
                  <button type="button" class="login-role-item login-role-item-btn ${isAct ? 'active' : ''}" data-role-tab="${k}" style="${accentStyle}">
                    <div class="flex items-center justify-between gap-2">
                      <span class="fw-700 small">${p.icon} ${Store.esc(p.label)}</span>
                      <span class="login-hero-tag">${Store.esc(p.tag)}</span>
                    </div>
                    <div class="xs" style="color:rgba(250,246,240,0.74);margin-top:3px;">${Store.esc(p.heroDesc)}</div>
                  </button>`;
              }).join('')}
            </div>

            <div class="xs" style="margin-top:14px;color:rgba(250,246,240,0.66);position:relative;z-index:1;">
              💡 Staff members are added directly by the Restaurant Owner inside <strong>Settings → Staff Team</strong>.
            </div>
          </div>

          <div style="margin-top:24px;position:relative;z-index:1;">
            <a href="${backHref}" class="chip-action">← Back to Customer Menu</a>
          </div>
        </aside>

        <div class="login-panel">
          ${ui.createdRestaurant ? `
            <div class="restaurant-id-card">
              <div class="badge badge-sage" style="margin-bottom:10px;">✓ Restaurant Account Created</div>
              <h2 style="font-family:var(--font-display);font-size:1.45rem;margin:0 0 6px;">${Store.esc(ui.createdRestaurant.name)}</h2>
              <p class="small muted" style="margin:0 0 14px;">Save your <strong>Unique Restaurant ID</strong> below. Use this ID together with your password whenever you sign in.</p>
              <div class="restaurant-id-box">
                <div class="xs fw-700 muted" style="text-transform:uppercase;letter-spacing:0.06em;">Your Unique Restaurant ID</div>
                <div class="restaurant-id-value mono" id="created-rest-id">${Store.esc(ui.createdRestaurant.restaurantCode)}</div>
                <button type="button" class="btn btn-outline btn-sm" id="btn-copy-created-id">Copy Restaurant ID</button>
              </div>
              <div class="xs muted" style="margin:12px 0 16px;">Account email: <strong>${Store.esc(ui.createdRestaurant.email)}</strong></div>
              ${ui.createdRestaurant.signedIn
                ? `<button type="button" class="btn btn-primary btn-lg" style="width:100%;" id="btn-enter-new-rest">Enter My Restaurant Dashboard →</button>`
                : `<button type="button" class="btn btn-primary btn-lg" style="width:100%;" id="btn-goto-id-login">Sign In with This ID →</button>`
              }
            </div>
          ` : `
            <div class="xs fw-700 muted" style="text-transform:uppercase;letter-spacing:0.06em;margin-bottom:8px;">Select Login Portal</div>
            <div class="login-portal-grid" role="tablist" aria-label="Choose login option">
              ${['platform', 'restaurant'].map((k) => {
                const p = LOGIN_PORTALS[k];
                const isAct = portalKey === k;
                return `
                  <button type="button" role="tab" aria-selected="${isAct ? 'true' : 'false'}" class="login-portal-card ${isAct ? 'active' : ''} portal-${k}" data-role-tab="${k}">
                    <span class="login-portal-icon" aria-hidden="true">${p.icon}</span>
                    <span class="login-portal-title">${Store.esc(p.shortLabel)}</span>
                    <span class="login-portal-sub">${Store.esc(p.tag)}</span>
                  </button>`;
              }).join('')}
            </div>

            ${portal.allowSignup ? `
              <div class="login-role-tabs" role="tablist" style="margin-bottom:14px;">
                <button type="button" class="login-role-tab ${ui.loginTab === 'signin' ? 'active' : ''}" data-auth-tab="signin">Sign In</button>
                <button type="button" class="login-role-tab ${ui.loginTab === 'signup' ? 'active' : ''}" data-auth-tab="signup">Create Account</button>
              </div>
            ` : ''}

            <h2 style="font-family:var(--font-display);font-size:1.5rem;margin:0 0 4px;">
              ${ui.loginTab === 'signup' ? 'Create Restaurant Account' : `${portal.icon} ${Store.esc(portal.heading)}`}
            </h2>
            <p class="small muted" style="margin:0 0 14px;">
              ${ui.loginTab === 'signup'
                ? 'A Unique Restaurant ID will be generated for your restaurant so you can sign in with it anytime.'
                : Store.esc(portal.sub)}
            </p>

            ${ui.loginError ? `<div class="alerts-banner" style="margin:0 0 14px;padding:10px 12px;"><span class="small fw-600" style="color:var(--danger);">${Store.esc(ui.loginError)}</span></div>` : ''}
            ${ui.loginNotice ? `<div class="card" style="margin:0 0 14px;padding:10px 12px;background:var(--sage-soft);border-color:#9ec9b4;"><span class="small fw-600" style="color:var(--sage);">${Store.esc(ui.loginNotice)}</span></div>` : ''}

            ${isConnecting
              ? `<div class="card" style="padding:20px;text-align:center;"><span class="badge badge-amber">Connecting to Supabase Auth…</span></div>`
              : cs.mode === 'cloud'
                ? cs.wrongRestaurant
                  ? `<div class="alerts-banner" style="background:var(--danger-soft);border-color:#fca5a5;margin:0 0 14px;">
                      <div class="fw-700 small" style="color:var(--danger);">🔒 Wrong Restaurant Portal</div>
                      <div class="xs muted" style="margin-top:4px;">Your account (<strong>${Store.esc(cs.user?.email || '')}</strong>) belongs to <strong>${Store.esc(cs.myRestaurantSlug || 'another restaurant')}</strong> and cannot access <strong>${Store.esc(cs.restaurant?.name || cs.restaurantSlug)}</strong>.</div>
                    </div>
                    ${cs.myRestaurantSlug ? `<button type="button" class="btn btn-primary btn-lg" style="width:100%;margin-bottom:8px;" id="lock-go-my-rest">← Go to My Restaurant</button>` : ''}
                    <button type="button" class="btn btn-outline btn-sm" style="width:100%;" id="lock-signout-btn">Sign Out</button>`
                  : isSignedInNonStaff
                  ? `<div class="alerts-banner" style="background:var(--amber-soft);border-color:#f3cf80;margin:0 0 14px;">
                      <div class="fw-700 small" style="color:var(--amber);">⏳ Waiting for Access</div>
                      <div class="xs muted" style="margin-top:4px;">The account <strong>${Store.esc(cs.user?.email || '')}</strong> is not linked to a restaurant yet.</div>
                    </div>
                    <button type="button" class="btn btn-dark btn-lg" style="width:100%;" id="lock-signout-btn">Sign Out &amp; Back to Login</button>`
                  : ui.loginTab === 'signup'
                    ? `<form id="lock-signup-form" class="flex-col gap-3">
                        <div class="field">
                          <label for="su-rest-name">Restaurant Name</label>
                          <input id="su-rest-name" class="input" type="text" name="restaurantName" placeholder="e.g., Cafe Blue" required />
                        </div>
                        <div class="field">
                          <label for="su-name">Owner Full Name</label>
                          <input id="su-name" class="input" type="text" name="ownerName" placeholder="e.g., Rahul Sharma" required />
                        </div>
                        <div class="field">
                          <label for="su-email">Owner Email Address</label>
                          <input id="su-email" class="input" type="email" name="email" placeholder="owner@yourrestaurant.com" required autocomplete="email" />
                          <div class="xs muted">Used for password recovery. After signup, you'll log in with your <strong>Unique Restaurant ID</strong>.</div>
                        </div>
                        <div class="field">
                          <label for="su-password">Create Password</label>
                          <div class="pw-wrap">
                            <input id="su-password" class="input" type="password" name="password" minlength="6" placeholder="At least 6 characters" required autocomplete="new-password" />
                            <button type="button" class="pw-toggle" id="su-pw-toggle" aria-label="Show password">Show</button>
                          </div>
                        </div>
                        <div class="field">
                          <label for="su-confirm">Confirm Password</label>
                          <input id="su-confirm" class="input" type="password" name="confirm" minlength="6" placeholder="Re-enter password" required autocomplete="new-password" />
                        </div>
                        <button type="submit" class="btn btn-primary btn-lg" style="width:100%;margin-top:6px;">Create Restaurant Account →</button>
                      </form>
                      <p class="xs muted" style="margin:12px 0 0;text-align:center;">Already have a Restaurant ID? <button type="button" class="btn btn-ghost btn-sm" data-auth-tab="signin" style="padding:0 4px;color:var(--accent);">Sign in here</button></p>`
                    : portalKey === 'platform'
                      ? `<form id="lock-login-form" class="flex-col gap-3">
                          <div class="field">
                            <label for="lock-email">Platform Admin Email</label>
                            <input id="lock-email" class="input" type="email" name="email" placeholder="admin@platform.com" required autocomplete="username" />
                          </div>
                          <div class="field">
                            <div class="flex items-center justify-between">
                              <label for="lock-password">Password</label>
                              <button type="button" class="btn btn-ghost btn-sm" id="lock-forgot-btn" style="padding:2px 6px;font-size:0.76rem;color:var(--accent);">Forgot password?</button>
                            </div>
                            <div class="pw-wrap">
                              <input id="lock-password" class="input" type="password" name="password" placeholder="Enter your password" required autocomplete="current-password" />
                              <button type="button" class="pw-toggle" id="lock-pw-toggle" aria-label="Show password">Show</button>
                            </div>
                          </div>
                          <button type="submit" class="btn btn-dark btn-lg" style="width:100%;margin-top:6px;">${Store.esc(portal.btnLabel)}</button>
                        </form>
                        <p class="xs muted" style="margin:12px 0 0;text-align:center;">Master platform access only. Restaurant owners should select <strong>Restaurant Login</strong>.</p>`
                      : `<form id="lock-login-form" class="flex-col gap-3">
                          <div class="field">
                            <label for="lock-rest-id">Unique Restaurant ID</label>
                            <input id="lock-rest-id" class="input mono" type="text" name="restaurantCode" value="${Store.esc(ui.loginRestaurantId)}" placeholder="GRL-1001" required autocomplete="username" style="text-transform:uppercase;letter-spacing:0.06em;font-weight:700;" />
                            <div class="xs muted">Received when your restaurant account was created.</div>
                          </div>
                          <div class="field">
                            <label for="lock-password">Password</label>
                            <div class="pw-wrap">
                              <input id="lock-password" class="input" type="password" name="password" placeholder="Enter your password" required autocomplete="current-password" />
                              <button type="button" class="pw-toggle" id="lock-pw-toggle" aria-label="Show password">Show</button>
                            </div>
                          </div>
                          <button type="submit" class="btn btn-primary btn-lg" style="width:100%;margin-top:6px;">${Store.esc(portal.btnLabel)}</button>
                        </form>
                        <p class="xs muted" style="margin:12px 0 0;text-align:center;">New restaurant? <button type="button" class="btn btn-ghost btn-sm" data-auth-tab="signup" style="padding:0 4px;color:var(--accent);">Create Restaurant Account</button></p>`
                : `<div class="alerts-banner" style="background:var(--amber-soft);border-color:#f3cf80;margin:0 0 14px;">
                    <div class="small fw-600" style="color:var(--amber);">Supabase is not connected on this device yet.</div>
                    <div class="xs muted" style="margin-top:4px;">Connect your Supabase project to enable sign-in.</div>
                  </div>
                  <button type="button" class="btn btn-dark btn-lg" style="width:100%;" id="lock-open-config">Configure Supabase</button>`
            }
          `}
        </div>
      </section>
    `;

    mainEl.querySelectorAll('[data-auth-tab]').forEach((btn) => {
      btn.addEventListener('click', () => {
        ui.loginTab = btn.dataset.authTab;
        ui.loginError = '';
        ui.loginNotice = '';
        renderStaffLoginPage(mainEl, cs, route);
      });
    });

    mainEl.querySelectorAll('[data-role-tab]').forEach((btn) => {
      btn.addEventListener('click', () => {
        ui.loginRoleHint = btn.dataset.roleTab;
        if (!LOGIN_PORTALS[ui.loginRoleHint]?.allowSignup && ui.loginTab === 'signup') {
          ui.loginTab = 'signin';
        }
        ui.loginError = '';
        ui.loginNotice = '';
        renderStaffLoginPage(mainEl, cs, route);
      });
    });

    const suToggle = mainEl.querySelector('#su-pw-toggle');
    const suPw = mainEl.querySelector('#su-password');
    const suConf = mainEl.querySelector('#su-confirm');
    if (suToggle && suPw) {
      suToggle.addEventListener('click', () => {
        const showing = suPw.type === 'text';
        suPw.type = showing ? 'password' : 'text';
        if (suConf) suConf.type = showing ? 'password' : 'text';
        suToggle.textContent = showing ? 'Show' : 'Hide';
      });
    }

    const copyCreatedBtn = mainEl.querySelector('#btn-copy-created-id');
    if (copyCreatedBtn && ui.createdRestaurant) {
      copyCreatedBtn.addEventListener('click', () => {
        const code = ui.createdRestaurant.restaurantCode;
        navigator.clipboard?.writeText(code)
          .then(() => toast(`Copied Restaurant ID: ${code}`, 'sage'))
          .catch(() => toast(`Restaurant ID: ${code}`));
      });
    }

    const enterNewBtn = mainEl.querySelector('#btn-enter-new-rest');
    if (enterNewBtn && ui.createdRestaurant) {
      enterNewBtn.addEventListener('click', () => {
        const slug = ui.createdRestaurant.slug;
        ui.createdRestaurant = null;
        ui.redirectAfterLogin = null;
        global.CloudSync.switchRestaurant(slug, '#/admin');
      });
    }

    const gotoIdLoginBtn = mainEl.querySelector('#btn-goto-id-login');
    if (gotoIdLoginBtn && ui.createdRestaurant) {
      gotoIdLoginBtn.addEventListener('click', () => {
        ui.loginRestaurantId = ui.createdRestaurant.restaurantCode;
        ui.loginRoleHint = 'restaurant';
        ui.loginTab = 'signin';
        ui.createdRestaurant = null;
        ui.loginNotice = `Enter your password to sign in with ${ui.loginRestaurantId}.`;
        renderStaffLoginPage(mainEl, cs, route);
      });
    }

    const signupForm = mainEl.querySelector('#lock-signup-form');
    if (signupForm) {
      signupForm.addEventListener('submit', async (e) => {
        e.preventDefault();
        ui.loginError = '';
        ui.loginNotice = '';
        const fd = new FormData(signupForm);
        const restaurantName = String(fd.get('restaurantName') || '').trim();
        const ownerName = String(fd.get('ownerName') || '').trim();
        const email = String(fd.get('email') || '').trim();
        const password = String(fd.get('password') || '');
        const confirm = String(fd.get('confirm') || '');

        if (restaurantName.length < 2) {
          ui.loginError = 'Enter a valid restaurant name.';
          renderStaffLoginPage(mainEl, cs, route);
          return;
        }
        if (password.length < 6) {
          ui.loginError = 'Password must be at least 6 characters.';
          renderStaffLoginPage(mainEl, cs, route);
          return;
        }
        if (password !== confirm) {
          ui.loginError = 'Passwords do not match.';
          renderStaffLoginPage(mainEl, cs, route);
          return;
        }

        const btn = signupForm.querySelector('button[type="submit"]');
        try {
          btn.disabled = true;
          btn.textContent = 'Creating restaurant…';
          const created = await global.CloudSync.registerClientRestaurant({
            restaurantName,
            ownerName,
            email,
            password
          });
          ui.createdRestaurant = created;
          ui.loginRestaurantId = created.restaurantCode;
          ui.loginTab = 'signin';
          toast(`Restaurant created! Your ID: ${created.restaurantCode}`, 'sage');
          renderStaffLoginPage(mainEl, global.CloudSync.getStatus(), route);
        } catch (err) {
          ui.loginError = err?.message || 'Could not create restaurant account.';
          renderStaffLoginPage(mainEl, cs, route);
        }
      });
    }

    const pwToggle = mainEl.querySelector('#lock-pw-toggle');
    const pwInput = mainEl.querySelector('#lock-password');
    if (pwToggle && pwInput) {
      pwToggle.addEventListener('click', () => {
        const showing = pwInput.type === 'text';
        pwInput.type = showing ? 'password' : 'text';
        pwToggle.textContent = showing ? 'Show' : 'Hide';
      });
    }

    const forgotBtn = mainEl.querySelector('#lock-forgot-btn');
    if (forgotBtn) {
      forgotBtn.addEventListener('click', async () => {
        const email = mainEl.querySelector('#lock-email')?.value.trim() || '';
        if (!email) {
          ui.loginError = 'Enter your email address above first, then click Forgot password?';
          ui.loginNotice = '';
          renderStaffLoginPage(mainEl, cs, route);
          return;
        }
        try {
          await global.CloudSync.resetStaffPassword(email);
          ui.loginError = '';
          ui.loginNotice = `Password reset link sent to ${email}. Check your inbox.`;
          renderStaffLoginPage(mainEl, cs, route);
        } catch (err) {
          ui.loginError = err?.message || 'Could not send reset email.';
          ui.loginNotice = '';
          renderStaffLoginPage(mainEl, cs, route);
        }
      });
    }

    const loginForm = mainEl.querySelector('#lock-login-form');
    if (loginForm) {
      loginForm.addEventListener('submit', async (e) => {
        e.preventDefault();
        ui.loginError = '';
        ui.loginNotice = '';
        const fd = new FormData(loginForm);
        const btn = loginForm.querySelector('button[type="submit"]');
        try {
          btn.disabled = true;
          btn.textContent = 'Signing in…';
          if (portalKey === 'restaurant') {
            const restCode = String(fd.get('restaurantCode') || '').trim().toUpperCase();
            ui.loginRestaurantId = restCode;
            const info = await global.CloudSync.signInRestaurantByCode(restCode, String(fd.get('password') || ''));
            toast(`Signed in to ${info.name || restCode}!`, 'sage');
          } else {
            await global.CloudSync.signInStaff(String(fd.get('email') || ''), String(fd.get('password') || ''));
            toast('Signed in — opening Platform Admin…', 'sage');
          }
        } catch (err) {
          ui.loginError = err?.message || 'Invalid credentials.';
          btn.disabled = false;
          btn.textContent = portal.btnLabel;
          renderStaffLoginPage(mainEl, cs, route);
        }
      });
    }

    const copyUidBtn = mainEl.querySelector('#lock-copy-uid');
    if (copyUidBtn) {
      copyUidBtn.addEventListener('click', () => {
        navigator.clipboard?.writeText(cs.user?.uid || '')
          .then(() => toast('Copied User UID', 'sage'));
      });
    }

    const goMyRestBtn = mainEl.querySelector('#lock-go-my-rest');
    if (goMyRestBtn && cs.myRestaurantSlug) {
      goMyRestBtn.addEventListener('click', () => {
        global.CloudSync.switchRestaurant(cs.myRestaurantSlug, '#/admin');
      });
    }

    const outBtn = mainEl.querySelector('#lock-signout-btn');
    if (outBtn) {
      outBtn.addEventListener('click', async () => {
        ui.loginError = '';
        ui.loginNotice = '';
        await global.CloudSync.signOutStaff();
        toast('Signed out');
      });
    }

    const cfgBtn = mainEl.querySelector('#lock-open-config');
    if (cfgBtn) {
      cfgBtn.addEventListener('click', () => {
        ui.cloudModalOpen = true;
        renderCloudModal();
      });
    }
  }

  function renderPasswordRecoveryPage(mainEl, cs) {
    const state = Store.getState();
    const backHref = `#/table/${Store.esc(state.tables[0]?.code || 'T-01')}`;
    mainEl.className = 'main';
    mainEl.innerHTML = `
      <div class="card" style="max-width:440px;margin:48px auto;padding:28px 26px;box-shadow:var(--shadow-lg);">
        <div style="text-align:center;margin-bottom:20px;">
          <div style="width:54px;height:54px;border-radius:16px;background:var(--ink);color:var(--bg);display:grid;place-items:center;font-size:1.5rem;margin:0 auto 12px;">🔑</div>
          <h1 style="font-family:var(--font-display);font-size:1.6rem;margin:0 0 6px;">Set New Password</h1>
          <p class="small muted" style="margin:0;">Choose a new password for <strong>${Store.esc(cs.user?.email || 'your staff account')}</strong>.</p>
        </div>

        ${ui.loginError ? `<div class="alerts-banner" style="margin:0 0 14px;padding:10px 12px;"><span class="small fw-600" style="color:var(--danger);">${Store.esc(ui.loginError)}</span></div>` : ''}

        ${cs.mode === 'connecting'
          ? `<div style="text-align:center;padding:16px;"><span class="badge badge-amber">Verifying reset link…</span></div>`
          : !cs.user || cs.user.isAnonymous
            ? `<div class="alerts-banner" style="background:var(--amber-soft);border-color:#f3cf80;margin:0 0 14px;">
                <div class="small fw-600" style="color:var(--amber);">Reset link expired or already used.</div>
                <div class="xs muted" style="margin-top:4px;">Request a fresh password reset link from the Staff Login page.</div>
              </div>
              <a href="#/login" class="btn btn-dark btn-lg" style="width:100%;" id="rec-go-login">Back to Staff Login</a>`
            : `<form id="recovery-form" class="flex-col gap-3">
                <div class="field">
                  <label for="rec-pw1">New Password</label>
                  <div class="pw-wrap">
                    <input id="rec-pw1" class="input" type="password" name="pw1" minlength="6" placeholder="At least 6 characters" required autocomplete="new-password" />
                    <button type="button" class="pw-toggle" id="rec-pw-toggle">Show</button>
                  </div>
                </div>
                <div class="field">
                  <label for="rec-pw2">Confirm New Password</label>
                  <input id="rec-pw2" class="input" type="password" name="pw2" minlength="6" placeholder="Re-enter new password" required autocomplete="new-password" />
                </div>
                <button type="submit" class="btn btn-primary btn-lg" style="width:100%;margin-top:6px;">Save New Password →</button>
              </form>`
        }

        <div style="text-align:center;margin-top:16px;padding-top:12px;border-top:1px dashed var(--line);">
          <a href="${backHref}" class="btn btn-ghost btn-sm" id="rec-cancel">Cancel &amp; Back to Menu</a>
        </div>
      </div>
    `;

    const toggle = mainEl.querySelector('#rec-pw-toggle');
    const pw1 = mainEl.querySelector('#rec-pw1');
    const pw2 = mainEl.querySelector('#rec-pw2');
    if (toggle && pw1) {
      toggle.addEventListener('click', () => {
        const show = pw1.type === 'password';
        pw1.type = show ? 'text' : 'password';
        if (pw2) pw2.type = show ? 'text' : 'password';
        toggle.textContent = show ? 'Hide' : 'Show';
      });
    }

    const cancel = mainEl.querySelector('#rec-cancel');
    if (cancel) cancel.addEventListener('click', () => { global.CloudSync.clearPasswordRecovery(); });

    const goLogin = mainEl.querySelector('#rec-go-login');
    if (goLogin) goLogin.addEventListener('click', () => { global.CloudSync.clearPasswordRecovery(); });

    const form = mainEl.querySelector('#recovery-form');
    if (form) {
      form.addEventListener('submit', async (e) => {
        e.preventDefault();
        ui.loginError = '';
        const v1 = String(pw1?.value || '');
        const v2 = String(pw2?.value || '');
        if (v1.length < 6) {
          ui.loginError = 'Password must be at least 6 characters.';
          renderPasswordRecoveryPage(mainEl, cs);
          return;
        }
        if (v1 !== v2) {
          ui.loginError = 'Passwords do not match. Please try again.';
          renderPasswordRecoveryPage(mainEl, cs);
          return;
        }
        const btn = form.querySelector('button[type="submit"]');
        try {
          btn.disabled = true;
          btn.textContent = 'Saving…';
          await global.CloudSync.updateStaffPassword(v1);
          ui.loginError = '';
          toast('Password updated successfully!', 'sage');
          window.location.hash = cs.staff ? (cs.staff.role === 'kitchen' ? '#/kitchen' : '#/admin') : '#/login';
        } catch (err) {
          ui.loginError = err?.message || 'Failed to update password.';
          renderPasswordRecoveryPage(mainEl, cs);
        }
      });
    }
  }

  function applyBranding(settings) {
    const name = settings.restaurantName || 'Saffron & Ember';
    const logoUrl = settings.logoUrl || '';
    const accent = settings.accent || '#c84b31';

    document.documentElement.style.setProperty('--accent', accent);
    document.title = `${name} — Dine-In Table Ordering`;

    const nameEl = document.getElementById('nav-brand-name');
    if (nameEl) nameEl.textContent = name;

    const markEl = document.getElementById('brand-initial');
    if (markEl) {
      const nextKey = (logoUrl && (logoUrl.startsWith('http') || logoUrl.startsWith('data:image/'))) ? `img:${logoUrl}` : `char:${name.charAt(0).toUpperCase()}`;
      if (markEl.dataset.logoKey !== nextKey) {
        markEl.dataset.logoKey = nextKey;
        if (nextKey.startsWith('img:')) {
          markEl.innerHTML = `<img src="${Store.esc(logoUrl)}" alt="${Store.esc(name)} logo" />`;
        } else {
          markEl.textContent = name.charAt(0).toUpperCase();
        }
      }
    }

    // Update browser tab favicon dynamically only when URL actually changes
    let fav = document.querySelector('link[rel="icon"]');
    if (logoUrl && (logoUrl.startsWith('http') || logoUrl.startsWith('data:image/'))) {
      if (!fav) {
        fav = document.createElement('link');
        fav.rel = 'icon';
        document.head.appendChild(fav);
      }
      if (fav.getAttribute('href') !== logoUrl) fav.setAttribute('href', logoUrl);
    }
  }

  function render() {
    const appEl = document.getElementById('app');
    const mainEl = document.getElementById('main-view');
    const state = Store.getState();
    const route = parseRoute();
    const cs = global.CloudSync ? global.CloudSync.getStatus() : { mode: 'local', staff: null };

    applyBranding(state.settings);

    // Always prioritize Password Recovery screen when coming from a Supabase reset email link
    if (cs.passwordRecovery || route.view === 'recovery') {
      document.getElementById('nav-brand-name').textContent = state.settings.restaurantName;
      document.getElementById('brand-initial').textContent = (state.settings.restaurantName || 'S').charAt(0).toUpperCase();
      const brandSub = document.querySelector('.brand-sub');
      if (brandSub) brandSub.textContent = 'Reset Password';
      const navEl = document.getElementById('nav-tabs');
      if (navEl) navEl.style.display = 'none';
      const syncPill = document.getElementById('cloud-sync-btn');
      if (syncPill) syncPill.style.display = 'none';
      ['guest-cart-pill', 'guest-table-pill', 'guest-settings-btn', 'staff-signout-btn'].forEach((id) => {
        const el = document.getElementById(id); if (el) el.remove();
      });
      appEl.dataset.view = 'recovery';
      renderPasswordRecoveryPage(mainEl, cs);
      return;
    }

    const newOrdersCount = state.orders.filter((o) => !o.paid && !o.cancelled && o.status === 'placed').length;
    const uniqueAlerts = new Set(state.alerts.filter((a) => !a.resolved).map((a) => `${a.tableId}__${a.type}`));
    const alertsCount = uniqueAlerts.size;
    const kdsBadge = newOrdersCount + alertsCount;


    const firstTable = state.tables[0]?.code || 'T-01';
    const customerHref = route.view === 'customer' ? window.location.hash || `#/table/${route.tableCode}` : `#/table/${firstTable}`;

    const isGuest = route.view === 'customer';
    const isLoginRoute = route.view === 'login';
    const isSuperAdminRoute = route.view === 'superadmin';
    const isSuperAdmin = Boolean(cs.isSuperAdmin);
    const isStaffAuthed = Boolean(cs.staff && (cs.staff.role === 'owner' || cs.staff.role === 'admin' || cs.staff.role === 'kitchen'));
    const isAdminAuthed = Boolean(isSuperAdmin || (cs.staff && (cs.staff.role === 'owner' || cs.staff.role === 'admin')));
    const pendingReqCount = (isAdminAuthed && Array.isArray(cs.staffRequests)) ? cs.staffRequests.length : 0;

    // Super Admin gate
    if (isSuperAdminRoute && !isSuperAdmin) {
      if (isStaffAuthed) {
        toast('Super Admin access required.', 'accent');
        window.location.hash = isAdminAuthed ? '#/admin' : '#/kitchen';
        return;
      }
      ui.redirectAfterLogin = '#/superadmin';
    }

    // Auto-redirect after sign-in on #/login (wait if showing newly generated Restaurant ID card!)
    if (isLoginRoute && isStaffAuthed && !ui.createdRestaurant) {
      let target = ui.redirectAfterLogin;
      if (!target) {
        if (ui.loginRoleHint === 'platform') {
          if (isSuperAdmin) {
            target = '#/superadmin';
          } else if (isAdminAuthed) {
            target = '#/admin';
            toast('Not a Platform Admin — opened your Restaurant Dashboard.', 'accent');
          } else {
            target = '#/kitchen';
            toast('Not a Platform Admin — opened Kitchen Board.', 'accent');
          }
        } else {
          target = isAdminAuthed ? '#/admin' : '#/kitchen';
        }
      }
      ui.redirectAfterLogin = null;
      window.location.hash = target;
      return;
    }

    // #10 Strict role isolation: kitchen staff cannot open Table QR Studio or Admin Settings
    if (isStaffAuthed && !isAdminAuthed && (route.view === 'admin' || route.view === 'tables')) {
      toast('Only Admin can access Table QR Studio & Settings.', 'accent');
      window.location.hash = '#/kitchen';
      return;
    }

    // Redirect unauthenticated visitors hitting protected routes straight to #/login
    const staffLocked = !isGuest && !isStaffAuthed;
    if (!isGuest && !isLoginRoute && !isStaffAuthed) {
      ui.redirectAfterLogin = window.location.hash || '#/admin';
    }
    document.body.classList.toggle('staff-mode', !isGuest && isStaffAuthed);
    const brandSub = document.querySelector('.brand-sub');
    if (brandSub) {
      brandSub.textContent = isGuest
        ? 'Dine-In Table Menu'
        : staffLocked
          ? 'Platform Admin & Restaurant Login'
          : isSuperAdmin
            ? '⚡ Platform Admin'
            : isAdminAuthed
              ? 'Restaurant Owner'
              : 'Kitchen Staff';
    }

    const cachedPub = isGuest && global.CustomerView?.getCachedTable ? global.CustomerView.getCachedTable(route.tableCode) : null;
    const activeTable = isGuest ? (cachedPub || Store.getTableByCode(route.tableCode) || {
      code: route.tableCode,
      name: route.tableCode ? `Table ${String(route.tableCode).replace(/^T-?0*/i, '') || route.tableCode}` : 'Table 1'
    }) : null;
    const cartItems = activeTable ? Store.getCart(activeTable.code) : [];
    const cartCount = cartItems.reduce((s, c) => s + Number(c.qty || 1), 0);

    const brandLink = document.querySelector('.brand');
    if (brandLink) brandLink.href = isGuest ? (window.location.search ? `${window.location.pathname}${window.location.search}` : (window.location.hash || '#/')) : '#/tables';

    const syncPill = document.getElementById('cloud-sync-btn');
    if (syncPill) {
      if (isGuest || staffLocked) {
        syncPill.style.display = 'none';
      } else {
        syncPill.style.display = '';
        if (cs.mode === 'cloud') {
          syncPill.innerHTML = `<span class="live-dot"></span> ${isSuperAdmin ? 'Platform Admin' : (isAdminAuthed ? 'Owner' : 'Kitchen')}`;
          syncPill.className = 'live-pill';
          syncPill.style.background = '';
          syncPill.style.color = '';
        } else if (cs.mode === 'connecting') {
          syncPill.innerHTML = `Connecting…`;
          syncPill.className = 'live-pill';
          syncPill.style.background = '';
          syncPill.style.color = '';
        } else if (cs.mode === 'error') {
          syncPill.innerHTML = `⚠ Supabase Error`;
          syncPill.className = 'live-pill';
          syncPill.style.background = 'var(--danger-soft)';
          syncPill.style.color = 'var(--danger)';
        } else {
          syncPill.innerHTML = `<span class="live-dot" style="background:var(--amber);"></span> Local Demo · Connect Supabase`;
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
    const existingGuestSettings = document.getElementById('guest-settings-btn');
    const existingStaffOut = document.getElementById('staff-signout-btn');
    const existingInstallBtn = document.getElementById('pwa-install-btn');
    if (existingGuestCart) existingGuestCart.remove();
    if (existingGuestTable) existingGuestTable.remove();
    if (existingGuestSettings) existingGuestSettings.remove();
    if (existingStaffOut) existingStaffOut.remove();
    if (existingInstallBtn) existingInstallBtn.remove();

    const tUi = (k, fb) => (global.I18N ? global.I18N.t(k) : fb);

    if (isGuest) {
      navEl.style.display = 'none';
      if (actionsEl && activeTable) {
        const authBtnHref = isStaffAuthed ? '#/admin' : '#/login';
        const authBtnIcon = isStaffAuthed ? '⚙️' : '🔒';
        const authBtnLabel = isStaffAuthed ? tUi('settings', 'Settings') : tUi('staffLogin', 'Staff Login');
        actionsEl.insertAdjacentHTML(
          'beforeend',
          `<span id="guest-table-pill" class="header-table-badge">📍 ${Store.esc(activeTable.name)}${route.scanned ? ` · ${Store.esc(activeTable.code)}` : ''}</span>
           <button type="button" id="guest-cart-pill" class="header-cart-btn">
             🛒 <span>${cartCount > 0 ? `${Store.esc(tUi('order', 'Order'))} (${cartCount})` : Store.esc(tUi('tray', 'Tray'))}</span>
           </button>
           <a href="${authBtnHref}" id="guest-settings-btn" class="header-settings-btn" title="${isStaffAuthed ? 'Open Staff Settings' : 'Staff & Admin Login'}">
             <span aria-hidden="true">${authBtnIcon}</span><span>${Store.esc(authBtnLabel)}</span>
           </a>`
        );
        actionsEl.querySelector('#guest-cart-pill').addEventListener('click', () => {
          CustomerView.openCart();
        });
      }
    } else if (staffLocked) {
      navEl.style.display = 'none';
    } else {
      navEl.style.display = '';
      navEl.innerHTML = isAdminAuthed
        ? `
          <a href="${Store.esc(customerHref)}" class="nav-tab">← Menu</a>
          <a href="#/tables" class="nav-tab ${route.view === 'tables' ? 'active' : ''}">Table QR Studio</a>
          <a href="#/kitchen" class="nav-tab ${route.view === 'kitchen' ? 'active' : ''}">
            Kitchen Board ${kdsBadge > 0 ? `<span class="nav-badge">${kdsBadge}</span>` : ''}
          </a>
          <a href="#/admin" class="nav-tab ${route.view === 'admin' ? 'active' : ''}">
            Restaurant Settings ${pendingReqCount > 0 ? `<span class="nav-badge">${pendingReqCount}</span>` : ''}
          </a>
          ${isSuperAdmin ? `<a href="#/superadmin" class="nav-tab ${route.view === 'superadmin' ? 'active' : ''}">⚡ Platform Admin</a>` : ''}
        `
        : `
          <a href="${Store.esc(customerHref)}" class="nav-tab">← Menu</a>
          <a href="#/kitchen" class="nav-tab active">
            Kitchen Board ${kdsBadge > 0 ? `<span class="nav-badge">${kdsBadge}</span>` : ''}
          </a>
        `;
      if (actionsEl) {
        if (ui.installPrompt) {
          actionsEl.insertAdjacentHTML(
            'beforeend',
            `<button type="button" id="pwa-install-btn" class="btn btn-primary btn-sm">📲 Install App</button>`
          );
          actionsEl.querySelector('#pwa-install-btn').addEventListener('click', async () => {
            try {
              ui.installPrompt.prompt();
              await ui.installPrompt.userChoice;
            } catch (_) {}
            ui.installPrompt = null;
            render();
          });
        }
        actionsEl.insertAdjacentHTML(
          'beforeend',
          `<button type="button" id="staff-signout-btn" class="btn btn-outline btn-sm">Sign Out</button>`
        );
        actionsEl.querySelector('#staff-signout-btn').addEventListener('click', async () => {
          await global.CloudSync.signOutStaff();
          window.location.hash = `#/table/${state.tables[0]?.code || 'T-01'}`;
          toast('Signed out of Staff Portal');
        });
      }
    }

    mainEl.className = `main ${route.view === 'customer' ? 'customer-mode' : ''}`;
    appEl.dataset.view = (isLoginRoute || staffLocked) ? 'login' : route.view;

    if (isLoginRoute || staffLocked) {
      renderStaffLoginPage(mainEl, cs, route);
      renderCloudModal();
      return;
    }

    // Handle unknown slug or paused SaaS subscription gracefully for diners
    if (isGuest && cs.mode === 'cloud' && cs.restaurantNotFound) {
      mainEl.innerHTML = `<div class="empty-state" style="margin-top:40px;">
        <div style="font-size:2.4rem;margin-bottom:8px;">🍽️</div>
        <h2 style="font-family:var(--font-display);margin:0 0 6px;">Restaurant not found</h2>
        <p class="small muted" style="margin:0 0 14px;">We couldn't find a menu for <strong>${Store.esc(cs.restaurantSlug)}</strong>. Please check the QR code on your table.</p>
        <a href="${Store.esc(window.location.pathname)}" class="btn btn-dark btn-sm">Go Home</a>
      </div>`;
      renderCloudModal();
      return;
    }

    if (isGuest && cs.mode === 'cloud' && cs.restaurant?.status === 'paused') {
      mainEl.innerHTML = `<div class="empty-state" style="margin-top:40px;">
        <div style="font-size:2.4rem;margin-bottom:8px;">⏸️</div>
        <h2 style="font-family:var(--font-display);margin:0 0 6px;">Service Temporarily Paused</h2>
        <p class="small muted" style="margin:0;">Online table ordering for <strong>${Store.esc(cs.restaurant.name || state.settings.restaurantName)}</strong> is temporarily paused. Please speak with our staff to place your order.</p>
      </div>`;
      renderCloudModal();
      return;
    }

    if (route.view === 'superadmin') SuperAdminView.render(mainEl);
    else if (route.view === 'customer') CustomerView.render(mainEl, route);
    else if (route.view === 'tables') TablesView.render(mainEl);
    else if (route.view === 'kitchen') KitchenView.render(mainEl);
    else if (route.view === 'admin') AdminView.render(mainEl);

    if (route.view === 'admin') {
      const hubHTML = `
        <div class="settings-hub" aria-label="Settings sections">
          <a href="#/tables" class="settings-hub-card">
            <div class="settings-hub-icon">📱</div>
            <div>
              <div class="settings-hub-title">Table QR Studio</div>
              <div class="xs muted">${state.tables.length} tables · generate &amp; print QRs</div>
            </div>
          </a>
          <a href="#/kitchen" class="settings-hub-card">
            <div class="settings-hub-icon">🍳</div>
            <div>
              <div class="settings-hub-title">Kitchen Board ${kdsBadge > 0 ? `<span class="nav-badge" style="margin-left:4px;">${kdsBadge}</span>` : ''}</div>
              <div class="xs muted">Live orders &amp; waiter / bill alerts</div>
            </div>
          </a>
          <a href="#/admin" class="settings-hub-card active">
            <div class="settings-hub-icon">⚙️</div>
            <div>
              <div class="settings-hub-title">Staff Settings ${pendingReqCount > 0 ? `<span class="nav-badge" style="margin-left:4px;">${pendingReqCount}</span>` : ''}</div>
              <div class="xs muted">Menu, prices, taxes &amp; branding</div>
            </div>
          </a>
        </div>`;
      mainEl.insertAdjacentHTML('afterbegin', hubHTML);
    }

    renderCloudModal();
  }

  // Coalesce burst updates (e.g., cloud sync + store emit) into ONE smooth paint frame
  let renderRaf = null;
  function scheduleRender() {
    if (renderRaf !== null) return;
    renderRaf = requestAnimationFrame(() => {
      renderRaf = null;
      render();
    });
  }

  window.addEventListener('hashchange', render);

  Store.subscribe((_, reason) => {
    if (reason === 'new-order') {
      const route = parseRoute();
      if (route.view !== 'customer') toast('New table order arrived in Kitchen!', 'accent');
    } else if (reason === 'alert') {
      const route = parseRoute();
      if (route.view !== 'customer') toast('New table service request!', 'accent');
    }
    scheduleRender();
  });

  setInterval(() => {
    const route = parseRoute();
    if (route.view !== 'kitchen' && route.view !== 'customer') return;
    // Never interrupt active typing or open modals/drawers during background timestamp refresh
    const activeTag = document.activeElement?.tagName;
    if (activeTag === 'INPUT' || activeTag === 'TEXTAREA' || activeTag === 'SELECT') return;
    if (document.querySelector('.overlay')) return;
    render();
  }, 30000);

  function syncTopbarHeight() {
    const bar = document.querySelector('.topbar');
    if (bar) {
      document.documentElement.style.setProperty('--topbar-h', `${Math.ceil(bar.getBoundingClientRect().height)}px`);
    }
  }

  document.addEventListener('DOMContentLoaded', () => {
    const syncBtn = document.getElementById('cloud-sync-btn');
    if (syncBtn) syncBtn.addEventListener('click', () => { ui.cloudModalOpen = true; renderCloudModal(); });

    const bar = document.querySelector('.topbar');
    if (bar && typeof ResizeObserver !== 'undefined') {
      const ro = new ResizeObserver(syncTopbarHeight);
      ro.observe(bar);
    }
    window.addEventListener('resize', syncTopbarHeight, { passive: true });

    if (global.CloudSync) {
      global.CloudSync.onStatus(() => scheduleRender());
      global.CloudSync.init();
    }
    render();
    syncTopbarHeight();
  });

  global.App = {
    render,
    toast,
    openCloudModal: () => { ui.cloudModalOpen = true; renderCloudModal(); }
  };
})(window);
