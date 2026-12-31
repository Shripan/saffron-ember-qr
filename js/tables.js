/**
 * TableQR — Table Manager & Unique QR Code Studio
 */
(function (global) {
  'use strict';

  const ui = {
    zoneFilter: 'All',
    standeeTableId: null,
    addModalOpen: false,
    bulkModalOpen: false,
    editTableId: null
  };

  function printHTML(inner) {
    const printRoot = document.getElementById('print-root');
    if (!printRoot) return;
    printRoot.innerHTML = inner;
    setTimeout(() => window.print(), 80);
  }

  function renderTables(container) {
    const state = Store.getState();
    const zones = ['All', ...new Set(state.tables.map((t) => t.zone))];
    const visible = state.tables.filter((t) => ui.zoneFilter === 'All' || t.zone === ui.zoneFilter);

    const occupiedCount = state.tables.filter((t) => Store.getTableStatus(t.id).key !== 'available').length;
    const totalSeats = state.tables.reduce((s, t) => s + Number(t.seats || 0), 0);
    const alertCount = new Set(state.alerts.filter((a) => !a.resolved).map((a) => `${a.tableId}__${a.type}`)).size;

    const cards = visible.map((table) => {
      const url = Store.getTableUrl(table);
      const status = Store.getTableStatus(table.id);
      const openTotal = Store.getTableOpenTotal(table.id);
      const qrSvg = QRCodeGen.toSVG(url, { size: 170, margin: 2, color: '#1F1814', ecLevel: 'M', logoUrl: state.settings.logoUrl || '' });
      const hasAlert = status.key === 'alert' || status.key === 'bill';

      return `
        <article class="table-card ${hasAlert ? 'has-alert' : ''}">
          <div class="flex items-center justify-between gap-2">
            <div>
              <div class="flex items-center gap-2">
                <strong style="font-family:var(--font-display);font-size:1.18rem;">${Store.esc(table.name)}</strong>
                <span class="badge badge-dark mono" style="font-size:0.7rem;">${Store.esc(table.code)}</span>
              </div>
              <div class="xs muted">${Store.esc(table.zone)} · ${table.seats} seats ${openTotal > 0 ? `· <strong style="color:var(--ink)">${Store.formatMoney(openTotal)}</strong>` : ''}</div>
            </div>
            <span class="badge ${status.cls}">${status.label}</span>
          </div>

          <div class="qr-thumb-box" title="Unique scannable QR for ${Store.esc(table.name)}">
            ${qrSvg}
          </div>

          <div class="table-url-chip" title="${Store.esc(url)}">${Store.esc(url)}</div>

          <div class="flex gap-2 wrap">
            <button class="btn btn-dark btn-sm" style="flex:1;" data-t-act="standee" data-id="${Store.esc(table.id)}">🖨 Standee / Download</button>
            <button class="btn btn-primary btn-sm" style="flex:1;" data-t-act="preview" data-code="${Store.esc(table.code)}" data-sig="${Store.esc(table.token)}">↗ Test Scan</button>
          </div>
          <div class="flex items-center justify-between" style="padding-top:4px;border-top:1px dashed var(--line);">
            <button class="btn btn-ghost btn-sm" data-t-act="copy" data-url="${Store.esc(url)}">Copy URL</button>
            <button class="btn btn-ghost btn-sm" data-t-act="regen" data-id="${Store.esc(table.id)}" title="Invalidate old sticker & generate new token">↻ Rotate QR</button>
            <button class="btn btn-ghost btn-sm" data-t-act="edit" data-id="${Store.esc(table.id)}">Edit</button>
          </div>
        </article>`;
    }).join('');

    container.innerHTML = `
      <div class="page-head">
        <div>
          <h1 class="page-title">Table QR Code Studio</h1>
          <p class="page-subtitle">Every table has its own unique, scannable QR code with a rotatable security token — generated offline in your browser.</p>
        </div>
        <div class="flex gap-2 wrap">
          <button class="btn btn-outline" data-t-act="print-all">🖨 Print All QRs</button>
          <button class="btn btn-outline" data-t-act="open-bulk">+ Bulk Add Tables</button>
          <button class="btn btn-primary" data-t-act="open-add">+ Add Table</button>
        </div>
      </div>

      <section class="stats-strip">
        <div class="stat-card">
          <div class="stat-label">Total Tables</div>
          <div class="stat-value">${state.tables.length}</div>
        </div>
        <div class="stat-card">
          <div class="stat-label">Active / Occupied</div>
          <div class="stat-value" style="color:var(--accent);">${occupiedCount}</div>
        </div>
        <div class="stat-card">
          <div class="stat-label">Total Seating</div>
          <div class="stat-value">${totalSeats}</div>
        </div>
        <div class="stat-card">
          <div class="stat-label">Pending Requests</div>
          <div class="stat-value" style="color:${alertCount ? 'var(--accent)' : 'var(--sage)'};">${alertCount}</div>
        </div>
      </section>

      <div class="qr-base-bar">
        <div style="flex:1;min-width:260px;">
          <div class="xs fw-700" style="text-transform:uppercase;letter-spacing:0.04em;color:var(--ink-2);margin-bottom:4px;">Target Base URL encoded inside every QR</div>
          <div class="flex gap-2">
            <input class="input mono" id="qr-base-url" value="${Store.esc(state.settings.baseUrl)}" placeholder="https://your-restaurant.com/" style="padding:8px 12px;font-size:0.84rem;" />
            <button class="btn btn-dark btn-sm" data-t-act="save-base">Apply to All QRs</button>
          </div>
          <div class="xs muted" style="margin-top:4px;">Point this to your hosted URL or local Wi-Fi IP (e.g. <span class="mono">http://192.168.1.10:8000/</span>) and every table's QR updates immediately.</div>
        </div>
      </div>

      <div class="pill-row" style="margin-bottom:16px;">
        ${zones.map((z) => `<button class="filter-pill ${ui.zoneFilter === z ? 'active' : ''}" data-zone="${Store.esc(z)}">${Store.esc(z)}</button>`).join('')}
      </div>

      <section class="qr-grid">
        ${cards || `<div class="empty-state" style="grid-column:1/-1;"><p>No tables in this zone.</p></div>`}
      </section>

      ${ui.standeeTableId ? renderStandeeModal(state, ui.standeeTableId) : ''}
      ${ui.addModalOpen ? renderAddTableModal() : ''}
      ${ui.bulkModalOpen ? renderBulkModal(state) : ''}
      ${ui.editTableId ? renderEditTableModal(state, ui.editTableId) : ''}
    `;

    bindTableEvents(container);
  }

  function renderStandeeModal(state, tableId) {
    const table = state.tables.find((t) => t.id === tableId);
    if (!table) return '';
    const url = Store.getTableUrl(table);
    const svg = QRCodeGen.toSVG(url, { size: 220, margin: 2, color: '#1F1814', ecLevel: 'M', logoUrl: state.settings.logoUrl || '' });
    return `
      <div class="overlay" data-t-overlay="standee">
        <div class="modal" role="dialog" aria-modal="true">
          <div class="modal-head">
            <h2 class="modal-title">${Store.esc(table.name)} QR Standee</h2>
            <button class="btn btn-ghost btn-icon" data-t-act="close">✕</button>
          </div>
          <div class="modal-body">
            <div class="standee-card">
              ${state.settings.logoUrl ? `<img src="${Store.esc(state.settings.logoUrl)}" alt="" style="width:52px;height:52px;border-radius:14px;object-fit:cover;margin:0 auto 8px;display:block;border:1px solid var(--line);" />` : ''}
              <div style="font-family:var(--font-display);font-size:1.35rem;font-weight:700;">${Store.esc(state.settings.restaurantName)}</div>
              <div class="xs muted" style="letter-spacing:0.08em;text-transform:uppercase;margin-top:2px;">Table QR Ordering</div>
              <div style="margin-top:12px;">
                <span class="badge badge-dark" style="font-size:0.95rem;padding:6px 18px;">${Store.esc(table.name.toUpperCase())}</span>
              </div>
              <div class="xs muted" style="margin-top:6px;">${Store.esc(table.zone)} · ${table.seats} Seats · Code <span class="mono">${Store.esc(table.code)}</span></div>
              <div class="standee-qr">${svg}</div>
              <div style="font-family:var(--font-display);font-weight:700;color:var(--accent);font-size:1.02rem;">Point your phone camera here</div>
              <div class="xs muted" style="margin-top:2px;">Scan to view menu, customize &amp; order from your seat</div>
              <div class="table-url-chip" style="margin-top:12px;">${Store.esc(url)}</div>
            </div>
          </div>
          <div class="modal-foot wrap">
            <button class="btn btn-outline" data-t-act="dl-svg" data-id="${Store.esc(table.id)}">↓ SVG</button>
            <button class="btn btn-outline" data-t-act="dl-png" data-id="${Store.esc(table.id)}">↓ Standee PNG</button>
            <button class="btn btn-primary" data-t-act="print-one" data-id="${Store.esc(table.id)}">🖨 Print Standee</button>
          </div>
        </div>
      </div>`;
  }

  function renderAddTableModal() {
    return `
      <div class="overlay" data-t-overlay="add">
        <div class="modal">
          <div class="modal-head">
            <h2 class="modal-title">Add New Table</h2>
            <button class="btn btn-ghost btn-icon" data-t-act="close">✕</button>
          </div>
          <form id="add-table-form">
            <div class="modal-body form-grid">
              <div class="field">
                <label>Table Code</label>
                <input class="input mono" name="code" placeholder="T-09" required />
              </div>
              <div class="field">
                <label>Display Name</label>
                <input class="input" name="name" placeholder="Table 9" required />
              </div>
              <div class="field">
                <label>Zone / Section</label>
                <input class="input" name="zone" value="Main Hall" list="zone-list" />
                <datalist id="zone-list">
                  <option value="Main Hall"></option>
                  <option value="Window"></option>
                  <option value="Patio"></option>
                  <option value="Rooftop"></option>
                  <option value="Lounge"></option>
                </datalist>
              </div>
              <div class="field">
                <label>Seats</label>
                <input class="input" type="number" name="seats" value="4" min="1" max="30" />
              </div>
            </div>
            <div class="modal-foot">
              <button type="button" class="btn btn-outline" data-t-act="close">Cancel</button>
              <button type="submit" class="btn btn-primary">Create Table &amp; Generate QR</button>
            </div>
          </form>
        </div>
      </div>`;
  }

  function renderBulkModal(state) {
    const startNum = state.tables.length + 1;
    return `
      <div class="overlay" data-t-overlay="bulk">
        <div class="modal">
          <div class="modal-head">
            <h2 class="modal-title">Bulk Generate Table QRs</h2>
            <button class="btn btn-ghost btn-icon" data-t-act="close">✕</button>
          </div>
          <form id="bulk-table-form">
            <div class="modal-body form-grid">
              <div class="field">
                <label>Code Prefix</label>
                <input class="input mono" name="prefix" value="T-" required />
              </div>
              <div class="field">
                <label>Starting Number</label>
                <input class="input" type="number" name="start" value="${startNum}" min="1" required />
              </div>
              <div class="field">
                <label>How Many Tables</label>
                <input class="input" type="number" name="count" value="4" min="1" max="30" required />
              </div>
              <div class="field">
                <label>Seats Each</label>
                <input class="input" type="number" name="seats" value="4" min="1" max="20" />
              </div>
              <div class="field" style="grid-column:1/-1;">
                <label>Zone / Section</label>
                <input class="input" name="zone" value="Patio" />
              </div>
            </div>
            <div class="modal-foot">
              <button type="button" class="btn btn-outline" data-t-act="close">Cancel</button>
              <button type="submit" class="btn btn-primary">Generate Table QRs</button>
            </div>
          </form>
        </div>
      </div>`;
  }

  function renderEditTableModal(state, tableId) {
    const t = state.tables.find((x) => x.id === tableId);
    if (!t) return '';
    return `
      <div class="overlay" data-t-overlay="edit">
        <div class="modal">
          <div class="modal-head">
            <h2 class="modal-title">Edit ${Store.esc(t.name)}</h2>
            <button class="btn btn-ghost btn-icon" data-t-act="close">✕</button>
          </div>
          <form id="edit-table-form">
            <div class="modal-body form-grid">
              <div class="field">
                <label>Display Name</label>
                <input class="input" name="name" value="${Store.esc(t.name)}" required />
              </div>
              <div class="field">
                <label>Zone / Section</label>
                <input class="input" name="zone" value="${Store.esc(t.zone)}" />
              </div>
              <div class="field">
                <label>Seats</label>
                <input class="input" type="number" name="seats" value="${t.seats}" min="1" max="30" />
              </div>
              <div class="field">
                <label>Table Code &amp; Token</label>
                <input class="input mono" value="${Store.esc(t.code)} (${Store.esc(t.token)})" disabled />
              </div>
            </div>
            <div class="modal-foot" style="justify-content:space-between;">
              <button type="button" class="btn btn-danger" data-t-act="delete" data-id="${Store.esc(t.id)}">Delete Table</button>
              <div class="flex gap-2">
                <button type="button" class="btn btn-outline" data-t-act="close">Cancel</button>
                <button type="submit" class="btn btn-primary">Save Changes</button>
              </div>
            </div>
          </form>
        </div>
      </div>`;
  }

  function downloadFile(dataUrlOrBlob, filename, isText = false) {
    const a = document.createElement('a');
    let objUrl = '';
    if (isText) {
      const blob = new Blob([dataUrlOrBlob], { type: 'image/svg+xml;charset=utf-8' });
      objUrl = URL.createObjectURL(blob);
      a.href = objUrl;
    } else {
      a.href = dataUrlOrBlob;
    }
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    if (objUrl) setTimeout(() => URL.revokeObjectURL(objUrl), 2000);
  }

  function bindTableEvents(container) {
    const rerender = () => renderTables(container);

    container.querySelectorAll('[data-zone]').forEach((b) =>
      b.addEventListener('click', () => { ui.zoneFilter = b.dataset.zone; rerender(); })
    );

    container.querySelectorAll('[data-t-overlay]').forEach((ov) =>
      ov.addEventListener('click', (e) => {
        if (e.target === ov) {
          ui.standeeTableId = null; ui.addModalOpen = false; ui.bulkModalOpen = false; ui.editTableId = null; rerender();
        }
      })
    );

    container.querySelectorAll('[data-t-act]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const act = btn.dataset.tAct;
        const state = Store.getState();

        if (act === 'close') {
          ui.standeeTableId = null; ui.addModalOpen = false; ui.bulkModalOpen = false; ui.editTableId = null; rerender();
        } else if (act === 'open-add') {
          ui.addModalOpen = true; rerender();
        } else if (act === 'open-bulk') {
          ui.bulkModalOpen = true; rerender();
        } else if (act === 'standee') {
          ui.standeeTableId = btn.dataset.id; rerender();
        } else if (act === 'edit') {
          ui.editTableId = btn.dataset.id; rerender();
        } else if (act === 'preview') {
          window.location.hash = `#/table/${encodeURIComponent(btn.dataset.code)}?sig=${encodeURIComponent(btn.dataset.sig)}&scan=1`;
        } else if (act === 'copy') {
          navigator.clipboard?.writeText(btn.dataset.url)
            .then(() => App.toast('Table QR URL copied to clipboard', 'sage'))
            .catch(() => App.toast(btn.dataset.url));
        } else if (act === 'regen') {
          const t = Store.regenerateToken(btn.dataset.id);
          if (t) App.toast(`Rotated QR security token for ${t.name}`, 'accent');
        } else if (act === 'delete') {
          Store.deleteTable(btn.dataset.id);
          ui.editTableId = null;
          App.toast('Table deleted');
          rerender();
        } else if (act === 'save-base') {
          const val = container.querySelector('#qr-base-url').value.trim();
          Store.updateSettings({ baseUrl: val });
          App.toast('Updated QR base URL for every table', 'sage');
        } else if (act === 'dl-svg') {
          const t = state.tables.find((x) => x.id === btn.dataset.id);
          const svg = QRCodeGen.toSVG(Store.getTableUrl(t), { size: 600, margin: 3, color: '#1F1814', ecLevel: 'M', logoUrl: state.settings.logoUrl || '' });
          downloadFile(svg, `${t.code}-QR.svg`, true);
          App.toast(`Downloaded ${t.code}-QR.svg`, 'sage');
        } else if (act === 'dl-png') {
          const t = state.tables.find((x) => x.id === btn.dataset.id);
          const png = QRCodeGen.toStandeePNG({
            url: Store.getTableUrl(t),
            restaurantName: state.settings.restaurantName,
            tableName: t.name,
            tableCode: t.code,
            zone: t.zone,
            seats: t.seats,
            accent: state.settings.accent
          });
          downloadFile(png, `${t.code}-Standee.png`, false);
          App.toast(`Downloaded ${t.code}-Standee.png`, 'sage');
        } else if (act === 'print-one') {
          const t = state.tables.find((x) => x.id === btn.dataset.id);
          const url = Store.getTableUrl(t);
          printHTML(`
            <div class="print-standee single">
              <div class="print-brand">${Store.esc(state.settings.restaurantName)}</div>
              <div style="font-size:11px;letter-spacing:0.1em;color:#666;">TABLE QR ORDERING</div>
              <div class="print-table-pill">${Store.esc(t.name.toUpperCase())}</div>
              <div style="font-size:12px;color:#555;">${Store.esc(t.zone)} • ${t.seats} Seats • ${Store.esc(t.code)}</div>
              <div>${QRCodeGen.toSVG(url, { size: 280, margin: 2, color: '#1F1814', ecLevel: 'M', logoUrl: state.settings.logoUrl || '' })}</div>
              <div class="print-cta">Scan with your phone camera to order</div>
              <div class="print-url">${Store.esc(url)}</div>
            </div>
          `);
        } else if (act === 'print-all') {
          const cardsHtml = state.tables.map((t) => {
            const url = Store.getTableUrl(t);
            return `
              <div class="print-standee">
                <div class="print-brand">${Store.esc(state.settings.restaurantName)}</div>
                <div class="print-table-pill">${Store.esc(t.name)} · ${Store.esc(t.code)}</div>
                <div style="font-size:11px;color:#555;">${Store.esc(t.zone)} • ${t.seats} Seats</div>
                <div>${QRCodeGen.toSVG(url, { size: 190, margin: 2, color: '#1F1814', ecLevel: 'M', logoUrl: state.settings.logoUrl || '' })}</div>
                <div class="print-cta">Scan to view menu &amp; order</div>
                <div class="print-url">${Store.esc(url)}</div>
              </div>`;
          }).join('');
          printHTML(`<div class="print-grid">${cardsHtml}</div>`);
        }
      });
    });

    const addForm = container.querySelector('#add-table-form');
    if (addForm) {
      addForm.addEventListener('submit', (e) => {
        e.preventDefault();
        const fd = new FormData(addForm);
        try {
          const t = Store.addTable({
            code: String(fd.get('code') || ''),
            name: String(fd.get('name') || ''),
            zone: String(fd.get('zone') || 'Main Hall'),
            seats: Number(fd.get('seats') || 4)
          });
          ui.addModalOpen = false;
          App.toast(`Created ${t.name} with unique QR code ${t.code}`, 'sage');
          rerender();
        } catch (err) {
          App.toast(err.message, 'accent');
        }
      });
    }

    const bulkForm = container.querySelector('#bulk-table-form');
    if (bulkForm) {
      bulkForm.addEventListener('submit', (e) => {
        e.preventDefault();
        const fd = new FormData(bulkForm);
        const created = Store.bulkAddTables({
          prefix: String(fd.get('prefix') || 'T-'),
          start: Number(fd.get('start') || 1),
          count: Math.min(30, Number(fd.get('count') || 4)),
          zone: String(fd.get('zone') || 'Main Hall'),
          seats: Number(fd.get('seats') || 4)
        });
        ui.bulkModalOpen = false;
        App.toast(`Generated ${created.length} new table QR codes!`, 'sage');
        rerender();
      });
    }

    const editForm = container.querySelector('#edit-table-form');
    if (editForm) {
      editForm.addEventListener('submit', (e) => {
        e.preventDefault();
        const fd = new FormData(editForm);
        Store.updateTable(ui.editTableId, {
          name: String(fd.get('name') || ''),
          zone: String(fd.get('zone') || ''),
          seats: Number(fd.get('seats') || 4)
        });
        ui.editTableId = null;
        App.toast('Table updated', 'sage');
        rerender();
      });
    }
  }

  global.TablesView = { render: renderTables };
})(window);
