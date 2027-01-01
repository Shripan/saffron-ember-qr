/**
 * TableQR — Customer Table QR Ordering View
 */
(function (global) {
  'use strict';

  const ui = {
    category: 'All',
    diet: 'all',
    search: '',
    cartOpen: false,
    billOpen: false,
    feedbackOpen: false,
    feedbackSubmittedRating: 0,
    feedbackRating: 5,
    feedbackTags: [],
    feedbackComment: '',
    promoInput: '',
    guestNameInput: '',
    orderNoteInput: '',
    placingOrder: false,
    customItemId: null,
    customDefaultParcel: false,
    selectedTipPct: 10,
    _publicTables: {},
    _publicFetching: {}
  };

  const STATUS_META = {
    placed: { step: 1, label: 'Order Placed', desc: 'Sent directly to the kitchen.' },
    preparing: { step: 2, label: 'Preparing', desc: 'Our chefs are cooking your dishes.' },
    ready: { step: 3, label: 'Ready to Serve', desc: 'Plated and heading to your table!' },
    served: { step: 4, label: 'Served', desc: 'Enjoy your meal!' }
  };

  function getFilteredMenu(menu) {
    const q = ui.search.trim().toLowerCase();
    return menu.filter((item) => {
      if (ui.category !== 'All' && item.category !== ui.category) return false;
      if (ui.diet === 'veg' && !item.veg) return false;
      if (ui.diet === 'spicy' && !item.spicy) return false;
      if (ui.diet === 'chef' && !item.chefPick) return false;
      if (q && !(item.name.toLowerCase().includes(q) || item.description.toLowerCase().includes(q) || item.category.toLowerCase().includes(q))) return false;
      return true;
    });
  }

  function dishImageHTML(item) {
    return global.DishArt ? global.DishArt.render(item) : `<div class="dish-fallback">${Store.esc(item.emoji || '🍽️')}</div>`;
  }

  function cartQtyForDish(cart, menuId) {
    return cart.filter((c) => c.menuId === menuId).reduce((s, c) => s + c.qty, 0);
  }

  function cartSubtotal(cart) {
    return cart.reduce((s, it) => s + Store.getItemUnitPrice(it) * Number(it.qty || 1), 0);
  }

  function renderCustomer(container, ctx) {
    const t = (k) => (global.I18N ? global.I18N.t(k) : k);
    const tCat = (c) => (global.I18N ? global.I18N.cat(c) : c);
    const lang = global.I18N ? global.I18N.getLang() : 'en';
    const state = Store.getState();
    const isStoreOpen = state.settings.isOpen !== false;
    const { tableCode, sig, scanned } = ctx;
    const normCode = String(tableCode || '').trim().toUpperCase();
    const cloudStatus = global.CloudSync ? global.CloudSync.getStatus() : { mode: 'local' };
    const isCloudDiner = cloudStatus.mode === 'cloud' && !cloudStatus.staff;
    let table = Store.getTableByCode(normCode);

    // On Supabase diner mode (or for newly added tables not in local cache), look up public RPC
    if (cloudStatus.mode === 'cloud' && normCode && !ui._publicTables[normCode] && !ui._publicFetching[normCode]) {
      ui._publicFetching[normCode] = true;
      global.CloudSync.fetchPublicTable(normCode).then((pub) => {
        ui._publicFetching[normCode] = false;
        if (pub) {
          ui._publicTables[normCode] = pub;
          if (global.App && global.App.render) global.App.render();
        }
      }).catch(() => { ui._publicFetching[normCode] = false; });
    }

    if (ui._publicTables[normCode]) {
      const pub = ui._publicTables[normCode];
      table = {
        ...(table || {}),
        ...pub,
        id: pub.tableId || pub.id,
        tableId: pub.tableId || pub.id,
        token: table?.token || sig || ''
      };
    }

    // Never flash Table 1 when a specific table QR was scanned — show loading or exact code placeholder
    if (!table && normCode && scanned) {
      if (ui._publicFetching[normCode]) {
        container.innerHTML = `<div class="empty-state" style="margin-top:40px;"><h2 style="font-family:var(--font-display);margin:0 0 8px;">Opening menu for ${Store.esc(normCode)}…</h2><p class="muted">Connecting to ${Store.esc(state.settings.restaurantName)}.</p></div>`;
        return;
      }
      table = {
        id: normCode.toLowerCase(),
        tableId: normCode.toLowerCase(),
        code: normCode,
        name: `Table ${normCode.replace(/^T-?0*/i, '') || normCode}`,
        zone: 'Dine-In',
        seats: 4,
        token: sig || ''
      };
    }

    if (!table) table = state.tables[0];

    if (!table) {
      container.innerHTML = `<div class="empty-state"><h2>No tables configured yet</h2><p>Head to the Tables &amp; QR Studio tab to create your first table QR code.</p></div>`;
      return;
    }

    // Keep scanned table badge & token synced cleanly in header/session
    if (scanned && normCode) {
      try {
        sessionStorage.setItem('tableqr_active_scan', JSON.stringify({ tableCode: normCode, sig: sig || '' }));
      } catch (_) {}
    }

    const activeSig = sig || table.token || '';
    const tokenMismatch = !isCloudDiner && scanned && sig && table.token && sig !== table.token;
    const cart = Store.getCart(table.code);
    const categories = ['All', ...new Set(state.menu.map((m) => m.category))];
    const filtered = getFilteredMenu(state.menu);

    const tableOrders = state.orders.filter((o) => o.tableId === table.id && !o.paid && !o.cancelled);
    const activeOrders = tableOrders.filter((o) => o.status !== 'served');
    const subtotalOpen = tableOrders.reduce((s, o) => s + Store.calcOrderSubtotal(o), 0);
    const discOpen = tableOrders.reduce((s, o) => s + Number(o.discountAmount || 0), 0);
    const totalOpen = Store.calcTotals(subtotalOpen, discOpen).total;
    const popularIds = new Set(cloudStatus.popularDishIds || []);

    const cartCount = cart.reduce((s, c) => s + c.qty, 0);
    const cartSub = cartSubtotal(cart);

    const tableOptions = state.tables
      .map((t) => `<option value="${Store.esc(t.code)}" ${t.id === table.id ? 'selected' : ''}>${Store.esc(t.name)} (${Store.esc(t.code)} · ${Store.esc(t.zone)})</option>`)
      .join('');

    const tokenWarning = tokenMismatch
      ? `<div class="alerts-banner" style="background:var(--amber-soft);border-color:#f5c872;margin-bottom:14px;">
          <div class="flex items-center justify-between gap-2 wrap">
            <span class="small fw-600" style="color:var(--amber)">⚠️ This QR link uses an old rotated token. Ask staff for the latest printed standee, or continue in demo mode.</span>
          </div>
        </div>`
      : '';

    const myActiveAlertsRaw = state.alerts.filter((a) => a.tableId === (table.tableId || table.id) && !a.resolved);
    const myAlertByType = {};
    myActiveAlertsRaw.forEach((a) => {
      if (!myAlertByType[a.type]) myAlertByType[a.type] = { ...a, count: 1 };
      else {
        myAlertByType[a.type].count += 1;
        if (Number(a.createdAt || 0) > Number(myAlertByType[a.type].createdAt || 0)) {
          myAlertByType[a.type].createdAt = a.createdAt;
        }
      }
    });
    const myAlerts = Object.values(myAlertByType);
    const myAlertsHTML = myAlerts.length
      ? `<div class="customer-alert-strip">
          ${myAlerts.map((a) => {
            const icon = a.type === 'water' ? '💧' : a.type === 'bill' ? '🧾' : '🔔';
            const lbl = a.type === 'water' ? 'Water requested' : a.type === 'bill' ? 'Bill requested' : 'Waiter notified';
            return `
              <div class="customer-alert-row">
                <span class="small fw-600">${icon} ${lbl}${a.count > 1 ? ` <span class="badge badge-accent" style="padding:1px 6px;font-size:0.65rem;">${a.count}×</span>` : ''} <span class="xs muted" style="font-weight:500;">· ${Store.timeAgo(a.createdAt)}</span></span>
                ${a.type !== 'bill' ? `<button type="button" class="btn btn-outline btn-sm" data-act="ping-again" data-type="${Store.esc(a.type)}" style="padding:3px 10px;font-size:0.74rem;">Ping Again</button>` : ''}
              </div>`;
          }).join('')}
        </div>`
      : '';

    const trackerHTML = activeOrders.length
      ? activeOrders.map((ord) => {
          const meta = STATUS_META[ord.status] || STATUS_META.placed;
          const steps = ['Placed', 'Preparing', 'Ready', 'Served'];
          const ordSub = Store.calcOrderSubtotal(ord);
          return `
            <div class="tracker-card">
              <div class="flex items-center justify-between gap-2 wrap">
                <div>
                  <span class="badge ${ord.status === 'ready' ? 'badge-sage' : 'badge-accent'}">● ${meta.label}</span>
                  <strong style="margin-left:8px;">Order #${ord.orderNo}</strong>
                  <span class="muted small" style="margin-left:6px;">${Store.timeAgo(ord.createdAt)}</span>
                </div>
                <div class="fw-700">${Store.formatMoney(ordSub)}</div>
              </div>
              <div class="tracker-steps">
                ${steps.map((lbl, i) => {
                  const idx = i + 1;
                  const cls = idx < meta.step ? 'done' : idx === meta.step ? 'active' : '';
                  return `<div class="tracker-step ${cls}"><div class="tracker-bar"></div>${lbl}</div>`;
                }).join('')}
              </div>
              <div class="small muted">${meta.desc} · ${ord.items.map((it) => `${it.qty}× ${Store.esc(it.name)}${it.portion === 'half' ? ' (Half)' : ''}${it.isParcel ? ' (📦 Parcel)' : ''}`).join(', ')}</div>
            </div>`;
        }).join('')
      : '';

    const isAdminViewer = Boolean(cloudStatus.isSuperAdmin || (cloudStatus.staff && (cloudStatus.staff.role === 'owner' || cloudStatus.staff.role === 'admin')));
    const menuCards = filtered.length
      ? filtered.map((item) => {
          const qty = cartQtyForDish(cart, item.id);
          return `
            <article class="dish-card ${item.available ? '' : 'sold-out'}">
              <div class="dish-media">${dishImageHTML(item)}</div>
              <div class="dish-body">
                <div>
                  <div class="flex items-center gap-1 wrap" style="margin-bottom:4px;">
                    <span class="badge ${item.veg ? 'badge-sage' : 'badge-danger'}" style="padding:2px 7px;font-size:0.68rem;">${item.veg ? 'VEG' : 'NON-VEG'}</span>
                    ${popularIds.has(item.id) ? '<span class="badge badge-danger" style="padding:2px 7px;font-size:0.68rem;">🔥 Bestseller</span>' : ''}
                    ${item.chefPick ? '<span class="badge badge-amber" style="padding:2px 7px;font-size:0.68rem;">★ House Special</span>' : ''}
                    ${item.spicy ? '<span class="badge badge-accent" style="padding:2px 7px;font-size:0.68rem;">🌶 Spicy</span>' : ''}
                  </div>
                  <h3 class="dish-title">${Store.esc(item.name)}</h3>
                  <p class="dish-desc">${Store.esc(item.description)}</p>
                </div>
                <div class="dish-meta">
                  <div>
                    <div class="dish-price">${Store.formatMoney(item.price)}${item.halfAvailable && item.halfPrice != null ? ` <span class="xs muted" style="font-weight:600;">· Half ${Store.formatMoney(item.halfPrice)}</span>` : ''}</div>
                    <div class="xs muted">${Store.esc(item.prepTime || '12 min')}</div>
                  </div>
                  ${!item.available
                    ? `<span class="badge badge-neutral">${Store.esc(t('soldOut'))}</span>`
                    : `<div class="flex items-center gap-1 wrap" style="justify-content:flex-end;">
                        ${qty > 0
                          ? `<div class="qty-stepper">
                              <button data-act="dec" data-id="${Store.esc(item.id)}" aria-label="Decrease">−</button>
                              <span>${qty}</span>
                              <button data-act="customize" data-id="${Store.esc(item.id)}" aria-label="Add another">+</button>
                            </div>`
                          : `<button class="btn btn-outline btn-sm" data-act="customize" data-id="${Store.esc(item.id)}" ${isStoreOpen ? '' : 'disabled'}>${Store.esc(t('add'))}</button>`
                        }
                        <button class="btn btn-sm" style="background:var(--amber-soft);color:var(--amber);border:1px solid #f0cb7a;" data-act="customize-parcel" data-id="${Store.esc(item.id)}" ${isStoreOpen ? '' : 'disabled'} title="Order ${Store.esc(item.name)} as Parcel (+${Store.formatMoney(state.settings.parcelCharge ?? 20)})">📦 ${Store.esc(t('parcel'))}</button>
                      </div>`
                  }
                </div>
              </div>
            </article>`;
        }).join('')
      : state.menu.length === 0
        ? `<div class="empty-state" style="grid-column:1/-1;">
            <div style="font-size:2rem;margin-bottom:6px;">🍽️</div>
            <h3 style="font-family:var(--font-display);margin:0 0 6px;">${isAdminViewer ? 'Your menu has no dishes yet' : 'Menu is being updated'}</h3>
            <p class="small muted" style="margin:0${isAdminViewer ? ' 0 14px' : ''};">${isAdminViewer ? 'Add your first dish with photo, category, full & half prices to publish it live to every table QR.' : 'Please check back in a moment or ask our staff for today\'s menu.'}</p>
            ${isAdminViewer ? `<button type="button" class="btn btn-primary" data-act="admin-add-dish">+ Add Dish to Menu</button>` : ''}
          </div>`
        : `<div class="empty-state" style="grid-column:1/-1;"><p>No dishes match your filter. Try clearing your search.</p></div>`;

    const floatingBar = cartCount > 0
      ? `<div class="cart-bar-wrap">
          <div class="cart-bar">
            <div class="flex items-center gap-2">
              <span class="cart-count-pill">${cartCount}</span>
              <div>
                <div class="fw-700" style="font-size:0.95rem;">${Store.formatMoney(cartSub)}</div>
                <div class="xs" style="color:rgba(250,246,240,0.72);">For ${Store.esc(table.name)} (${Store.esc(table.code)})</div>
              </div>
            </div>
            <button class="btn btn-primary" data-act="open-cart">${Store.esc(t('viewOrder'))} →</button>
          </div>
        </div>`
      : '';

    const pickerBar = scanned
      ? `<div class="scanned-table-bar">
          <div class="flex items-center gap-2 wrap">
            <span class="badge badge-sage">✓ ${Store.esc(t('qrConnected'))}</span>
            <div>
              <div class="scanned-table-num">${Store.esc(t('orderingFor'))} ${Store.esc(table.name)} <span class="mono xs muted" style="font-weight:600;">(${Store.esc(table.code)})</span></div>
              <div class="xs" style="color:var(--sage);">${Store.esc(table.zone)} · ${Store.esc(t('goesTo'))} ${Store.esc(table.name)}</div>
            </div>
          </div>
          <span class="badge badge-dark">${Store.esc(table.code)}</span>
        </div>`
      : `<div class="table-picker-bar">
          <div class="flex items-center gap-2 wrap">
            <span class="badge badge-accent">${Store.esc(t('dineIn'))}</span>
            <span class="small fw-600">${Store.esc(t('selectTable'))}</span>
          </div>
          <select class="select" id="cust-table-switch" aria-label="Choose your table" style="width:auto;padding:7px 12px;font-size:0.84rem;border-radius:99px;font-weight:600;">
            ${tableOptions}
          </select>
        </div>`;

    const closedBanner = !isStoreOpen
      ? `<div class="alerts-banner" style="background:var(--danger-soft);border-color:#fca5a5;margin-bottom:16px;">
          <div class="flex items-center gap-2 wrap">
            <span class="badge badge-danger">● ${Store.esc(t('ordersPaused'))}</span>
            <span class="small fw-600" style="color:var(--danger);">${Store.esc(state.settings.closedMessage || 'We are currently closed or paused for new orders.')}</span>
          </div>
        </div>`
      : '';

    const signatureDishes = state.menu.filter((m) => m.chefPick && m.available).slice(0, 12);
    const showFeatured = !ui.search.trim() && ui.category === 'All' && ui.diet === 'all' && signatureDishes.length > 0;
    const featuredHTML = showFeatured
      ? `<section class="featured-section">
          <div class="section-eyebrow">${Store.esc(t('chefsSelection'))}</div>
          <h2 class="section-heading">${Store.esc(t('signatures'))}</h2>
          <div class="featured-strip">
            ${signatureDishes.map((item) => {
              const q = cartQtyForDish(cart, item.id);
              return `
                <article class="featured-card">
                  <div class="featured-art">${dishImageHTML(item)}</div>
                  <div class="featured-body">
                    <div>
                      <div class="flex items-center gap-1" style="margin-bottom:4px;">
                        <span class="badge ${item.veg ? 'badge-sage' : 'badge-danger'}" style="padding:2px 6px;font-size:0.65rem;">${item.veg ? 'VEG' : 'NON-VEG'}</span>
                        ${item.spicy ? '<span class="badge badge-accent" style="padding:2px 6px;font-size:0.65rem;">🌶</span>' : ''}
                      </div>
                      <h3 class="featured-title">${Store.esc(item.name)}</h3>
                    </div>
                    <div class="flex items-center justify-between gap-2">
                      <div>
                        <span class="fw-700">${Store.formatMoney(item.price)}</span>
                        ${item.halfAvailable && item.halfPrice != null ? `<div class="xs muted">Half ${Store.formatMoney(item.halfPrice)}</div>` : ''}
                      </div>
                      <div class="flex gap-1">
                        <button class="btn btn-sm" style="background:var(--amber-soft);color:var(--amber);border:1px solid #f0cb7a;padding:5px 8px;" data-act="customize-parcel" data-id="${Store.esc(item.id)}" title="Order as Parcel">📦</button>
                        ${q > 0
                          ? `<button class="btn btn-dark btn-sm" data-act="customize" data-id="${Store.esc(item.id)}">${q} +</button>`
                          : `<button class="btn btn-primary btn-sm" data-act="customize" data-id="${Store.esc(item.id)}">+ Add</button>`
                        }
                      </div>
                    </div>
                  </div>
                </article>`;
            }).join('')}
          </div>
        </section>`
      : '';

    const footerExtras = [
      state.settings.openingHours || 'Open daily 11:30 AM – 11:00 PM',
      state.settings.phone ? `📞 ${state.settings.phone}` : '',
      state.settings.address ? `📍 ${state.settings.address}` : ''
    ].filter(Boolean).map((x) => Store.esc(x)).join(' · ');

    const ps = (global.CloudSync && global.CloudSync.getStatus().platformSettings) || { name: 'Dine Flow', logoUrl: '' };
    const pLogo = ps.logoUrl && (ps.logoUrl.startsWith('http') || ps.logoUrl.startsWith('data:image/')) ? ps.logoUrl : '';
    const footerHTML = `
      <footer class="site-footer">
        <div>
          <strong style="color:var(--ink);font-family:var(--font-display);">${Store.esc(state.settings.restaurantName)}</strong>
          <span class="muted"> · ${footerExtras}</span>
        </div>
        <div class="xs muted" style="display:inline-flex;align-items:center;gap:6px;">
          ${pLogo ? `<img src="${Store.esc(pLogo)}" alt="${Store.esc(ps.name || 'Dine Flow')}" style="width:16px;height:16px;border-radius:4px;object-fit:cover;" />` : ''}
          <span>Powered by <strong style="color:var(--ink);">${Store.esc(ps.name || 'Dine Flow')}</strong></span>
        </div>
      </footer>`;

    container.innerHTML = `
      ${pickerBar}

      ${closedBanner}

      ${tokenWarning}

      <section class="customer-banner">
        <div class="flex items-center justify-between gap-2 wrap" style="margin-bottom:12px;">
          <div class="table-pill-hero" style="margin-bottom:0;">
            <span>📍 ${Store.esc(table.name)}</span>
            <span style="opacity:0.5">•</span>
            <span>${Store.esc(table.zone)}</span>
            <span style="opacity:0.5">•</span>
            <span class="mono">${Store.esc(table.code)}</span>
          </div>
          <div class="flex gap-1" role="group" aria-label="Menu language" style="position:relative;z-index:2;background:rgba(255,255,255,0.12);padding:3px;border-radius:99px;border:1px solid rgba(255,255,255,0.2);">
            ${[['en', 'EN'], ['hi', 'हिंदी'], ['bn', 'বাংলা']].map(([code, lbl]) => `
              <button type="button" data-lang="${code}" style="border:0;padding:4px 10px;border-radius:99px;font-size:0.74rem;font-weight:700;background:${lang === code ? '#faf6f0' : 'transparent'};color:${lang === code ? '#1f1814' : '#faf6f0'};">${lbl}</button>
            `).join('')}
          </div>
        </div>
        <h1>${Store.esc(state.settings.restaurantName)}</h1>
        <p>${Store.esc(state.settings.tagline)} — browse our seasonal menu, customize every dish, and send your order straight to the kitchen from ${Store.esc(table.name)}.</p>
        <div class="banner-actions">
          <button class="chip-action highlight" data-act="call-waiter">🔔 ${Store.esc(t('callWaiter'))}</button>
          <button class="chip-action" data-act="request-water">💧 ${Store.esc(t('requestWater'))}</button>
          <button class="chip-action" data-act="open-bill">
            🧾 ${tableOrders.length ? `${Store.esc(t('myBill'))} · ${Store.formatMoney(totalOpen)}` : Store.esc(t('requestBill'))}
          </button>
          <button class="chip-action" data-act="open-feedback">⭐ ${Store.esc(t('rateMeal'))}</button>
        </div>
      </section>

      ${state.settings.specialBanner ? `
        <div class="card" style="padding:11px 16px;margin-bottom:16px;background:linear-gradient(90deg,var(--amber-soft),var(--accent-soft));border-color:#f0cb7a;display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap;">
          <div class="small fw-700" style="color:var(--ink);">✨ Today's Special: <span style="font-weight:600;">${Store.esc(state.settings.specialBanner)}</span></div>
          ${state.settings.promoCode && Number(state.settings.promoDiscountPct) > 0
            ? `<span class="badge badge-dark mono">Code: ${Store.esc(state.settings.promoCode)} · ${state.settings.promoDiscountPct}% OFF</span>`
            : ''
          }
        </div>` : (state.settings.promoCode && Number(state.settings.promoDiscountPct) > 0 ? `
        <div class="card" style="padding:10px 16px;margin-bottom:16px;background:var(--sage-soft);border-color:#9ec9b4;display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap;">
          <span class="small fw-600" style="color:var(--sage);">🎁 Use code <strong class="mono">${Store.esc(state.settings.promoCode)}</strong> for <strong>${state.settings.promoDiscountPct}% OFF</strong>${Number(state.settings.promoMinOrder) > 0 ? ` on orders above ${Store.formatMoney(state.settings.promoMinOrder)}` : ''}!</span>
          ${Number(state.settings.freeParcelOver) > 0 ? `<span class="badge badge-sage">Free Parcel over ${Store.formatMoney(state.settings.freeParcelOver)}</span>` : ''}
        </div>` : '')}

      ${myAlertsHTML}

      ${trackerHTML}

      ${featuredHTML}

      <div class="menu-toolbar">
        <div class="search-row">
          <div class="search-box">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><circle cx="11" cy="11" r="8"/><path d="m21 21-4.3-4.3"/></svg>
            <input class="input" id="cust-search" type="search" placeholder="${Store.esc(t('searchPlaceholder'))}" value="${Store.esc(ui.search)}" />
          </div>
          <div class="flex gap-1 wrap">
            ${[['all', t('all')], ['veg', t('veg')], ['spicy', t('spicy')], ['chef', t('chefs')]].map(([k, lbl]) =>
              `<button class="filter-pill ${ui.diet === k ? 'active' : ''}" data-diet="${k}">${Store.esc(lbl)}</button>`
            ).join('')}
            ${isAdminViewer ? `<button type="button" class="btn btn-primary btn-sm" data-act="admin-add-dish" style="flex-shrink:0;">+ Add Dish</button>` : ''}
          </div>
        </div>
        <div class="pill-row">
          ${categories.map((cat) =>
            `<button class="filter-pill ${ui.category === cat ? 'active' : ''}" data-cat="${Store.esc(cat)}">${Store.esc(tCat(cat))}</button>`
          ).join('')}
        </div>
      </div>

      <section class="menu-grid">${menuCards}</section>

      ${footerHTML}

      ${floatingBar}
      ${ui.customItemId ? renderCustomizeModal(state, table, ui.customItemId) : ''}
      ${ui.cartOpen ? renderCartDrawer(state, table, cart) : ''}
      ${ui.billOpen ? renderBillModal(state, table, tableOrders) : ''}
      ${ui.feedbackOpen ? renderFeedbackModal(state, table) : ''}
    `;

    bindCustomerEvents(container, table, ctx, activeSig, isCloudDiner);
  }

  function renderCustomizeModal(state, table, menuId) {
    const item = state.menu.find((m) => m.id === menuId);
    if (!item) return '';
    const addons = item.addons || [];
    const parcelFee = Number(state.settings.parcelCharge ?? 20);
    const defaultParcel = Boolean(ui.customDefaultParcel);
    const initialUnit = Number(item.price) + (defaultParcel ? parcelFee : 0);
    return `
      <div class="overlay" data-overlay="customize">
        <div class="modal" role="dialog" aria-modal="true">
          <div class="modal-head">
            <h2 class="modal-title">${Store.esc(item.name)}</h2>
            <button class="btn btn-ghost btn-icon" data-act="close-modals" aria-label="Close">✕</button>
          </div>
          <form id="customize-form">
            <div class="modal-body flex-col gap-3">
              <div class="flex gap-3 items-center">
                <div class="dish-media" style="width:88px;height:88px;">${dishImageHTML(item)}</div>
                <div>
                  <div class="fw-700" style="font-size:1.1rem;">${Store.formatMoney(item.price)}${item.halfAvailable && item.halfPrice != null ? ` <span class="small muted" style="font-weight:600;">· Half ${Store.formatMoney(item.halfPrice)}</span>` : ''}</div>
                  <p class="small muted" style="margin:4px 0 0;">${Store.esc(item.description)}</p>
                </div>
              </div>

              ${item.halfAvailable && item.halfPrice != null ? `
                <div class="field">
                  <label>Portion Size</label>
                  <div class="flex gap-2 wrap">
                    <label style="text-transform:none;font-weight:600;display:inline-flex;align-items:center;gap:6px;padding:8px 13px;border:1.5px solid var(--line-strong);border-radius:12px;cursor:pointer;flex:1;justify-content:center;">
                      <input type="radio" name="portion" value="full" checked />
                      Full · ${Store.formatMoney(item.price)}
                    </label>
                    <label style="text-transform:none;font-weight:600;display:inline-flex;align-items:center;gap:6px;padding:8px 13px;border:1.5px solid #93c5fd;background:var(--blue-soft);color:var(--blue);border-radius:12px;cursor:pointer;flex:1;justify-content:center;">
                      <input type="radio" name="portion" value="half" />
                      Half · ${Store.formatMoney(item.halfPrice)}
                    </label>
                  </div>
                </div>` : `<input type="hidden" name="portion" value="full" />`}

              <div class="field">
                <label>Serving Option</label>
                <div class="flex gap-2 wrap">
                  <label style="text-transform:none;font-weight:600;display:inline-flex;align-items:center;gap:6px;padding:8px 13px;border:1.5px solid var(--line-strong);border-radius:12px;cursor:pointer;flex:1;justify-content:center;">
                    <input type="radio" name="serveMode" value="dinein" ${defaultParcel ? '' : 'checked'} />
                    🍽️ Dine-In
                  </label>
                  <label style="text-transform:none;font-weight:600;display:inline-flex;align-items:center;gap:6px;padding:8px 13px;border:1.5px solid #f0cb7a;background:var(--amber-soft);color:var(--amber);border-radius:12px;cursor:pointer;flex:1;justify-content:center;">
                    <input type="radio" name="serveMode" value="parcel" ${defaultParcel ? 'checked' : ''} />
                    📦 Parcel ${parcelFee > 0 ? `(+${Store.formatMoney(parcelFee)})` : '(Free)'}
                  </label>
                </div>
              </div>

              ${item.category !== 'Drinks' && item.category !== 'Desserts' ? `
                <div class="field">
                  <label>Spice Level</label>
                  <div class="flex gap-2 wrap">
                    ${['Mild', 'Medium', 'Spicy'].map((lvl, idx) => `
                      <label style="text-transform:none;font-weight:600;display:inline-flex;align-items:center;gap:6px;padding:7px 12px;border:1px solid var(--line-strong);border-radius:99px;cursor:pointer;">
                        <input type="radio" name="spice" value="${lvl}" ${((item.spicy && lvl === 'Spicy') || (!item.spicy && idx === 0)) ? 'checked' : ''} />
                        ${lvl}
                      </label>
                    `).join('')}
                  </div>
                </div>` : `<input type="hidden" name="spice" value="Standard" />`}

              ${addons.length ? `
                <div class="field">
                  <label>Optional Add-ons</label>
                  <div class="flex-col gap-2">
                    ${addons.map((ad, i) => `
                      <label class="flex items-center justify-between" style="text-transform:none;font-weight:500;padding:9px 12px;border:1px solid var(--line);border-radius:10px;cursor:pointer;">
                        <span class="flex items-center gap-2">
                          <input type="checkbox" name="addon" value="${i}" />
                          <span>${Store.esc(ad.name)}</span>
                        </span>
                        <span class="fw-600">+${Store.formatMoney(ad.price)}</span>
                      </label>
                    `).join('')}
                  </div>
                </div>` : ''}

              <div class="field">
                <label for="dish-note">Special Kitchen Note</label>
                <input id="dish-note" name="note" class="input" placeholder="e.g., No onions, extra crisp, dressing on side..." />
              </div>

              <div class="flex items-center justify-between">
                <span class="fw-600 small">Quantity</span>
                <div class="qty-stepper">
                  <button type="button" id="cust-q-minus">−</button>
                  <span id="cust-q-val">1</span>
                  <button type="button" id="cust-q-plus">+</button>
                </div>
                <input type="hidden" name="qty" id="cust-q-input" value="1" />
              </div>
            </div>
            <div class="modal-foot">
              <button type="button" class="btn btn-outline" data-act="close-modals">Cancel</button>
              <button type="submit" class="btn btn-primary" id="cust-add-submit">${defaultParcel ? 'Add Parcel to' : 'Add to'} ${Store.esc(table.name)} Order · ${Store.formatMoney(initialUnit)}</button>
            </div>
          </form>
        </div>
      </div>`;
  }

  function getUpsellSuggestions(state, cart) {
    const inCartIds = new Set(cart.map((c) => c.menuId));
    const cartCats = new Set(
      cart.map((c) => state.menu.find((m) => m.id === c.menuId)?.category || '').filter(Boolean)
    );
    const hasCat = (re) => [...cartCats].some((c) => re.test(c));
    const available = state.menu.filter((m) => m.available && !inCartIds.has(m.id));
    const picked = [];
    const push = (item, badge) => {
      if (!item || picked.some((p) => p.item.id === item.id) || picked.length >= 3) return;
      picked.push({ item, badge });
    };

    // 1. Admin hand-picked Combo / Pair-It-With upsells first
    available.filter((m) => m.comboUpsell).forEach((m) => push(m, '✨ Combo Pick'));
    // 2. Smart complementary category pairings
    if (!hasCat(/drink|bev|bar|shake|mocktail|juice|tea|coffee/i)) {
      available.filter((m) => /drink|bev|bar|shake|mocktail|juice|tea|coffee/i.test(m.category)).forEach((m) => push(m, '🥤 Pairs great'));
    }
    if (!hasCat(/dessert|sweet|cake|ice/i)) {
      available.filter((m) => /dessert|sweet|cake|ice/i.test(m.category)).forEach((m) => push(m, '🍰 Sweet finish'));
    }
    if (!hasCat(/starter|appetizer|side|bread|naan|roti/i)) {
      available.filter((m) => /starter|appetizer|side|bread|naan|roti/i.test(m.category)).forEach((m) => push(m, '🔥 Popular side'));
    }
    // 3. Fill remaining slots with Chef's Picks or any available dish
    available.filter((m) => m.chefPick).forEach((m) => push(m, '★ Chef\'s Pick'));
    available.forEach((m) => push(m, 'Pairs well'));
    return picked;
  }

  function renderCartDrawer(state, table, cart) {
    const rawSub = cartSubtotal(cart);
    const freeParcelMin = Number(state.settings.freeParcelOver || 0);
    const parcelFeeTotal = cart.reduce((s, it) => s + (it.isParcel ? Number(it.parcelCharge || 0) * Number(it.qty || 1) : 0), 0);
    const waiveParcel = freeParcelMin > 0 && rawSub >= freeParcelMin && parcelFeeTotal > 0;
    const sub = waiveParcel ? Math.max(0, rawSub - parcelFeeTotal) : rawSub;
    const promo = Store.calcPromoDiscount(sub, ui.promoInput);
    const totals = Store.calcTotals(sub, promo.amount);
    const hasPromoCfg = Boolean(state.settings.promoCode && Number(state.settings.promoDiscountPct) > 0);
    const upsells = cart.length ? getUpsellSuggestions(state, cart) : [];
    const upsellHTML = upsells.length
      ? `<div class="upsell-box">
          <div class="upsell-head">
            <span class="xs fw-700" style="text-transform:uppercase;letter-spacing:0.06em;color:var(--ink-2);">Pair It With</span>
            <span class="xs muted">One-tap add</span>
          </div>
          <div class="upsell-strip">
            ${upsells.map(({ item: u, badge }) => `
              <div class="upsell-card">
                <div class="upsell-thumb">${dishImageHTML(u)}</div>
                <div class="upsell-info">
                  <span class="badge badge-amber" style="padding:1px 6px;font-size:0.62rem;">${Store.esc(badge)}</span>
                  <div class="upsell-name">${Store.esc(u.name)}</div>
                  <div class="flex items-center justify-between gap-1" style="margin-top:4px;">
                    <span class="xs fw-700">${Store.formatMoney(u.price)}</span>
                    <button type="button" class="btn btn-primary btn-sm" data-upsell-add="${Store.esc(u.id)}" style="padding:3px 9px;font-size:0.72rem;">+ Add</button>
                  </div>
                </div>
              </div>
            `).join('')}
          </div>
        </div>`
      : '';
    return `
      <div class="overlay drawer-mode" data-overlay="cart">
        <div class="drawer" role="dialog" aria-modal="true">
          <div class="drawer-head">
            <div>
              <h2 class="modal-title">Your Order</h2>
              <div class="xs muted">${Store.esc(table.name)} · ${Store.esc(table.zone)} (${Store.esc(table.code)})</div>
            </div>
            <button class="btn btn-ghost btn-icon" data-act="close-modals" aria-label="Close">✕</button>
          </div>
          <div class="drawer-body flex-col gap-3">
            ${cart.length === 0
              ? `<div class="empty-state"><p>Your tray is empty. Tap + Add on any dish to begin.</p></div>`
              : `
                <div class="flex-col gap-2">
                  ${cart.map((it, idx) => {
                    const unit = Store.getItemUnitPrice(it);
                    return `
                      <div class="card" style="padding:12px;">
                        <div class="flex justify-between gap-2">
                          <div>
                            <div class="fw-700 flex items-center gap-1 wrap">
                              <span>${Store.esc(it.name)}</span>
                              ${it.portion === 'half' ? `<span class="badge badge-blue" style="font-size:0.66rem;padding:1px 7px;">Half</span>` : ''}
                              ${it.isParcel ? `<span class="badge badge-amber" style="font-size:0.66rem;padding:1px 7px;">📦 Parcel${Number(it.parcelCharge || 0) > 0 ? ` +${Store.formatMoney(it.parcelCharge)}` : ''}</span>` : ''}
                            </div>
                            <div class="xs muted">
                              ${it.spice && it.spice !== 'Standard' ? `Spice: ${Store.esc(it.spice)}` : ''}
                              ${it.addons && it.addons.length ? ` · ${it.addons.map((a) => Store.esc(a.name)).join(', ')}` : ''}
                              ${it.note ? ` · "${Store.esc(it.note)}"` : ''}
                            </div>
                          </div>
                          <div class="fw-700">${Store.formatMoney(unit * it.qty)}</div>
                        </div>
                        <div class="flex items-center justify-between" style="margin-top:8px;">
                          <button class="btn btn-ghost btn-sm" data-cart-remove="${idx}" style="color:var(--danger);padding:3px 6px;">Remove</button>
                          <div class="qty-stepper">
                            <button data-cart-dec="${idx}">−</button>
                            <span>${it.qty}</span>
                            <button data-cart-inc="${idx}">+</button>
                          </div>
                        </div>
                      </div>`;
                  }).join('')}
                </div>

                ${upsellHTML}

                ${hasPromoCfg ? `
                  <div class="field">
                    <label for="order-promo">Promo Code <span class="xs muted" style="text-transform:none;">(Try ${Store.esc(state.settings.promoCode)})</span></label>
                    <div class="flex gap-2">
                      <input id="order-promo" class="input mono" placeholder="${Store.esc(state.settings.promoCode)}" value="${Store.esc(ui.promoInput)}" style="text-transform:uppercase;" />
                      <button type="button" class="btn btn-outline btn-sm" data-act="apply-promo">Apply</button>
                    </div>
                    ${promo.applied ? `<div class="xs" style="color:var(--sage);font-weight:600;">✓ ${promo.pct}% discount applied (-${Store.formatMoney(promo.amount)})</div>` : ''}
                    ${ui.promoInput && !promo.applied ? `<div class="xs" style="color:var(--amber);">Code invalid or minimum order ${Store.formatMoney(state.settings.promoMinOrder)} not met.</div>` : ''}
                  </div>` : ''}

                <div class="field">
                  <label for="order-guest">Your Name (Optional)</label>
                  <input id="order-guest" class="input" placeholder="e.g., Priya" value="${Store.esc(ui.guestNameInput || '')}" />
                </div>
                <div class="field">
                  <label for="order-note">Note for the Kitchen</label>
                  <textarea id="order-note" class="textarea" placeholder="Allergies, pacing preferences, birthday candle...">${Store.esc(ui.orderNoteInput || '')}</textarea>
                </div>

                <div class="card" style="padding:14px;background:var(--surface-warm);">
                  <div class="flex justify-between small"><span>Subtotal</span><span>${Store.formatMoney(rawSub)}</span></div>
                  ${waiveParcel ? `<div class="flex justify-between small" style="color:var(--sage);"><span>Free Parcel Waiver</span><span>−${Store.formatMoney(parcelFeeTotal)}</span></div>` : ''}
                  ${promo.applied ? `<div class="flex justify-between small" style="color:var(--sage);"><span>Promo (${Store.esc(promo.code)})</span><span>−${Store.formatMoney(promo.amount)}</span></div>` : ''}
                  <div class="flex justify-between small muted"><span>Tax (${state.settings.taxRate}%)</span><span>${Store.formatMoney(totals.tax)}</span></div>
                  <div class="flex justify-between small muted"><span>Service (${state.settings.serviceCharge}%)</span><span>${Store.formatMoney(totals.service)}</span></div>
                  <div class="flex justify-between fw-700" style="margin-top:8px;padding-top:8px;border-top:1px dashed var(--line-strong);font-size:1.05rem;">
                    <span>Estimated Total</span><span>${Store.formatMoney(totals.total)}</span>
                  </div>
                </div>
              `
            }
          </div>
          ${cart.length ? `
            <div class="drawer-foot" style="justify-content:stretch;">
              <button class="btn btn-primary btn-lg" style="width:100%;" data-act="place-order" data-promo-code="${promo.applied ? Store.esc(promo.code) : ''}" data-discount-amt="${promo.applied ? promo.amount : 0}">
                Send Order to Kitchen · ${Store.formatMoney(totals.total)}
              </button>
            </div>` : ''}
        </div>
      </div>`;
  }

  function renderBillModal(state, table, tableOrders) {
    const subtotal = tableOrders.reduce((s, o) => s + Store.calcOrderSubtotal(o), 0);
    const totalDisc = tableOrders.reduce((s, o) => s + Number(o.discountAmount || 0), 0);
    const totals = Store.calcTotals(subtotal, totalDisc);
    const tipAmt = (totals.netSubtotal * ui.selectedTipPct) / 100;
    const grandTotal = totals.total + tipAmt;
    const upiId = (state.settings.upiId || '').trim();
    const upiName = (state.settings.upiName || state.settings.restaurantName || 'Restaurant').trim();
    const upiUrl = upiId && grandTotal > 0
      ? `upi://pay?pa=${encodeURIComponent(upiId)}&pn=${encodeURIComponent(upiName)}&am=${grandTotal.toFixed(2)}&cu=INR&tn=${encodeURIComponent(`${state.settings.restaurantName} ${table.code} Bill`)}`
      : '';
    const upiQrSvg = upiUrl && global.QRCodeGen
      ? global.QRCodeGen.toSVG(upiUrl, { size: 170, margin: 2, color: '#1F1814', ecLevel: 'M' })
      : '';

    const waLines = [
      `*${state.settings.restaurantName}* — ${table.name} (${table.code})`,
      ...tableOrders.flatMap((ord) => ord.items.map((it) => `${it.qty}x ${it.name}${it.portion === 'half' ? ' (Half)' : ''}${it.isParcel ? ' [Parcel]' : ''} - ${Store.formatMoney(Store.getItemUnitPrice(it) * it.qty)}`)),
      totalDisc > 0 ? `Discount: -${Store.formatMoney(totalDisc)}` : '',
      `Tax (${state.settings.taxRate}%): ${Store.formatMoney(totals.tax)}`,
      tipAmt > 0 ? `Tip: ${Store.formatMoney(tipAmt)}` : '',
      `*Total: ${Store.formatMoney(grandTotal)}*`,
      'Thank you for dining with us!'
    ].filter(Boolean).join('\n');
    const waDigits = String(state.settings.whatsappNumber || '').replace(/[^\d]/g, '');
    const waHref = `https://wa.me/${waDigits}?text=${encodeURIComponent(waLines)}`;

    return `
      <div class="overlay" data-overlay="bill">
        <div class="modal" role="dialog" aria-modal="true">
          <div class="modal-head">
            <div>
              <h2 class="modal-title">${Store.esc(table.name)} Bill</h2>
              <div class="xs muted">${Store.esc(state.settings.restaurantName)} · Code ${Store.esc(table.code)}</div>
            </div>
            <button class="btn btn-ghost btn-icon" data-act="close-modals">✕</button>
          </div>
          <div class="modal-body flex-col gap-3">
            ${tableOrders.length === 0
              ? `<div class="empty-state"><p>No unpaid orders on ${Store.esc(table.name)} yet. Place an order or call a waiter if you need assistance.</p></div>`
              : `
                <div class="flex-col gap-2">
                  ${tableOrders.map((ord) => `
                    <div class="card" style="padding:12px;">
                      <div class="flex justify-between small fw-700" style="margin-bottom:6px;">
                        <span>Order #${ord.orderNo}</span>
                        <span class="badge ${ord.status === 'served' ? 'badge-sage' : 'badge-amber'}">${ord.status}</span>
                      </div>
                      ${ord.items.map((it) => {
                        const unit = Store.getItemUnitPrice(it);
                        return `<div class="flex justify-between small muted"><span>${it.qty}× ${Store.esc(it.name)}${it.portion === 'half' ? ' (Half)' : ''}${it.isParcel ? ' (📦 Parcel)' : ''}</span><span>${Store.formatMoney(unit * it.qty)}</span></div>`;
                      }).join('')}
                    </div>
                  `).join('')}
                </div>

                <div class="field">
                  <label>Add a Tip (Optional)</label>
                  <div class="flex gap-2 wrap">
                    ${[0, 10, 15, 20].map((pct) => `
                      <button type="button" class="filter-pill ${ui.selectedTipPct === pct ? 'active' : ''}" data-tip="${pct}">${pct === 0 ? 'No tip' : `${pct}%`}</button>
                    `).join('')}
                  </div>
                </div>

                <div class="card" style="padding:14px;background:var(--surface-warm);">
                  <div class="flex justify-between small"><span>Subtotal</span><span>${Store.formatMoney(totals.subtotal)}</span></div>
                  ${totalDisc > 0 ? `<div class="flex justify-between small" style="color:var(--sage);"><span>Discount</span><span>−${Store.formatMoney(totalDisc)}</span></div>` : ''}
                  <div class="flex justify-between small muted"><span>Tax (${state.settings.taxRate}%)</span><span>${Store.formatMoney(totals.tax)}</span></div>
                  <div class="flex justify-between small muted"><span>Service (${state.settings.serviceCharge}%)</span><span>${Store.formatMoney(totals.service)}</span></div>
                  <div class="flex justify-between small muted"><span>Tip (${ui.selectedTipPct}%)</span><span>${Store.formatMoney(tipAmt)}</span></div>
                  <div class="flex justify-between fw-700" style="margin-top:8px;padding-top:8px;border-top:1px dashed var(--line-strong);font-size:1.1rem;">
                    <span>Grand Total</span><span>${Store.formatMoney(grandTotal)}</span>
                  </div>
                </div>

                ${upiUrl ? `
                  <div class="card" style="padding:16px;text-align:center;background:#fff;">
                    <div class="fw-700 small" style="margin-bottom:4px;">Scan &amp; Pay with UPI</div>
                    <div class="xs muted" style="margin-bottom:10px;">GPay · PhonePe · Paytm · <span class="mono">${Store.esc(upiId)}</span></div>
                    <div style="display:inline-block;padding:10px;border:1px solid var(--line);border-radius:14px;">${upiQrSvg}</div>
                    <div style="margin-top:10px;">
                      <a href="${Store.esc(upiUrl)}" class="btn btn-sage btn-sm">Pay ${Store.formatMoney(grandTotal)} in UPI App →</a>
                    </div>
                  </div>` : ''}
              `
            }
          </div>
          <div class="modal-foot wrap" style="justify-content:space-between;">
            <div class="flex gap-2 wrap">
              ${tableOrders.length ? `<a href="${Store.esc(waHref)}" target="_blank" rel="noopener" class="btn btn-outline btn-sm">WhatsApp Bill</a>` : ''}
              <button class="btn btn-outline btn-sm" data-act="open-feedback">⭐ Rate Meal</button>
            </div>
            <div class="flex gap-2 wrap">
              <button class="btn btn-outline btn-sm" data-act="ping-bill">🔔 Call Staff to Pay</button>
              ${tableOrders.length ? `<button class="btn btn-sage btn-sm" data-act="pay-now" data-tip-amt="${tipAmt}">✓ ${upiUrl ? 'I Paid' : `Pay ${Store.formatMoney(grandTotal)}`}</button>` : ''}
            </div>
          </div>
        </div>
      </div>`;
  }

  const RATING_META = {
    1: { emoji: '😔', title: "We'll make it right", sub: 'Tell us what went wrong so we can fix it.' },
    2: { emoji: '😕', title: 'Could be better', sub: 'Your feedback helps our kitchen improve.' },
    3: { emoji: '🙂', title: 'Good, room to grow', sub: 'Let us know how we can make it a 5!' },
    4: { emoji: '😋', title: 'Really enjoyed it!', sub: 'Thank you! What did you love most?' },
    5: { emoji: '🤩', title: 'Absolutely loved it!', sub: 'You made our chef’s day — thank you!' }
  };

  const FEEDBACK_TAGS = ['🔥 Amazing Flavor', '⚡ Fast Service', '😊 Warm Staff', '✨ Super Clean', '💰 Great Value'];

  function starSvg(filled) {
    return `<svg viewBox="0 0 24 24" class="rate-star-svg ${filled ? 'is-filled' : ''}" aria-hidden="true">
      <path d="M12 2.4l2.92 5.91 6.53.95-4.72 4.6 1.11 6.5L12 17.27l-5.84 3.09 1.11-6.5-4.72-4.6 6.53-.95L12 2.4z"/>
    </svg>`;
  }

  function renderFeedbackModal(state, table) {
    const gUrl = (state.settings.googleReviewUrl || '').trim();
    const submitted = ui.feedbackSubmittedRating > 0;
    const askGoogle = submitted && ui.feedbackSubmittedRating >= 4 && gUrl && /^https?:\/\//i.test(gUrl);
    const meta = RATING_META[ui.feedbackRating] || RATING_META[5];

    return `
      <div class="overlay" data-overlay="feedback">
        <div class="modal rate-modal" role="dialog" aria-modal="true">
          <div class="modal-head">
            <h2 class="modal-title">${submitted ? 'Thank You!' : 'Rate Your Meal'}</h2>
            <button class="btn btn-ghost btn-icon" data-act="close-modals" aria-label="Close">✕</button>
          </div>
          ${submitted
            ? `<div class="modal-body flex-col gap-3" style="text-align:center;padding:28px 24px;">
                <div class="rate-done-badge">${ui.feedbackSubmittedRating >= 4 ? '🥳' : '🙏'}</div>
                <div class="rate-done-stars" aria-label="${ui.feedbackSubmittedRating} out of 5 stars">
                  ${[1, 2, 3, 4, 5].map((n) => starSvg(n <= ui.feedbackSubmittedRating)).join('')}
                </div>
                <h3 style="font-family:var(--font-display);margin:0;font-size:1.3rem;">${ui.feedbackSubmittedRating >= 4 ? 'So glad you loved it!' : 'Thanks for telling us'}</h3>
                <p class="small muted" style="margin:0;">Your <strong>${ui.feedbackSubmittedRating}-star</strong> rating for <strong>${Store.esc(state.settings.restaurantName)}</strong> has been saved.</p>
                ${askGoogle ? `
                  <div class="card" style="padding:14px 16px;background:var(--sage-soft);border-color:#9ec9b4;margin-top:4px;">
                    <div class="fw-700 small" style="color:var(--sage);margin-bottom:8px;">Loved your meal? Share a quick Google review!</div>
                    <a href="${Store.esc(gUrl)}" target="_blank" rel="noopener" class="btn btn-sage">⭐ Post on Google Reviews →</a>
                  </div>` : ''}
              </div>
              <div class="modal-foot" style="justify-content:center;">
                <button type="button" class="btn btn-dark" style="min-width:160px;" data-act="close-modals">Done</button>
              </div>`
            : `<form id="feedback-form">
                <div class="modal-body flex-col gap-3" style="text-align:center;">
                  <p class="small muted" style="margin:0;">How was your experience at <strong>${Store.esc(state.settings.restaurantName)}</strong> (${Store.esc(table.name)})?</p>

                  <div class="rate-mood-card">
                    <div class="rate-mood-emoji" id="rate-mood-emoji">${meta.emoji}</div>
                    <div class="rate-stars" id="rate-stars" role="radiogroup" aria-label="Star rating">
                      ${[1, 2, 3, 4, 5].map((n) => `
                        <button type="button" class="rate-star-btn ${n <= ui.feedbackRating ? 'active' : ''}" data-star="${n}" aria-label="${n} ${n === 1 ? 'star' : 'stars'}" aria-checked="${n === ui.feedbackRating ? 'true' : 'false'}" role="radio">
                          ${starSvg(n <= ui.feedbackRating)}
                        </button>
                      `).join('')}
                    </div>
                    <div class="rate-mood-title" id="rate-mood-title">${Store.esc(meta.title)}</div>
                    <div class="xs muted" id="rate-mood-sub">${Store.esc(meta.sub)}</div>
                  </div>

                  <div class="flex gap-1 wrap" style="justify-content:center;" id="rate-tags">
                    ${FEEDBACK_TAGS.map((tag) => {
                      const on = ui.feedbackTags.includes(tag);
                      return `<button type="button" class="filter-pill rate-tag-btn ${on ? 'active' : ''}" data-fb-tag="${Store.esc(tag)}">${Store.esc(tag)}</button>`;
                    }).join('')}
                  </div>

                  <div class="field" style="text-align:left;">
                    <label for="fb-comment">Share a quick note <span class="xs muted" style="text-transform:none;font-weight:500;">(optional)</span></label>
                    <textarea id="fb-comment" class="textarea" name="comment" placeholder="Favorite dish, service shoutout, or suggestion…">${Store.esc(ui.feedbackComment || '')}</textarea>
                  </div>
                </div>
                <div class="modal-foot">
                  <button type="button" class="btn btn-outline" data-act="close-modals">Cancel</button>
                  <button type="submit" class="btn btn-primary" id="fb-submit-btn">Submit ${ui.feedbackRating}★ Rating</button>
                </div>
              </form>`
          }
        </div>
      </div>`;
  }

  function bindCustomerEvents(container, table, ctx, activeSig, isCloudDiner) {
    const rerender = () => renderCustomer(container, ctx);

    const switcher = container.querySelector('#cust-table-switch');
    if (switcher) {
      switcher.addEventListener('change', (e) => {
        window.location.hash = `#/table/${encodeURIComponent(e.target.value)}`;
      });
    }

    const search = container.querySelector('#cust-search');
    if (search) {
      search.addEventListener('input', (e) => {
        ui.search = e.target.value;
        const pos = e.target.selectionStart;
        rerender();
        const next = container.querySelector('#cust-search');
        if (next) { next.focus(); next.setSelectionRange(pos, pos); }
      });
    }

    container.querySelectorAll('[data-lang]').forEach((btn) =>
      btn.addEventListener('click', () => {
        if (global.I18N) global.I18N.setLang(btn.dataset.lang);
      })
    );

    container.querySelectorAll('[data-cat]').forEach((btn) =>
      btn.addEventListener('click', () => { ui.category = btn.dataset.cat; rerender(); })
    );
    container.querySelectorAll('[data-diet]').forEach((btn) =>
      btn.addEventListener('click', () => { ui.diet = btn.dataset.diet; rerender(); })
    );
    container.querySelectorAll('[data-tip]').forEach((btn) =>
      btn.addEventListener('click', () => { ui.selectedTipPct = Number(btn.dataset.tip); rerender(); })
    );

    container.querySelectorAll('[data-act="admin-add-dish"]').forEach((btn) =>
      btn.addEventListener('click', () => {
        if (global.AdminView && global.AdminView.openAddDish) {
          global.AdminView.openAddDish();
        } else {
          window.location.hash = '#/admin';
        }
      })
    );

    container.querySelectorAll('[data-act="customize"]').forEach((btn) =>
      btn.addEventListener('click', () => { ui.customItemId = btn.dataset.id; ui.customDefaultParcel = false; rerender(); })
    );
    container.querySelectorAll('[data-act="customize-parcel"]').forEach((btn) =>
      btn.addEventListener('click', () => { ui.customItemId = btn.dataset.id; ui.customDefaultParcel = true; rerender(); })
    );

    container.querySelectorAll('[data-act="dec"]').forEach((btn) =>
      btn.addEventListener('click', () => {
        const cart = Store.getCart(table.code);
        const idx = cart.findIndex((c) => c.menuId === btn.dataset.id);
        if (idx !== -1) {
          cart[idx].qty -= 1;
          if (cart[idx].qty <= 0) cart.splice(idx, 1);
          Store.saveCart(table.code, cart);
          rerender();
        }
      })
    );

    container.querySelectorAll('[data-act="open-cart"]').forEach((b) =>
      b.addEventListener('click', () => { ui.cartOpen = true; rerender(); })
    );
    container.querySelectorAll('[data-act="open-bill"]').forEach((b) =>
      b.addEventListener('click', () => { ui.billOpen = true; rerender(); })
    );
    container.querySelectorAll('[data-act="open-feedback"]').forEach((b) =>
      b.addEventListener('click', () => {
        ui.billOpen = false;
        ui.feedbackSubmittedRating = 0;
        ui.feedbackRating = 5;
        ui.feedbackTags = [];
        ui.feedbackComment = '';
        ui.feedbackOpen = true;
        rerender();
      })
    );
    container.querySelectorAll('[data-act="close-modals"]').forEach((b) =>
      b.addEventListener('click', () => { ui.customItemId = null; ui.cartOpen = false; ui.billOpen = false; ui.feedbackOpen = false; ui.feedbackSubmittedRating = 0; rerender(); })
    );
    container.querySelectorAll('[data-overlay]').forEach((ov) =>
      ov.addEventListener('click', (e) => {
        if (e.target === ov) { ui.customItemId = null; ui.cartOpen = false; ui.billOpen = false; ui.feedbackOpen = false; ui.feedbackSubmittedRating = 0; rerender(); }
      })
    );
    // In-place star rating updates (never wipes comment box or flickers modal!)
    const paintStars = (val) => {
      const m = RATING_META[val] || RATING_META[5];
      container.querySelectorAll('[data-star]').forEach((el) => {
        const n = Number(el.dataset.star);
        const on = n <= val;
        el.classList.toggle('active', on);
        el.setAttribute('aria-checked', n === ui.feedbackRating ? 'true' : 'false');
        const svg = el.querySelector('svg');
        if (svg) svg.classList.toggle('is-filled', on);
      });
      const em = container.querySelector('#rate-mood-emoji');
      const ti = container.querySelector('#rate-mood-title');
      const sb = container.querySelector('#rate-mood-sub');
      const btn = container.querySelector('#fb-submit-btn');
      if (em) em.textContent = m.emoji;
      if (ti) ti.textContent = m.title;
      if (sb) sb.textContent = m.sub;
      if (btn && !btn.disabled) btn.textContent = `Submit ${ui.feedbackRating}★ Rating`;
    };

    container.querySelectorAll('[data-star]').forEach((btn) => {
      btn.addEventListener('click', () => {
        ui.feedbackRating = Number(btn.dataset.star);
        paintStars(ui.feedbackRating);
        btn.classList.remove('pop');
        void btn.offsetWidth;
        btn.classList.add('pop');
      });
      btn.addEventListener('mouseenter', () => paintStars(Number(btn.dataset.star)));
      btn.addEventListener('mouseleave', () => paintStars(ui.feedbackRating));
    });

    container.querySelectorAll('[data-fb-tag]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const tag = btn.dataset.fbTag;
        const idx = ui.feedbackTags.indexOf(tag);
        if (idx === -1) ui.feedbackTags.push(tag);
        else ui.feedbackTags.splice(idx, 1);
        btn.classList.toggle('active', idx === -1);
      });
    });

    const fbCommentEl = container.querySelector('#fb-comment');
    if (fbCommentEl) {
      fbCommentEl.addEventListener('input', (e) => { ui.feedbackComment = e.target.value; });
    }
    const guestInp = container.querySelector('#order-guest');
    if (guestInp) guestInp.addEventListener('input', (e) => { ui.guestNameInput = e.target.value; });
    const noteInp = container.querySelector('#order-note');
    if (noteInp) noteInp.addEventListener('input', (e) => { ui.orderNoteInput = e.target.value; });

    const applyPromoBtn = container.querySelector('[data-act="apply-promo"]');
    if (applyPromoBtn) {
      applyPromoBtn.addEventListener('click', () => {
        ui.promoInput = container.querySelector('#order-promo')?.value.trim() || '';
        rerender();
      });
    }
    const fbForm = container.querySelector('#feedback-form');
    if (fbForm) {
      fbForm.addEventListener('submit', async (e) => {
        e.preventDefault();
        const submitBtn = fbForm.querySelector('#fb-submit-btn');
        const rawComment = String(new FormData(fbForm).get('comment') || '').trim();
        const tagsText = ui.feedbackTags.length ? ui.feedbackTags.join(', ') : '';
        const comment = [tagsText, rawComment].filter(Boolean).join(' — ');
        try {
          if (submitBtn) { submitBtn.disabled = true; submitBtn.textContent = 'Submitting…'; }
          if (global.CloudSync && global.CloudSync.getStatus().mode === 'cloud') {
            await global.CloudSync.submitFeedback({ tableCode: table.code, rating: ui.feedbackRating, comment });
          }
          ui.feedbackSubmittedRating = ui.feedbackRating;
          ui.feedbackTags = [];
          ui.feedbackComment = '';
          App.toast(`Thank you for your ${ui.feedbackSubmittedRating}★ rating!`, 'sage');
          rerender();
        } catch (err) {
          App.toast(err?.message || 'Could not submit feedback', 'accent');
          if (submitBtn) { submitBtn.disabled = false; submitBtn.textContent = `Submit ${ui.feedbackRating}★ Rating`; }
        }
      });
    }

    // Waiter & Water actions (instant repeat ping support)
    const triggerServiceAlert = (type, msg, okLabel, tone) => {
      const res = Store.sendAlert(table, type, msg, activeSig);
      if (res && res.cooldown) {
        App.toast(`Already notified! You can ping again in a few seconds.`, 'accent');
      } else if (res && res.count > 1) {
        App.toast(`${okLabel} (reminder #${res.count} sent!)`, tone);
      } else {
        App.toast(okLabel, tone);
      }
      rerender();
    };

    const callWaiter = container.querySelector('[data-act="call-waiter"]');
    if (callWaiter) {
      callWaiter.addEventListener('click', () => {
        triggerServiceAlert('waiter', 'Diner called a waiter', `🔔 Waiter alerted for ${table.name}`, 'accent');
      });
    }
    const reqWater = container.querySelector('[data-act="request-water"]');
    if (reqWater) {
      reqWater.addEventListener('click', () => {
        triggerServiceAlert('water', 'Requested drinking water', `💧 Water request sent for ${table.name}`, 'sage');
      });
    }
    container.querySelectorAll('[data-act="ping-again"]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const type = btn.dataset.type;
        if (type === 'water') {
          triggerServiceAlert('water', 'Requested drinking water', `💧 Water reminder sent for ${table.name}`, 'sage');
        } else {
          triggerServiceAlert('waiter', 'Diner called a waiter', `🔔 Waiter reminder sent for ${table.name}`, 'accent');
        }
      });
    });

    // Bill actions
    const pingBill = container.querySelector('[data-act="ping-bill"]');
    if (pingBill) {
      pingBill.addEventListener('click', () => {
        Store.sendAlert(table, 'bill', 'Requested check / bill at table', activeSig);
        App.toast(`Staff notified to bring the bill to ${table.name}`, 'accent');
        ui.billOpen = false;
        rerender();
      });
    }
    const payNow = container.querySelector('[data-act="pay-now"]');
    if (payNow) {
      payNow.addEventListener('click', () => {
        if (isCloudDiner) {
          Store.sendAlert(table, 'bill', 'Guest is ready to pay at the table', activeSig);
          App.toast(`Staff alerted to settle ${table.name}'s bill!`, 'sage');
          ui.billOpen = false;
          rerender();
          return;
        }
        const tipAmt = Number(payNow.dataset.tipAmt || 0);
        Store.settleTableBill(table.id, tipAmt);
        App.toast(`Payment complete! Thank you for dining at ${Store.getState().settings.restaurantName}.`, 'sage');
        ui.billOpen = false;
        rerender();
      });
    }

    // Cart item qty controls
    container.querySelectorAll('[data-cart-inc]').forEach((b) =>
      b.addEventListener('click', () => {
        const cart = Store.getCart(table.code);
        cart[Number(b.dataset.cartInc)].qty += 1;
        Store.saveCart(table.code, cart);
        rerender();
      })
    );
    container.querySelectorAll('[data-cart-dec]').forEach((b) =>
      b.addEventListener('click', () => {
        const cart = Store.getCart(table.code);
        const i = Number(b.dataset.cartDec);
        cart[i].qty -= 1;
        if (cart[i].qty <= 0) cart.splice(i, 1);
        Store.saveCart(table.code, cart);
        rerender();
      })
    );
    container.querySelectorAll('[data-cart-remove]').forEach((b) =>
      b.addEventListener('click', () => {
        const cart = Store.getCart(table.code);
        cart.splice(Number(b.dataset.cartRemove), 1);
        Store.saveCart(table.code, cart);
        rerender();
      })
    );

    container.querySelectorAll('[data-upsell-add]').forEach((b) =>
      b.addEventListener('click', () => {
        const item = Store.getState().menu.find((m) => m.id === b.dataset.upsellAdd);
        if (!item) return;
        const cart = Store.getCart(table.code);
        cart.push({
          menuId: item.id,
          name: item.name,
          price: Number(item.price),
          portion: 'full',
          isParcel: false,
          parcelCharge: 0,
          qty: 1,
          spice: 'Standard',
          addons: [],
          note: ''
        });
        Store.saveCart(table.code, cart);
        App.toast(`Added ${item.name} to your order!`, 'sage');
        rerender();
      })
    );

    const placeBtn = container.querySelector('[data-act="place-order"]');
    if (placeBtn) {
      placeBtn.addEventListener('click', () => {
        if (ui.placingOrder) return;
        if (Store.getState().settings.isOpen === false) {
          App.toast('New orders are currently paused by the restaurant.', 'accent');
          return;
        }
        const cs = global.CloudSync ? global.CloudSync.getStatus() : { mode: 'local' };
        if (cs.mode === 'cloud' && !cs.user?.uid) {
          App.toast('Enable "Anonymous Sign-Ins" in Supabase Auth Providers so guests can place orders.', 'accent');
          return;
        }
        const cart = Store.getCart(table.code);
        if (!cart.length) return;
        ui.placingOrder = true;
        placeBtn.disabled = true;
        placeBtn.textContent = 'Sending order…';

        const guestName = container.querySelector('#order-guest')?.value || '';
        const note = container.querySelector('#order-note')?.value || '';
        const promoCode = placeBtn.dataset.promoCode || '';
        const discountAmount = Number(placeBtn.dataset.discountAmt || 0);

        // Close drawer & clear draft inputs BEFORE Store.placeOrder emits so the page renders ONCE cleanly (no empty-drawer flash/glitch!)
        ui.cartOpen = false;
        ui.promoInput = '';
        ui.guestNameInput = '';
        ui.orderNoteInput = '';
        const order = Store.placeOrder({ table, tableToken: activeSig, guestName, note, items: cart, promoCode, discountAmount });
        ui.placingOrder = false;

        App.toast(`Order #${order.orderNo} sent to the kitchen for ${table.name}!`, 'sage');
        requestAnimationFrame(() => {
          window.scrollTo({ top: 0, behavior: 'smooth' });
        });
      });
    }

    // Customization form
    const cForm = container.querySelector('#customize-form');
    if (cForm) {
      const item = Store.getState().menu.find((m) => m.id === ui.customItemId);
      if (!item) return;
      const parcelFee = Number(Store.getState().settings.parcelCharge ?? 20);
      const qVal = cForm.querySelector('#cust-q-val');
      const qInp = cForm.querySelector('#cust-q-input');
      const submitBtn = cForm.querySelector('#cust-add-submit');
      const updateBtnPrice = () => {
        const qty = Number(qInp.value || 1);
        const portion = cForm.querySelector('input[name="portion"]:checked')?.value || 'full';
        const basePrice = portion === 'half' && item.halfAvailable && item.halfPrice != null ? Number(item.halfPrice) : Number(item.price);
        const isParcel = cForm.querySelector('input[name="serveMode"]:checked')?.value === 'parcel';
        const addonsArr = Array.isArray(item.addons) ? item.addons : [];
        const checked = Array.from(cForm.querySelectorAll('input[name="addon"]:checked')).map((el) => addonsArr[Number(el.value)]).filter(Boolean);
        const adSum = checked.reduce((s, a) => s + Number(a.price || 0), 0);
        const unit = basePrice + adSum + (isParcel ? parcelFee : 0);
        const lbl = portion === 'half' ? 'Half ' : '';
        submitBtn.textContent = `${isParcel ? `Add ${lbl}Parcel to` : `Add ${lbl}to`} ${table.name} Order · ${Store.formatMoney(unit * qty)}`;
      };
      cForm.querySelector('#cust-q-minus').addEventListener('click', () => {
        const v = Math.max(1, Number(qInp.value) - 1);
        qInp.value = v; qVal.textContent = v; updateBtnPrice();
      });
      cForm.querySelector('#cust-q-plus').addEventListener('click', () => {
        const v = Number(qInp.value) + 1;
        qInp.value = v; qVal.textContent = v; updateBtnPrice();
      });
      cForm.querySelectorAll('input[name="addon"]').forEach((el) => el.addEventListener('change', updateBtnPrice));
      cForm.querySelectorAll('input[name="serveMode"]').forEach((el) => el.addEventListener('change', updateBtnPrice));
      cForm.querySelectorAll('input[name="portion"]').forEach((el) => el.addEventListener('change', updateBtnPrice));

      cForm.addEventListener('submit', (e) => {
        e.preventDefault();
        const fd = new FormData(cForm);
        const portion = fd.get('portion') || 'full';
        const unitBase = portion === 'half' && item.halfAvailable && item.halfPrice != null ? Number(item.halfPrice) : Number(item.price);
        const isParcel = fd.get('serveMode') === 'parcel';
        const spice = fd.get('spice') || 'Standard';
        const note = String(fd.get('note') || '').trim();
        const qty = Math.max(1, Number(fd.get('qty') || 1));
        const selectedAddons = Array.from(cForm.querySelectorAll('input[name="addon"]:checked'))
          .map((el) => item.addons[Number(el.value)])
          .filter(Boolean);

        const cart = Store.getCart(table.code);
        const sigKey = JSON.stringify({ id: item.id, portion, isParcel, spice, note, a: selectedAddons.map((a) => a.name).sort() });
        const existing = cart.find((c) => c.sigKey === sigKey);
        if (existing) existing.qty += qty;
        else cart.push({
          sigKey, menuId: item.id, name: item.name, price: unitBase, portion,
          isParcel, parcelCharge: isParcel ? parcelFee : 0,
          spice, addons: selectedAddons, note, qty
        });

        Store.saveCart(table.code, cart);
        ui.customItemId = null;
        ui.customDefaultParcel = false;
        App.toast(`Added ${qty}× ${item.name}${portion === 'half' ? ' (Half)' : ''}${isParcel ? ' (📦 Parcel)' : ''} to ${table.name}`);
        rerender();
      });
    }
  }

  global.CustomerView = {
    render: renderCustomer,
    getCachedTable: (code) => ui._publicTables[String(code || '').trim().toUpperCase()] || null,
    openCart() {
      ui.cartOpen = true;
      App.render();
    }
  };
})(window);
