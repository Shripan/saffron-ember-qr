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
    const state = Store.getState();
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

    const tableOrders = state.orders.filter((o) => o.tableId === table.id && !o.paid);
    const activeOrders = tableOrders.filter((o) => o.status !== 'served');
    const subtotalOpen = tableOrders.reduce((s, o) => s + Store.calcOrderSubtotal(o), 0);
    const totalOpen = Store.calcTotals(subtotalOpen).total;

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
                    ${item.chefPick ? '<span class="badge badge-amber" style="padding:2px 7px;font-size:0.68rem;">★ Chef\'s Pick</span>' : ''}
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
                    ? `<span class="badge badge-neutral">Sold Out</span>`
                    : `<div class="flex items-center gap-1 wrap" style="justify-content:flex-end;">
                        ${qty > 0
                          ? `<div class="qty-stepper">
                              <button data-act="dec" data-id="${Store.esc(item.id)}" aria-label="Decrease">−</button>
                              <span>${qty}</span>
                              <button data-act="customize" data-id="${Store.esc(item.id)}" aria-label="Add another">+</button>
                            </div>`
                          : `<button class="btn btn-outline btn-sm" data-act="customize" data-id="${Store.esc(item.id)}">+ Add</button>`
                        }
                        <button class="btn btn-sm" style="background:var(--amber-soft);color:var(--amber);border:1px solid #f0cb7a;" data-act="customize-parcel" data-id="${Store.esc(item.id)}" title="Order ${Store.esc(item.name)} as Parcel (+${Store.formatMoney(state.settings.parcelCharge ?? 20)})">📦 Parcel</button>
                      </div>`
                  }
                </div>
              </div>
            </article>`;
        }).join('')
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
            <button class="btn btn-primary" data-act="open-cart">View Order →</button>
          </div>
        </div>`
      : '';

    const pickerBar = scanned
      ? `<div class="scanned-table-bar">
          <div class="flex items-center gap-2 wrap">
            <span class="badge badge-sage">✓ QR Connected</span>
            <div>
              <div class="scanned-table-num">Ordering for ${Store.esc(table.name)} <span class="mono xs muted" style="font-weight:600;">(${Store.esc(table.code)})</span></div>
              <div class="xs" style="color:var(--sage);">${Store.esc(table.zone)} · Every dish you add goes straight to ${Store.esc(table.name)}</div>
            </div>
          </div>
          <span class="badge badge-dark">${Store.esc(table.code)}</span>
        </div>`
      : `<div class="table-picker-bar">
          <div class="flex items-center gap-2 wrap">
            <span class="badge badge-accent">Dine-In</span>
            <span class="small fw-600">Seated at a table? Select your table number (or scan the QR on your table):</span>
          </div>
          <select class="select" id="cust-table-switch" aria-label="Choose your table" style="width:auto;padding:7px 12px;font-size:0.84rem;border-radius:99px;font-weight:600;">
            ${tableOptions}
          </select>
        </div>`;

    const signatureDishes = state.menu.filter((m) => m.chefPick && m.available).slice(0, 4);
    const showFeatured = !ui.search.trim() && ui.category === 'All' && ui.diet === 'all' && signatureDishes.length > 0;
    const featuredHTML = showFeatured
      ? `<section class="featured-section">
          <div class="section-eyebrow">Chef's Selection</div>
          <h2 class="section-heading">House Signatures</h2>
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

    const footerHTML = `
      <footer class="site-footer">
        <div>
          <strong style="color:var(--ink);font-family:var(--font-display);">${Store.esc(state.settings.restaurantName)}</strong>
          <span class="muted"> · ${footerExtras}</span>
        </div>
        <div class="xs muted">Powered by TableQR</div>
      </footer>`;

    container.innerHTML = `
      ${pickerBar}

      ${tokenWarning}

      <section class="customer-banner">
        <div class="table-pill-hero">
          <span>📍 ${Store.esc(table.name)}</span>
          <span style="opacity:0.5">•</span>
          <span>${Store.esc(table.zone)}</span>
          <span style="opacity:0.5">•</span>
          <span class="mono">${Store.esc(table.code)}</span>
        </div>
        <h1>${Store.esc(state.settings.restaurantName)}</h1>
        <p>${Store.esc(state.settings.tagline)} — browse our seasonal menu, customize every dish, and send your order straight to the kitchen from ${Store.esc(table.name)}.</p>
        <div class="banner-actions">
          <button class="chip-action highlight" data-act="call-waiter">🔔 Call Waiter</button>
          <button class="chip-action" data-act="request-water">💧 Request Water</button>
          <button class="chip-action" data-act="open-bill">
            🧾 ${tableOrders.length ? `My Bill · ${Store.formatMoney(totalOpen)}` : 'Request Bill'}
          </button>
        </div>
      </section>

      ${trackerHTML}

      ${featuredHTML}

      <div class="menu-toolbar">
        <div class="search-row">
          <div class="search-box">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><circle cx="11" cy="11" r="8"/><path d="m21 21-4.3-4.3"/></svg>
            <input class="input" id="cust-search" type="search" placeholder="Search dishes, ingredients..." value="${Store.esc(ui.search)}" />
          </div>
          <div class="flex gap-1 wrap">
            ${[['all', 'All'], ['veg', 'Veg'], ['spicy', 'Spicy'], ['chef', "Chef's"]].map(([k, lbl]) =>
              `<button class="filter-pill ${ui.diet === k ? 'active' : ''}" data-diet="${k}">${lbl}</button>`
            ).join('')}
          </div>
        </div>
        <div class="pill-row">
          ${categories.map((cat) =>
            `<button class="filter-pill ${ui.category === cat ? 'active' : ''}" data-cat="${Store.esc(cat)}">${Store.esc(cat)}</button>`
          ).join('')}
        </div>
      </div>

      <section class="menu-grid">${menuCards}</section>

      ${footerHTML}

      ${floatingBar}
      ${ui.customItemId ? renderCustomizeModal(state, table, ui.customItemId) : ''}
      ${ui.cartOpen ? renderCartDrawer(state, table, cart) : ''}
      ${ui.billOpen ? renderBillModal(state, table, tableOrders) : ''}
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

  function renderCartDrawer(state, table, cart) {
    const sub = cartSubtotal(cart);
    const totals = Store.calcTotals(sub);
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

                <div class="field">
                  <label for="order-guest">Your Name (Optional)</label>
                  <input id="order-guest" class="input" placeholder="e.g., Priya" />
                </div>
                <div class="field">
                  <label for="order-note">Note for the Kitchen</label>
                  <textarea id="order-note" class="textarea" placeholder="Allergies, pacing preferences, birthday candle..."></textarea>
                </div>

                <div class="card" style="padding:14px;background:var(--surface-warm);">
                  <div class="flex justify-between small"><span>Subtotal</span><span>${Store.formatMoney(totals.subtotal)}</span></div>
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
              <button class="btn btn-primary btn-lg" style="width:100%;" data-act="place-order">
                Send Order to Kitchen · ${Store.formatMoney(totals.total)}
              </button>
            </div>` : ''}
        </div>
      </div>`;
  }

  function renderBillModal(state, table, tableOrders) {
    const subtotal = tableOrders.reduce((s, o) => s + Store.calcOrderSubtotal(o), 0);
    const totals = Store.calcTotals(subtotal);
    const tipAmt = (subtotal * ui.selectedTipPct) / 100;
    const grandTotal = totals.total + tipAmt;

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
                  <div class="flex justify-between small muted"><span>Tax (${state.settings.taxRate}%)</span><span>${Store.formatMoney(totals.tax)}</span></div>
                  <div class="flex justify-between small muted"><span>Service (${state.settings.serviceCharge}%)</span><span>${Store.formatMoney(totals.service)}</span></div>
                  <div class="flex justify-between small muted"><span>Tip (${ui.selectedTipPct}%)</span><span>${Store.formatMoney(tipAmt)}</span></div>
                  <div class="flex justify-between fw-700" style="margin-top:8px;padding-top:8px;border-top:1px dashed var(--line-strong);font-size:1.1rem;">
                    <span>Grand Total</span><span>${Store.formatMoney(grandTotal)}</span>
                  </div>
                </div>
              `
            }
          </div>
          <div class="modal-foot wrap">
            <button class="btn btn-outline" data-act="ping-bill">🔔 Call Staff to Pay</button>
            ${tableOrders.length ? `<button class="btn btn-sage" data-act="pay-now" data-tip-amt="${tipAmt}">✓ Pay ${Store.formatMoney(grandTotal)} (Demo)</button>` : ''}
          </div>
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

    container.querySelectorAll('[data-cat]').forEach((btn) =>
      btn.addEventListener('click', () => { ui.category = btn.dataset.cat; rerender(); })
    );
    container.querySelectorAll('[data-diet]').forEach((btn) =>
      btn.addEventListener('click', () => { ui.diet = btn.dataset.diet; rerender(); })
    );
    container.querySelectorAll('[data-tip]').forEach((btn) =>
      btn.addEventListener('click', () => { ui.selectedTipPct = Number(btn.dataset.tip); rerender(); })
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
    container.querySelectorAll('[data-act="close-modals"]').forEach((b) =>
      b.addEventListener('click', () => { ui.customItemId = null; ui.cartOpen = false; ui.billOpen = false; rerender(); })
    );
    container.querySelectorAll('[data-overlay]').forEach((ov) =>
      ov.addEventListener('click', (e) => {
        if (e.target === ov) { ui.customItemId = null; ui.cartOpen = false; ui.billOpen = false; rerender(); }
      })
    );

    // Waiter & Water actions
    const callWaiter = container.querySelector('[data-act="call-waiter"]');
    if (callWaiter) {
      callWaiter.addEventListener('click', () => {
        Store.sendAlert(table, 'waiter', 'Diner called a waiter', activeSig);
        App.toast(`Waiter alerted for ${table.name}`, 'accent');
      });
    }
    const reqWater = container.querySelector('[data-act="request-water"]');
    if (reqWater) {
      reqWater.addEventListener('click', () => {
        Store.sendAlert(table, 'water', 'Requested drinking water', activeSig);
        App.toast(`Water request sent for ${table.name}`, 'sage');
      });
    }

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

    const placeBtn = container.querySelector('[data-act="place-order"]');
    if (placeBtn) {
      placeBtn.addEventListener('click', () => {
        const cart = Store.getCart(table.code);
        if (!cart.length) return;
        const guestName = container.querySelector('#order-guest')?.value || '';
        const note = container.querySelector('#order-note')?.value || '';
        const order = Store.placeOrder({ table, tableToken: activeSig, guestName, note, items: cart });
        ui.cartOpen = false;
        App.toast(`Order #${order.orderNo} sent to the kitchen for ${table.name}!`, 'sage');
        rerender();
        window.scrollTo({ top: 0, behavior: 'smooth' });
      });
    }

    // Customization form
    const cForm = container.querySelector('#customize-form');
    if (cForm) {
      const item = Store.getState().menu.find((m) => m.id === ui.customItemId);
      const parcelFee = Number(Store.getState().settings.parcelCharge ?? 20);
      const qVal = cForm.querySelector('#cust-q-val');
      const qInp = cForm.querySelector('#cust-q-input');
      const submitBtn = cForm.querySelector('#cust-add-submit');
      const updateBtnPrice = () => {
        const qty = Number(qInp.value || 1);
        const portion = cForm.querySelector('input[name="portion"]:checked')?.value || 'full';
        const basePrice = portion === 'half' && item.halfAvailable && item.halfPrice != null ? Number(item.halfPrice) : Number(item.price);
        const isParcel = cForm.querySelector('input[name="serveMode"]:checked')?.value === 'parcel';
        const checked = Array.from(cForm.querySelectorAll('input[name="addon"]:checked')).map((el) => item.addons[Number(el.value)]);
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
