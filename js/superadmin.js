/**
 * TableQR SaaS — Super Admin Multi-Restaurant Console (#/superadmin)
 * Strictly restricted to platform owners in public.restaurant_super_admins.
 */
(function (global) {
  'use strict';

  function baseOriginPath() {
    return window.location.protocol.startsWith('http')
      ? `${window.location.origin}${window.location.pathname}`
      : 'https://shripan.github.io/saffron-ember-qr/';
  }

  function restaurantMenuUrl(slug) {
    const base = baseOriginPath();
    return slug === 'grill-aroma' ? base : `${base}?r=${encodeURIComponent(slug)}`;
  }

  function slugify(val) {
    return String(val || '')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 48);
  }

  function renderSuperAdmin(container) {
    const cs = global.CloudSync ? global.CloudSync.getStatus() : { isSuperAdmin: false, restaurantsList: [] };
    if (!cs.isSuperAdmin) {
      container.innerHTML = `<div class="empty-state" style="margin-top:40px;"><h2>Super Admin Access Only</h2><p class="small muted">Sign in with your platform owner account to manage client restaurants.</p></div>`;
      return;
    }

    const list = cs.restaurantsList || [];
    const activeCount = list.filter((r) => r.status === 'active').length;
    const pausedCount = list.filter((r) => r.status === 'paused').length;
    const totalDishes = list.reduce((s, r) => s + Number(r.menuCount || 0), 0);
    const totalOrders = list.reduce((s, r) => s + Number(r.orderCount || 0), 0);
    const curSlug = cs.restaurantSlug || 'grill-aroma';

    const rows = list.map((r) => {
      const liveUrl = restaurantMenuUrl(r.slug);
      const isActive = r.status === 'active';
      const isCurrent = r.slug === curSlug;
      const isPrimary = r.id === '00000000-0000-0000-0000-000000000001' || r.slug === 'grill-aroma';
      return `
        <tr>
          <td>
            <div class="fw-700">${Store.esc(r.name)} ${isCurrent ? '<span class="badge badge-sage" style="font-size:0.64rem;margin-left:4px;">Current</span>' : ''}</div>
            <div class="xs mono muted">
              ${r.restaurantCode ? `<button type="button" class="btn btn-ghost btn-sm" data-sa-copy-code="${Store.esc(r.restaurantCode)}" title="Copy Restaurant Login ID" style="padding:1px 6px;font-size:0.7rem;border:1px solid var(--line);color:var(--ink);margin-right:4px;">ID: <strong>${Store.esc(r.restaurantCode)}</strong></button>` : ''}
              ?r=${Store.esc(r.slug)}${r.ownerEmail ? ` · ${Store.esc(r.ownerEmail)}` : ''}
            </div>
          </td>
          <td>
            <select class="select" data-sa-plan="${Store.esc(r.id)}" style="width:auto;padding:5px 9px;font-size:0.8rem;">
              ${['trial', 'starter', 'pro', 'enterprise'].map((p) =>
                `<option value="${p}" ${r.plan === p ? 'selected' : ''}>${p.charAt(0).toUpperCase() + p.slice(1)}</option>`
              ).join('')}
            </select>
          </td>
          <td>
            <button type="button" class="btn btn-sm ${isActive ? 'btn-sage' : 'btn-danger'}" data-sa-toggle="${Store.esc(r.id)}" data-sa-next="${isActive ? 'paused' : 'active'}">
              ${isActive ? '● Active' : '⏸ Paused'}
            </button>
          </td>
          <td class="xs muted" style="white-space:nowrap;">
            <strong>${r.tableCount}</strong> tables · <strong>${r.menuCount}</strong> dishes · <strong>${r.orderCount}</strong> orders
          </td>
          <td style="text-align:right;white-space:nowrap;">
            <button type="button" class="btn btn-ghost btn-sm" data-sa-owner="${Store.esc(r.id)}" data-sa-owner-email="${Store.esc(r.ownerEmail)}" data-sa-name="${Store.esc(r.name)}">👤 Owner</button>
            <button type="button" class="btn btn-ghost btn-sm" data-sa-copy="${Store.esc(liveUrl)}">Copy Link</button>
            <a href="${Store.esc(liveUrl)}" target="_blank" rel="noopener" class="btn btn-outline btn-sm">↗ Menu</a>
            <button type="button" class="btn btn-dark btn-sm" data-sa-manage="${Store.esc(r.slug)}">⚙️ Manage</button>
            ${isPrimary
              ? `<button type="button" class="btn btn-ghost btn-sm" disabled title="Primary restaurant is protected from removal" style="opacity:0.45;cursor:not-allowed;">🔒 Primary</button>`
              : `<button type="button" class="btn btn-danger btn-sm" data-sa-del="${Store.esc(r.id)}" data-sa-del-slug="${Store.esc(r.slug)}" data-sa-del-name="${Store.esc(r.name)}" title="Permanently remove this restaurant">🗑 Remove</button>`}
          </td>
        </tr>`;
    }).join('');

    container.innerHTML = `
      <div class="page-head">
        <div>
          <h1 class="page-title">⚡ Platform Admin Console</h1>
          <p class="page-subtitle">You have master access to everything across all client restaurants. Restaurant Owners can only access and edit their own restaurant.</p>
        </div>
        <button type="button" class="btn btn-outline btn-sm" id="sa-refresh-btn">↻ Refresh</button>
      </div>

      <section class="stats-strip">
        <div class="stat-card">
          <div class="stat-label">Total Restaurants</div>
          <div class="stat-value">${list.length}</div>
        </div>
        <div class="stat-card">
          <div class="stat-label">Active Plans</div>
          <div class="stat-value" style="color:var(--sage);">${activeCount}</div>
        </div>
        <div class="stat-card">
          <div class="stat-label">Paused Plans</div>
          <div class="stat-value" style="color:${pausedCount ? 'var(--danger)' : 'var(--ink)'};">${pausedCount}</div>
        </div>
        <div class="stat-card">
          <div class="stat-label">Platform Activity</div>
          <div class="stat-value">${totalOrders} <span class="xs muted">orders · ${totalDishes} dishes</span></div>
        </div>
      </section>

      <section class="card" style="padding:20px;margin-bottom:22px;background:var(--surface-warm);border-style:dashed;border-color:var(--line-strong);">
        <div class="flex items-center justify-between gap-2 wrap" style="margin-bottom:12px;">
          <strong class="small" style="text-transform:uppercase;letter-spacing:0.05em;color:var(--ink-2);">➕ Onboard New Client Restaurant</strong>
          <span class="xs muted">Creates isolated config, tables &amp; unique QR codes automatically</span>
        </div>
        <form id="sa-create-form" class="form-grid">
          <div class="field">
            <label>Restaurant Name *</label>
            <input class="input" id="sa-name" name="name" required placeholder="e.g., Cafe Blue" />
          </div>
          <div class="field">
            <label>URL Slug *</label>
            <input class="input mono" id="sa-slug" name="slug" required placeholder="cafe-blue" />
            <div class="xs muted" id="sa-url-preview">${Store.esc(baseOriginPath())}?r=cafe-blue</div>
          </div>
          <div class="field">
            <label>Client Owner Email (Optional)</label>
            <input class="input" type="email" name="ownerEmail" placeholder="owner@cafeblue.com" />
          </div>
          <div class="field">
            <label>Plan &amp; Starter Tables</label>
            <div class="flex gap-2">
              <select class="select" name="plan" style="flex:1;">
                <option value="trial">Trial</option>
                <option value="starter">Starter</option>
                <option value="pro" selected>Pro</option>
                <option value="enterprise">Enterprise</option>
              </select>
              <select class="select" name="starterTables" style="width:120px;">
                <option value="4" selected>4 tables</option>
                <option value="8">8 tables</option>
                <option value="12">12 tables</option>
                <option value="16">16 tables</option>
              </select>
            </div>
          </div>
          <div style="grid-column:1/-1;display:flex;justify-content:flex-end;">
            <button type="submit" class="btn btn-primary" id="sa-create-btn">+ Create Restaurant Tenant</button>
          </div>
        </form>
      </section>

      <h2 style="font-family:var(--font-display);margin:0 0 12px;font-size:1.26rem;">Client Restaurants (${list.length})</h2>
      <div class="data-table-wrap">
        <table class="data-table">
          <thead>
            <tr>
              <th>Restaurant</th>
              <th>Plan</th>
              <th>Status</th>
              <th>Usage</th>
              <th style="text-align:right;">Actions</th>
            </tr>
          </thead>
          <tbody>${rows || `<tr><td colspan="5" style="text-align:center;padding:24px;" class="small muted">No restaurants yet.</td></tr>`}</tbody>
        </table>
      </div>
    `;

    const nameInp = container.querySelector('#sa-name');
    const slugInp = container.querySelector('#sa-slug');
    const urlPrev = container.querySelector('#sa-url-preview');
    let slugTouched = false;
    if (slugInp) {
      slugInp.addEventListener('input', () => {
        slugTouched = true;
        const clean = slugify(slugInp.value);
        if (urlPrev) urlPrev.textContent = `${baseOriginPath()}?r=${clean || 'your-slug'}`;
      });
    }
    if (nameInp && slugInp) {
      nameInp.addEventListener('input', () => {
        if (!slugTouched) {
          const s = slugify(nameInp.value);
          slugInp.value = s;
          if (urlPrev) urlPrev.textContent = `${baseOriginPath()}?r=${s || 'your-slug'}`;
        }
      });
    }

    const refBtn = container.querySelector('#sa-refresh-btn');
    if (refBtn) {
      refBtn.addEventListener('click', async () => {
        await global.CloudSync.fetchAllRestaurants();
        App.toast('Refreshed restaurants list', 'sage');
      });
    }

    const form = container.querySelector('#sa-create-form');
    if (form) {
      form.addEventListener('submit', async (e) => {
        e.preventDefault();
        const btn = form.querySelector('#sa-create-btn');
        const fd = new FormData(form);
        const name = String(fd.get('name') || '').trim();
        const slug = slugify(fd.get('slug') || name);
        if (!name || slug.length < 3) {
          App.toast('Enter a restaurant name and slug (at least 3 characters).', 'accent');
          return;
        }
        try {
          if (btn) { btn.disabled = true; btn.textContent = 'Creating…'; }
          const newId = await global.CloudSync.createRestaurant({
            name,
            slug,
            ownerEmail: String(fd.get('ownerEmail') || '').trim(),
            plan: String(fd.get('plan') || 'pro'),
            starterTables: Number(fd.get('starterTables') || 4)
          });
          form.reset();
          slugTouched = false;
          const created = (global.CloudSync.getStatus().restaurantsList || []).find((x) => x.id === newId || x.slug === slug);
          App.toast(
            created?.restaurantCode
              ? `Created "${name}"! Login ID: ${created.restaurantCode}`
              : `Created "${name}"! Live link: ?r=${slug}`,
            'sage'
          );
        } catch (err) {
          App.toast(err?.message || 'Failed to create restaurant', 'accent');
        } finally {
          if (btn) { btn.disabled = false; btn.textContent = '+ Create Restaurant Tenant'; }
        }
      });
    }

    container.querySelectorAll('[data-sa-plan]').forEach((sel) => {
      sel.addEventListener('change', async () => {
        try {
          await global.CloudSync.updateRestaurant(sel.dataset.saPlan, { plan: sel.value });
          App.toast(`Updated plan to ${sel.value}`, 'sage');
        } catch (err) { App.toast(err?.message || 'Update failed', 'accent'); }
      });
    });

    container.querySelectorAll('[data-sa-toggle]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const next = btn.dataset.saNext;
        const msg = next === 'paused'
          ? 'Pause this restaurant? Customers scanning their QR codes will see a "Service Paused" screen.'
          : 'Reactivate this restaurant so customers can order again?';
        if (!confirm(msg)) return;
        try {
          await global.CloudSync.updateRestaurant(btn.dataset.saToggle, { status: next });
          App.toast(next === 'active' ? 'Restaurant reactivated!' : 'Restaurant paused', next === 'active' ? 'sage' : 'accent');
        } catch (err) { App.toast(err?.message || 'Status update failed', 'accent'); }
      });
    });

    container.querySelectorAll('[data-sa-owner]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const cur = btn.dataset.saOwnerEmail || '';
        const email = prompt(`Enter the Restaurant Owner email for "${btn.dataset.saName}":`, cur);
        if (email === null) return;
        const clean = email.trim().toLowerCase();
        if (!clean || !clean.includes('@')) {
          App.toast('Please enter a valid email address.', 'accent');
          return;
        }
        try {
          const res = await global.CloudSync.assignRestaurantOwner(btn.dataset.saOwner, clean);
          App.toast(
            res === 'linked'
              ? `✓ Linked ${clean} as Owner of ${btn.dataset.saName}!`
              : `Saved ${clean} — they will be linked as Owner once they sign up.`,
            'sage'
          );
        } catch (err) {
          App.toast(err?.message || 'Failed to assign owner', 'accent');
        }
      });
    });

    container.querySelectorAll('[data-sa-copy-code]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const code = btn.dataset.saCopyCode;
        navigator.clipboard?.writeText(code)
          .then(() => App.toast(`Copied Restaurant ID: ${code}`, 'sage'))
          .catch(() => App.toast(`Restaurant ID: ${code}`));
      });
    });

    container.querySelectorAll('[data-sa-copy]').forEach((btn) => {
      btn.addEventListener('click', () => {
        navigator.clipboard?.writeText(btn.dataset.saCopy)
          .then(() => App.toast('Client menu link copied!', 'sage'))
          .catch(() => App.toast(btn.dataset.saCopy));
      });
    });

    container.querySelectorAll('[data-sa-manage]').forEach((btn) => {
      btn.addEventListener('click', () => {
        global.CloudSync.switchRestaurant(btn.dataset.saManage, '#/admin');
      });
    });

    container.querySelectorAll('[data-sa-del]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const id = btn.dataset.saDel;
        const slug = btn.dataset.saDelSlug || '';
        const name = btn.dataset.saDelName || slug;
        const typed = prompt(
          `Permanently remove "${name}" and ALL its tables, menu items, orders, alerts, feedback & staff links?\n\nThis cannot be undone. Type "${slug}" to confirm:`
        );
        if (typed === null) return;
        if (typed.trim().toLowerCase() !== slug.toLowerCase()) {
          App.toast(`Deletion cancelled — slug did not match "${slug}".`, 'accent');
          return;
        }
        try {
          btn.disabled = true;
          btn.textContent = 'Removing…';
          await global.CloudSync.deleteRestaurant(id);
          App.toast(`Removed "${name}" permanently.`, 'sage');
          if (curSlug === slug) {
            global.CloudSync.switchRestaurant('grill-aroma', '#/superadmin');
          }
        } catch (err) {
          btn.disabled = false;
          btn.textContent = '🗑 Remove';
          App.toast(err?.message || 'Failed to remove restaurant', 'accent');
        }
      });
    });
  }

  global.SuperAdminView = { render: renderSuperAdmin };
})(window);
