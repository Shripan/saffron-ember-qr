/**
 * TableQR — Menu Manager, Dish Photo Upload, Analytics & Restaurant Settings
 */
(function (global) {
  'use strict';

  const ui = {
    editingId: null,
    addOpen: false,
    reportPeriod: 'today', // 'today' | 'week' | 'month' | 'all'
    draftPhotoDataUrl: null,
    draftPhotoBlob: null,
    draftPhotoRemoved: false,
    draftLogoDataUrl: null,
    draftLogoBlob: null,
    draftLogoRemoved: false,
    draftAddons: [],
    quickPhotoDataUrl: null,
    quickPhotoBlob: null,
    lastCreatedStaff: null, // { name, staffCode, role, hasLogin }
    secEmailStep: 'verify-old', // 'verify-old' | 'enter-new' | 'verify-new'
    secOldOtpSent: false,
    secOldVerified: false,
    secEmailPending: '',
    secEmailMsg: '',
    secEmailErr: '',
    secPwSentTo: '',
    secPwMsg: '',
    secPwErr: ''
  };

  const ADDON_PRESETS = [
    { name: 'Extra Cheese', price: 40 },
    { name: 'Mint Chutney', price: 20 },
    { name: 'Extra Butter', price: 15 },
    { name: 'Butter Naan', price: 45 },
    { name: 'No Onion-Garlic', price: 0 }
  ];

  function parseQuickAddons(raw) {
    return String(raw || '')
      .split(',')
      .map((part) => part.trim())
      .filter(Boolean)
      .map((part) => {
        const idx = part.lastIndexOf(':');
        if (idx === -1) return { name: part, price: 0 };
        const name = part.slice(0, idx).trim();
        const price = Math.max(0, Number(part.slice(idx + 1).replace(/[^\d.]/g, '')) || 0);
        return name ? { name, price } : null;
      })
      .filter(Boolean);
  }

  function resetAddonDraft(addons) {
    ui.draftAddons = Array.isArray(addons)
      ? addons.map((a) => ({ name: String(a.name || ''), price: Number(a.price || 0) }))
      : [];
  }

  function resetQuickPhoto() {
    ui.quickPhotoDataUrl = null;
    ui.quickPhotoBlob = null;
  }

  function resetPhotoDraft() {
    ui.draftPhotoDataUrl = null;
    ui.draftPhotoBlob = null;
    ui.draftPhotoRemoved = false;
  }

  function resetLogoDraft() {
    ui.draftLogoDataUrl = null;
    ui.draftLogoBlob = null;
    ui.draftLogoRemoved = false;
  }

  // Resize/compress camera photos in-browser so uploads are fast and crisp
  function compressImageFile(file, opts) {
    const maxDim = opts?.maxDim || 800;
    const preserveAlpha = Boolean(opts?.preserveAlpha && (file.type === 'image/png' || file.type === 'image/webp'));
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onerror = () => reject(new Error('Could not read the selected image file.'));
      reader.onload = () => {
        const img = new Image();
        img.onerror = () => reject(new Error('Selected file is not a valid image.'));
        img.onload = () => {
          let { width, height } = img;
          if (width > maxDim || height > maxDim) {
            const scale = Math.min(maxDim / width, maxDim / height);
            width = Math.round(width * scale);
            height = Math.round(height * scale);
          }
          const canvas = document.createElement('canvas');
          canvas.width = width;
          canvas.height = height;
          const ctx = canvas.getContext('2d');
          ctx.drawImage(img, 0, 0, width, height);
          const mime = preserveAlpha ? 'image/png' : 'image/jpeg';
          const quality = preserveAlpha ? undefined : 0.84;
          const dataUrl = canvas.toDataURL(mime, quality);
          canvas.toBlob((blob) => {
            if (!blob) return reject(new Error('Image compression failed.'));
            resolve({ dataUrl, blob });
          }, mime, quality);
        };
        img.src = reader.result;
      };
      reader.readAsDataURL(file);
    });
  }

  function renderAdmin(container) {
    const state = Store.getState();
    const now = new Date();
    const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
    const orders = state.orders.filter((o) => !o.cancelled && Number(o.createdAt || 0) >= startOfToday);
    const totalRev = orders.reduce((s, o) => s + Store.calcTotals(Store.calcOrderSubtotal(o), Number(o.discountAmount || 0)).total, 0);
    const avgOrder = orders.length ? totalRev / orders.length : 0;
    const soldOutCount = state.menu.filter((m) => !m.available).length;
    const specialCount = state.menu.filter((m) => m.chefPick).length;

    const rows = state.menu.map((item) => `
      <tr>
        <td>
          <div class="flex items-center gap-2">
            <label class="mini-thumb-upload" data-a-thumb-lbl="${Store.esc(item.id)}" title="Click to upload or change dish photo">
              <div class="mini-thumb">${global.DishArt ? global.DishArt.render(item) : Store.esc(item.emoji || '🍽️')}</div>
              <span class="mini-thumb-overlay" aria-hidden="true">📷</span>
              <input type="file" accept="image/*" data-a-photo="${Store.esc(item.id)}" style="display:none;" />
            </label>
            <div>
              <div class="fw-700">${Store.esc(item.name)}</div>
              <div class="flex items-center gap-2 wrap" style="margin-top:2px;">
                <span class="xs muted">${item.veg ? 'Veg' : 'Non-Veg'}${item.spicy ? ' · Spicy' : ''}${item.chefPick ? ' · ★ House Special' : ''}</span>
                ${item.comboUpsell ? `<span class="badge badge-amber" style="padding:1px 6px;font-size:0.65rem;">✨ Pair-It Upsell</span>` : ''}
                <button type="button" class="btn btn-ghost btn-sm" data-a-act="edit" data-id="${Store.esc(item.id)}" style="padding:1px 7px;font-size:0.71rem;border:1px solid var(--line);color:var(--ink-2);">
                  ${Array.isArray(item.addons) && item.addons.length ? `🧩 ${item.addons.length} add-on${item.addons.length > 1 ? 's' : ''}` : '+ Add-ons'}
                </button>
                <label class="btn btn-ghost btn-sm" style="padding:1px 7px;font-size:0.71rem;color:var(--accent);border:1px solid var(--line);cursor:pointer;margin:0;">
                  📷 ${item.image ? 'Change Photo' : 'Add Photo'}
                  <input type="file" accept="image/*" data-a-photo="${Store.esc(item.id)}" style="display:none;" />
                </label>
              </div>
            </div>
          </div>
        </td>
        <td><span class="badge badge-neutral">${Store.esc(item.category)}</span></td>
        <td class="fw-700">${Store.formatMoney(item.price)}</td>
        <td>
          <div class="flex items-center gap-2" style="min-width:142px;">
            <label class="switch" title="Enable / Disable Half Dish option">
              <input type="checkbox" data-a-half="${Store.esc(item.id)}" ${item.halfAvailable ? 'checked' : ''} />
              <span class="slider"></span>
            </label>
            ${item.halfAvailable
              ? `<input class="input" type="number" step="1" min="0" data-a-half-price="${Store.esc(item.id)}" value="${item.halfPrice ?? Math.round(Number(item.price || 0) * 0.6)}" placeholder="Half" aria-label="Half dish price for ${Store.esc(item.name)}" style="width:82px;padding:5px 8px;font-size:0.82rem;" />`
              : `<span class="xs muted">Off</span>`
            }
          </div>
        </td>
        <td class="muted small" style="white-space:nowrap;">${Store.esc(item.prepTime || '12 min')}</td>
        <td>
          <button type="button" class="btn btn-sm" data-a-special="${Store.esc(item.id)}" aria-pressed="${item.chefPick ? 'true' : 'false'}" title="Show / Hide in House Signatures strip on customer menu" style="${item.chefPick ? 'background:var(--amber-soft);color:var(--amber);border:1px solid #f0cb7a;' : 'background:var(--surface);color:var(--ink-2);border:1px solid var(--line);'}">
            ${item.chefPick ? '★ Special' : '☆ Set'}
          </button>
        </td>
        <td>
          <label class="switch" title="Toggle In Stock / Sold Out">
            <input type="checkbox" data-a-stock="${Store.esc(item.id)}" ${item.available ? 'checked' : ''} />
            <span class="slider"></span>
          </label>
        </td>
        <td style="text-align:right;white-space:nowrap;">
          <button class="btn btn-ghost btn-sm" data-a-act="edit" data-id="${Store.esc(item.id)}">Edit</button>
          <button class="btn btn-ghost btn-sm" style="color:var(--danger)" data-a-act="del" data-id="${Store.esc(item.id)}">Delete</button>
        </td>
      </tr>
    `).join('');

    container.innerHTML = `
      <div class="page-head">
        <div>
          <h1 class="page-title">Menu &amp; Restaurant Settings</h1>
          <p class="page-subtitle">Changes update every table's QR menu instantly.</p>
        </div>
        <div class="flex gap-2 wrap">
          <button class="btn btn-outline" data-a-act="reset">↺ Reset Demo Data</button>
          <button class="btn btn-primary" data-a-act="open-add">+ Add Dish</button>
        </div>
      </div>

      <section class="stats-strip">
        <div class="stat-card">
          <div class="stat-label">Today's Revenue</div>
          <div class="stat-value">${Store.formatMoney(totalRev)}</div>
        </div>
        <div class="stat-card">
          <div class="stat-label">Total Orders</div>
          <div class="stat-value">${orders.length}</div>
        </div>
        <div class="stat-card">
          <div class="stat-label">Avg Order Value</div>
          <div class="stat-value">${Store.formatMoney(avgOrder)}</div>
        </div>
        <div class="stat-card">
          <div class="stat-label">Menu Items</div>
          <div class="stat-value">${state.menu.length} <span class="xs muted">(${soldOutCount} sold out)</span></div>
        </div>
      </section>

      <section class="card" style="padding:20px;margin-bottom:22px;">
        <h2 style="font-family:var(--font-display);margin:0 0 14px;font-size:1.22rem;">Website Branding, Logo &amp; Billing</h2>
        <form id="settings-form" class="form-grid">
          <div class="field" style="grid-column:1/-1;">
            <label>Website Logo</label>
            <div class="dish-photo-picker">
              <div class="dish-photo-preview" id="site-logo-preview" style="background:var(--ink);color:var(--bg);font-family:var(--font-display);font-size:2rem;font-weight:700;">
                ${!ui.draftLogoRemoved && (ui.draftLogoDataUrl || state.settings.logoUrl)
                  ? `<img src="${Store.esc(ui.draftLogoDataUrl || state.settings.logoUrl)}" alt="Restaurant logo preview" />`
                  : Store.esc((state.settings.restaurantName || 'S').charAt(0).toUpperCase())
                }
              </div>
              <div class="flex-col gap-2" style="flex:1;min-width:210px;">
                <div class="flex gap-2 wrap">
                  <label class="btn btn-dark btn-sm" style="cursor:pointer;text-transform:none;margin:0;">
                    📷 Upload Logo
                    <input id="site-logo-file" type="file" accept="image/*" style="display:none;" />
                  </label>
                  ${!ui.draftLogoRemoved && (ui.draftLogoDataUrl || state.settings.logoUrl)
                    ? `<button type="button" class="btn btn-ghost btn-sm" id="site-logo-remove" style="color:var(--danger);">Remove Logo</button>`
                    : ''
                  }
                </div>
                <input class="input" id="site-logo-url" name="logoUrl" type="url" placeholder="Or paste logo image URL (https://...)" value="${Store.esc(!ui.draftLogoRemoved && !ui.draftLogoDataUrl && state.settings.logoUrl && state.settings.logoUrl.startsWith('http') ? state.settings.logoUrl : '')}" style="padding:7px 10px;font-size:0.82rem;" />
                <div class="xs muted">Shown in the header, browser tab icon, Staff Login page, and QR standees. PNG with transparent background works best.</div>
              </div>
            </div>
          </div>

          <div class="field">
            <label>Restaurant Name</label>
            <input class="input" name="restaurantName" value="${Store.esc(state.settings.restaurantName)}" required />
          </div>
          <div class="field">
            <label>Brand Accent Color</label>
            <div class="flex gap-2 items-center">
              <input id="site-accent-picker" type="color" name="accent" value="${Store.esc(state.settings.accent || '#c84b31')}" style="width:48px;height:40px;padding:2px;border:1px solid var(--line-strong);border-radius:10px;background:var(--surface);cursor:pointer;" />
              <input id="site-accent-hex" class="input mono" value="${Store.esc(state.settings.accent || '#c84b31')}" maxlength="9" style="flex:1;" />
            </div>
          </div>
          <div class="field" style="grid-column:1/-1;">
            <label>Tagline / Subtitle</label>
            <input class="input" name="tagline" value="${Store.esc(state.settings.tagline)}" />
          </div>
          <div class="field">
            <label>Opening Hours</label>
            <input class="input" name="openingHours" value="${Store.esc(state.settings.openingHours || 'Open daily 11:30 AM – 11:00 PM')}" placeholder="Open daily 11:30 AM – 11:00 PM" />
          </div>
          <div class="field">
            <label>Phone / WhatsApp (Optional)</label>
            <input class="input" name="phone" value="${Store.esc(state.settings.phone || '')}" placeholder="+91 98765 43210" />
          </div>
          <div class="field" style="grid-column:1/-1;">
            <label>Address (Optional)</label>
            <input class="input" name="address" value="${Store.esc(state.settings.address || '')}" placeholder="12 MG Road, City" />
          </div>
          <div class="field">
            <label>Currency Symbol</label>
            <select class="select" name="currency">
              ${[['₹', '₹ (INR)'], ['$', '$ (USD)'], ['€', '€ (EUR)'], ['£', '£ (GBP)'], ['AED ', 'AED']].map(([v, l]) =>
                `<option value="${v}" ${state.settings.currency === v ? 'selected' : ''}>${l}</option>`
              ).join('')}
            </select>
          </div>
          <div class="field">
            <label>Tax Rate (%)</label>
            <input class="input" type="number" step="0.5" min="0" max="40" name="taxRate" value="${state.settings.taxRate}" />
          </div>
          <div class="field">
            <label>Service Charge (%)</label>
            <input class="input" type="number" step="0.5" min="0" max="30" name="serviceCharge" value="${state.settings.serviceCharge}" />
          </div>
          <div class="field">
            <label>Parcel Charge per Dish (${Store.esc(state.settings.currency)})</label>
            <input class="input" type="number" step="1" min="0" max="1000" name="parcelCharge" value="${state.settings.parcelCharge ?? 20}" />
          </div>
          <div class="field">
            <label>UPI ID (for Table QR Payment)</label>
            <input class="input mono" name="upiId" value="${Store.esc(state.settings.upiId || '')}" placeholder="grill.aroma@okaxis" />
          </div>
          <div class="field">
            <label>UPI Payee Name</label>
            <input class="input" name="upiName" value="${Store.esc(state.settings.upiName || '')}" placeholder="${Store.esc(state.settings.restaurantName)}" />
          </div>
          <div class="field">
            <label>WhatsApp Number (for Bill Share)</label>
            <input class="input mono" name="whatsappNumber" value="${Store.esc(state.settings.whatsappNumber || '')}" placeholder="919876543210" />
          </div>
          <div class="field">
            <label>Free Parcel Over (${Store.esc(state.settings.currency)}, 0 = off)</label>
            <input class="input" type="number" step="10" min="0" name="freeParcelOver" value="${state.settings.freeParcelOver || 0}" />
          </div>
          <div class="field" style="grid-column:1/-1;">
            <label>Today's Special / Offer Banner (Optional)</label>
            <input class="input" name="specialBanner" value="${Store.esc(state.settings.specialBanner || '')}" placeholder="e.g., Fresh Tandoori Platter + Mocktail Combo at ₹499!" />
          </div>
          <div class="field">
            <label>Promo Code (Optional)</label>
            <input class="input mono" name="promoCode" value="${Store.esc(state.settings.promoCode || '')}" placeholder="WELCOME10" style="text-transform:uppercase;" />
          </div>
          <div class="field">
            <label>Promo Discount (%)</label>
            <input class="input" type="number" step="1" min="0" max="80" name="promoDiscountPct" value="${state.settings.promoDiscountPct || 0}" />
          </div>
          <div class="field" style="grid-column:1/-1;">
            <label>Promo Minimum Order (${Store.esc(state.settings.currency)})</label>
            <input class="input" type="number" step="10" min="0" name="promoMinOrder" value="${state.settings.promoMinOrder || 0}" />
          </div>
          <div class="field" style="grid-column:1/-1;">
            <label>Restaurant Ordering Status (#8)</label>
            <div class="flex items-center justify-between gap-3 wrap" style="padding:12px 14px;border:1.5px solid ${state.settings.isOpen !== false ? '#9ec9b4' : '#fca5a5'};background:${state.settings.isOpen !== false ? 'var(--sage-soft)' : 'var(--danger-soft)'};border-radius:12px;">
              <div>
                <div class="fw-700 small" style="color:${state.settings.isOpen !== false ? 'var(--sage)' : 'var(--danger)'};">
                  ${state.settings.isOpen !== false ? '🟢 Open — Accepting QR Orders' : '🔴 Closed / Kitchen Paused — Orders Disabled'}
                </div>
                <div class="xs muted">Toggle off during closing hours or peak kitchen rush. Diners can still browse the menu.</div>
              </div>
              <label class="switch">
                <input type="checkbox" name="isOpen" ${state.settings.isOpen !== false ? 'checked' : ''} />
                <span class="slider"></span>
              </label>
            </div>
          </div>
          <div class="field" style="grid-column:1/-1;">
            <label>Closed / Paused Notice Message</label>
            <input class="input" name="closedMessage" value="${Store.esc(state.settings.closedMessage || '')}" placeholder="We are currently closed. Open daily 11:30 AM – 11:00 PM." />
          </div>
          <div class="field" style="grid-column:1/-1;">
            <label>Google Maps Review Link (Shown on 4★ / 5★ Ratings)</label>
            <input class="input" type="url" name="googleReviewUrl" value="${Store.esc(state.settings.googleReviewUrl || '')}" placeholder="https://g.page/r/your-restaurant/review" />
          </div>
          <div style="grid-column:1/-1;display:flex;justify-content:flex-end;">
            <button type="submit" class="btn btn-dark" id="settings-save-btn">Save Website Settings</button>
          </div>
        </form>
      </section>

      <div class="flex items-center justify-between gap-2 wrap" style="margin:0 0 12px;">
        <h2 style="font-family:var(--font-display);margin:0;font-size:1.26rem;">Menu Catalog <span class="badge badge-neutral" style="vertical-align:middle;margin-left:6px;font-size:0.72rem;">${state.menu.length} ${state.menu.length === 1 ? 'dish' : 'dishes'}</span> <span class="badge badge-amber" style="vertical-align:middle;margin-left:4px;font-size:0.72rem;">★ ${specialCount} House Special${specialCount === 1 ? '' : 's'}</span></h2>
        <button type="button" class="btn btn-outline btn-sm" data-a-act="open-add">+ Full Dish Form</button>
      </div>

      <section class="card" style="padding:16px 18px;margin-bottom:14px;background:var(--surface-warm);border-style:dashed;border-color:var(--line-strong);">
        <div class="flex items-center justify-between gap-2 wrap" style="margin-bottom:10px;">
          <strong class="small" style="text-transform:uppercase;letter-spacing:0.05em;color:var(--ink-2);">➕ Quick Add Dish to Menu Catalog</strong>
          <span class="xs muted">Saves instantly to every table QR menu</span>
        </div>
        <form id="quick-add-dish-form" class="form-grid" style="gap:10px;">
          <div class="field">
            <label>Dish Name *</label>
            <input class="input" name="name" required placeholder="e.g., Paneer Tikka" />
          </div>
          <div class="field">
            <label>Category *</label>
            <input class="input" name="category" value="Starters" list="quick-cat-list" required placeholder="Starters, Mains, Grill…" />
            <datalist id="quick-cat-list">
              <option value="Starters"></option>
              <option value="Grill & Tandoor"></option>
              <option value="Pizza"></option>
              <option value="Mains"></option>
              <option value="Breads & Rice"></option>
              <option value="Drinks"></option>
              <option value="Desserts"></option>
            </datalist>
          </div>
          <div class="field">
            <label>Full Price (${Store.esc(state.settings.currency)}) *</label>
            <input class="input" type="number" step="0.01" min="0" name="price" required placeholder="e.g., 280" />
          </div>
          <div class="field">
            <label style="display:flex;align-items:center;justify-content:space-between;gap:8px;">
              <span>Half Price (${Store.esc(state.settings.currency)})</span>
              <span style="display:inline-flex;align-items:center;gap:4px;text-transform:none;font-weight:600;">
                <input type="checkbox" id="quick-half-toggle" name="halfAvailable" /> Enable
              </span>
            </label>
            <input class="input" id="quick-half-price" type="number" step="0.01" min="0" name="halfPrice" placeholder="Optional" disabled />
          </div>
          <div class="field">
            <label>Prep Time</label>
            <input class="input" name="prepTime" value="15 min" placeholder="15 min" />
          </div>
          <div class="field">
            <label>Dish Photo (Optional)</label>
            <div class="flex items-center gap-2">
              <div class="mini-thumb" id="quick-photo-preview" style="border:1px solid var(--line);">${ui.quickPhotoDataUrl ? `<img src="${ui.quickPhotoDataUrl}" alt="Preview" style="width:100%;height:100%;object-fit:cover;" />` : '📷'}</div>
              <label class="btn btn-outline btn-sm" style="cursor:pointer;text-transform:none;margin:0;">
                Upload Photo
                <input id="quick-photo-file" type="file" accept="image/*" style="display:none;" />
              </label>
              ${ui.quickPhotoDataUrl ? `<button type="button" class="btn btn-ghost btn-sm" id="quick-photo-clear" style="color:var(--danger);padding:4px 6px;">✕</button>` : ''}
            </div>
          </div>
          <div class="field" style="grid-column:1/-1;">
            <label>Description (Optional)</label>
            <input class="input" name="description" placeholder="Short description of ingredients or flavor…" />
          </div>
          <div class="field" style="grid-column:1/-1;">
            <label>Add-Ons / Extras (Optional) <span class="xs muted" style="text-transform:none;font-weight:500;">— format: Name:Price, separated by commas</span></label>
            <input class="input" name="quickAddons" placeholder="e.g., Extra Cheese:40, Mint Chutney:20, Extra Butter:15" />
          </div>
          <div class="flex items-center justify-between gap-3 wrap" style="grid-column:1/-1;">
            <div class="flex gap-3 wrap">
              <label class="flex items-center gap-1 small fw-600" style="text-transform:none;">
                <input type="checkbox" name="veg" checked /> Veg
              </label>
              <label class="flex items-center gap-1 small fw-600" style="text-transform:none;">
                <input type="checkbox" name="spicy" /> Spicy
              </label>
              <label class="flex items-center gap-1 small fw-600" style="text-transform:none;">
                <input type="checkbox" name="chefPick" /> ★ House Special
              </label>
              <label class="flex items-center gap-1 small fw-600" style="text-transform:none;color:var(--amber);">
                <input type="checkbox" name="comboUpsell" /> ✨ Pair-It Upsell
              </label>
            </div>
            <button type="submit" class="btn btn-primary" id="quick-add-btn">+ Add Dish to Menu</button>
          </div>
        </form>
      </section>

      <div class="data-table-wrap">
        <table class="data-table">
          <thead>
            <tr>
              <th>Dish</th>
              <th>Category</th>
              <th>Price</th>
              <th>Half Dish (${Store.esc(state.settings.currency)})</th>
              <th>Prep</th>
              <th>House Special</th>
              <th>In Stock</th>
              <th style="text-align:right;">Actions</th>
            </tr>
          </thead>
          <tbody>${rows || `<tr><td colspan="8" style="text-align:center;padding:28px 16px;">
            <div class="fw-700" style="margin-bottom:4px;">No dishes on the menu yet</div>
            <div class="small muted" style="margin-bottom:12px;">Add your first dish with photo, category, full &amp; half prices to publish it live to every table QR.</div>
            <button type="button" class="btn btn-primary btn-sm" data-a-act="open-add">+ Add Your First Dish</button>
          </td></tr>`}</tbody>
        </table>
      </div>

      ${renderReportsSection(state)}

      ${renderFeedbackSection()}

      ${renderAccountSecuritySection()}

      ${renderStaffDirectorySection()}

      ${(ui.addOpen || ui.editingId) ? renderDishModal(state) : ''}
    `;

    bindAdminEvents(container);
  }

  function filterOrdersByPeriod(orders, period) {
    if (period === 'all') return orders;
    const now = new Date();
    const startOfDay = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
    const cutoff =
      period === 'today' ? startOfDay
      : period === 'week' ? startOfDay - 6 * 86400000
      : new Date(now.getFullYear(), now.getMonth(), 1).getTime();
    return orders.filter((o) => Number(o.createdAt || 0) >= cutoff);
  }

  function renderReportsSection(state) {
    const periodOrders = filterOrdersByPeriod(state.orders, ui.reportPeriod);
    const validOrders = periodOrders.filter((o) => !o.cancelled);
    const cancelledOrders = periodOrders.filter((o) => o.cancelled);

    let rev = 0, dineInItems = 0, parcelItems = 0;
    const payTotals = { cash: 0, upi: 0, card: 0, unpaid: 0 };
    const dishMap = {};
    const hourMap = {};
    validOrders.forEach((o) => {
      const sub = Store.calcOrderSubtotal(o);
      const ordTot = Store.calcTotals(sub, Number(o.discountAmount || 0)).total;
      rev += ordTot;
      const pm = o.paid ? (['cash', 'upi', 'card'].includes(o.paymentMethod) ? o.paymentMethod : 'cash') : 'unpaid';
      payTotals[pm] += ordTot;
      const hr = new Date(o.createdAt || Date.now()).getHours();
      hourMap[hr] = (hourMap[hr] || 0) + 1;
      (o.items || []).forEach((it) => {
        const q = Number(it.qty || 1);
        if (it.isParcel) parcelItems += q; else dineInItems += q;
        dishMap[it.name] = (dishMap[it.name] || 0) + q;
      });
    });

    const totalItems = dineInItems + parcelItems;
    const parcelPct = totalItems ? Math.round((parcelItems * 100) / totalItems) : 0;
    const avgVal = validOrders.length ? rev / validOrders.length : 0;
    const topDishes = Object.entries(dishMap).sort((a, b) => b[1] - a[1]).slice(0, 5);
    const peakHour = Object.entries(hourMap).sort((a, b) => b[1] - a[1])[0];
    const peakLabel = peakHour ? `${String(peakHour[0]).padStart(2, '0')}:00 (${peakHour[1]} orders)` : '—';

    return `
      <section style="margin-top:28px;">
        <div class="flex items-end justify-between gap-2 wrap" style="margin-bottom:12px;">
          <div>
            <h2 style="font-family:var(--font-display);margin:0;font-size:1.26rem;">Sales Reports &amp; Export</h2>
            <p class="small muted" style="margin:2px 0 0;">Live revenue, Dine-In vs Parcel split, bestsellers, and voided order log.</p>
          </div>
          <div class="flex gap-2 wrap items-center">
            <div class="flex gap-1">
              ${[['today', 'Today'], ['week', '7 Days'], ['month', 'Month'], ['all', 'All']].map(([k, lbl]) => `
                <button type="button" class="filter-pill ${ui.reportPeriod === k ? 'active' : ''}" data-rep-period="${k}">${lbl}</button>
              `).join('')}
            </div>
            <button type="button" class="btn btn-dark btn-sm" id="btn-export-csv">↓ Download CSV</button>
          </div>
        </div>

        <div class="stats-strip">
          <div class="stat-card"><div class="stat-label">Revenue</div><div class="stat-value">${Store.formatMoney(rev)}</div></div>
          <div class="stat-card"><div class="stat-label">Valid Orders</div><div class="stat-value">${validOrders.length}</div></div>
          <div class="stat-card"><div class="stat-label">Avg Order</div><div class="stat-value">${Store.formatMoney(avgVal)}</div></div>
          <div class="stat-card"><div class="stat-label">Voided / Cancelled</div><div class="stat-value" style="color:${cancelledOrders.length ? 'var(--danger)' : 'var(--ink)'};">${cancelledOrders.length}</div></div>
        </div>

        <div class="form-grid">
          <div class="card" style="padding:16px 18px;">
            <div class="fw-700 small" style="margin-bottom:8px;">Dine-In vs Parcel Split</div>
            <div style="height:12px;background:var(--sage-soft);border-radius:99px;overflow:hidden;margin-bottom:8px;">
              <div style="height:100%;width:${parcelPct}%;background:var(--amber);"></div>
            </div>
            <div class="flex justify-between xs muted">
              <span>🍽️ Dine-In: <strong>${dineInItems}</strong> (${100 - parcelPct}%)</span>
              <span>📦 Parcel: <strong>${parcelItems}</strong> (${parcelPct}%)</span>
            </div>
            <div class="xs muted" style="margin-top:10px;">Peak Hour: <strong style="color:var(--ink);">${peakLabel}</strong></div>
          </div>

          <div class="card" style="padding:16px 18px;">
            <div class="fw-700 small" style="margin-bottom:8px;">Top Selling Dishes</div>
            ${topDishes.length
              ? topDishes.map(([n, q], i) => `<div class="flex justify-between small" style="padding:3px 0;"><span>${i === 0 ? '🔥 ' : ''}${Store.esc(n)}</span><strong>${q} sold</strong></div>`).join('')
              : `<div class="xs muted">No orders in this period yet.</div>`
            }
          </div>
          <div class="card" style="padding:16px 18px;grid-column:1/-1;">
            <div class="fw-700 small" style="margin-bottom:8px;">Cash vs UPI vs Card Settlement (#10)</div>
            <div class="flex gap-3 wrap">
              <div style="flex:1;min-width:130px;padding:10px 12px;border-radius:10px;background:var(--sage-soft);">
                <div class="xs fw-700" style="color:var(--sage);">💵 CASH</div>
                <div style="font-family:var(--font-display);font-size:1.25rem;font-weight:700;">${Store.formatMoney(payTotals.cash)}</div>
              </div>
              <div style="flex:1;min-width:130px;padding:10px 12px;border-radius:10px;background:var(--blue-soft);">
                <div class="xs fw-700" style="color:var(--blue);">📱 UPI</div>
                <div style="font-family:var(--font-display);font-size:1.25rem;font-weight:700;">${Store.formatMoney(payTotals.upi)}</div>
              </div>
              <div style="flex:1;min-width:130px;padding:10px 12px;border-radius:10px;background:var(--amber-soft);">
                <div class="xs fw-700" style="color:var(--amber);">💳 CARD</div>
                <div style="font-family:var(--font-display);font-size:1.25rem;font-weight:700;">${Store.formatMoney(payTotals.card)}</div>
              </div>
              <div style="flex:1;min-width:130px;padding:10px 12px;border-radius:10px;background:var(--bg-alt);">
                <div class="xs fw-700 muted">⏳ OPEN / UNPAID</div>
                <div style="font-family:var(--font-display);font-size:1.25rem;font-weight:700;">${Store.formatMoney(payTotals.unpaid)}</div>
              </div>
            </div>
          </div>
        </div>

        ${cancelledOrders.length ? `
          <div class="card" style="padding:14px 16px;margin-top:14px;border-color:#fecaca;">
            <div class="fw-700 small" style="color:var(--danger);margin-bottom:6px;">Voided / Cancelled Orders Audit</div>
            ${cancelledOrders.slice(0, 10).map((o) => `
              <div class="flex justify-between gap-2 xs wrap" style="padding:4px 0;border-top:1px dashed var(--line);">
                <span><strong>#${o.orderNo}</strong> · ${Store.esc(o.tableCode)} · <em>${Store.esc(o.cancelReason || 'Cancelled')}</em></span>
                <span class="muted">${Store.esc(o.cancelledBy || '')} · ${Store.timeAgo(o.cancelledAt || o.updatedAt)}</span>
              </div>
            `).join('')}
          </div>` : ''}
      </section>
    `;
  }

  function renderFeedbackSection() {
    const cs = global.CloudSync ? global.CloudSync.getStatus() : { mode: 'local', feedbackList: [] };
    const isMgr = Boolean(cs.isSuperAdmin || cs.staff?.role === 'owner' || cs.staff?.role === 'admin');
    if (cs.mode === 'cloud' && !isMgr) return '';
    const list = cs.feedbackList || [];
    const avg = list.length ? (list.reduce((s, f) => s + Number(f.rating || 0), 0) / list.length).toFixed(1) : '—';
    return `
      <section style="margin-top:28px;">
        <div class="flex items-end justify-between gap-2 wrap" style="margin-bottom:12px;">
          <div>
            <h2 style="font-family:var(--font-display);margin:0;font-size:1.26rem;">Customer Feedback &amp; Ratings</h2>
            <p class="small muted" style="margin:2px 0 0;">Reviews submitted by diners straight from the QR menu.</p>
          </div>
          <span class="badge badge-amber">⭐ Avg ${avg} (${list.length})</span>
        </div>
        <div class="card" style="padding:12px 16px;">
          ${list.length
            ? list.slice(0, 20).map((f) => `
                <div class="flex justify-between items-center gap-2 wrap" style="padding:9px 0;border-bottom:1px dashed var(--line);">
                  <div>
                    <div class="small fw-700">${'⭐'.repeat(Math.max(1, Math.min(5, f.rating)))} <span class="badge badge-neutral mono" style="margin-left:4px;">${Store.esc(f.tableCode)}</span></div>
                    ${f.comment ? `<div class="small muted" style="margin-top:2px;">"${Store.esc(f.comment)}"</div>` : ''}
                  </div>
                  <div class="flex items-center gap-2">
                    <span class="xs muted">${Store.timeAgo(f.createdAt)}</span>
                    <button class="btn btn-ghost btn-sm" style="color:var(--danger);padding:2px 6px;" data-fb-del="${Store.esc(f.id)}">✕</button>
                  </div>
                </div>
              `).join('')
            : `<div class="small muted" style="text-align:center;padding:18px;">No customer ratings yet.</div>`
          }
        </div>
      </section>
    `;
  }

  function renderAccountSecuritySection() {
    const cs = global.CloudSync ? global.CloudSync.getStatus() : { mode: 'local', staff: null, user: null, restaurantCode: '' };
    const isMgr = Boolean(cs.isSuperAdmin || cs.staff?.role === 'owner' || cs.staff?.role === 'admin');
    if (cs.mode === 'cloud' && !isMgr) return '';
    const curEmail = cs.user?.email || cs.staff?.email || 'Not signed in';
    const isCloud = cs.mode === 'cloud' && Boolean(cs.user && !cs.user.isAnonymous);

    return `
      <section style="margin-top:28px;">
        <div class="flex items-end justify-between gap-2 wrap" style="margin-bottom:12px;">
          <div>
            <h2 style="font-family:var(--font-display);margin:0;font-size:1.26rem;">🔐 Account Email &amp; Password <span class="badge badge-sage" style="vertical-align:middle;margin-left:6px;font-size:0.68rem;">OTP Verified</span></h2>
            <p class="small muted" style="margin:2px 0 0;">Change your restaurant owner email or password securely with 6-digit email OTP verification.</p>
          </div>
          <div class="flex items-center gap-2 wrap">
            <span class="badge badge-neutral">${Store.esc(curEmail)}</span>
            ${cs.restaurantCode ? `<span class="badge badge-dark mono">ID: ${Store.esc(cs.restaurantCode)}</span>` : ''}
          </div>
        </div>

        ${!isCloud
          ? `<div class="card" style="padding:16px 18px;"><div class="small muted">Sign in with your Supabase Restaurant Owner account to change email or password with OTP.</div></div>`
          : `<div class="form-grid" style="gap:16px;">
              <!-- Change Email Card (2-Stage OTP: Previous Email -> New Email) -->
              <div class="card" style="padding:18px 20px;">
                <div class="flex items-center justify-between gap-2 wrap" style="margin-bottom:4px;">
                  <h3 style="font-family:var(--font-display);margin:0;font-size:1.06rem;">✉️ Change Owner Email</h3>
                  <span class="badge ${ui.secOldVerified ? 'badge-sage' : 'badge-amber'}" style="font-size:0.65rem;">
                    ${ui.secEmailStep === 'verify-new' ? 'Step 3/3: Verify New' : ui.secOldVerified ? 'Step 2/3: Add New Email' : 'Step 1/3: Verify Current'}
                  </span>
                </div>
                <p class="xs muted" style="margin:0 0 12px;">
                  ${!ui.secOldVerified
                    ? `First verify your previous email (<strong>${Store.esc(curEmail)}</strong>) with OTP. Only after verification will the new email option appear.`
                    : `Previous email verified ✓. Now enter your new email address and confirm it with a second OTP.`}
                </p>

                ${ui.secEmailErr ? `<div class="alerts-banner" style="margin:0 0 10px;padding:8px 10px;"><span class="xs fw-600" style="color:var(--danger);">${Store.esc(ui.secEmailErr)}</span></div>` : ''}
                ${ui.secEmailMsg ? `<div class="card" style="margin:0 0 10px;padding:8px 10px;background:var(--sage-soft);border-color:#9ec9b4;"><span class="xs fw-600" style="color:var(--sage);">${Store.esc(ui.secEmailMsg)}</span></div>` : ''}

                ${!ui.secOldVerified
                  ? (!ui.secOldOtpSent
                    ? `<button type="button" class="btn btn-dark btn-sm" id="btn-sec-old-send">Send OTP to Current Email →</button>`
                    : `<form id="sec-old-verify-form" class="flex-col gap-2">
                        <div class="field">
                          <label for="sec-old-otp">OTP Sent to ${Store.esc(curEmail)} *</label>
                          <input id="sec-old-otp" class="input mono" type="text" name="otp" inputmode="numeric" maxlength="8" required placeholder="Enter 6-digit OTP" style="letter-spacing:0.18em;font-weight:700;" />
                        </div>
                        <div class="flex gap-2 wrap" style="margin-top:4px;">
                          <button type="submit" class="btn btn-primary btn-sm" id="btn-sec-old-verify">✓ Verify Previous Email</button>
                          <button type="button" class="btn btn-outline btn-sm" id="btn-sec-old-resend">Resend OTP</button>
                          <button type="button" class="btn btn-ghost btn-sm" id="btn-sec-email-cancel">Cancel</button>
                        </div>
                      </form>`)
                  : (!ui.secEmailPending
                    ? `<form id="sec-email-send-form" class="flex-col gap-2">
                        <div class="field">
                          <label for="sec-new-email">New Email Address *</label>
                          <input id="sec-new-email" class="input" type="email" name="newEmail" required placeholder="new-owner@restaurant.com" />
                        </div>
                        <div class="flex gap-2 wrap" style="margin-top:4px;">
                          <button type="submit" class="btn btn-dark btn-sm" id="btn-sec-email-send">Send OTP to New Email →</button>
                          <button type="button" class="btn btn-ghost btn-sm" id="btn-sec-email-cancel">Cancel</button>
                        </div>
                      </form>`
                    : `<form id="sec-email-verify-form" class="flex-col gap-2">
                        <div class="field">
                          <label>Pending New Email</label>
                          <input class="input" value="${Store.esc(ui.secEmailPending)}" readonly style="background:var(--bg-alt);" />
                        </div>
                        <div class="field">
                          <label for="sec-email-otp">6-Digit OTP Sent to New Email *</label>
                          <input id="sec-email-otp" class="input mono" type="text" name="otp" inputmode="numeric" maxlength="8" required placeholder="Enter 6-digit OTP" style="letter-spacing:0.18em;font-weight:700;" />
                        </div>
                        <div class="flex gap-2 wrap" style="margin-top:4px;">
                          <button type="submit" class="btn btn-primary btn-sm" id="btn-sec-email-verify">✓ Verify OTP &amp; Change Email</button>
                          <button type="button" class="btn btn-outline btn-sm" id="btn-sec-email-resend">Resend OTP</button>
                          <button type="button" class="btn btn-ghost btn-sm" id="btn-sec-email-cancel">Cancel</button>
                        </div>
                      </form>`)
                }
              </div>

              <!-- Change Password Card (OTP sent ONLY to existing email) -->
              <div class="card" style="padding:18px 20px;">
                <h3 style="font-family:var(--font-display);margin:0 0 4px;font-size:1.06rem;">🔑 Change Owner Password</h3>
                <p class="xs muted" style="margin:0 0 12px;">OTP is sent to your existing email <strong>${Store.esc(curEmail)}</strong> only before updating your password.</p>

                ${ui.secPwErr ? `<div class="alerts-banner" style="margin:0 0 10px;padding:8px 10px;"><span class="xs fw-600" style="color:var(--danger);">${Store.esc(ui.secPwErr)}</span></div>` : ''}
                ${ui.secPwMsg ? `<div class="card" style="margin:0 0 10px;padding:8px 10px;background:var(--sage-soft);border-color:#9ec9b4;"><span class="xs fw-600" style="color:var(--sage);">${Store.esc(ui.secPwMsg)}</span></div>` : ''}

                ${!ui.secPwSentTo
                  ? `<button type="button" class="btn btn-dark btn-sm" id="btn-sec-pw-send">Send OTP to Current Email →</button>`
                  : `<form id="sec-pw-verify-form" class="flex-col gap-2">
                      <div class="field">
                        <label for="sec-pw-otp">6-Digit OTP Code *</label>
                        <input id="sec-pw-otp" class="input mono" type="text" name="otp" inputmode="numeric" maxlength="8" required placeholder="Enter 6-digit OTP" style="letter-spacing:0.18em;font-weight:700;" />
                      </div>
                      <div class="field">
                        <label for="sec-pw-new">New Password * <span class="xs muted" style="text-transform:none;">(min 6 chars)</span></label>
                        <input id="sec-pw-new" class="input" type="password" name="newPassword" minlength="6" required placeholder="Enter new password" autocomplete="new-password" />
                      </div>
                      <div class="field">
                        <label for="sec-pw-confirm">Confirm New Password *</label>
                        <input id="sec-pw-confirm" class="input" type="password" name="confirmPassword" minlength="6" required placeholder="Re-enter new password" autocomplete="new-password" />
                      </div>
                      <div class="flex gap-2 wrap" style="margin-top:4px;">
                        <button type="submit" class="btn btn-primary btn-sm" id="btn-sec-pw-verify">✓ Verify OTP &amp; Update Password</button>
                        <button type="button" class="btn btn-outline btn-sm" id="btn-sec-pw-resend">Resend OTP</button>
                        <button type="button" class="btn btn-ghost btn-sm" id="btn-sec-pw-cancel">Cancel</button>
                      </div>
                    </form>`
                }
              </div>
            </div>
            <p class="xs muted" style="margin:10px 0 0;">
              💡 OTP codes are sent by Supabase Auth. If an email contains a link instead of a 6-digit code, include <code class="mono">{{ .Token }}</code> inside the <strong>Magic Link / OTP</strong>, <strong>Change Email Address</strong>, and <strong>Reauthentication</strong> templates in Supabase Dashboard → Authentication → Emails.
            </p>`
        }
      </section>
    `;
  }

  function renderStaffDirectorySection() {
    const cs = global.CloudSync ? global.CloudSync.getStatus() : { mode: 'local', staff: null, staffList: [], teamList: [], staffRequests: [], restaurantCode: '' };
    const isMgr = Boolean(cs.isSuperAdmin || cs.staff?.role === 'owner' || cs.staff?.role === 'admin');
    // Strictly Restaurant Owner or Platform Admin: hidden from kitchen staff
    if (cs.mode === 'cloud' && !isMgr) return '';

    const team = cs.mode === 'cloud' ? (cs.teamList || []) : [];
    const list = cs.mode === 'cloud' ? (cs.staffList || []) : [];
    const requests = cs.mode === 'cloud' ? (cs.staffRequests || []) : [];
    const restCode = cs.restaurantCode || '';

    const pendingBanner = requests.length
      ? `<div class="alerts-banner" style="background:var(--amber-soft);border-color:#f3cf80;margin-bottom:16px;">
          <div class="flex items-center justify-between">
            <strong class="small" style="color:var(--amber);text-transform:uppercase;letter-spacing:0.05em;">⏳ Pending Staff Approval Requests (${requests.length})</strong>
          </div>
          ${requests.map((r) => `
            <div class="alert-item" style="border-color:#f0cb7a;">
              <div class="flex items-center gap-2 wrap">
                <strong>${Store.esc(r.displayName)}</strong>
                <span class="xs muted">${Store.esc(r.email)}</span>
                <span class="badge ${(r.requestedRole === 'owner' || r.requestedRole === 'admin') ? 'badge-dark' : 'badge-blue'}">Requested: ${(r.requestedRole === 'owner' || r.requestedRole === 'admin') ? 'Owner' : 'Kitchen'}</span>
                <span class="xs muted">· ${Store.timeAgo(r.createdAt)}</span>
              </div>
              <div class="flex gap-2 items-center wrap">
                <select class="select" data-req-role="${Store.esc(r.id)}" style="width:auto;padding:5px 8px;font-size:0.78rem;">
                  <option value="kitchen" ${r.requestedRole === 'kitchen' ? 'selected' : ''}>Approve as Kitchen</option>
                  <option value="owner" ${(r.requestedRole === 'owner' || r.requestedRole === 'admin') ? 'selected' : ''}>Approve as Owner</option>
                </select>
                <button class="btn btn-sage btn-sm" data-req-approve="${Store.esc(r.id)}">✓ Approve</button>
                <button class="btn btn-danger btn-sm" data-req-reject="${Store.esc(r.id)}">✕ Reject</button>
              </div>
            </div>
          `).join('')}
        </div>`
      : '';

    const teamRows = team.length
      ? team.map((m) => {
          const joined = m.createdAt ? new Date(m.createdAt).toLocaleDateString() : '—';
          return `
            <tr>
              <td>
                <div class="fw-700">${Store.esc(m.name)}</div>
                <div class="xs muted">${[m.phone, m.email].filter(Boolean).map((x) => Store.esc(x)).join(' · ') || 'No contact added'}</div>
              </td>
              <td>
                ${m.staffCode
                  ? `<button type="button" class="btn btn-outline btn-sm mono" data-tm-copy="${Store.esc(m.staffCode)}" title="Click to copy Staff Login ID" style="padding:3px 8px;font-size:0.78rem;">${Store.esc(m.staffCode)}</button>
                     <div class="xs muted" style="margin-top:2px;">${m.hasLogin ? '✓ Login active' : 'No password set'}</div>`
                  : `<span class="xs muted">No ID yet</span>`
                }
              </td>
              <td>
                <span class="badge badge-neutral">${Store.esc(m.role || 'Kitchen Staff')}</span>
              </td>
              <td class="xs muted">${m.shift ? Store.esc(m.shift) : '—'}</td>
              <td>
                <button type="button" class="btn btn-sm ${m.active ? 'btn-sage' : 'btn-outline'}" data-tm-toggle="${Store.esc(m.id)}" data-tm-active="${m.active ? 'false' : 'true'}">
                  ${m.active ? '● Active' : 'Off Duty'}
                </button>
              </td>
              <td class="xs muted">${Store.esc(joined)}</td>
              <td style="text-align:right;white-space:nowrap;">
                <button type="button" class="btn btn-ghost btn-sm" data-tm-pw="${Store.esc(m.id)}" data-tm-name="${Store.esc(m.name)}" data-tm-code="${Store.esc(m.staffCode || '')}">${m.hasLogin ? '🔑 Reset PW' : '🔑 Set PW'}</button>
                <button type="button" class="btn btn-ghost btn-sm" style="color:var(--danger);" data-tm-remove="${Store.esc(m.id)}">Remove</button>
              </td>
            </tr>`;
        }).join('')
      : `<tr><td colspan="7" style="text-align:center;padding:24px;" class="small muted">No staff added yet. Add your first staff member below to generate their Login ID!</td></tr>`;

    const createdStaffBanner = ui.lastCreatedStaff
      ? `<div class="card" style="padding:14px 16px;margin-bottom:14px;background:var(--sage-soft);border:1.5px solid #9ec9b4;">
          <div class="flex items-center justify-between gap-2 wrap">
            <div>
              <div class="fw-700 small" style="color:var(--sage);">✓ Staff Account Ready — ${Store.esc(ui.lastCreatedStaff.name)} (${Store.esc(ui.lastCreatedStaff.role)})</div>
              <div class="xs muted" style="margin-top:2px;">
                ${ui.lastCreatedStaff.hasLogin
                  ? `Share Staff ID <strong class="mono">${Store.esc(ui.lastCreatedStaff.staffCode)}</strong> + the password you set. They sign in via <strong>Login → Restaurant Login</strong> (opens Kitchen Board only).`
                  : `Staff ID <strong class="mono">${Store.esc(ui.lastCreatedStaff.staffCode)}</strong> saved. Click <strong>🔑 Set PW</strong> anytime to enable their login.`
                }
              </div>
            </div>
            <div class="flex gap-2 items-center">
              <button type="button" class="btn btn-sage btn-sm mono" data-tm-copy="${Store.esc(ui.lastCreatedStaff.staffCode)}">Copy ID: ${Store.esc(ui.lastCreatedStaff.staffCode)}</button>
              <button type="button" class="btn btn-ghost btn-sm" id="btn-dismiss-staff-banner">✕</button>
            </div>
          </div>
        </div>`
      : '';

    return `
      <section style="margin-top:28px;">
        <div class="flex items-end justify-between gap-2 wrap" style="margin-bottom:12px;">
          <div>
            <h2 style="font-family:var(--font-display);margin:0;font-size:1.26rem;">Staff Settings &amp; Team <span class="badge badge-dark" style="vertical-align:middle;margin-left:6px;font-size:0.68rem;">Owner / Platform Admin</span></h2>
            <p class="small muted" style="margin:2px 0 0;">Add staff and set their password here. Each staff member gets a unique <strong>Staff ID</strong> and signs in through <strong>Login → Restaurant Login</strong> (Kitchen Board only).</p>
          </div>
          <div class="flex items-center gap-2 wrap">
            ${restCode ? `<button type="button" class="btn btn-outline btn-sm mono" id="btn-copy-rest-code" data-code="${Store.esc(restCode)}" title="Click to copy your Owner Login ID">🔑 Owner ID: <strong>${Store.esc(restCode)}</strong></button>` : ''}
            <span class="badge badge-neutral">${team.length} staff</span>
          </div>
        </div>

        ${pendingBanner}
        ${createdStaffBanner}

        <div class="card" style="padding:18px 20px;margin-bottom:16px;background:var(--surface-warm);border-style:dashed;border-color:var(--line-strong);">
          <h3 style="font-family:var(--font-display);margin:0 0 6px;font-size:1.05rem;">➕ Add Staff Member &amp; Create Login</h3>
          <p class="xs muted" style="margin:0 0 12px;">Staff ID is generated automatically (e.g., <strong>GRL-S7K2</strong>). Staff can only view <strong>Kitchen Board &amp; Alerts</strong> — Settings, Menu &amp; Revenue stay locked.</p>
          <form id="add-team-form" class="form-grid">
            <div class="field">
              <label>Full Name *</label>
              <input class="input" name="name" required placeholder="e.g., Rahul Sharma" />
            </div>
            <div class="field">
              <label>Role *</label>
              <select class="select" name="role">
                <option value="Kitchen Staff">Kitchen Staff</option>
                <option value="Chef">Chef</option>
                <option value="Waiter / Server">Waiter / Server</option>
                <option value="Cashier">Cashier</option>
                <option value="Manager">Manager</option>
              </select>
            </div>
            <div class="field">
              <label>Login Password * <span class="xs muted" style="text-transform:none;font-weight:500;">(min 6 chars)</span></label>
              <input class="input" type="password" name="password" minlength="6" required placeholder="Set staff login password" autocomplete="new-password" />
            </div>
            <div class="field">
              <label>Phone Number (Optional)</label>
              <input class="input" name="phone" placeholder="+91 98765 43210" />
            </div>
            <div class="field">
              <label>Email Address (Optional)</label>
              <input class="input" type="email" name="email" placeholder="staff@restaurant.com" />
            </div>
            <div class="field">
              <label>Shift / Notes (Optional)</label>
              <input class="input" name="shift" placeholder="e.g., Morning 10 AM – 6 PM" />
            </div>
            <div style="grid-column:1/-1;display:flex;justify-content:flex-end;">
              <button type="submit" class="btn btn-primary btn-sm" id="btn-add-team">+ Add Staff &amp; Generate Login ID</button>
            </div>
          </form>
        </div>

        <div class="data-table-wrap" style="margin-bottom:${list.length ? '18px' : '0'};">
          <table class="data-table">
            <thead>
              <tr>
                <th>Staff Member</th>
                <th>Staff Login ID</th>
                <th>Role</th>
                <th>Shift</th>
                <th>Status</th>
                <th>Added</th>
                <th style="text-align:right;">Manage</th>
              </tr>
            </thead>
            <tbody>${teamRows}</tbody>
          </table>
        </div>

        ${list.length ? `
          <div class="xs muted fw-700" style="text-transform:uppercase;letter-spacing:0.05em;margin:14px 0 8px;">Restaurant Login Account(s)</div>
          <div class="data-table-wrap">
            <table class="data-table">
              <tbody>
                ${list.map((m) => `
                  <tr>
                    <td>
                      <div class="fw-700">${Store.esc(m.displayName)}</div>
                      <div class="xs muted">${Store.esc(m.email)}</div>
                    </td>
                    <td><span class="badge ${(m.role === 'owner' || m.role === 'admin') ? 'badge-dark' : 'badge-blue'}">${(m.role === 'owner' || m.role === 'admin') ? '👑 Owner' : '🍳 Kitchen'}</span></td>
                    <td style="text-align:right;">
                      ${m.userId === (cs.user?.uid || '')
                        ? `<span class="xs muted">${cs.isSuperAdmin ? 'Platform Admin' : 'Current Owner'}</span>`
                        : `<button type="button" class="btn btn-ghost btn-sm" style="color:var(--danger);" data-s-remove="${Store.esc(m.userId)}">Remove</button>`
                      }
                    </td>
                  </tr>`).join('')}
              </tbody>
            </table>
          </div>
        ` : ''}
      </section>
    `;
  }

  function renderDishModal(state) {
    const item = ui.editingId ? state.menu.find((m) => m.id === ui.editingId) : null;
    const activePreviewImg = ui.draftPhotoRemoved
      ? ''
      : (ui.draftPhotoDataUrl || item?.image || '');
    const previewMarkup = activePreviewImg
      ? `<img src="${Store.esc(activePreviewImg)}" alt="Dish preview" />`
      : (global.DishArt && item ? global.DishArt.render({ ...item, image: '' }) : `<span style="font-size:2rem;">${Store.esc(item?.emoji || '🍽️')}</span>`);

    return `
      <div class="overlay" data-a-overlay="dish">
        <div class="modal">
          <div class="modal-head">
            <h2 class="modal-title">${item ? 'Edit Dish' : 'Add New Dish'}</h2>
            <button class="btn btn-ghost btn-icon" data-a-act="close">✕</button>
          </div>
          <form id="dish-form">
            <div class="modal-body form-grid">
              <div class="field" style="grid-column:1/-1;">
                <label>Dish Photo</label>
                <div class="dish-photo-picker">
                  <div class="dish-photo-preview" id="dish-photo-preview">${previewMarkup}</div>
                  <div class="flex-col gap-2" style="flex:1;min-width:190px;">
                    <div class="flex gap-2 wrap">
                      <label class="btn btn-dark btn-sm" style="cursor:pointer;text-transform:none;margin:0;">
                        📷 Upload Photo
                        <input id="dish-photo-file" type="file" accept="image/*" style="display:none;" />
                      </label>
                      ${activePreviewImg ? `<button type="button" class="btn btn-ghost btn-sm" id="dish-photo-remove" style="color:var(--danger);">Remove Photo</button>` : ''}
                    </div>
                    <input class="input" id="dish-photo-url" name="imageUrl" type="url" placeholder="Or paste image URL (https://...)" value="${Store.esc((!ui.draftPhotoRemoved && !ui.draftPhotoDataUrl && item?.image && item.image.startsWith('http')) ? item.image : '')}" style="padding:7px 10px;font-size:0.82rem;" />
                    <div class="xs muted">Uploaded photos are resized &amp; saved directly to Supabase Storage so every customer phone sees them fast.</div>
                  </div>
                </div>
              </div>

              <div class="field" style="grid-column:1/-1;">
                <label>Dish Name</label>
                <input class="input" name="name" value="${Store.esc(item?.name || '')}" required placeholder="e.g., Smoked Paneer Tikka" />
              </div>
              <div class="field">
                <label>Category</label>
                <input class="input" name="category" value="${Store.esc(item?.category || 'Mains')}" list="cat-list" required />
                <datalist id="cat-list">
                  <option value="Starters"></option>
                  <option value="Pizza"></option>
                  <option value="Mains"></option>
                  <option value="Drinks"></option>
                  <option value="Desserts"></option>
                </datalist>
              </div>
              <div class="field">
                <label>Full Price (${Store.esc(state.settings.currency)})</label>
                <input class="input" type="number" step="0.01" min="0" name="price" value="${item?.price ?? 350}" required />
              </div>
              <div class="field">
                <label style="display:flex;align-items:center;justify-content:space-between;gap:8px;">
                  <span>Half Dish Price (${Store.esc(state.settings.currency)})</span>
                  <span style="display:inline-flex;align-items:center;gap:5px;text-transform:none;font-weight:600;">
                    <input type="checkbox" id="dish-half-toggle" name="halfAvailable" ${item?.halfAvailable ? 'checked' : ''} /> Enable
                  </span>
                </label>
                <input class="input" id="dish-half-price" type="number" step="0.01" min="0" name="halfPrice" value="${item?.halfPrice ?? ''}" placeholder="e.g., 210" ${item?.halfAvailable ? '' : 'disabled'} />
              </div>
              <div class="field">
                <label>Prep Time</label>
                <input class="input" name="prepTime" value="${Store.esc(item?.prepTime || '15 min')}" />
              </div>
              <div class="field">
                <label>Emoji Fallback</label>
                <input class="input" name="emoji" value="${Store.esc(item?.emoji || '🍽️')}" />
              </div>
              <div class="field" style="grid-column:1/-1;">
                <label>Description <span class="xs muted" style="text-transform:none;font-weight:500;">(optional)</span></label>
                <textarea class="textarea" name="description" placeholder="Short description of ingredients or flavor…">${Store.esc(item?.description || '')}</textarea>
              </div>
              <div class="field" style="grid-column:1/-1;">
                <label style="display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap;">
                  <span>Add-Ons &amp; Customizations (${ui.draftAddons.length})</span>
                  <button type="button" class="btn btn-outline btn-sm" id="btn-addon-add" style="text-transform:none;padding:3px 10px;font-size:0.75rem;">+ Add Extra</button>
                </label>
                <div class="addon-editor" id="addon-editor-list">
                  ${ui.draftAddons.length
                    ? ui.draftAddons.map((ad, i) => `
                        <div class="addon-row" data-addon-idx="${i}">
                          <input class="input" type="text" data-addon-name="${i}" value="${Store.esc(ad.name)}" placeholder="e.g., Extra Cheese" />
                          <input class="input mono" type="number" step="1" min="0" data-addon-price="${i}" value="${ad.price}" placeholder="Price" />
                          <button type="button" class="btn btn-ghost btn-icon" data-addon-del="${i}" aria-label="Remove add-on" style="color:var(--danger);width:34px;height:34px;">✕</button>
                        </div>
                      `).join('')
                    : `<div class="xs muted" style="padding:4px 0;">No extras yet — tap <strong>+ Add Extra</strong> or pick a quick preset below.</div>`
                  }
                </div>
                <div class="flex gap-1 wrap" style="margin-top:6px;">
                  ${ADDON_PRESETS.map((p, i) => `
                    <button type="button" class="filter-pill addon-preset-btn" data-addon-preset="${i}">+ ${Store.esc(p.name)}${p.price > 0 ? ` (${Store.formatMoney(p.price)})` : ''}</button>
                  `).join('')}
                </div>
              </div>
              <div class="flex gap-4 wrap" style="grid-column:1/-1;">
                <label class="flex items-center gap-2 small fw-600" style="text-transform:none;">
                  <input type="checkbox" name="veg" ${(item ? item.veg : true) ? 'checked' : ''} /> Vegetarian
                </label>
                <label class="flex items-center gap-2 small fw-600" style="text-transform:none;">
                  <input type="checkbox" name="spicy" ${item?.spicy ? 'checked' : ''} /> Spicy
                </label>
                <label class="flex items-center gap-2 small fw-600" style="text-transform:none;">
                  <input type="checkbox" name="chefPick" ${item?.chefPick ? 'checked' : ''} /> ★ House Special
                </label>
                <label class="flex items-center gap-2 small fw-600" style="text-transform:none;color:var(--amber);">
                  <input type="checkbox" name="comboUpsell" ${item?.comboUpsell ? 'checked' : ''} /> ✨ Pair-It Upsell (show in Cart)
                </label>
              </div>
            </div>
            <div class="modal-foot">
              <button type="button" class="btn btn-outline" data-a-act="close">Cancel</button>
              <button type="submit" class="btn btn-primary" id="dish-save-btn">${item ? 'Save Dish' : 'Add to Menu'}</button>
            </div>
          </form>
        </div>
      </div>`;
  }

  function bindAdminEvents(container) {
    const rerender = () => renderAdmin(container);

    container.querySelectorAll('[data-a-photo]').forEach((inp) => {
      inp.addEventListener('change', async (e) => {
        const file = e.target.files?.[0];
        const id = inp.dataset.aPhoto;
        if (!file || !id) return;
        const item = Store.getState().menu.find((m) => m.id === id);
        if (!item) return;

        const thumbLbl = container.querySelector(`[data-a-thumb-lbl="${id}"]`);
        const overlay = thumbLbl?.querySelector('.mini-thumb-overlay');
        if (thumbLbl) thumbLbl.classList.add('is-uploading');
        if (overlay) overlay.textContent = '⏳';

        try {
          const { dataUrl, blob } = await compressImageFile(file);
          let finalUrl = dataUrl;
          const cs = global.CloudSync ? global.CloudSync.getStatus() : { mode: 'local' };
          if (cs.mode === 'cloud' && cs.staff && global.CloudSync.uploadDishImage) {
            App.toast(`Uploading photo for ${item.name}…`);
            finalUrl = await global.CloudSync.uploadDishImage(blob, id);
          }
          Store.updateMenuItem(id, { image: finalUrl });
          App.toast(`Updated photo for ${item.name}!`, 'sage');
        } catch (err) {
          App.toast(err?.message || 'Failed to upload dish photo', 'accent');
          if (thumbLbl) thumbLbl.classList.remove('is-uploading');
          if (overlay) overlay.textContent = '📷';
        } finally {
          inp.value = '';
        }
      });
    });

    container.querySelectorAll('[data-a-special]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const id = btn.dataset.aSpecial;
        const item = Store.getState().menu.find((m) => m.id === id);
        if (!item) return;
        const nextVal = !item.chefPick;
        Store.updateMenuItem(id, { chefPick: nextVal });
        App.toast(nextVal ? `★ "${item.name}" added to House Specials!` : `"${item.name}" removed from House Specials`, nextVal ? 'sage' : undefined);
      });
    });

    container.querySelectorAll('[data-a-stock]').forEach((chk) => {
      chk.addEventListener('change', () => {
        Store.updateMenuItem(chk.dataset.aStock, { available: chk.checked });
        App.toast(chk.checked ? 'Dish marked In Stock' : 'Dish marked Sold Out');
      });
    });

    container.querySelectorAll('[data-a-half]').forEach((chk) => {
      chk.addEventListener('change', () => {
        const id = chk.dataset.aHalf;
        const item = Store.getState().menu.find((m) => m.id === id);
        if (!item) return;
        const halfPrice = chk.checked
          ? (item.halfPrice != null ? item.halfPrice : Math.round(Number(item.price || 0) * 0.6))
          : item.halfPrice;
        Store.updateMenuItem(id, { halfAvailable: chk.checked, halfPrice });
        App.toast(chk.checked ? `Half Dish enabled for ${item.name} (${Store.formatMoney(halfPrice)})` : `Half Dish disabled for ${item.name}`);
      });
    });

    container.querySelectorAll('[data-a-half-price]').forEach((inp) => {
      inp.addEventListener('change', () => {
        const id = inp.dataset.aHalfPrice;
        const val = Math.max(0, Number(inp.value || 0));
        Store.updateMenuItem(id, { halfAvailable: true, halfPrice: val });
        App.toast(`Half dish price updated to ${Store.formatMoney(val)}`, 'sage');
      });
    });

    container.querySelectorAll('[data-a-overlay]').forEach((ov) =>
      ov.addEventListener('click', (e) => {
        if (e.target === ov) { ui.addOpen = false; ui.editingId = null; resetPhotoDraft(); rerender(); }
      })
    );

    container.querySelectorAll('[data-a-act]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const act = btn.dataset.aAct;
        if (act === 'open-add') { ui.addOpen = true; ui.editingId = null; resetPhotoDraft(); resetAddonDraft([]); rerender(); }
        else if (act === 'edit') {
          const found = Store.getState().menu.find((m) => m.id === btn.dataset.id);
          ui.editingId = btn.dataset.id; ui.addOpen = false; resetPhotoDraft(); resetAddonDraft(found?.addons || []); rerender();
        }
        else if (act === 'close') { ui.addOpen = false; ui.editingId = null; resetPhotoDraft(); resetAddonDraft([]); rerender(); }
        else if (act === 'del') {
          Store.deleteMenuItem(btn.dataset.id);
          App.toast('Dish removed from menu');
        } else if (act === 'reset') {
          if (confirm('Reset all tables, menu items, and orders to the demo dataset?')) {
            Store.resetDemoData();
            App.toast('Demo data restored', 'sage');
          }
        }
      });
    });

    // Dish photo upload / preview / remove
    const fileInput = container.querySelector('#dish-photo-file');
    if (fileInput) {
      fileInput.addEventListener('change', async (e) => {
        const file = e.target.files?.[0];
        if (!file) return;
        try {
          const { dataUrl, blob } = await compressImageFile(file);
          ui.draftPhotoDataUrl = dataUrl;
          ui.draftPhotoBlob = blob;
          ui.draftPhotoRemoved = false;
          const prev = container.querySelector('#dish-photo-preview');
          if (prev) prev.innerHTML = `<img src="${dataUrl}" alt="Dish preview" />`;
          const urlInp = container.querySelector('#dish-photo-url');
          if (urlInp) urlInp.value = '';
          App.toast('Photo ready! Click Save / Add Dish to publish.', 'sage');
        } catch (err) {
          App.toast(err.message, 'accent');
        }
      });
    }

    const urlInput = container.querySelector('#dish-photo-url');
    if (urlInput) {
      urlInput.addEventListener('input', (e) => {
        const val = e.target.value.trim();
        if (val && /^https?:\/\//i.test(val)) {
          ui.draftPhotoBlob = null;
          ui.draftPhotoDataUrl = null;
          ui.draftPhotoRemoved = false;
          const prev = container.querySelector('#dish-photo-preview');
          if (prev) prev.innerHTML = `<img src="${Store.esc(val)}" alt="Dish preview" />`;
        }
      });
    }

    const rmPhoto = container.querySelector('#dish-photo-remove');
    if (rmPhoto) {
      rmPhoto.addEventListener('click', () => {
        ui.draftPhotoBlob = null;
        ui.draftPhotoDataUrl = null;
        ui.draftPhotoRemoved = true;
        rerender();
      });
    }

    // Website Logo picker & Accent color sync
    const logoFile = container.querySelector('#site-logo-file');
    if (logoFile) {
      logoFile.addEventListener('change', async (e) => {
        const file = e.target.files?.[0];
        if (!file) return;
        try {
          const { dataUrl, blob } = await compressImageFile(file, { maxDim: 512, preserveAlpha: true });
          ui.draftLogoDataUrl = dataUrl;
          ui.draftLogoBlob = blob;
          ui.draftLogoRemoved = false;
          const prev = container.querySelector('#site-logo-preview');
          if (prev) prev.innerHTML = `<img src="${dataUrl}" alt="Logo preview" />`;
          const inp = container.querySelector('#site-logo-url');
          if (inp) inp.value = '';
          App.toast('Logo ready! Click Save Website Settings to publish.', 'sage');
        } catch (err) {
          App.toast(err.message, 'accent');
        }
      });
    }

    const logoUrlInp = container.querySelector('#site-logo-url');
    if (logoUrlInp) {
      logoUrlInp.addEventListener('input', (e) => {
        const val = e.target.value.trim();
        if (val && /^https?:\/\//i.test(val)) {
          ui.draftLogoBlob = null;
          ui.draftLogoDataUrl = null;
          ui.draftLogoRemoved = false;
          const prev = container.querySelector('#site-logo-preview');
          if (prev) prev.innerHTML = `<img src="${Store.esc(val)}" alt="Logo preview" />`;
        }
      });
    }

    const logoRm = container.querySelector('#site-logo-remove');
    if (logoRm) {
      logoRm.addEventListener('click', () => {
        ui.draftLogoBlob = null;
        ui.draftLogoDataUrl = null;
        ui.draftLogoRemoved = true;
        rerender();
      });
    }

    const accentPicker = container.querySelector('#site-accent-picker');
    const accentHex = container.querySelector('#site-accent-hex');
    if (accentPicker && accentHex) {
      accentPicker.addEventListener('input', () => { accentHex.value = accentPicker.value; });
      accentHex.addEventListener('input', () => {
        if (/^#[0-9a-fA-F]{6}$/.test(accentHex.value.trim())) accentPicker.value = accentHex.value.trim();
      });
    }

    const settingsForm = container.querySelector('#settings-form');
    if (settingsForm) {
      settingsForm.addEventListener('submit', async (e) => {
        e.preventDefault();
        const saveBtn = settingsForm.querySelector('#settings-save-btn');
        const fd = new FormData(settingsForm);
        const cur = Store.getState().settings;
        let finalLogo = ui.draftLogoRemoved
          ? ''
          : (String(fd.get('logoUrl') || '').trim() || cur.logoUrl || '');
        const hexVal = String(container.querySelector('#site-accent-hex')?.value || fd.get('accent') || '#c84b31').trim();
        const safeAccent = /^#[0-9a-fA-F]{3,8}$/.test(hexVal) ? hexVal : '#c84b31';

        try {
          if (ui.draftLogoBlob) {
            const cs = global.CloudSync ? global.CloudSync.getStatus() : { mode: 'local' };
            if (cs.mode === 'cloud' && cs.staff && global.CloudSync.uploadBrandingLogo) {
              if (saveBtn) { saveBtn.disabled = true; saveBtn.textContent = 'Uploading logo…'; }
              finalLogo = await global.CloudSync.uploadBrandingLogo(ui.draftLogoBlob);
            } else {
              finalLogo = ui.draftLogoDataUrl || '';
            }
          }

          Store.updateSettings({
            restaurantName: String(fd.get('restaurantName') || '').trim() || 'Saffron & Ember',
            tagline: String(fd.get('tagline') || '').trim(),
            logoUrl: finalLogo,
            openingHours: String(fd.get('openingHours') || '').trim(),
            phone: String(fd.get('phone') || '').trim(),
            address: String(fd.get('address') || '').trim(),
            accent: safeAccent,
            currency: String(fd.get('currency') || '₹'),
            taxRate: Number(fd.get('taxRate') || 0),
            serviceCharge: Number(fd.get('serviceCharge') || 0),
            parcelCharge: Math.max(0, Number(fd.get('parcelCharge') ?? 20)),
            upiId: String(fd.get('upiId') || '').trim(),
            upiName: String(fd.get('upiName') || '').trim(),
            whatsappNumber: String(fd.get('whatsappNumber') || '').trim(),
            freeParcelOver: Math.max(0, Number(fd.get('freeParcelOver') || 0)),
            specialBanner: String(fd.get('specialBanner') || '').trim(),
            promoCode: String(fd.get('promoCode') || '').trim().toUpperCase(),
            promoDiscountPct: Math.min(80, Math.max(0, Number(fd.get('promoDiscountPct') || 0))),
            promoMinOrder: Math.max(0, Number(fd.get('promoMinOrder') || 0)),
            isOpen: fd.get('isOpen') === 'on',
            closedMessage: String(fd.get('closedMessage') || '').trim(),
            googleReviewUrl: String(fd.get('googleReviewUrl') || '').trim()
          });
          resetLogoDraft();
          App.toast('Website branding & settings saved!', 'sage');
        } catch (err) {
          App.toast(err?.message || 'Failed to save logo', 'accent');
          if (saveBtn) { saveBtn.disabled = false; saveBtn.textContent = 'Save Website Settings'; }
        }
      });
    }

    // Report period pills & CSV export (#3)
    container.querySelectorAll('[data-rep-period]').forEach((b) =>
      b.addEventListener('click', () => { ui.reportPeriod = b.dataset.repPeriod; rerender(); })
    );

    container.querySelectorAll('[data-fb-del]').forEach((b) =>
      b.addEventListener('click', async () => {
        if (!confirm('Delete this customer feedback entry?')) return;
        try {
          await global.CloudSync.deleteFeedback(b.dataset.fbDel);
          App.toast('Feedback removed');
          rerender();
        } catch (err) { App.toast(err?.message || 'Failed to delete', 'accent'); }
      })
    );

    const exportBtn = container.querySelector('#btn-export-csv');
    if (exportBtn) {
      exportBtn.addEventListener('click', () => {
        const orders = filterOrdersByPeriod(Store.getState().orders, ui.reportPeriod);
        const escCsv = (v) => `"${String(v ?? '').replace(/"/g, '""')}"`;
        const header = ['OrderNo', 'Date', 'Table', 'Guest', 'Status', 'Paid', 'PaymentMethod', 'Cancelled', 'CancelReason', 'Promo', 'Discount', 'Subtotal', 'Tax', 'Service', 'Total', 'Items'].join(',');
        const lines = orders.map((o) => {
          const sub = Store.calcOrderSubtotal(o);
          const tot = Store.calcTotals(sub, Number(o.discountAmount || 0));
          const itemsStr = (o.items || []).map((i) => `${i.qty}x ${i.name}${i.portion === 'half' ? ' (Half)' : ''}${i.isParcel ? ' [Parcel]' : ''}`).join('; ');
          return [o.orderNo, new Date(o.createdAt || Date.now()).toISOString(), o.tableCode, o.guestName || '', o.status, o.paid ? 'Yes' : 'No', o.paymentMethod || 'unpaid', o.cancelled ? 'Yes' : 'No', o.cancelReason || '', o.promoCode || '', tot.discount.toFixed(2), tot.subtotal.toFixed(2), tot.tax.toFixed(2), tot.service.toFixed(2), tot.total.toFixed(2), itemsStr].map(escCsv).join(',');
        });
        const blob = new Blob([[header, ...lines].join('\n')], { type: 'text/csv;charset=utf-8;' });
        const a = document.createElement('a');
        a.href = URL.createObjectURL(blob);
        const slug = (global.CloudSync?.getStatus?.().restaurantSlug || Store.getState().settings.restaurantName || 'restaurant').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
        a.download = `${slug || 'restaurant'}-sales-${ui.reportPeriod}.csv`;
        document.body.appendChild(a);
        a.click();
        a.remove();
        App.toast(`Exported ${orders.length} orders to CSV!`, 'sage');
      });
    }

    // Admin-only Pending Staff Requests Approve / Reject
    container.querySelectorAll('[data-req-approve]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const reqId = btn.dataset.reqApprove;
        const roleSel = container.querySelector(`[data-req-role="${reqId}"]`);
        const role = roleSel ? roleSel.value : 'kitchen';
        try {
          btn.disabled = true;
          btn.textContent = 'Approving…';
          await global.CloudSync.approveStaffRequest(reqId, role);
          App.toast(`Approved staff request as ${role}! They can sign in immediately.`, 'sage');
        } catch (err) {
          App.toast(err?.message || 'Failed to approve request', 'accent');
          btn.disabled = false;
          btn.textContent = '✓ Approve';
        }
      });
    });

    container.querySelectorAll('[data-req-reject]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        if (!confirm('Reject this staff account request?')) return;
        try {
          await global.CloudSync.rejectStaffRequest(btn.dataset.reqReject);
          App.toast('Staff request rejected');
        } catch (err) {
          App.toast(err?.message || 'Failed to reject request', 'accent');
        }
      });
    });

    // Admin-only Staff Management actions
    container.querySelectorAll('[data-s-role]').forEach((sel) => {
      sel.addEventListener('change', async () => {
        try {
          await global.CloudSync.saveStaffMember({
            userId: sel.dataset.sRole,
            email: sel.dataset.sEmail,
            displayName: sel.dataset.sName,
            role: sel.value
          });
          App.toast(`Updated ${sel.dataset.sName} to ${sel.value}`, 'sage');
        } catch (err) {
          App.toast(err?.message || 'Failed to update role', 'accent');
        }
      });
    });

    container.querySelectorAll('[data-s-remove]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        if (!confirm('Revoke staff access for this account? They will no longer be able to open Settings or Kitchen Board.')) return;
        try {
          await global.CloudSync.removeStaffMember(btn.dataset.sRemove);
          App.toast('Staff access revoked', 'sage');
        } catch (err) {
          App.toast(err?.message || 'Failed to remove staff', 'accent');
        }
      });
    });

    // Account Security (Step 1: Verify Previous Email OTP -> Step 2: Enter New Email -> Step 3: Verify New Email OTP)
    const secOldSend = container.querySelector('#btn-sec-old-send');
    if (secOldSend) {
      secOldSend.addEventListener('click', async () => {
        ui.secEmailErr = '';
        ui.secEmailMsg = '';
        try {
          secOldSend.disabled = true;
          secOldSend.textContent = 'Sending OTP…';
          const sentTo = await global.CloudSync.requestCurrentEmailOtp();
          ui.secOldOtpSent = true;
          ui.secEmailMsg = `OTP sent to your current email ${sentTo}. Check your inbox (and spam).`;
          App.toast(`OTP sent to ${sentTo}!`, 'sage');
          rerender();
        } catch (err) {
          ui.secEmailErr = err?.message || 'Could not send OTP to current email.';
          rerender();
        }
      });
    }

    const secOldVerifyForm = container.querySelector('#sec-old-verify-form');
    if (secOldVerifyForm) {
      secOldVerifyForm.addEventListener('submit', async (e) => {
        e.preventDefault();
        const btn = secOldVerifyForm.querySelector('#btn-sec-old-verify');
        const fd = new FormData(secOldVerifyForm);
        const otp = String(fd.get('otp') || '').trim();
        ui.secEmailErr = '';
        try {
          if (btn) { btn.disabled = true; btn.textContent = 'Verifying…'; }
          await global.CloudSync.verifyCurrentEmailOtp(otp);
          ui.secOldVerified = true;
          ui.secEmailStep = 'enter-new';
          ui.secEmailMsg = '✓ Current email verified! Now enter your new email address below.';
          App.toast('Current email verified! Add your new email.', 'sage');
          rerender();
        } catch (err) {
          ui.secEmailErr = err?.message || 'Invalid or expired OTP code.';
          rerender();
        }
      });
    }

    const secOldResend = container.querySelector('#btn-sec-old-resend');
    if (secOldResend) {
      secOldResend.addEventListener('click', async () => {
        ui.secEmailErr = '';
        try {
          secOldResend.disabled = true;
          const sentTo = await global.CloudSync.requestCurrentEmailOtp();
          ui.secEmailMsg = `New OTP resent to ${sentTo}.`;
          App.toast('OTP resent!', 'sage');
          rerender();
        } catch (err) {
          ui.secEmailErr = err?.message || 'Could not resend OTP.';
          rerender();
        }
      });
    }

    const secEmailSendForm = container.querySelector('#sec-email-send-form');
    if (secEmailSendForm) {
      secEmailSendForm.addEventListener('submit', async (e) => {
        e.preventDefault();
        const btn = secEmailSendForm.querySelector('#btn-sec-email-send');
        const fd = new FormData(secEmailSendForm);
        const newEmail = String(fd.get('newEmail') || '').trim().toLowerCase();
        ui.secEmailErr = '';
        ui.secEmailMsg = '';
        try {
          if (btn) { btn.disabled = true; btn.textContent = 'Sending OTP…'; }
          await global.CloudSync.requestEmailChangeOtp(newEmail);
          ui.secEmailPending = newEmail;
          ui.secEmailStep = 'verify-new';
          ui.secEmailMsg = `OTP sent to ${newEmail}. Check your inbox (and spam folder).`;
          App.toast(`OTP sent to ${newEmail}!`, 'sage');
          rerender();
        } catch (err) {
          ui.secEmailErr = err?.message || 'Failed to send email change OTP.';
          rerender();
        }
      });
    }

    const secEmailVerifyForm = container.querySelector('#sec-email-verify-form');
    if (secEmailVerifyForm) {
      secEmailVerifyForm.addEventListener('submit', async (e) => {
        e.preventDefault();
        const btn = secEmailVerifyForm.querySelector('#btn-sec-email-verify');
        const fd = new FormData(secEmailVerifyForm);
        const otp = String(fd.get('otp') || '').trim();
        ui.secEmailErr = '';
        try {
          if (btn) { btn.disabled = true; btn.textContent = 'Verifying…'; }
          const updated = await global.CloudSync.verifyEmailChangeOtp(ui.secEmailPending, otp);
          ui.secOldOtpSent = false;
          ui.secOldVerified = false;
          ui.secEmailPending = '';
          ui.secEmailStep = 'verify-old';
          ui.secEmailMsg = `✓ Email verified & updated to ${updated}!`;
          App.toast(`Owner email changed to ${updated}!`, 'sage');
          rerender();
        } catch (err) {
          ui.secEmailErr = err?.message || 'Invalid or expired OTP code.';
          rerender();
        }
      });
    }

    const secEmailResend = container.querySelector('#btn-sec-email-resend');
    if (secEmailResend && ui.secEmailPending) {
      secEmailResend.addEventListener('click', async () => {
        ui.secEmailErr = '';
        try {
          secEmailResend.disabled = true;
          await global.CloudSync.requestEmailChangeOtp(ui.secEmailPending);
          ui.secEmailMsg = `New OTP resent to ${ui.secEmailPending}.`;
          App.toast('OTP resent!', 'sage');
          rerender();
        } catch (err) {
          ui.secEmailErr = err?.message || 'Could not resend OTP.';
          rerender();
        }
      });
    }

    const secEmailCancel = container.querySelector('#btn-sec-email-cancel');
    if (secEmailCancel) {
      secEmailCancel.addEventListener('click', () => {
        ui.secOldOtpSent = false;
        ui.secOldVerified = false;
        ui.secEmailPending = '';
        ui.secEmailStep = 'verify-old';
        ui.secEmailErr = '';
        ui.secEmailMsg = '';
        rerender();
      });
    }

    const secPwSend = container.querySelector('#btn-sec-pw-send');
    if (secPwSend) {
      secPwSend.addEventListener('click', async () => {
        ui.secPwErr = '';
        ui.secPwMsg = '';
        try {
          secPwSend.disabled = true;
          secPwSend.textContent = 'Sending OTP…';
          const sentTo = await global.CloudSync.requestPasswordChangeOtp();
          ui.secPwSentTo = sentTo || 'your email';
          ui.secPwMsg = `OTP sent to ${ui.secPwSentTo}. Check your inbox (and spam folder).`;
          App.toast('Password OTP sent to your email!', 'sage');
          rerender();
        } catch (err) {
          ui.secPwErr = err?.message || 'Could not send password OTP.';
          rerender();
        }
      });
    }

    const secPwVerifyForm = container.querySelector('#sec-pw-verify-form');
    if (secPwVerifyForm) {
      secPwVerifyForm.addEventListener('submit', async (e) => {
        e.preventDefault();
        const btn = secPwVerifyForm.querySelector('#btn-sec-pw-verify');
        const fd = new FormData(secPwVerifyForm);
        const otp = String(fd.get('otp') || '').trim();
        const newPw = String(fd.get('newPassword') || '');
        const confirmPw = String(fd.get('confirmPassword') || '');
        ui.secPwErr = '';
        if (newPw.length < 6) {
          ui.secPwErr = 'New password must be at least 6 characters.';
          rerender();
          return;
        }
        if (newPw !== confirmPw) {
          ui.secPwErr = 'Passwords do not match.';
          rerender();
          return;
        }
        try {
          if (btn) { btn.disabled = true; btn.textContent = 'Updating…'; }
          await global.CloudSync.verifyPasswordChangeOtp(otp, newPw);
          ui.secPwSentTo = '';
          ui.secPwMsg = '✓ Password updated successfully!';
          App.toast('Password updated securely with OTP!', 'sage');
          rerender();
        } catch (err) {
          ui.secPwErr = err?.message || 'Invalid or expired OTP code.';
          rerender();
        }
      });
    }

    const secPwResend = container.querySelector('#btn-sec-pw-resend');
    if (secPwResend) {
      secPwResend.addEventListener('click', async () => {
        ui.secPwErr = '';
        try {
          secPwResend.disabled = true;
          const sentTo = await global.CloudSync.requestPasswordChangeOtp();
          ui.secPwMsg = `New OTP resent to ${sentTo || ui.secPwSentTo}.`;
          App.toast('OTP resent!', 'sage');
          rerender();
        } catch (err) {
          ui.secPwErr = err?.message || 'Could not resend OTP.';
          rerender();
        }
      });
    }

    const secPwCancel = container.querySelector('#btn-sec-pw-cancel');
    if (secPwCancel) {
      secPwCancel.addEventListener('click', () => {
        ui.secPwSentTo = '';
        ui.secPwErr = '';
        ui.secPwMsg = '';
        rerender();
      });
    }

    const copyCodeBtn = container.querySelector('#btn-copy-rest-code');
    if (copyCodeBtn) {
      copyCodeBtn.addEventListener('click', () => {
        const code = copyCodeBtn.dataset.code || '';
        navigator.clipboard?.writeText(code)
          .then(() => App.toast(`Copied Restaurant Login ID: ${code}`, 'sage'))
          .catch(() => App.toast(`Restaurant Login ID: ${code}`));
      });
    }

    const addTeamForm = container.querySelector('#add-team-form');
    if (addTeamForm) {
      addTeamForm.addEventListener('submit', async (e) => {
        e.preventDefault();
        const fd = new FormData(addTeamForm);
        const btn = addTeamForm.querySelector('#btn-add-team');
        const pw = String(fd.get('password') || '');
        if (pw.length < 6) {
          App.toast('Staff password must be at least 6 characters.', 'accent');
          return;
        }
        try {
          if (btn) { btn.disabled = true; btn.textContent = 'Creating login…'; }
          const created = await global.CloudSync.addTeamMember({
            name: String(fd.get('name') || ''),
            role: String(fd.get('role') || 'Kitchen Staff'),
            phone: String(fd.get('phone') || ''),
            email: String(fd.get('email') || ''),
            shift: String(fd.get('shift') || ''),
            password: pw
          });
          ui.lastCreatedStaff = created;
          addTeamForm.reset();
          App.toast(`Added ${created.name}! Staff Login ID: ${created.staffCode}`, 'sage');
          rerender();
        } catch (err) {
          App.toast(err?.message || 'Failed to add staff member', 'accent');
        } finally {
          if (btn) { btn.disabled = false; btn.textContent = '+ Add Staff & Generate Login ID'; }
        }
      });
    }

    container.querySelectorAll('[data-tm-copy]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const code = btn.dataset.tmCopy || '';
        navigator.clipboard?.writeText(code)
          .then(() => App.toast(`Copied Staff Login ID: ${code}`, 'sage'))
          .catch(() => App.toast(`Staff Login ID: ${code}`));
      });
    });

    const dismissBannerBtn = container.querySelector('#btn-dismiss-staff-banner');
    if (dismissBannerBtn) {
      dismissBannerBtn.addEventListener('click', () => {
        ui.lastCreatedStaff = null;
        rerender();
      });
    }

    container.querySelectorAll('[data-tm-pw]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const name = btn.dataset.tmName || 'staff member';
        const curCode = btn.dataset.tmCode || '';
        const newPw = prompt(`Set a new login password for "${name}"${curCode ? ` (${curCode})` : ''} (min 6 characters):`);
        if (newPw === null) return;
        if (newPw.length < 6) {
          App.toast('Password must be at least 6 characters.', 'accent');
          return;
        }
        try {
          const code = await global.CloudSync.setTeamMemberPassword(btn.dataset.tmPw, newPw);
          ui.lastCreatedStaff = { name, staffCode: code, role: 'Staff', hasLogin: true };
          App.toast(`Updated password! Login ID: ${code}`, 'sage');
          rerender();
        } catch (err) {
          App.toast(err?.message || 'Failed to update password', 'accent');
        }
      });
    });

    container.querySelectorAll('[data-tm-toggle]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const nextActive = btn.dataset.tmActive === 'true';
        try {
          await global.CloudSync.updateTeamMember(btn.dataset.tmToggle, { active: nextActive });
          App.toast(nextActive ? 'Staff marked Active' : 'Staff marked Off Duty', nextActive ? 'sage' : '');
        } catch (err) {
          App.toast(err?.message || 'Failed to update staff status', 'accent');
        }
      });
    });

    container.querySelectorAll('[data-tm-remove]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        if (!confirm('Remove this staff member from your restaurant?')) return;
        try {
          await global.CloudSync.removeTeamMember(btn.dataset.tmRemove);
          App.toast('Staff member removed', 'sage');
        } catch (err) {
          App.toast(err?.message || 'Failed to remove staff', 'accent');
        }
      });
    });

    const addStaffForm = container.querySelector('#add-staff-form');
    if (addStaffForm) {
      addStaffForm.addEventListener('submit', async (e) => {
        e.preventDefault();
        const fd = new FormData(addStaffForm);
        const btn = addStaffForm.querySelector('button[type="submit"]');
        try {
          if (btn) { btn.disabled = true; btn.textContent = 'Approving…'; }
          await global.CloudSync.saveStaffMember({
            userId: String(fd.get('userId') || ''),
            email: String(fd.get('email') || ''),
            displayName: String(fd.get('displayName') || ''),
            role: String(fd.get('role') || 'kitchen')
          });
          addStaffForm.reset();
          App.toast('Staff member approved and added!', 'sage');
        } catch (err) {
          App.toast(err?.message || 'Failed to add staff member (check UUID format)', 'accent');
        } finally {
          if (btn) { btn.disabled = false; btn.textContent = '+ Approve & Add Staff'; }
        }
      });
    }

    // Inline Quick Add Dish form inside Menu Catalog
    const quickForm = container.querySelector('#quick-add-dish-form');
    if (quickForm) {
      const qHalfChk = quickForm.querySelector('#quick-half-toggle');
      const qHalfInp = quickForm.querySelector('#quick-half-price');
      if (qHalfChk && qHalfInp) {
        qHalfChk.addEventListener('change', () => {
          qHalfInp.disabled = !qHalfChk.checked;
          if (qHalfChk.checked && !qHalfInp.value) {
            const fullVal = Number(quickForm.querySelector('input[name="price"]')?.value || 0);
            if (fullVal > 0) qHalfInp.value = Math.round(fullVal * 0.6);
          }
        });
      }

      const qFile = quickForm.querySelector('#quick-photo-file');
      if (qFile) {
        qFile.addEventListener('change', async (e) => {
          const file = e.target.files?.[0];
          if (!file) return;
          try {
            const { dataUrl, blob } = await compressImageFile(file);
            ui.quickPhotoDataUrl = dataUrl;
            ui.quickPhotoBlob = blob;
            const prev = quickForm.querySelector('#quick-photo-preview');
            if (prev) prev.innerHTML = `<img src="${dataUrl}" alt="Preview" style="width:100%;height:100%;object-fit:cover;" />`;
            App.toast('Photo attached! Click "+ Add Dish to Menu" to save.', 'sage');
          } catch (err) {
            App.toast(err.message, 'accent');
          }
        });
      }

      const qClear = quickForm.querySelector('#quick-photo-clear');
      if (qClear) {
        qClear.addEventListener('click', () => {
          resetQuickPhoto();
          rerender();
        });
      }

      quickForm.addEventListener('submit', async (e) => {
        e.preventDefault();
        const btn = quickForm.querySelector('#quick-add-btn');
        const fd = new FormData(quickForm);
        const dishId = Store.uid('m');
        const name = String(fd.get('name') || '').trim();
        const category = String(fd.get('category') || 'Mains').trim() || 'Mains';
        const fullPrice = Number(fd.get('price') || 0);
        if (!name) return App.toast('Please enter a dish name.', 'accent');

        let finalImage = '';
        try {
          if (ui.quickPhotoBlob) {
            const cs = global.CloudSync ? global.CloudSync.getStatus() : { mode: 'local' };
            if (cs.mode === 'cloud' && cs.staff && global.CloudSync.uploadDishImage) {
              if (btn) { btn.disabled = true; btn.textContent = 'Uploading photo…'; }
              finalImage = await global.CloudSync.uploadDishImage(ui.quickPhotoBlob, dishId);
            } else {
              finalImage = ui.quickPhotoDataUrl || '';
            }
          }

          const halfAvailable = fd.get('halfAvailable') === 'on';
          const rawHalf = String(fd.get('halfPrice') || '').trim();
          const halfPrice = halfAvailable
            ? (rawHalf !== '' ? Math.max(0, Number(rawHalf)) : Math.round(fullPrice * 0.6))
            : null;

          Store.addMenuItem({
            id: dishId,
            name,
            category,
            price: fullPrice,
            halfAvailable,
            halfPrice,
            prepTime: String(fd.get('prepTime') || '15 min').trim() || '15 min',
            emoji: '🍽️',
            description: String(fd.get('description') || '').trim(),
            image: finalImage,
            addons: parseQuickAddons(fd.get('quickAddons')),
            veg: fd.get('veg') === 'on',
            spicy: fd.get('spicy') === 'on',
            chefPick: fd.get('chefPick') === 'on',
            comboUpsell: fd.get('comboUpsell') === 'on'
          });

          resetQuickPhoto();
          App.toast(`Added "${name}" to Menu Catalog!`, 'sage');
          rerender();
        } catch (err) {
          App.toast(err?.message || 'Failed to add dish', 'accent');
          if (btn) { btn.disabled = false; btn.textContent = '+ Add Dish to Menu'; }
        }
      });
    }

    const dishForm = container.querySelector('#dish-form');
    if (dishForm) {
      // Dynamic Add-On Editor bindings
      const syncAddonInputs = () => {
        dishForm.querySelectorAll('[data-addon-name]').forEach((inp) => {
          const i = Number(inp.dataset.addonName);
          if (ui.draftAddons[i]) ui.draftAddons[i].name = inp.value;
        });
        dishForm.querySelectorAll('[data-addon-price]').forEach((inp) => {
          const i = Number(inp.dataset.addonPrice);
          if (ui.draftAddons[i]) ui.draftAddons[i].price = Math.max(0, Number(inp.value || 0));
        });
      };

      const redrawAddons = () => {
        const listEl = dishForm.querySelector('#addon-editor-list');
        if (!listEl) return;
        listEl.innerHTML = ui.draftAddons.length
          ? ui.draftAddons.map((ad, i) => `
              <div class="addon-row" data-addon-idx="${i}">
                <input class="input" type="text" data-addon-name="${i}" value="${Store.esc(ad.name)}" placeholder="e.g., Extra Cheese" />
                <input class="input mono" type="number" step="1" min="0" data-addon-price="${i}" value="${ad.price}" placeholder="Price" />
                <button type="button" class="btn btn-ghost btn-icon" data-addon-del="${i}" aria-label="Remove add-on" style="color:var(--danger);width:34px;height:34px;">✕</button>
              </div>
            `).join('')
          : `<div class="xs muted" style="padding:4px 0;">No extras yet — tap <strong>+ Add Extra</strong> or pick a quick preset below.</div>`;
        bindAddonRows();
      };

      const bindAddonRows = () => {
        dishForm.querySelectorAll('[data-addon-name]').forEach((inp) => {
          inp.addEventListener('input', () => {
            const i = Number(inp.dataset.addonName);
            if (ui.draftAddons[i]) ui.draftAddons[i].name = inp.value;
          });
        });
        dishForm.querySelectorAll('[data-addon-price]').forEach((inp) => {
          inp.addEventListener('input', () => {
            const i = Number(inp.dataset.addonPrice);
            if (ui.draftAddons[i]) ui.draftAddons[i].price = Math.max(0, Number(inp.value || 0));
          });
        });
        dishForm.querySelectorAll('[data-addon-del]').forEach((btn) => {
          btn.addEventListener('click', () => {
            syncAddonInputs();
            ui.draftAddons.splice(Number(btn.dataset.addonDel), 1);
            redrawAddons();
          });
        });
      };

      bindAddonRows();

      const addAddonBtn = dishForm.querySelector('#btn-addon-add');
      if (addAddonBtn) {
        addAddonBtn.addEventListener('click', () => {
          syncAddonInputs();
          ui.draftAddons.push({ name: '', price: 0 });
          redrawAddons();
          const last = dishForm.querySelector(`[data-addon-name="${ui.draftAddons.length - 1}"]`);
          if (last) last.focus();
        });
      }

      dishForm.querySelectorAll('[data-addon-preset]').forEach((btn) => {
        btn.addEventListener('click', () => {
          syncAddonInputs();
          const preset = ADDON_PRESETS[Number(btn.dataset.addonPreset)];
          if (!preset) return;
          if (!ui.draftAddons.some((a) => a.name.trim().toLowerCase() === preset.name.toLowerCase())) {
            ui.draftAddons.push({ name: preset.name, price: preset.price });
            redrawAddons();
          } else {
            App.toast(`"${preset.name}" is already added.`);
          }
        });
      });

      const halfChk = dishForm.querySelector('#dish-half-toggle');
      const halfInp = dishForm.querySelector('#dish-half-price');
      if (halfChk && halfInp) {
        halfChk.addEventListener('change', () => {
          halfInp.disabled = !halfChk.checked;
          if (halfChk.checked && !halfInp.value) {
            const fullVal = Number(dishForm.querySelector('input[name="price"]')?.value || 0);
            if (fullVal > 0) halfInp.value = Math.round(fullVal * 0.6);
          }
        });
      }

      dishForm.addEventListener('submit', async (e) => {
        e.preventDefault();
        const saveBtn = dishForm.querySelector('#dish-save-btn');
        const fd = new FormData(dishForm);
        const existing = ui.editingId ? Store.getState().menu.find((m) => m.id === ui.editingId) : null;
        const dishId = ui.editingId || Store.uid('m');
        let finalImage = ui.draftPhotoRemoved
          ? ''
          : (String(fd.get('imageUrl') || '').trim() || existing?.image || '');

        try {
          if (ui.draftPhotoBlob) {
            const cs = global.CloudSync ? global.CloudSync.getStatus() : { mode: 'local' };
            if (cs.mode === 'cloud' && cs.staff && global.CloudSync.uploadDishImage) {
              if (saveBtn) { saveBtn.disabled = true; saveBtn.textContent = 'Uploading photo…'; }
              finalImage = await global.CloudSync.uploadDishImage(ui.draftPhotoBlob, dishId);
            } else {
              finalImage = ui.draftPhotoDataUrl || '';
            }
          }

          const halfAvailable = fd.get('halfAvailable') === 'on';
          const rawHalf = String(fd.get('halfPrice') || '').trim();
          const fullPrice = Number(fd.get('price') || 0);
          const halfPrice = halfAvailable
            ? (rawHalf !== '' ? Math.max(0, Number(rawHalf)) : Math.round(fullPrice * 0.6))
            : (rawHalf !== '' ? Math.max(0, Number(rawHalf)) : null);

          syncAddonInputs();
          const cleanAddons = ui.draftAddons
            .map((a) => ({ name: String(a.name || '').trim(), price: Math.max(0, Number(a.price || 0)) }))
            .filter((a) => a.name);

          const payload = {
            name: String(fd.get('name') || '').trim(),
            category: String(fd.get('category') || 'Mains').trim(),
            price: fullPrice,
            halfAvailable,
            halfPrice,
            prepTime: String(fd.get('prepTime') || '15 min').trim(),
            emoji: String(fd.get('emoji') || '🍽️').trim(),
            description: String(fd.get('description') || '').trim(),
            image: finalImage,
            addons: cleanAddons,
            veg: fd.get('veg') === 'on',
            spicy: fd.get('spicy') === 'on',
            chefPick: fd.get('chefPick') === 'on',
            comboUpsell: fd.get('comboUpsell') === 'on'
          };

          if (ui.editingId) {
            Store.updateMenuItem(ui.editingId, payload);
            App.toast('Dish updated!', 'sage');
          } else {
            Store.addMenuItem({ id: dishId, ...payload });
            App.toast('New dish added to live menu!', 'sage');
          }

          ui.addOpen = false;
          ui.editingId = null;
          resetPhotoDraft();
          resetAddonDraft([]);
          rerender();
        } catch (err) {
          App.toast(err?.message || 'Failed to save dish photo', 'accent');
          if (saveBtn) { saveBtn.disabled = false; saveBtn.textContent = existing ? 'Save Dish' : 'Add to Menu'; }
        }
      });
    }
  }

  global.AdminView = {
    render: renderAdmin,
    openAddDish() {
      ui.addOpen = true;
      ui.editingId = null;
      resetPhotoDraft();
      if (window.location.hash !== '#/admin') {
        window.location.hash = '#/admin';
      } else if (global.App && global.App.render) {
        global.App.render();
      }
    }
  };
})(window);
