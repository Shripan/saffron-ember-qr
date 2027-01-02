/**
 * TableQR — Live Kitchen Display System (KDS) & Service Alerts
 */
(function (global) {
  'use strict';

  const ALERT_ICON = { waiter: '🔔', water: '💧', bill: '🧾' };

  function renderKitchen(container) {
    const state = Store.getState();
    const cs = global.CloudSync ? global.CloudSync.getStatus() : { staff: null };
    const isAdmin = !cs.staff || cs.isSuperAdmin || cs.staff.role === 'owner' || cs.staff.role === 'admin';
    const rawActiveAlerts = state.alerts.filter((a) => !a.resolved);
    // Group repeat pings by (tableId, type) so staff sees one urgent ticket with a 2× / 3× count badge
    const groupedMap = new Map();
    rawActiveAlerts.forEach((al) => {
      const key = `${al.tableId}__${al.type}`;
      const existing = groupedMap.get(key);
      if (!existing) {
        groupedMap.set(key, { ...al, pingCount: 1 });
      } else {
        existing.pingCount += 1;
        if (Number(al.createdAt || 0) > Number(existing.createdAt || 0)) {
          existing.createdAt = al.createdAt;
          existing.message = al.message;
          existing.id = al.id;
        }
      }
    });
    const activeAlerts = [...groupedMap.values()].sort((a, b) => Number(b.createdAt || 0) - Number(a.createdAt || 0));
    const activeOrders = state.orders.filter((o) => !o.paid && !o.cancelled);

    const cols = [
      { key: 'placed', title: 'New Orders', badge: 'badge-accent', next: 'preparing', nextLabel: 'Start Cooking →' },
      { key: 'preparing', title: 'Preparing', badge: 'badge-amber', next: 'ready', nextLabel: 'Mark Ready ✓' },
      { key: 'ready', title: 'Ready to Serve', badge: 'badge-sage', next: 'served', nextLabel: 'Mark Served' },
      { key: 'served', title: 'Served (Open Tab)', badge: 'badge-neutral', next: null, nextLabel: null }
    ];

    const alertsHTML = activeAlerts.length
      ? `<div class="alerts-banner urgent-banner">
          <div class="flex items-center justify-between wrap gap-2">
            <strong class="small" style="color:var(--accent);text-transform:uppercase;letter-spacing:0.05em;">🚨 Live Table Service Alerts (${activeAlerts.length}) · Re-pings every 8s</strong>
            <span class="xs muted">Tap Done ✓ to stop chime</span>
          </div>
          ${activeAlerts.map((al) => `
            <div class="alert-item urgent">
              <div class="flex items-center gap-2 wrap">
                <span style="font-size:1.25rem;">${ALERT_ICON[al.type] || '🔔'}</span>
                <span class="badge badge-dark mono">${Store.esc(al.tableCode)}</span>
                <strong>${Store.esc(al.tableName)}</strong>
                ${al.pingCount > 1 ? `<span class="badge badge-danger">Called ${al.pingCount}×</span>` : ''}
                <span class="muted small">${Store.esc(al.message)}</span>
                <span class="xs muted">· ${Store.timeAgo(al.createdAt)}</span>
              </div>
              <div class="flex gap-2 wrap items-center">
                ${al.type === 'bill' ? `
                  <select class="select" data-k-pm="${Store.esc(al.tableId)}" style="width:auto;padding:4px 8px;font-size:0.78rem;">
                    <option value="cash">💵 Cash</option>
                    <option value="upi">📱 UPI</option>
                    <option value="card">💳 Card</option>
                  </select>
                  <button class="btn btn-sage btn-sm" data-k-act="settle" data-table="${Store.esc(al.tableId)}">Settle (${Store.formatMoney(Store.getTableOpenTotal(al.tableId))})</button>
                ` : ''}
                <button class="btn btn-outline btn-sm" data-k-act="resolve" data-id="${Store.esc(al.id)}">Done ✓</button>
              </div>
            </div>
          `).join('')}
        </div>`
      : '';

    const boardHTML = cols.map((col) => {
      const items = activeOrders.filter((o) => o.status === col.key);
      return `
        <section class="kds-col">
          <div class="kds-col-head">
            <span>${col.title}</span>
            <span class="badge ${col.badge}">${items.length}</span>
          </div>
          ${items.length === 0
            ? `<div class="small muted" style="text-align:center;padding:28px 10px;">No tickets</div>`
            : items.map((ord) => {
                const sub = Store.calcOrderSubtotal(ord);
                return `
                  <article class="order-ticket status-${ord.status}">
                    <div class="flex items-center justify-between gap-2">
                      <div class="flex items-center gap-1">
                        <span class="badge badge-dark mono">${Store.esc(ord.tableCode)}</span>
                        <strong class="small">${Store.esc(ord.tableName)}</strong>
                      </div>
                      <span class="xs muted fw-600">#${ord.orderNo}</span>
                    </div>
                    <div class="xs muted" style="margin-top:4px;">
                      ${Store.timeAgo(ord.createdAt)}${ord.guestName ? ` · ${Store.esc(ord.guestName)}` : ''}
                    </div>
                    <ul class="ticket-items">
                      ${ord.items.map((it) => `
                        <li>
                          <div class="flex justify-between gap-2">
                            <span>
                              <strong>${it.qty}×</strong> ${Store.esc(it.name)}
                              ${it.portion === 'half' ? `<span class="badge badge-blue" style="margin-left:5px;padding:1px 6px;font-size:0.65rem;">HALF</span>` : ''}
                              ${it.isParcel ? `<span class="badge badge-amber" style="margin-left:5px;padding:1px 6px;font-size:0.65rem;">📦 PARCEL</span>` : ''}
                            </span>
                          </div>
                          ${(it.spice && it.spice !== 'Standard') || (it.addons && it.addons.length) || it.note
                            ? `<div class="xs muted" style="margin-left:18px;">
                                ${it.spice && it.spice !== 'Standard' ? `${Store.esc(it.spice)}` : ''}
                                ${it.addons && it.addons.length ? ` · +${it.addons.map((a) => Store.esc(a.name)).join(', ')}` : ''}
                                ${it.note ? ` · <em>"${Store.esc(it.note)}"</em>` : ''}
                              </div>` : ''}
                        </li>
                      `).join('')}
                    </ul>
                    ${ord.note ? `<div class="xs" style="background:var(--amber-soft);color:var(--amber);padding:6px 8px;border-radius:8px;margin-bottom:9px;">📝 ${Store.esc(ord.note)}</div>` : ''}
                    <div class="flex items-center justify-between gap-2 wrap">
                      <span class="small fw-700">${Store.formatMoney(sub)}</span>
                      <div class="flex gap-1 items-center">
                        ${isAdmin ? `<button class="btn btn-ghost btn-sm" style="color:var(--danger);padding:4px 8px;font-size:0.74rem;" data-k-act="void" data-id="${Store.esc(ord.id)}" data-no="${ord.orderNo}">Void</button>` : ''}
                        ${col.next
                          ? `<button class="btn ${col.key === 'preparing' ? 'btn-sage' : 'btn-primary'} btn-sm" data-k-act="advance" data-id="${Store.esc(ord.id)}" data-status="${col.next}">${col.nextLabel}</button>`
                          : `<div class="flex gap-1 items-center">
                              <select class="select" data-k-pm="${Store.esc(ord.tableId)}" style="width:auto;padding:3px 6px;font-size:0.74rem;">
                                <option value="cash">💵 Cash</option>
                                <option value="upi">📱 UPI</option>
                                <option value="card">💳 Card</option>
                              </select>
                              <button class="btn btn-sage btn-sm" data-k-act="settle" data-table="${Store.esc(ord.tableId)}">Paid ✓</button>
                            </div>`
                        }
                      </div>
                    </div>
                  </article>`;
              }).join('')
          }
        </section>`;
    }).join('');

    container.innerHTML = `
      <div class="page-head">
        <div>
          <h1 class="page-title">Live Kitchen &amp; Service Board</h1>
          <p class="page-subtitle">Orders sync instantly across tabs. Open any table QR in a second tab to watch orders appear live.</p>
        </div>
        <div class="flex gap-2 wrap items-center">
          <button class="btn btn-outline btn-sm" data-k-act="toggle-sound">
            ${state.settings.soundEnabled ? '🔊 Sound On' : '🔇 Sound Off'}
          </button>
          <select class="select" id="kds-sound-select" aria-label="Alert sound style" style="width:auto;padding:6px 10px;font-size:0.82rem;border-radius:999px;">
            <option value="classic" ${((Store.getAlertSound && Store.getAlertSound()) || 'classic') === 'classic' ? 'selected' : ''}>🔔 Classic Chime</option>
            <optgroup label="🌸 Sweet &amp; Soft">
              <option value="sweet-bell" ${Store.getAlertSound?.() === 'sweet-bell' ? 'selected' : ''}>🌸 Soft Bell</option>
              <option value="sweet-marimba" ${Store.getAlertSound?.() === 'sweet-marimba' ? 'selected' : ''}>🎶 Warm Marimba</option>
              <option value="sweet-harp" ${Store.getAlertSound?.() === 'sweet-harp' ? 'selected' : ''}>✨ Gentle Harp</option>
            </optgroup>
            <optgroup label="🔥 Aggressive &amp; Loud">
              <option value="agg-siren" ${Store.getAlertSound?.() === 'agg-siren' ? 'selected' : ''}>🚨 Kitchen Siren</option>
              <option value="agg-buzzer" ${Store.getAlertSound?.() === 'agg-buzzer' ? 'selected' : ''}>📣 Sharp Buzzer</option>
              <option value="agg-rapid" ${Store.getAlertSound?.() === 'agg-rapid' ? 'selected' : ''}>⚡ Urgent Beep</option>
            </optgroup>
          </select>
          <button class="btn btn-outline btn-sm" data-k-act="test-chime">Test Chime</button>
        </div>
      </div>

      ${alertsHTML}

      <div class="kds-grid">${boardHTML}</div>

      <section class="card" style="padding:16px 18px;margin-top:20px;">
        <div class="flex items-center justify-between wrap gap-2" style="margin-bottom:10px;">
          <strong class="small" style="text-transform:uppercase;letter-spacing:0.05em;color:var(--ink-2);">Quick Stock Control (Tap to mark Sold Out / In Stock)</strong>
        </div>
        <div class="flex gap-2 wrap">
          ${state.menu.map((m) => `
            <button type="button" class="btn btn-sm ${m.available ? 'btn-outline' : 'btn-danger'}" data-k-stock="${Store.esc(m.id)}" data-k-avail="${m.available ? '1' : '0'}">
              ${m.available ? '●' : '✕'} ${Store.esc(m.name)}
            </button>
          `).join('')}
        </div>
      </section>
    `;

    container.querySelectorAll('[data-k-stock]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const next = btn.dataset.kAvail !== '1';
        Store.updateMenuItem(btn.dataset.kStock, { available: next });
        App.toast(next ? 'Marked In Stock' : 'Marked Sold Out', next ? 'sage' : 'accent');
      });
    });

    const soundSel = container.querySelector('#kds-sound-select');
    if (soundSel) {
      soundSel.addEventListener('pointerdown', () => {
        if (Store.unlockAudio) Store.unlockAudio();
      });
      soundSel.addEventListener('change', () => {
        const chosen = Store.setAlertSound(soundSel.value);
        const meta = (Store.SOUND_PRESETS || []).find((p) => p.id === chosen);
        Store.playChime('alert', chosen);
        App.toast(`Alert sound set to ${meta ? meta.label : chosen}`, 'sage');
      });
    }

    container.querySelectorAll('[data-k-act]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const act = btn.dataset.kAct;
        if (act === 'advance') {
          Store.updateOrderStatus(btn.dataset.id, btn.dataset.status);
          App.toast(`Order updated to "${btn.dataset.status}"`, 'sage');
        } else if (act === 'void') {
          const reason = prompt(`Reason for cancelling Order #${btn.dataset.no}? (e.g., Out of stock, Guest changed mind, Duplicate)`);
          if (reason === null) return;
          Store.cancelOrder(btn.dataset.id, reason || 'Cancelled by Admin', cs.user?.email || 'admin');
          App.toast(`Order #${btn.dataset.no} voided & logged`, 'accent');
        } else if (act === 'resolve') {
          Store.resolveAlert(btn.dataset.id);
          App.toast('Service request marked done');
        } else if (act === 'settle') {
          const pmSel = container.querySelector(`[data-k-pm="${btn.dataset.table}"]`);
          const pm = pmSel ? pmSel.value : 'cash';
          Store.settleTableBill(btn.dataset.table, 0, pm);
          App.toast(`Table bill settled (${pm.toUpperCase()})!`, 'sage');
        } else if (act === 'toggle-sound') {
          const cur = Store.getState().settings.soundEnabled;
          Store.updateSettings({ soundEnabled: !cur });
          App.toast(!cur ? 'Order chime enabled' : 'Order chime muted');
        } else if (act === 'test-chime') {
          Store.playChime('alert', Store.getAlertSound ? Store.getAlertSound() : 'classic');
        }
      });
    });
  }

  global.KitchenView = { render: renderKitchen };
})(window);
