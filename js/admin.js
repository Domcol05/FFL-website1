/* ==========================================================================
   FLEGREA FOOD LOVERS (FFL) — Logica Pannello Direttivo
   ========================================================================== */

import {
  auth,
  db,
  isFirebaseConfigured,
} from './firebase-config.js';
import { applySiteAssets, formatItalianDate, normalizeImageUrl, DEFAULT_PARKINGS, escapeHtml, safeUrl, isEventPast } from './utils.js';

const PUBLIC_INDEX_URL = new URL('./index.html', window.location.href).href;

import {
  signInWithEmailAndPassword,
  signOut,
  onAuthStateChanged,
} from 'https://www.gstatic.com/firebasejs/11.0.2/firebase-auth.js';

import {
  collection,
  addDoc,
  setDoc,
  getDocs,
  deleteDoc,
  updateDoc,
  doc,
  query,
  where,
  orderBy,
  serverTimestamp,
  arrayUnion,
  arrayRemove,
} from 'https://www.gstatic.com/firebasejs/11.0.2/firebase-firestore.js';

let cachedSubscribers = [];

document.addEventListener('DOMContentLoaded', () => {
  applySiteAssets();
  initTabs();

  if (!isFirebaseConfigured()) {
    showFeedback(
      document.getElementById('loginFeedback'),
      'Firebase non ancora configurato: inserisci le chiavi del progetto in js/firebase-config.js.',
      'error'
    );
    return;
  }

  initAuthFlow();
  initAiAssistant();
  initEventForm();
  initNoticeForm();
  initManualSubscriberForm();
  initSubscriberExports();
});

/* 1. Navigazione a Schede */
function initTabs() {
  const tabs = document.querySelectorAll('.admin-tab');
  const contents = document.querySelectorAll('.tab-content');

  tabs.forEach((tab) => {
    tab.addEventListener('click', () => {
      tabs.forEach((t) => {
        t.classList.remove('is-active');
        t.setAttribute('aria-selected', 'false');
      });
      contents.forEach((c) => (c.hidden = true));

      tab.classList.add('is-active');
      tab.setAttribute('aria-selected', 'true');
      const target = document.getElementById(tab.dataset.tab);
      if (target) target.hidden = false;
    });
  });
}

/* 2. Autenticazione Firebase */
function initAuthFlow() {
  const loginSection = document.getElementById('loginSection');
  const dashboardSection = document.getElementById('dashboardSection');
  const logoutBtn = document.getElementById('logoutBtn');
  const userLabel = document.getElementById('adminUserLabel');
  const loginForm = document.getElementById('loginForm');
  const loginFeedback = document.getElementById('loginFeedback');

  onAuthStateChanged(auth, (user) => {
    if (user) {
      loginSection.hidden = true;
      dashboardSection.hidden = false;
      logoutBtn.hidden = false;
      userLabel.textContent = `Connesso come: ${user.email}`;
      loadAllAdminData();
    } else {
      loginSection.hidden = false;
      dashboardSection.hidden = true;
      logoutBtn.hidden = true;
      userLabel.textContent = 'Gestione Sito ed Eventi';
    }
  });

  loginForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    const email = document.getElementById('loginEmail').value.trim();
    const password = document.getElementById('loginPassword').value;

    try {
      await signInWithEmailAndPassword(auth, email, password);
      loginForm.reset();
    } catch (err) {
      showFeedback(
        loginFeedback,
        'Credenziali non valide o account non autorizzato.',
        'error'
      );
    }
  });

  logoutBtn.addEventListener('click', () => signOut(auth));
}

async function loadAllAdminData() {
  await Promise.all([loadEvents(), loadNotices(), loadSubscribers()]);
}

/* 3. Gestione Eventi (Creazione, Modifica & Gestione Foto Galleria) */
function initEventForm() {
  const form = document.getElementById('eventForm');
  const feedback = document.getElementById('eventFeedback');
  const submitBtn = document.getElementById('eventSubmitBtn');
  const cancelBtn = document.getElementById('cancelEventEditBtn');
  const coverInput = document.getElementById('eventCoverUrl');
  const coverPreview = document.getElementById('coverPreviewImg');
  const parkingsContainer = document.getElementById('eventParkingsCheckboxes');

  // Popola la checklist dei parcheggi
  if (parkingsContainer) {
    parkingsContainer.innerHTML = '';
    DEFAULT_PARKINGS.forEach((p) => {
      const label = document.createElement('label');
      label.className = 'parking-checkbox-item';

      const checkbox = document.createElement('input');
      checkbox.type = 'checkbox';
      checkbox.name = 'eventParkings';
      checkbox.value = p.id;

      const textWrap = document.createElement('span');
      const strong = document.createElement('strong');
      strong.textContent = p.name;
      const small = document.createElement('small');
      small.textContent = p.type;
      textWrap.append(strong, small);

      label.append(checkbox, textWrap);
      parkingsContainer.appendChild(label);
    });
  }

  // Anteprima dinamica dell'immagine copertina
  coverInput.addEventListener('input', () => {
    const norm = normalizeImageUrl(coverInput.value);
    if (norm) {
      coverPreview.src = norm;
      coverPreview.hidden = false;
    } else {
      coverPreview.hidden = true;
      coverPreview.removeAttribute('src');
    }
  });

  coverPreview.addEventListener('error', () => {
    coverPreview.hidden = true;
  });

  cancelBtn.addEventListener('click', resetEventForm);

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    submitBtn.disabled = true;

    try {
      const editingId = document.getElementById('editingEventId').value.trim();
      const title = document.getElementById('eventTitle').value.trim();
      const category = document.getElementById('eventCategory').value;
      const location = document.getElementById('eventLocation').value.trim();
      const dateStart = document.getElementById('eventDateStart').value;
      const dateEnd = document.getElementById('eventDateEnd').value;
      const description = document.getElementById('eventDescription').value.trim();
      const phone = document.getElementById('eventPhone').value.trim();
      const participationInfo = document.getElementById('eventParticipation').value.trim();
      const parkings = Array.from(
        document.querySelectorAll('input[name="eventParkings"]:checked')
      ).map((cb) => cb.value);
      const customParking = document.getElementById('eventCustomParking').value.trim();
      const sourceUrl = document.getElementById('eventSourceUrl').value.trim();

      let mapsUrl = document.getElementById('eventMapsUrl').value.trim();
      if (!mapsUrl) {
        mapsUrl = `https://maps.google.com/?q=${encodeURIComponent(location)}`;
      }

      let coverUrl = document.getElementById('eventCoverUrl').value.trim();
      if (coverUrl) {
        coverUrl = normalizeImageUrl(coverUrl);
      } else {
        coverUrl = 'https://images.unsplash.com/photo-1555939594-58d7cb561ad1?auto=format&fit=crop&w=900&q=80';
      }

      const eventData = {
        title,
        category,
        location,
        dateStart,
        dateEnd: dateEnd || '',
        mapsUrl,
        phone: phone || '',
        participationInfo: participationInfo || '',
        parkings,
        customParking,
        coverUrl,
        description,
        ...(sourceUrl ? { sourceUrl } : {}),
      };

      if (editingId) {
        await updateDoc(doc(db, 'events', editingId), eventData);
        showFeedback(feedback, 'Modifiche all’evento salvate con successo!', 'success');
      } else {
        await addDoc(collection(db, 'events'), {
          ...eventData,
          gallery: [],
          createdAt: serverTimestamp(),
        });
        showFeedback(feedback, 'Evento pubblicato correttamente sul sito!', 'success');
      }

      resetEventForm();
      await loadEvents();
    } catch (err) {
      showFeedback(feedback, err.message || 'Errore durante il salvataggio.', 'error');
    } finally {
      submitBtn.disabled = false;
    }
  });
}

function resetEventForm() {
  const form = document.getElementById('eventForm');
  form.reset();
  document.getElementById('editingEventId').value = '';
  document.getElementById('eventSourceUrl').value = '';
  document.getElementById('eventPhone').value = '';
  document.getElementById('eventParticipation').value = '';
  clearAiMissingHighlights(form);
  document.querySelectorAll('input[name="eventParkings"]').forEach((cb) => {
    cb.checked = false;
  });
  document.getElementById('eventCustomParking').value = '';
  document.getElementById('eventPanelTitle').textContent = 'Pubblica Nuovo Evento';
  document.getElementById('eventSubmitBtn').querySelector('span').textContent = 'Pubblica Evento sul Sito';
  document.getElementById('cancelEventEditBtn').hidden = true;
  const coverPreview = document.getElementById('coverPreviewImg');
  coverPreview.hidden = true;
  coverPreview.removeAttribute('src');
}

async function loadEvents() {
  const list = document.getElementById('adminEventsList');
  const feedback = document.getElementById('eventFeedback');
  list.innerHTML = '';

  try {
    const q = query(collection(db, 'events'), orderBy('dateStart', 'desc'));
    const snap = await getDocs(q);

    if (snap.empty) {
      list.textContent = 'Nessun evento ancora pubblicato.';
      return;
    }

    const now = Date.now();

    snap.forEach((docSnap) => {
    const ev = docSnap.data();
    const id = docSnap.id;
    const isPast = new Date(ev.dateStart).getTime() < now;
    const galleryCount = Array.isArray(ev.gallery) ? ev.gallery.length : 0;

    const card = document.createElement('div');
    card.className = 'admin-item-card';

    const head = document.createElement('div');
    head.className = 'admin-item-card__head';

    const title = document.createElement('span');
    title.className = 'admin-item-card__title';
    title.textContent = ev.title;

    const badge = document.createElement('span');
    badge.className = 'event-badge';
    badge.textContent = isPast ? `Passato (${galleryCount} foto)` : 'In programma';

    head.append(title, badge);

    const meta = document.createElement('p');
    meta.className = 'admin-item-card__meta';
    meta.textContent = `${formatItalianDate(ev.dateStart)} • ${ev.location}`;

    const actions = document.createElement('div');
    actions.className = 'admin-item-card__actions';

    // 1. Modifica evento
    const editBtn = document.createElement('button');
    editBtn.type = 'button';
    editBtn.className = 'btn btn--secondary btn--sm';
    editBtn.textContent = 'Modifica';
    editBtn.addEventListener('click', () => {
      document.getElementById('editingEventId').value = id;
      document.getElementById('eventTitle').value = ev.title || '';
      document.getElementById('eventCategory').value = ev.category || 'Degustazione';
      document.getElementById('eventLocation').value = ev.location || '';
      document.getElementById('eventDateStart').value = ev.dateStart || '';
      document.getElementById('eventDateEnd').value = ev.dateEnd || '';
      document.getElementById('eventMapsUrl').value = ev.mapsUrl || '';
      document.getElementById('eventPhone').value = ev.phone || '';
      document.getElementById('eventParticipation').value = ev.participationInfo || '';
      const selectedParkings = Array.isArray(ev.parkings) ? ev.parkings : [];
      document.querySelectorAll('input[name="eventParkings"]').forEach((cb) => {
        cb.checked = selectedParkings.includes(cb.value);
      });
      document.getElementById('eventCustomParking').value = ev.customParking || '';
      document.getElementById('eventCoverUrl').value = ev.coverUrl || '';
      document.getElementById('eventDescription').value = ev.description || '';

      const coverPreview = document.getElementById('coverPreviewImg');
      const safeCover = safeUrl(ev.coverUrl);
      if (safeCover) {
        coverPreview.src = safeCover;
        coverPreview.hidden = false;
      } else {
        coverPreview.hidden = true;
        coverPreview.removeAttribute('src');
      }

      document.getElementById('eventPanelTitle').textContent = 'Modifica Evento';
      document.getElementById('eventSubmitBtn').querySelector('span').textContent = 'Salva Modifiche';
      document.getElementById('cancelEventEditBtn').hidden = false;

      document.getElementById('eventForm').scrollIntoView({ behavior: 'smooth', block: 'start' });
    });

    // 2. Condividi su WhatsApp
    const waBtn = document.createElement('a');
    let waText = `🍷 *FLEGREA FOOD LOVERS — EVENTO*\n\n*${ev.title}*\n📅 ${formatItalianDate(ev.dateStart)}\n📍 Luogo: ${ev.location}\n🗺️ Mappa: ${ev.mapsUrl || ''}`;
    if (ev.participationInfo) {
      waText += `\n🎟️ ${ev.participationInfo}`;
    }
    if (ev.phone) {
      waText += `\n📞 Info e prenotazioni: ${ev.phone}`;
    }
    waText += `\n\n${ev.description}\n\n👉 Info e foto su: ${PUBLIC_INDEX_URL}`;
    waBtn.href = `https://wa.me/?text=${encodeURIComponent(waText)}`;
    waBtn.target = '_blank';
    waBtn.rel = 'noopener noreferrer';
    waBtn.className = 'btn btn--whatsapp btn--sm';
    waBtn.textContent = 'Condividi su WhatsApp';

    // 3. Gestisci Foto Galleria
    const toggleGalleryBtn = document.createElement('button');
    toggleGalleryBtn.type = 'button';
    toggleGalleryBtn.className = 'btn btn--secondary btn--sm';
    toggleGalleryBtn.textContent = galleryCount > 0 ? `Gestisci Foto (${galleryCount})` : 'Aggiungi Foto';

    // 4. Elimina Evento
    const delBtn = document.createElement('button');
    delBtn.type = 'button';
    delBtn.className = 'btn btn--danger btn--sm';
    delBtn.textContent = 'Elimina';
    delBtn.addEventListener('click', async () => {
      if (!confirm(`Vuoi eliminare definitivamente "${ev.title}"?`)) return;
      delBtn.disabled = true;
      try {
        await deleteDoc(doc(db, 'events', id));
        await loadEvents();
      } catch (err) {
        showFeedback(feedback, 'Errore durante l’eliminazione dell’evento: ' + (err.message || ''), 'error');
        delBtn.disabled = false;
      }
    });

    actions.append(editBtn, waBtn, toggleGalleryBtn, delBtn);

    // Pannello foto galleria evento
    const adder = document.createElement('div');
    adder.className = 'gallery-adder';
    adder.hidden = true;

    // Sezione foto già presenti con possibilità di rimozione singola
    if (Array.isArray(ev.gallery) && ev.gallery.length > 0) {
      const existingLabel = document.createElement('strong');
      existingLabel.className = 'form-hint';
      existingLabel.style.color = 'var(--color-primary)';
      existingLabel.textContent = `Foto attualmente nell'album (${ev.gallery.length}):`;
      adder.appendChild(existingLabel);

      const galleryGrid = document.createElement('div');
      galleryGrid.className = 'admin-gallery-grid';

      ev.gallery.forEach((photoUrl) => {
        const item = document.createElement('div');
        item.className = 'admin-gallery-item';

        const thumb = document.createElement('img');
        thumb.src = photoUrl;
        thumb.alt = 'Foto evento';
        thumb.loading = 'lazy';
        thumb.className = 'admin-gallery-thumb';
        thumb.onerror = () => {
          thumb.style.display = 'none';
        };

        const removeBtn = document.createElement('button');
        removeBtn.type = 'button';
        removeBtn.className = 'btn btn--danger btn--xs';
        removeBtn.textContent = 'Rimuovi';
        removeBtn.addEventListener('click', async () => {
          if (!confirm('Rimuovere questa foto dall’album?')) return;
          removeBtn.disabled = true;
          try {
            await updateDoc(doc(db, 'events', id), {
              gallery: arrayRemove(photoUrl),
            });
            await loadEvents();
          } catch (err) {
            alert('Errore rimozione: ' + err.message);
            removeBtn.disabled = false;
          }
        });

        item.append(thumb, removeBtn);
        galleryGrid.appendChild(item);
      });

      adder.appendChild(galleryGrid);
    }

    // Sezione aggiunta nuovi link Drive
    const addLabel = document.createElement('strong');
    addLabel.className = 'form-hint';
    addLabel.textContent = 'Aggiungi nuovi link Google Drive (uno per riga):';

    const textarea = document.createElement('textarea');
    textarea.rows = 3;
    textarea.className = 'form-textarea';
    textarea.placeholder = 'Incolla uno o più link di Google Drive (uno per riga)...';

    const uploadGalleryBtn = document.createElement('button');
    uploadGalleryBtn.type = 'button';
    uploadGalleryBtn.className = 'btn btn--primary btn--sm';
    uploadGalleryBtn.textContent = 'Salva nuove foto nell’album';

    const statusMsg = document.createElement('span');
    statusMsg.className = 'form-hint';

    uploadGalleryBtn.addEventListener('click', async () => {
      uploadGalleryBtn.disabled = true;
      statusMsg.textContent = 'Salvataggio in corso...';

      try {
        const rawLines = textarea.value.split('\n');
        const newUrls = rawLines
          .map((line) => line.trim())
          .filter((line) => line.length > 0)
          .map((url) => normalizeImageUrl(url));

        if (newUrls.length === 0) {
          statusMsg.textContent = 'Incolla almeno un link valido prima di salvare.';
          uploadGalleryBtn.disabled = false;
          return;
        }

        await updateDoc(doc(db, 'events', id), {
          gallery: arrayUnion(...newUrls),
        });

        statusMsg.textContent = `${newUrls.length} foto aggiunte!`;
        textarea.value = '';
        await loadEvents();
      } catch (err) {
        statusMsg.textContent = err.message || 'Errore durante il salvataggio.';
        uploadGalleryBtn.disabled = false;
      }
    });

    toggleGalleryBtn.addEventListener('click', () => {
      adder.hidden = !adder.hidden;
    });

    adder.append(addLabel, textarea, uploadGalleryBtn, statusMsg);
    card.append(head, meta, actions, adder);
    list.appendChild(card);
  });
  } catch (err) {
    list.textContent = 'Impossibile caricare gli eventi al momento.';
    showFeedback(feedback, 'Errore caricamento eventi: ' + (err.message || ''), 'error');
  }
}

/* 5. Gestione Avvisi (Creazione, Modifica & Condivisione) */
function initNoticeForm() {
  const form = document.getElementById('noticeForm');
  const feedback = document.getElementById('noticeFeedback');
  const submitBtn = document.getElementById('noticeSubmitBtn');
  const cancelBtn = document.getElementById('cancelNoticeEditBtn');

  cancelBtn.addEventListener('click', resetNoticeForm);

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    submitBtn.disabled = true;

    try {
      const editingNoticeId = document.getElementById('editingNoticeId').value.trim();
      const title = document.getElementById('noticeTitle').value.trim();
      const message = document.getElementById('noticeMessage').value.trim();
      const expiresAt = document.getElementById('noticeExpiresAt').value;
      const isUrgent = document.getElementById('noticeIsUrgent').checked;
      const sourceUrl = document.getElementById('noticeSourceUrl').value.trim();

      const noticeData = {
        title,
        message,
        expiresAt: expiresAt || '',
        isUrgent,
        ...(sourceUrl ? { sourceUrl } : {}),
      };

      if (editingNoticeId) {
        await updateDoc(doc(db, 'notices', editingNoticeId), noticeData);
        showFeedback(feedback, 'Avviso aggiornato con successo!', 'success');
      } else {
        await addDoc(collection(db, 'notices'), {
          ...noticeData,
          createdAt: serverTimestamp(),
        });
        showFeedback(
          feedback,
          'Avviso pubblicato! Puoi ora condividerlo subito sul Canale WhatsApp dall’elenco qui accanto.',
          'success'
        );
      }

      resetNoticeForm();
      await loadNotices();
    } catch (err) {
      showFeedback(feedback, 'Errore durante il salvataggio dell’avviso: ' + err.message, 'error');
    } finally {
      submitBtn.disabled = false;
    }
  });
}

function resetNoticeForm() {
  const form = document.getElementById('noticeForm');
  form.reset();
  document.getElementById('editingNoticeId').value = '';
  document.getElementById('noticeSourceUrl').value = '';
  document.getElementById('noticeExpiresAt').value = '';
  clearAiMissingHighlights(form);
  document.getElementById('noticePanelTitle').textContent = 'Nuovo Avviso o Comunicato';
  document.getElementById('noticeSubmitBtn').querySelector('span').textContent = 'Pubblica Avviso';
  document.getElementById('cancelNoticeEditBtn').hidden = true;
}

async function loadNotices() {
  const list = document.getElementById('adminNoticesList');
  const feedback = document.getElementById('noticeFeedback');
  list.innerHTML = '';

  try {
    const q = query(collection(db, 'notices'), orderBy('createdAt', 'desc'));
    const snap = await getDocs(q);

    if (snap.empty) {
      list.textContent = 'Nessun avviso pubblicato.';
      return;
    }

    snap.forEach((docSnap) => {
    const n = docSnap.data();
    const id = docSnap.id;

    const card = document.createElement('div');
    card.className = 'admin-item-card';

    const head = document.createElement('div');
    head.className = 'admin-item-card__head';

    const title = document.createElement('span');
    title.className = 'admin-item-card__title';
    title.textContent = n.title;

    head.appendChild(title);

    if (n.isUrgent) {
      const badge = document.createElement('span');
      badge.className = 'event-badge';
      badge.textContent = 'Barra urgente in alto';
      head.appendChild(badge);
    }

    const body = document.createElement('p');
    body.style.fontSize = 'var(--text-sm)';
    body.textContent = n.message;

    const actions = document.createElement('div');
    actions.className = 'admin-item-card__actions';

    // 1. Modifica avviso
    const editBtn = document.createElement('button');
    editBtn.type = 'button';
    editBtn.className = 'btn btn--secondary btn--sm';
    editBtn.textContent = 'Modifica';
    editBtn.addEventListener('click', () => {
      document.getElementById('editingNoticeId').value = id;
      document.getElementById('noticeTitle').value = n.title || '';
      document.getElementById('noticeMessage').value = n.message || '';
      document.getElementById('noticeExpiresAt').value = n.expiresAt || '';
      document.getElementById('noticeIsUrgent').checked = Boolean(n.isUrgent);

      document.getElementById('noticePanelTitle').textContent = 'Modifica Avviso';
      document.getElementById('noticeSubmitBtn').querySelector('span').textContent = 'Salva Modifiche';
      document.getElementById('cancelNoticeEditBtn').hidden = false;

      document.getElementById('noticeForm').scrollIntoView({ behavior: 'smooth', block: 'start' });
    });

    // 2. Interruttore rapido barra urgente
    const urgentToggleBtn = document.createElement('button');
    urgentToggleBtn.type = 'button';
    urgentToggleBtn.className = 'btn btn--secondary btn--sm';
    urgentToggleBtn.textContent = n.isUrgent ? 'Rimuovi da barra urgente' : 'Mostra in barra urgente';
    urgentToggleBtn.addEventListener('click', async () => {
      urgentToggleBtn.disabled = true;
      try {
        await updateDoc(doc(db, 'notices', id), {
          isUrgent: !n.isUrgent,
        });
        await loadNotices();
      } catch (err) {
        alert('Errore aggiornamento avviso: ' + err.message);
        urgentToggleBtn.disabled = false;
      }
    });

    // 3. Invio formattato su WhatsApp
    const waShare = document.createElement('a');
    const waText = `🍷 *FLEGREA FOOD LOVERS — AVVISO*\n\n*${n.title}*\n${n.message}\n\nDettagli sul sito: ${PUBLIC_INDEX_URL}`;
    waShare.href = `https://wa.me/?text=${encodeURIComponent(waText)}`;
    waShare.target = '_blank';
    waShare.rel = 'noopener noreferrer';
    waShare.className = 'btn btn--whatsapp btn--sm';
    waShare.textContent = 'Invia su WhatsApp';

    // 4. Elimina avviso
    const delBtn = document.createElement('button');
    delBtn.type = 'button';
    delBtn.className = 'btn btn--danger btn--sm';
    delBtn.textContent = 'Elimina';
    delBtn.addEventListener('click', async () => {
      if (!confirm(`Eliminare l'avviso "${n.title}"?`)) return;
      delBtn.disabled = true;
      try {
        await deleteDoc(doc(db, 'notices', id));
        await loadNotices();
      } catch (err) {
        showFeedback(feedback, 'Errore durante l’eliminazione dell’avviso: ' + (err.message || ''), 'error');
        delBtn.disabled = false;
      }
    });

    actions.append(editBtn, urgentToggleBtn, waShare, delBtn);
    card.append(head, body, actions);
    list.appendChild(card);
  });
  } catch (err) {
    list.textContent = 'Impossibile caricare gli avvisi al momento.';
    showFeedback(feedback, 'Errore caricamento avvisi: ' + (err.message || ''), 'error');
  }
}

/* 6. Aggiunta Manuale Iscritto (Eventi dal vivo) */
function initManualSubscriberForm() {
  const form = document.getElementById('manualSubscriberForm');
  const feedback = document.getElementById('manualSubscriberFeedback');
  const submitBtn = document.getElementById('manualSubBtn');
  if (!form) return;

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    submitBtn.disabled = true;

    const email = document.getElementById('manualSubEmail').value.trim().toLowerCase();
    const name = document.getElementById('manualSubName').value.trim();

    if (!email || !email.includes('@')) {
      showFeedback(feedback, 'Inserisci un indirizzo email valido.', 'error');
      submitBtn.disabled = false;
      return;
    }

    try {
      await setDoc(doc(db, 'subscribers', email), {
        email,
        name: name || '',
        consent: true,
        consentAt: serverTimestamp(),
        subscribedAt: serverTimestamp(),
        consentTextVersion: 'v1',
        source: 'manuale_direttivo',
      });

      form.reset();
      showFeedback(feedback, `Iscritto ${email} aggiunto con successo alla lista!`, 'success');
      await loadSubscribers();
    } catch (err) {
      showFeedback(feedback, 'Errore durante il salvataggio: ' + err.message, 'error');
    } finally {
      submitBtn.disabled = false;
    }
  });
}

/* 7. Gestione & Esportazione Iscritti Email */
async function loadSubscribers() {
  const list = document.getElementById('subscribersList');
  const countLabel = document.getElementById('subscribersCountLabel');
  const feedback = document.getElementById('subscribersFeedback');
  list.innerHTML = '';
  cachedSubscribers = [];

  try {
    const q = query(collection(db, 'subscribers'), orderBy('subscribedAt', 'desc'));
    const snap = await getDocs(q);

    countLabel.textContent = `Totale iscritti: ${snap.size}`;

    if (snap.empty) {
      list.textContent = 'Nessun iscritto registrato al momento.';
      return;
    }

    snap.forEach((docSnap) => {
    const sub = docSnap.data();
    const id = docSnap.id;
    cachedSubscribers.push(sub);

    const row = document.createElement('div');
    row.className = 'subscriber-row';

    const info = document.createElement('div');
    const emailEl = document.createElement('strong');
    emailEl.textContent = sub.email;
    info.appendChild(emailEl);

    if (sub.name) {
      const nameSpan = document.createElement('span');
      nameSpan.style.color = 'var(--color-text-muted)';
      nameSpan.textContent = ` — ${sub.name}`;
      info.appendChild(nameSpan);
    }

    const delBtn = document.createElement('button');
    delBtn.type = 'button';
    delBtn.className = 'btn btn--danger btn--sm';
    delBtn.textContent = 'Rimuovi';
    delBtn.addEventListener('click', async () => {
      if (!confirm(`Rimuovere ${sub.email} dalla lista?`)) return;
      delBtn.disabled = true;
      try {
        await deleteDoc(doc(db, 'subscribers', id));
        await loadSubscribers();
      } catch (err) {
        showFeedback(feedback, 'Errore durante la rimozione dell’iscritto: ' + (err.message || ''), 'error');
        delBtn.disabled = false;
      }
    });

    row.append(info, delBtn);
    list.appendChild(row);
  });
  } catch (err) {
    list.textContent = 'Impossibile caricare gli iscritti al momento.';
    showFeedback(feedback, 'Errore caricamento iscritti: ' + (err.message || ''), 'error');
  }
}

function initSubscriberExports() {
  const copyBtn = document.getElementById('copyEmailsBtn');
  const csvBtn = document.getElementById('exportCsvBtn');
  const feedback = document.getElementById('subscribersFeedback');

  copyBtn.addEventListener('click', async () => {
    if (!cachedSubscribers.length) return;
    const emails = cachedSubscribers.map((s) => s.email).join(', ');
    await navigator.clipboard.writeText(emails);
    showFeedback(feedback, 'Indirizzi email copiati negli appunti! Puoi incollarli in Brevo o in CCN.', 'success');
  });

  csvBtn.addEventListener('click', () => {
    if (!cachedSubscribers.length) return;
    const escapeCsv = (val) => {
      let str = String(val ?? '');
      if (/^[=+\-@]/.test(str)) {
        str = `'${str}`;
      }
      return `"${str.replace(/"/g, '""')}"`;
    };
    const rows = ['Email,Nome', ...cachedSubscribers.map((s) => `${escapeCsv(s.email)},${escapeCsv(s.name || '')}`)];
    const blob = new Blob(['\uFEFF' + rows.join('\n')], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'iscritti-flegrea-food-lovers.csv';
    a.click();
    URL.revokeObjectURL(url);
  });
}

function showFeedback(el, message, type) {
  if (!el) return;
  el.textContent = message;
  el.className = `form-feedback is-${type}`;
}

/* ==========================================================================
   FFL AI ASSISTANT — Importazione da Facebook / Locandina con Gemini Vision
   ========================================================================== */

const AI_ENDPOINT_STORAGE_KEY = 'ffl_ai_endpoint_url';
const AI_MAX_IMAGE_BYTES = 4 * 1024 * 1024; // 4 MB

function initAiAssistant() {
  const endpointInput = document.getElementById('aiEndpointUrl');
  const fbUrlInput = document.getElementById('aiFbUrl');
  const fbTextInput = document.getElementById('aiFbText');
  const posterFileInput = document.getElementById('aiPosterFile');
  const posterPreviewWrap = document.getElementById('aiPosterPreviewWrap');
  const posterPreviewImg = document.getElementById('aiPosterPreviewImg');
  const posterRemoveBtn = document.getElementById('aiPosterRemoveBtn');
  const posterUrlInput = document.getElementById('aiPosterUrl');
  const analyzeBtn = document.getElementById('aiAnalyzeBtn');
  const feedback = document.getElementById('aiFeedback');
  const resultPanel = document.getElementById('aiResultPanel');

  if (!endpointInput || !analyzeBtn) return;

  const savedEndpoint = localStorage.getItem(AI_ENDPOINT_STORAGE_KEY);
  if (savedEndpoint) {
    endpointInput.value = savedEndpoint;
  }

  endpointInput.addEventListener('input', () => {
    localStorage.setItem(AI_ENDPOINT_STORAGE_KEY, endpointInput.value.trim());
  });

  posterFileInput.addEventListener('change', () => {
    const file = posterFileInput.files && posterFileInput.files[0];
    if (!file) {
      posterPreviewWrap.hidden = true;
      posterPreviewImg.removeAttribute('src');
      return;
    }

    if (file.size > AI_MAX_IMAGE_BYTES) {
      showFeedback(feedback, 'La locandina supera il limite di 4 MB. Comprimila o scegli un altro file.', 'error');
      posterFileInput.value = '';
      posterPreviewWrap.hidden = true;
      posterPreviewImg.removeAttribute('src');
      return;
    }

    const previewUrl = URL.createObjectURL(file);
    posterPreviewImg.src = previewUrl;
    posterPreviewWrap.hidden = false;
    feedback.className = 'form-feedback';
    feedback.textContent = '';
  });

  posterRemoveBtn.addEventListener('click', () => {
    posterFileInput.value = '';
    posterPreviewWrap.hidden = true;
    posterPreviewImg.removeAttribute('src');
  });

  analyzeBtn.addEventListener('click', async () => {
    const endpointUrl = endpointInput.value.trim();
    const postUrl = fbUrlInput.value.trim();
    const rawText = fbTextInput.value.trim();
    const posterUrl = posterUrlInput.value.trim();
    const file = posterFileInput.files && posterFileInput.files[0];

    if (!endpointUrl) {
      showFeedback(feedback, 'Inserisci l’URL Endpoint Google Apps Script prima di analizzare.', 'error');
      endpointInput.focus();
      return;
    }

    if (!postUrl && !rawText && !file && !posterUrl) {
      showFeedback(feedback, 'Inserisci almeno un link Facebook, un testo o una foto locandina.', 'error');
      return;
    }

    if (!auth.currentUser) {
      showFeedback(feedback, 'Sessione scaduta: effettua nuovamente il login.', 'error');
      return;
    }

    localStorage.setItem(AI_ENDPOINT_STORAGE_KEY, endpointUrl);
    analyzeBtn.disabled = true;
    analyzeBtn.querySelector('span').textContent = 'Analisi AI in corso...';
    resultPanel.hidden = true;
    resultPanel.innerHTML = '';
    showFeedback(feedback, 'Recupero contenuti e analisi con AI in corso...', 'success');

    try {
      const idToken = await auth.currentUser.getIdToken(true);

      let imageBase64 = null;
      let imageMimeType = null;
      if (file) {
        if (file.size > AI_MAX_IMAGE_BYTES) {
          throw new Error('La locandina supera il limite di 4 MB.');
        }
        const readResult = await readFileAsBase64(file);
        imageBase64 = readResult.base64;
        imageMimeType = readResult.mimeType;
      }

      const payload = {
        idToken,
        postUrl: postUrl || null,
        rawText: rawText || null,
        posterUrl: posterUrl || null,
        imageBase64,
        imageMimeType,
      };

      const response = await fetch(endpointUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'text/plain;charset=utf-8' },
        body: JSON.stringify(payload),
      });

      if (!response.ok) {
        throw new Error(`Errore HTTP ${response.status} dal proxy Apps Script.`);
      }

      const result = await response.json();
      if (!result || result.ok === false) {
        throw new Error(result?.error || 'Risposta non valida dal proxy AI.');
      }

      const sourceUrl = result.sourceUrl || postUrl || '';
      const isDuplicate = sourceUrl ? await checkDuplicateSourceUrl(sourceUrl) : false;

      renderAiResultPanel(resultPanel, result, isDuplicate);
      prefillFormFromAi(result, sourceUrl, posterUrl);

      showFeedback(
        feedback,
        'Analisi completata! Controlla i campi precompilati qui sotto prima di pubblicare.',
        'success'
      );
    } catch (err) {
      showFeedback(feedback, err.message || 'Errore durante l’analisi AI.', 'error');
    } finally {
      analyzeBtn.disabled = false;
      analyzeBtn.querySelector('span').textContent = 'Analizza con AI';
    }
  });
}

function readFileAsBase64(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const dataUrl = String(reader.result || '');
      const commaIndex = dataUrl.indexOf(',');
      const base64 = commaIndex >= 0 ? dataUrl.slice(commaIndex + 1) : dataUrl;
      resolve({
        base64,
        mimeType: file.type || 'image/jpeg',
      });
    };
    reader.onerror = () => reject(new Error('Impossibile leggere il file immagine selezionato.'));
    reader.readAsDataURL(file);
  });
}

async function checkDuplicateSourceUrl(sourceUrl) {
  try {
    const [eventsSnap, noticesSnap] = await Promise.all([
      getDocs(query(collection(db, 'events'), where('sourceUrl', '==', sourceUrl))),
      getDocs(query(collection(db, 'notices'), where('sourceUrl', '==', sourceUrl))),
    ]);
    return !eventsSnap.empty || !noticesSnap.empty;
  } catch (err) {
    console.warn('Controllo anti-duplicati non riuscito:', err);
    return false;
  }
}

function renderAiResultPanel(container, result, isDuplicate) {
  const fetchStatus = result.fetchStatus || 'manual_only';
  const confidencePct = typeof result.confidence === 'number'
    ? Math.round(result.confidence <= 1 ? result.confidence * 100 : result.confidence)
    : null;
  const warnings = Array.isArray(result.warnings) ? result.warnings : [];
  const missingFields = Array.isArray(result.missingFields) ? result.missingFields : [];

  const statusLabels = {
    full: 'Recupero completo',
    partial: 'Recupero parziale',
    blocked: 'Bloccato da Facebook',
    insufficient: 'Dati insufficienti',
    manual_only: 'Solo testo/locandina manuale',
  };

  const safeStatus = escapeHtml(fetchStatus);
  const safeStatusLabel = escapeHtml(statusLabels[fetchStatus] || fetchStatus);

  let html = `
    <div class="ai-result-header">
      <div class="ai-status-group">
        <span class="ai-status-badge ai-status-badge--${safeStatus}">
          ${safeStatusLabel}
        </span>
        ${confidencePct !== null ? `<span class="ai-confidence">Affidabilità AI: ${escapeHtml(confidencePct)}%</span>` : ''}
      </div>
    </div>
  `;

  if (isDuplicate) {
    html += `
      <div class="ai-duplicate-alert" role="alert">
        Attenzione: questo post Facebook risulta già importato nel sito. Verifica prima di pubblicare nuovamente.
      </div>
    `;
  }

  if (warnings.length) {
    html += `
      <div class="ai-warnings-box">
        <strong>Avvisi:</strong>
        <ul class="ai-warnings-list">
          ${warnings.map((w) => `<li>${escapeHtml(w)}</li>`).join('')}
        </ul>
      </div>
    `;
  }

  if (missingFields.length) {
    html += `
      <div class="ai-missing-box">
        <strong>Campi mancanti (non inventati dall'AI, da verificare):</strong>
        <ul class="ai-missing-list">
          ${missingFields.map((f) => `<li>${escapeHtml(f)}</li>`).join('')}
        </ul>
      </div>
    `;
  }

  container.innerHTML = html;
  container.hidden = false;
}

function prefillFormFromAi(result, sourceUrl, fallbackPosterUrl) {
  const data = result.data || result;
  const missingFields = Array.isArray(result.missingFields) ? result.missingFields : [];
  const type = data.type || 'event';

  if (type === 'notice' || type === 'news') {
    const noticesTabBtn = document.querySelector('.admin-tab[data-tab="noticesTab"]');
    if (noticesTabBtn) noticesTabBtn.click();

    const noticeForm = document.getElementById('noticeForm');
    clearAiMissingHighlights(noticeForm);

    document.getElementById('noticeTitle').value = data.title || '';
    document.getElementById('noticeMessage').value = data.message || data.description || '';
    document.getElementById('noticeIsUrgent').checked = Boolean(data.isUrgent);
    document.getElementById('noticeSourceUrl').value = sourceUrl || '';

    markAiMissingFields(noticeForm, missingFields, {
      title: 'noticeTitle',
      message: 'noticeMessage',
    });

    noticeForm.scrollIntoView({ behavior: 'smooth', block: 'start' });
    return;
  }

  const eventsTabBtn = document.querySelector('.admin-tab[data-tab="eventsTab"]');
  if (eventsTabBtn) eventsTabBtn.click();

  const eventForm = document.getElementById('eventForm');
  clearAiMissingHighlights(eventForm);

  document.getElementById('eventTitle').value = data.title || '';
  if (data.category) {
    const catSelect = document.getElementById('eventCategory');
    const matchingOption = Array.from(catSelect.options).find(
      (opt) => opt.value.toLowerCase() === String(data.category).toLowerCase()
    );
    if (matchingOption) catSelect.value = matchingOption.value;
  }
  document.getElementById('eventDateStart').value = data.dateStart ? String(data.dateStart).slice(0, 16) : '';
  document.getElementById('eventDateEnd').value = data.dateEnd ? String(data.dateEnd).slice(0, 16) : '';
  document.getElementById('eventLocation').value = data.location || '';
  document.getElementById('eventDescription').value = data.description || '';
  document.getElementById('eventParticipation').value = data.participationInfo || '';
  document.getElementById('eventPhone').value = data.phone || '';
  document.getElementById('eventSourceUrl').value = sourceUrl || '';

  const coverUrl = data.coverUrl || fallbackPosterUrl || '';
  const coverInput = document.getElementById('eventCoverUrl');
  coverInput.value = coverUrl;
  coverInput.dispatchEvent(new Event('input'));

  markAiMissingFields(eventForm, missingFields, {
    title: 'eventTitle',
    category: 'eventCategory',
    dateStart: 'eventDateStart',
    dateEnd: 'eventDateEnd',
    location: 'eventLocation',
    description: 'eventDescription',
    participationInfo: 'eventParticipation',
    phone: 'eventPhone',
    coverUrl: 'eventCoverUrl',
  });

  eventForm.scrollIntoView({ behavior: 'smooth', block: 'start' });
}

function markAiMissingFields(form, missingFields, fieldMap) {
  if (!form || !Array.isArray(missingFields)) return;
  missingFields.forEach((fieldName) => {
    const inputId = fieldMap[fieldName];
    if (!inputId) return;
    const input = document.getElementById(inputId);
    if (!input) return;

    input.classList.add('is-ai-missing');
    const label = form.querySelector(`label[for="${inputId}"]`);
    if (label && !label.querySelector('.ai-missing-tag')) {
      const tag = document.createElement('span');
      tag.className = 'ai-missing-tag';
      tag.textContent = 'Da verificare';
      label.appendChild(tag);
    }
  });
}

function clearAiMissingHighlights(form) {
  if (!form) return;
  form.querySelectorAll('.is-ai-missing').forEach((el) => el.classList.remove('is-ai-missing'));
  form.querySelectorAll('.ai-missing-tag').forEach((el) => el.remove());
}