(() => {
  const data = window.PHARMACY_DATA;
  if (!data) return;

  const I18N = window.RMS_I18N || { en: {}, hi: {} };
  const THEME_KEY = 'rms_theme';
  const LANG_KEY = 'rms_lang';
  const MEDICINE_CACHE_KEY = 'rms_medicines_cache_v1';

  const getStored = (key, fallback) => {
    try {
      return window.localStorage.getItem(key) || fallback;
    } catch (_) {
      return fallback;
    }
  };

  const setStored = (key, value) => {
    try {
      window.localStorage.setItem(key, value);
    } catch (_) {
      // Ignore storage errors (private browsing, etc.)
    }
  };

  let currentLang = getStored(LANG_KEY, 'en') === 'hi' ? 'hi' : 'en';
  let currentTheme =
    document.documentElement.dataset.theme === 'dark' || getStored(THEME_KEY, 'light') === 'dark'
      ? 'dark'
      : 'light';

  const t = (key, vars = null) => {
    const dict = I18N[currentLang] || I18N.en || {};
    const fallback = (I18N.en && I18N.en[key]) || key;
    let text = dict[key] !== undefined ? dict[key] : fallback;
    if (vars) {
      Object.entries(vars).forEach(([k, v]) => {
        text = text.replace(new RegExp(`\\{${k}\\}`, 'g'), String(v));
      });
    }
    return text;
  };

  const esc = (value) =>
    String(value ?? '').replace(/[&<>"']/g, (ch) => ({
      '&': '&amp;',
      '<': '&lt;',
      '>': '&gt;',
      '"': '&quot;',
      "'": '&#39;'
    }[ch]));

  const formatINR = (value) => {
    if (value === null || value === undefined || Number.isNaN(Number(value))) return '—';
    return '₹' + Number(value).toLocaleString('en-IN', {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2
    });
  };

  const setText = (id, text) => {
    const el = document.getElementById(id);
    if (el) el.textContent = text;
  };

  // --- Shared references updated dynamically on language/theme switch ---
  let lastSyncState = { key: 'loadingStock', mode: 'default', vars: {} };
  let lastMedicineCount = data.medicines.length;
  let lastFormState = null; // { type: 'ok'|'err', name?: string }
  let renderMedicines = null;

  // --- Theme toggle (Light / Dark) ---
  const themeToggleBtn = document.getElementById('themeToggle');
  const metaThemeColor = document.querySelector('meta[name="theme-color"]');

  const applyTheme = (theme) => {
    currentTheme = theme === 'dark' ? 'dark' : 'light';
    document.documentElement.dataset.theme = currentTheme;
    setStored(THEME_KEY, currentTheme);

    if (metaThemeColor) {
      metaThemeColor.setAttribute('content', currentTheme === 'dark' ? '#121011' : '#ca232a');
    }
    if (themeToggleBtn) {
      const label = currentTheme === 'dark' ? t('themeToLightAria') : t('themeToDarkAria');
      themeToggleBtn.setAttribute('aria-label', label);
      themeToggleBtn.setAttribute('title', label);
      themeToggleBtn.setAttribute('aria-pressed', String(currentTheme === 'dark'));
    }
  };

  // --- Bind static store text ---
  const pageTitleKey = document.body.dataset.pageTitleKey || 'titleHome';

  document.querySelectorAll('[data-bind]').forEach((el) => {
    const [group, key] = el.dataset.bind.split('.');
    if (data[group] && data[group][key] !== undefined) {
      el.textContent = data[group][key];
    }
  });

  const setTime = (id, label, iso) => {
    const el = document.getElementById(id);
    if (el) {
      el.textContent = label;
      el.setAttribute('datetime', iso);
    }
  };
  setTime('heroLastUpdated', data.store.lastUpdated, data.store.lastUpdatedISO);
  setTime('footerLastUpdated', data.store.lastUpdated, data.store.lastUpdatedISO);

  const addressHTML = data.store.addressLines.map(esc).join('<br />');
  ['contactAddressText', 'homeAddressText', 'footerAddress'].forEach((id) => {
    const el = document.getElementById(id);
    if (el) el.innerHTML = addressHTML;
  });

  const phoneHref = 'tel:' + data.store.phone.replace(/[^\d+]/g, '');
  ['contactPhoneLink', 'homePhoneLink'].forEach((id) => {
    const el = document.getElementById(id);
    if (el) el.href = phoneHref;
  });

  const emailHref = 'mailto:' + data.store.email;
  ['contactEmailLink', 'homeEmailLink'].forEach((id) => {
    const el = document.getElementById(id);
    if (el) el.href = emailHref;
  });

  const primaryLicense = data.licenses[0] || null;
  const footerLicenseNo = document.getElementById('footerLicenseNo');
  if (footerLicenseNo && primaryLicense) {
    footerLicenseNo.textContent = primaryLicense.licenseNumber;
  }

  // --- Dynamic Medicines Cache (Google Sheet CSV -> localStorage -> data.js) ---
  const csvUrl = (data.store.medicinesCsvUrl || '').trim();

  const formatTimestamp = (date) => {
    try {
      return date.toLocaleString('en-IN', {
        day: '2-digit',
        month: 'short',
        year: 'numeric',
        hour: 'numeric',
        minute: '2-digit',
        hour12: true
      });
    } catch (_) {
      return date.toISOString();
    }
  };

  const readMedicineCache = () => {
    try {
      const raw = window.localStorage.getItem(MEDICINE_CACHE_KEY);
      if (!raw) return null;
      const parsed = JSON.parse(raw);
      if (!parsed || !Array.isArray(parsed.items) || parsed.items.length === 0) return null;
      return parsed;
    } catch (_) {
      return null;
    }
  };

  const writeMedicineCache = (items, sourceUrl) => {
    const now = new Date();
    const record = {
      items,
      savedAtISO: now.toISOString(),
      savedAtLabel: formatTimestamp(now),
      sourceUrl
    };
    try {
      window.localStorage.setItem(MEDICINE_CACHE_KEY, JSON.stringify(record));
    } catch (_) {
      // Storage quota or privacy mode; ignore silently
    }
    return record;
  };

  const parseCSV = (text) => {
    const rows = [];
    let row = [];
    let field = '';
    let inQuotes = false;
    const input = String(text || '').replace(/^\uFEFF/, '');

    for (let i = 0; i < input.length; i++) {
      const ch = input[i];
      const next = input[i + 1];

      if (inQuotes) {
        if (ch === '"' && next === '"') {
          field += '"';
          i++;
        } else if (ch === '"') {
          inQuotes = false;
        } else {
          field += ch;
        }
      } else {
        if (ch === '"') {
          inQuotes = true;
        } else if (ch === ',') {
          row.push(field.trim());
          field = '';
        } else if (ch === '\r' && next === '\n') {
          row.push(field.trim());
          if (row.some((cell) => cell !== '')) rows.push(row);
          row = [];
          field = '';
          i++;
        } else if (ch === '\n' || ch === '\r') {
          row.push(field.trim());
          if (row.some((cell) => cell !== '')) rows.push(row);
          row = [];
          field = '';
        } else {
          field += ch;
        }
      }
    }

    row.push(field.trim());
    if (row.some((cell) => cell !== '')) rows.push(row);
    return rows;
  };

  const normalizeHeader = (h) =>
    String(h || '')
      .toLowerCase()
      .replace(/[^a-z0-9]/g, '');

  const parseNumber = (val) => {
    if (val === null || val === undefined) return null;
    const cleaned = String(val).replace(/[₹,\s]/g, '').trim();
    if (!cleaned || cleaned === '-' || cleaned === '—') return null;
    const num = Number(cleaned);
    return Number.isFinite(num) ? num : null;
  };

  const parseMedicinesFromCSV = (csvText) => {
    const rows = parseCSV(csvText);
    if (rows.length < 2) throw new Error('CSV has no data rows');

    const headers = rows[0].map(normalizeHeader);
    const findCol = (aliases) => headers.findIndex((h) => aliases.includes(h));

    const nameIdx = findCol(['name', 'medicine', 'medicinename', 'item', 'product']);
    const statusIdx = findCol(['status', 'availability', 'stockstatus']);
    const qtyIdx = findCol(['quantity', 'qty', 'stock', 'count']);
    const mrpIdx = findCol(['mrp', 'price', 'sellingprice']);
    const rateIdx = findCol(['purchaserate', 'rate', 'costprice', 'cost', 'ptr']);

    if (nameIdx === -1) throw new Error('CSV must contain a "name" or "Medicine" column');

    const items = [];
    for (let i = 1; i < rows.length; i++) {
      const cols = rows[i];
      const name = (cols[nameIdx] || '').trim();
      if (!name) continue;

      const qtyVal = qtyIdx !== -1 ? parseNumber(cols[qtyIdx]) : 0;
      const quantity = qtyVal !== null ? Math.max(0, Math.round(qtyVal)) : 0;

      const rawStatus = statusIdx !== -1 ? (cols[statusIdx] || '').trim().toLowerCase() : '';
      let status = 'ok';
      if (['out', 'out of stock', 'outofstock', 'unavailable', 'no stock', 'empty'].includes(rawStatus)) {
        status = 'out';
      } else if (['low', 'limited', 'limited stock', 'low stock'].includes(rawStatus)) {
        status = 'low';
      } else if (['ok', 'in stock', 'instock', 'available', 'yes'].includes(rawStatus)) {
        status = 'ok';
      } else if (quantity === 0) {
        status = 'out';
      } else if (quantity <= 10) {
        status = 'low';
      }

      const mrp = mrpIdx !== -1 ? parseNumber(cols[mrpIdx]) : null;
      const purchaseRate = rateIdx !== -1 ? parseNumber(cols[rateIdx]) : null;

      items.push({ name, status, quantity, mrp, purchaseRate });
    }

    if (items.length === 0) throw new Error('No valid medicine rows found in CSV');
    return items;
  };

  const fetchLiveMedicines = async (url) => {
    const controller = new AbortController();
    const timer = window.setTimeout(() => controller.abort(), 8000);
    const sep = url.includes('?') ? '&' : '?';
    const bustUrl = `${url}${sep}_t=${Date.now()}`;

    try {
      const res = await fetch(bustUrl, { signal: controller.signal, cache: 'no-store' });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const csvText = await res.text();
      return parseMedicinesFromCSV(csvText);
    } finally {
      window.clearTimeout(timer);
    }
  };

  const updateMedicineSummaryLabels = (count) => {
    lastMedicineCount = count;
    setText('heroMedicineCount', t('factProductsTracked', { count }));
  };

  const updateStockUpdatedText = (label) => {
    document.querySelectorAll('[data-bind="store.stockUpdated"]').forEach((el) => {
      el.textContent = label;
    });
  };

  // --- Render Hero Quick Facts (index.html) ---
  const heroFactsList = document.getElementById('heroFactsList');
  const renderHeroFacts = () => {
    if (!heroFactsList || !primaryLicense) return;
    heroFactsList.innerHTML = `
      <li>
        <span class="fact-icon" aria-hidden="true">
          <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2">
            <path d="M12 3l7 3v6c0 4.5-3 7.8-7 9-4-1.2-7-4.5-7-9V6l7-3z" />
            <path d="M9 12l2 2 4-4" stroke-linecap="round" stroke-linejoin="round" />
          </svg>
        </span>
        <span class="fact-text">
          <small>${esc(t('factPrimaryLicense'))}</small>
          <strong>${esc(primaryLicense.licenseNumber)}</strong>
        </span>
      </li>
      <li>
        <span class="fact-icon" aria-hidden="true">
          <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2">
            <rect x="3" y="5" width="18" height="16" rx="2" />
            <path d="M16 3v4M8 3v4M3 10h18" stroke-linecap="round" />
          </svg>
        </span>
        <span class="fact-text">
          <small>${esc(t('factValidity'))}</small>
          <strong>${esc(t('factValidUntil', { date: primaryLicense.expiryDate }))}</strong>
        </span>
      </li>
      <li>
        <span class="fact-icon" aria-hidden="true">
          <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2">
            <circle cx="12" cy="8" r="4" />
            <path d="M5 20c1.2-4 4-6 7-6s5.8 2 7 6" stroke-linecap="round" />
          </svg>
        </span>
        <span class="fact-text">
          <small>${esc(t('factPharmacists'))}</small>
          <strong>${data.pharmacists.length}</strong>
        </span>
      </li>
      <li>
        <span class="fact-icon" aria-hidden="true">
          <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2">
            <rect x="3" y="4" width="18" height="16" rx="2" />
            <path d="M7 9h10M7 13h6" stroke-linecap="round" />
          </svg>
        </span>
        <span class="fact-text">
          <small>${esc(t('factMedicines'))}</small>
          <strong id="heroMedicineCount">${esc(t('factProductsTracked', { count: lastMedicineCount }))}</strong>
        </span>
      </li>
    `;
  };

  // --- Hover-to-Reveal Store Photo Card (index.html) ---
  const heroRevealCard = document.getElementById('quick-facts');
  const storePhotoImg = document.getElementById('storePhotoImg');
  const storePhotoPlaceholder = document.getElementById('storePhotoPlaceholder');
  const photoPeekBtn = document.getElementById('photoPeekBtn');
  const photoPeekLabel = document.getElementById('photoPeekLabel');
  const photoCaptionAddr = document.getElementById('storePhotoCaptionAddress');

  const updatePhotoPeekLabel = () => {
    if (!photoPeekLabel || !heroRevealCard) return;
    const showing = heroRevealCard.classList.contains('show-photo');
    photoPeekLabel.textContent = showing ? t('showDetails') : t('showPhoto');
  };

  if (photoCaptionAddr && Array.isArray(data.store.addressLines)) {
    photoCaptionAddr.textContent = data.store.addressLines.map((s) => s.trim()).filter(Boolean).join(' ');
  }

  if (storePhotoImg && storePhotoPlaceholder) {
    const storeImagePath = (data.store.storeImage || '').trim();
    const showPlaceholder = () => {
      storePhotoImg.hidden = true;
      storePhotoPlaceholder.hidden = false;
    };

    if (storeImagePath) {
      storePhotoImg.addEventListener('error', showPlaceholder, { once: true });
      storePhotoImg.src = storeImagePath;
      storePhotoImg.alt = `${data.store.name} storefront`;
      storePhotoImg.hidden = false;
      storePhotoPlaceholder.hidden = true;
    } else {
      showPlaceholder();
    }
  }

  if (heroRevealCard && photoPeekBtn) {
    photoPeekBtn.addEventListener('click', (event) => {
      event.stopPropagation();
      const showing = heroRevealCard.classList.toggle('show-photo');
      photoPeekBtn.setAttribute('aria-pressed', String(showing));
      updatePhotoPeekLabel();
    });
  }

  // --- Render Single Pharmacy License Box (index.html) ---
  const licenseList = document.getElementById('licenseList');
  const renderLicenses = () => {
    if (!licenseList) return;
    const items = data.licenses.slice(0, 1); // Always render a single Pharmacy License box
    licenseList.innerHTML = items.map((lic) => {
      const form21Row = lic.form21Number
        ? `
          <div class="info-row">
            <dt>${esc(t('licForm21No'))}</dt>
            <dd>${esc(lic.form21Number)}</dd>
          </div>`
        : '';

      return `
        <article class="info-card" id="${esc(lic.id)}">
          <div class="info-card-head">
            <div class="card-title-group">
              <span class="icon-badge" aria-hidden="true">
                <svg viewBox="0 0 24 24" width="21" height="21" fill="none" stroke="currentColor" stroke-width="2">
                  <path d="M12 3l7 3v6c0 4.5-3 7.8-7 9-4-1.2-7-4.5-7-9V6l7-3z" />
                  <path d="M9 12l2 2 4-4" stroke-linecap="round" stroke-linejoin="round" />
                </svg>
              </span>
              <div>
                <h3>${esc(t('licenseCardTitle'))}</h3>
                <span class="card-subtitle">${esc(t('licenseCardSub', { num: lic.licenseNumber }))}</span>
              </div>
            </div>
            <span class="badge-validity">${esc(t('factValidUntil', { date: lic.expiryDate }))}</span>
          </div>

          <dl class="info-list">
            <div class="info-row">
              <dt>${esc(t('licPharmacyName'))}</dt>
              <dd>${esc(lic.pharmacyName)}</dd>
            </div>
            <div class="info-row">
              <dt>${esc(t('licType'))}</dt>
              <dd>${esc(lic.licenseType)}</dd>
            </div>
            <div class="info-row">
              <dt>${esc(t('licForm20No'))}</dt>
              <dd>${esc(lic.licenseNumber)}</dd>
            </div>
            ${form21Row}
            <div class="info-row">
              <dt>${esc(t('licHolder'))}</dt>
              <dd>${esc(lic.holderName)}</dd>
            </div>
            <div class="info-row">
              <dt>${esc(t('licLastUpdated'))}</dt>
              <dd><time datetime="${esc(lic.lastUpdatedISO)}">${esc(lic.lastUpdated)}</time></dd>
            </div>
            <div class="info-row full-span">
              <dt>${esc(t('licAddress'))}</dt>
              <dd>${lic.addressLines.map(esc).join('<br />')}</dd>
            </div>
            <div class="info-row full-span">
              <dt>${esc(t('licAuthority'))}</dt>
              <dd>${esc(lic.issuingAuthority)}</dd>
            </div>
            <div class="info-row">
              <dt>${esc(t('licIssueDate'))}</dt>
              <dd>${esc(lic.issueDate)}</dd>
            </div>
            <div class="info-row">
              <dt>${esc(t('licExpiryDate'))}</dt>
              <dd>${esc(lic.expiryDate)}</dd>
            </div>
          </dl>
        </article>
      `;
    }).join('');
  };

  // --- Render Registered Pharmacists (index.html) ---
  const pharmacistList = document.getElementById('pharmacistList');
  const renderPharmacists = () => {
    if (!pharmacistList) return;
    pharmacistList.innerHTML = data.pharmacists.map((ph) => {
      const avatarContent = ph.photoUrl
        ? `<img src="${esc(ph.photoUrl)}" alt="${esc(ph.name)}" width="128" height="128" loading="lazy" decoding="async" />`
        : `<svg viewBox="0 0 96 96" width="96" height="96" aria-hidden="true">
             <circle cx="48" cy="34" r="17" fill="#ca232a" />
             <path d="M18 82c5-18 17-26 30-26s25 8 30 26" fill="#ca232a" />
           </svg>`;

      return `
        <article class="pharmacist-card">
          <div class="pharmacist-photo">${avatarContent}</div>
          <div class="pharmacist-body">
            <div class="pharmacist-head">
              <div>
                <h3>${esc(ph.name)}</h3>
                <p class="pharmacist-qual">${esc(ph.qualification)}</p>
              </div>
              <span class="badge-appointed">${esc(t('phStatusAppointed'))}</span>
            </div>

            <dl class="pharmacist-meta">
              <div>
                <dt>${esc(t('phRegNo'))}</dt>
                <dd>${esc(ph.registrationNo)}</dd>
              </div>
              <div>
                <dt>${esc(t('phAuthority'))}</dt>
                <dd>${esc(ph.authority)}</dd>
              </div>
              <div>
                <dt>${esc(t('phUpdated'))}</dt>
                <dd><time datetime="${esc(ph.updatedISO)}">${esc(ph.updated)}</time></dd>
              </div>
            </dl>
          </div>
        </article>
      `;
    }).join('');
  };

  // --- Medicines Inventory Search / Filter / Sort (medicine.html) ---
  const searchInput = document.getElementById('medicineSearch');
  const availabilitySelect = document.getElementById('availabilityFilter');
  const sortSelect = document.getElementById('sortSelect');
  const resetBtn = document.getElementById('resetFilters');
  const medicineCount = document.getElementById('medicineCount');
  const tableBody = document.getElementById('medicineTableBody');
  const emptyState = document.getElementById('emptyMedicine');
  const syncStatusEl = document.getElementById('stockSyncStatus');
  const syncTextEl = document.getElementById('stockSyncText');
  const refreshBtn = document.getElementById('refreshStockBtn');

  const setSyncBanner = (mode, key, vars = {}) => {
    lastSyncState = { mode, key, vars };
    if (!syncStatusEl || !syncTextEl) return;
    syncStatusEl.className = `sync-status sync-${mode}`;
    syncTextEl.textContent = t(key, vars);
  };

  const refreshSyncBanner = () => {
    if (!syncStatusEl || !syncTextEl) return;
    syncStatusEl.className = `sync-status sync-${lastSyncState.mode}`;
    syncTextEl.textContent = t(lastSyncState.key, lastSyncState.vars);
  };

  const initialCache = readMedicineCache();
  const initialMedicines = initialCache ? initialCache.items : data.medicines.slice();
  lastMedicineCount = initialMedicines.length;
  if (initialCache) updateStockUpdatedText(initialCache.savedAtLabel);

  if (searchInput && availabilitySelect && sortSelect && resetBtn && tableBody) {
    let allMedicines = [];
    const medicineTable = tableBody.closest('.medicine-table');
    const mrpSortOptions = Array.from(sortSelect.querySelectorAll('option[value^="mrp_"]'));

    const applyMedicines = (items, mode, syncKey, syncVars = {}, updatedLabel = null) => {
      allMedicines = items.slice();
      const inStockTotal = allMedicines.filter((m) => m.status === 'ok').length;
      const limitedTotal = allMedicines.filter((m) => m.status === 'low').length;
      const outTotal = allMedicines.filter((m) => m.status === 'out').length;
      const hasMrp = allMedicines.some((m) => m.mrp !== null && m.mrp !== undefined);
      const hasRate = allMedicines.some((m) => m.purchaseRate !== null && m.purchaseRate !== undefined);

      if (medicineTable) {
        medicineTable.classList.toggle('hide-mrp', !hasMrp);
        medicineTable.classList.toggle('hide-rate', !hasRate);
      }
      mrpSortOptions.forEach((opt) => {
        opt.hidden = !hasMrp;
        opt.disabled = !hasMrp;
      });
      if (!hasMrp && sortSelect.value.startsWith('mrp_')) sortSelect.value = 'name';

      setText('statTotal', String(allMedicines.length));
      setText('statInStock', String(inStockTotal));
      setText('statLimited', String(limitedTotal));
      setText('statOutOfStock', String(outTotal));
      updateMedicineSummaryLabels(allMedicines.length);
      if (updatedLabel) updateStockUpdatedText(updatedLabel);
      setSyncBanner(mode, syncKey, syncVars);
      renderMedicines();
    };

    const params = new URLSearchParams(window.location.search);
    const initialStock = params.get('stock');
    if (initialStock === 'ok' || initialStock === 'low' || initialStock === 'out') {
      availabilitySelect.value = initialStock;
    }

    renderMedicines = function () {
      const query = (searchInput.value || '').trim().toLowerCase();
      const level = availabilitySelect.value;
      const sortBy = sortSelect.value;

      const filtered = allMedicines.filter((item) => {
        const matchesQuery = !query || item.name.toLowerCase().includes(query);
        const matchesLevel = !level || item.status === level;
        return matchesQuery && matchesLevel;
      });

      filtered.sort((a, b) => {
        if (sortBy === 'qty_desc') return b.quantity - a.quantity;
        if (sortBy === 'qty_asc') return a.quantity - b.quantity;
        if (sortBy === 'mrp_asc') return (a.mrp ?? Infinity) - (b.mrp ?? Infinity);
        if (sortBy === 'mrp_desc') return (b.mrp ?? -Infinity) - (a.mrp ?? -Infinity);
        return a.name.localeCompare(b.name);
      });

      if (medicineCount) {
        medicineCount.textContent = t('resultCount', {
          shown: filtered.length,
          total: allMedicines.length
        });
      }

      if (filtered.length === 0) {
        tableBody.innerHTML = '';
        if (emptyState) emptyState.hidden = false;
        return;
      }

      if (emptyState) emptyState.hidden = true;
      const availLabel = esc(t('thAvailability'));
      const qtyLabel = esc(t('thQuantity'));
      const mrpLabel = esc(t('thMrp'));
      const rateLabel = esc(t('thRate'));

      tableBody.innerHTML = filtered.map((item) => {
        const badgeClass =
          item.status === 'ok' ? 'stock-ok' : item.status === 'out' ? 'stock-out' : 'stock-low';
        const badgeText =
          item.status === 'ok' ? t('optOk') : item.status === 'out' ? t('optOut') : t('optLow');

        return `
          <tr>
            <th scope="row">${esc(item.name)}</th>
            <td data-label="${availLabel}"><span class="stock-badge ${badgeClass}">${esc(badgeText)}</span></td>
            <td class="num-col" data-label="${qtyLabel}">${esc(item.quantity)}</td>
            <td class="num-col col-mrp" data-label="${mrpLabel}">${formatINR(item.mrp)}</td>
            <td class="num-col col-rate" data-label="${rateLabel}">${formatINR(item.purchaseRate)}</td>
          </tr>
        `;
      }).join('');
    };

    const syncMedicines = async () => {
      if (!csvUrl) {
        const cached = readMedicineCache();
        if (cached) {
          applyMedicines(cached.items, 'cached', 'syncCachedNoUrl', { time: cached.savedAtLabel }, cached.savedAtLabel);
        } else {
          applyMedicines(data.medicines, 'default', 'syncDefaultNoUrl', { time: data.store.stockUpdated }, data.store.stockUpdated);
        }
        return;
      }

      if (refreshBtn) {
        refreshBtn.hidden = false;
        refreshBtn.disabled = true;
      }

      const cached = readMedicineCache();
      if (cached) {
        applyMedicines(cached.items, 'cached', 'syncCachedUpdating', { time: cached.savedAtLabel }, cached.savedAtLabel);
      } else {
        setSyncBanner('default', 'syncFetching');
      }

      try {
        const liveItems = await fetchLiveMedicines(csvUrl);
        const saved = writeMedicineCache(liveItems, csvUrl);
        applyMedicines(liveItems, 'live', 'syncLive', { time: saved.savedAtLabel }, saved.savedAtLabel);
      } catch (err) {
        console.warn('Google Sheet sync failed, using fallback:', err);
        const latestCache = readMedicineCache();
        if (latestCache) {
          applyMedicines(latestCache.items, 'cached', 'syncCachedOffline', { time: latestCache.savedAtLabel }, latestCache.savedAtLabel);
        } else {
          applyMedicines(data.medicines, 'default', 'syncDefaultFallback', { time: data.store.stockUpdated }, data.store.stockUpdated);
        }
      } finally {
        if (refreshBtn) refreshBtn.disabled = false;
      }
    };

    searchInput.addEventListener('input', renderMedicines);
    availabilitySelect.addEventListener('change', renderMedicines);
    sortSelect.addEventListener('change', renderMedicines);
    resetBtn.addEventListener('click', () => {
      searchInput.value = '';
      availabilitySelect.value = '';
      sortSelect.value = 'name';
      if (window.location.search) window.history.replaceState({}, '', window.location.pathname);
      renderMedicines();
    });

    if (refreshBtn) refreshBtn.addEventListener('click', syncMedicines);

    syncMedicines();

    if (window.location.hash === '#medicineSearch') {
      setTimeout(() => searchInput.focus(), 180);
    }
  } else if (csvUrl) {
    fetchLiveMedicines(csvUrl)
      .then((liveItems) => {
        const saved = writeMedicineCache(liveItems, csvUrl);
        updateMedicineSummaryLabels(liveItems.length);
        updateStockUpdatedText(saved.savedAtLabel);
      })
      .catch(() => {
        // Keep last cached or default counts
      });
  }

  // --- Static Enquiry Form (contact.html) ---
  const contactForm = document.getElementById('contactForm');
  const formFeedback = document.getElementById('formFeedback');

  const renderFormFeedback = () => {
    if (!formFeedback || !lastFormState) return;
    if (lastFormState.type === 'err') {
      formFeedback.textContent = t('formErr');
      formFeedback.className = 'form-feedback err';
    } else if (lastFormState.type === 'ok') {
      formFeedback.textContent = t('formOk', { name: lastFormState.name || '' });
      formFeedback.className = 'form-feedback ok';
    }
  };

  if (contactForm && formFeedback) {
    contactForm.addEventListener('submit', (event) => {
      event.preventDefault();
      const name = document.getElementById('senderName').value.trim();
      const contact = document.getElementById('senderContact').value.trim();
      const message = document.getElementById('senderMessage').value.trim();

      if (!name || !contact || !message) {
        lastFormState = { type: 'err' };
        renderFormFeedback();
        return;
      }

      lastFormState = { type: 'ok', name };
      renderFormFeedback();
      contactForm.reset();
    });
  }

  // --- Language Switcher (English / Hindi) ---
  const langToggleBtn = document.getElementById('langToggle');

  const applyLanguage = (lang) => {
    currentLang = lang === 'hi' ? 'hi' : 'en';
    document.documentElement.lang = currentLang;
    setStored(LANG_KEY, currentLang);

    document.title = `${data.store.name} — ${t(pageTitleKey)}`;

    document.querySelectorAll('[data-i18n]').forEach((el) => {
      const key = el.dataset.i18n;
      if (key) el.textContent = t(key);
    });

    document.querySelectorAll('[data-i18n-placeholder]').forEach((el) => {
      const key = el.dataset.i18nPlaceholder;
      if (key) el.setAttribute('placeholder', t(key));
    });

    document.querySelectorAll('[data-i18n-aria]').forEach((el) => {
      const key = el.dataset.i18nAria;
      if (key) el.setAttribute('aria-label', t(key));
    });

    // Update hero title/lead from data.js in English, translated text in Hindi
    const heroTitleEl = document.querySelector('[data-bind="store.heroTitle"]');
    if (heroTitleEl) {
      heroTitleEl.textContent = currentLang === 'hi' ? t('heroTitle') : data.store.heroTitle;
    }
    const heroLeadEl = document.querySelector('[data-bind="store.heroLead"]');
    if (heroLeadEl) {
      heroLeadEl.textContent = currentLang === 'hi' ? t('heroLead') : data.store.heroLead;
    }

    if (langToggleBtn) {
      langToggleBtn.setAttribute('aria-label', t('langSwitchAria'));
      langToggleBtn.setAttribute('title', t('langSwitchAria'));
      langToggleBtn.querySelectorAll('.lang-opt').forEach((span) => {
        span.classList.toggle('active', span.dataset.langOpt === currentLang);
      });
    }

    // Refresh theme button tooltip in active language
    applyTheme(currentTheme);

    // Re-render dynamic JS sections
    renderHeroFacts();
    updatePhotoPeekLabel();
    renderLicenses();
    renderPharmacists();
    if (renderMedicines) {
      renderMedicines();
      refreshSyncBanner();
    }
    renderFormFeedback();
  };

  if (themeToggleBtn) {
    themeToggleBtn.addEventListener('click', () => {
      applyTheme(currentTheme === 'dark' ? 'light' : 'dark');
    });
  }

  if (langToggleBtn) {
    langToggleBtn.addEventListener('click', () => {
      applyLanguage(currentLang === 'en' ? 'hi' : 'en');
    });
  }

  // Initial render
  applyTheme(currentTheme);
  applyLanguage(currentLang);

  // --- Navigation Dropdowns & Mobile Menu ---
  const mobileToggle = document.getElementById('mobileToggle');
  const mainNav = document.getElementById('mainNav');
  const navItems = Array.from(document.querySelectorAll('.nav-item.has-dropdown'));
  const desktopQuery = window.matchMedia('(min-width: 1021px)');

  function closeAllDropdowns(except = null) {
    navItems.forEach((item) => {
      if (item !== except) {
        item.classList.remove('open');
        const caret = item.querySelector('.nav-caret');
        if (caret) caret.setAttribute('aria-expanded', 'false');
      }
    });
  }

  function closeMobileNav() {
    if (mainNav) mainNav.classList.remove('open');
    if (mobileToggle) mobileToggle.setAttribute('aria-expanded', 'false');
    closeAllDropdowns();
  }

  if (mobileToggle && mainNav) {
    mobileToggle.addEventListener('click', () => {
      const isOpen = mainNav.classList.toggle('open');
      mobileToggle.setAttribute('aria-expanded', String(isOpen));
      if (!isOpen) closeAllDropdowns();
    });
  }

  navItems.forEach((item) => {
    const caret = item.querySelector('.nav-caret');

    if (caret) {
      caret.addEventListener('click', (event) => {
        event.preventDefault();
        event.stopPropagation();
        const willOpen = !item.classList.contains('open');
        closeAllDropdowns(item);
        item.classList.toggle('open', willOpen);
        caret.setAttribute('aria-expanded', String(willOpen));
      });
    }

    item.addEventListener('mouseenter', () => {
      if (desktopQuery.matches) {
        closeAllDropdowns(item);
        item.classList.add('open');
        if (caret) caret.setAttribute('aria-expanded', 'true');
      }
    });

    item.addEventListener('mouseleave', () => {
      if (desktopQuery.matches) {
        item.classList.remove('open');
        if (caret) caret.setAttribute('aria-expanded', 'false');
      }
    });

    item.querySelectorAll('.dropdown-menu a').forEach((link) => {
      link.addEventListener('click', () => closeMobileNav());
    });
  });

  document.addEventListener('click', (event) => {
    if (!event.target.closest('.site-header')) closeAllDropdowns();
  });

  document.addEventListener('keydown', (event) => {
    if (event.key === 'Escape') closeMobileNav();
  });

  // --- Footer Year ---
  const yearEl = document.getElementById('currentYear');
  if (yearEl) yearEl.textContent = String(new Date().getFullYear());
})();
