/* ==========================================================================
   FLEGREA FOOD LOVERS (FFL) — Logica Pagina Pubblica (Live Firestore + Timeline)
   ========================================================================== */

import { db, isFirebaseConfigured } from './firebase-config.js';
import {
  formatItalianDate,
  downloadICSFile,
  normalizeImageUrl,
  attachImageFallback,
  initBackToTop,
  openPosterLightbox,
  openEventDetailsModal,
} from './utils.js';

import {
  collection,
  addDoc,
  getDocs,
  query,
  orderBy,
  serverTimestamp,
} from 'https://www.gstatic.com/firebasejs/11.0.2/firebase-firestore.js';

let countdownInterval = null;

const timelineState = {
  slides: [],
  dates: [],
  activeIndex: 0,
  isBound: false,
  isAnimating: false,
  animTimer: null,
  scrollRaf: null,
};

document.addEventListener('DOMContentLoaded', async () => {
  initMobileMenu();
  initScrollReveal();
  initCalendarButtons();
  initNewsletterForm();
  initBackToTop();

  if (isFirebaseConfigured()) {
    await Promise.all([loadLiveNotices(), loadLiveTimelineEvents()]);
  } else {
    const loadingEl = document.getElementById('homeEventsLoading');
    if (loadingEl) loadingEl.textContent = 'Configura Firebase per visualizzare gli eventi.';
  }
});

/* 1. Menu Mobile */
function initMobileMenu() {
  const toggle = document.getElementById('menuToggle');
  const drawer = document.getElementById('mobileDrawer');
  if (!toggle || !drawer) return;

  toggle.addEventListener('click', () => {
    const isOpen = drawer.classList.toggle('is-open');
    toggle.setAttribute('aria-expanded', String(isOpen));
  });

  drawer.querySelectorAll('a').forEach((link) => {
    link.addEventListener('click', () => {
      drawer.classList.remove('is-open');
      toggle.setAttribute('aria-expanded', 'false');
    });
  });
}

/* 2. Countdown Live */
function startCountdown(targetDateStr) {
  const daysEl = document.getElementById('cdDays');
  const hoursEl = document.getElementById('cdHours');
  const minutesEl = document.getElementById('cdMinutes');
  const secondsEl = document.getElementById('cdSeconds');
  if (!daysEl || !targetDateStr) return;

  if (countdownInterval) clearInterval(countdownInterval);

  const targetTime = new Date(targetDateStr).getTime();
  const pad = (n) => String(Math.max(0, n)).padStart(2, '0');

  function update() {
    const diff = targetTime - Date.now();
    if (diff <= 0) {
      daysEl.textContent = '00';
      hoursEl.textContent = '00';
      minutesEl.textContent = '00';
      secondsEl.textContent = '00';
      return;
    }

    daysEl.textContent = pad(Math.floor(diff / (1000 * 60 * 60 * 24)));
    hoursEl.textContent = pad(Math.floor((diff / (1000 * 60 * 60)) % 24));
    minutesEl.textContent = pad(Math.floor((diff / (1000 * 60)) % 60));
    secondsEl.textContent = pad(Math.floor((diff / 1000) % 60));
  }

  update();
  countdownInterval = setInterval(update, 1000);
}

/* 3. Lettura Avvisi Reali da Firestore */
async function loadLiveNotices() {
  try {
    const q = query(collection(db, 'notices'), orderBy('createdAt', 'desc'));
    const snap = await getDocs(q);

    const banner = document.getElementById('urgentBanner');
    const bannerText = document.getElementById('urgentBannerText');
    const container = document.getElementById('noticesContainer');

    if (snap.empty) {
      if (banner) banner.hidden = true;
      return;
    }

    const notices = [];
    snap.forEach((docSnap) => notices.push(docSnap.data()));

    const urgent = notices.find((n) => n.isUrgent);
    if (banner && bannerText) {
      if (urgent) {
        banner.hidden = false;
        bannerText.textContent = `${urgent.title}: ${urgent.message} `;
        const link = document.createElement('a');
        link.href = 'avvisi.html';
        link.className = 'urgent-bar__link';
        link.textContent = 'Leggi dettagli';
        bannerText.appendChild(link);
      } else {
        banner.hidden = true;
      }
    }

    if (container) {
      container.innerHTML = '';
      notices.slice(0, 3).forEach((n) => {
        const article = document.createElement('article');
        article.className = n.isUrgent ? 'notice-item notice-item--urgent' : 'notice-item';

        const top = document.createElement('div');
        top.className = 'notice-item__top';

        const dateEl = document.createElement('span');
        dateEl.className = 'notice-item__date';
        const d = n.createdAt?.toDate ? n.createdAt.toDate() : new Date();
        dateEl.textContent = d.toLocaleDateString('it-IT', { day: 'numeric', month: 'long', year: 'numeric' });
        top.appendChild(dateEl);

        if (n.isUrgent) {
          const badge = document.createElement('span');
          badge.className = 'event-badge';
          badge.textContent = 'In evidenza';
          top.appendChild(badge);
        }

        const title = document.createElement('h3');
        title.className = 'notice-item__title';
        title.textContent = n.title;

        const body = document.createElement('p');
        body.textContent = n.message;

        article.append(top, title, body);
        container.appendChild(article);
      });
    }
  } catch (err) {
    console.error('Errore lettura avvisi:', err);
  }
}

/* 4. Carosello Cronologico Orizzontale Eventi */
function formatShortTimelineDate(dateStr) {
  if (!dateStr) return '';
  const d = new Date(dateStr);
  if (Number.isNaN(d.getTime())) return '';
  const days = ['DOM', 'LUN', 'MAR', 'MER', 'GIO', 'VEN', 'SAB'];
  const months = ['GEN', 'FEB', 'MAR', 'APR', 'MAG', 'GIU', 'LUG', 'AGO', 'SET', 'OTT', 'NOV', 'DIC'];
  return `${days[d.getDay()]} ${d.getDate()} ${months[d.getMonth()]}`;
}

async function loadLiveTimelineEvents() {
  try {
    const q = query(collection(db, 'events'), orderBy('dateStart', 'asc'));
    const snap = await getDocs(q);
    if (snap.empty) {
      const loadingEl = document.getElementById('homeEventsLoading');
      if (loadingEl) loadingEl.textContent = 'Nessun evento in programma al momento.';
      const cdTitle = document.getElementById('countdownEventTitle');
      if (cdTitle) cdTitle.textContent = 'Nuove date in arrivo';
      return;
    }

    const now = Date.now();
    const allEvents = [];
    snap.forEach((docSnap) => {
      const ev = docSnap.data();
      if (ev && ev.dateStart) {
        allEvents.push({ id: docSnap.id, ...ev });
      }
    });

    if (!allEvents.length) return;

    let nextIndex = allEvents.findIndex((ev) => new Date(ev.dateStart).getTime() >= now);
    if (nextIndex === -1) {
      nextIndex = allEvents.length - 1;
    } else {
      const nextEvent = allEvents[nextIndex];
      const cdTitle = document.getElementById('countdownEventTitle');
      if (cdTitle) cdTitle.textContent = nextEvent.title;
      startCountdown(nextEvent.dateStart);
    }

    const track = document.getElementById('homeEventsTrack');
    if (!track) return;
    track.innerHTML = '';

    allEvents.forEach((ev, index) => {
      const isPast = new Date(ev.dateStart).getTime() < now;

      const slide = document.createElement('div');
      slide.className = index === nextIndex ? 'events-timeline__slide is-active' : 'events-timeline__slide is-side';
      slide.dataset.date = ev.dateStart;
      slide.dataset.index = String(index);

      const article = document.createElement('article');
      article.className = 'event-card';

      const media = document.createElement('div');
      media.className = 'event-card__media';
      const rawCoverUrl =
        ev.coverUrl && ev.coverUrl.trim()
          ? ev.coverUrl.trim()
          : 'https://images.unsplash.com/photo-1555939594-58d7cb561ad1?auto=format&fit=crop&w=900&q=80';

      const img = document.createElement('img');
      attachImageFallback(img, rawCoverUrl);
      img.src = normalizeImageUrl(rawCoverUrl);
      img.alt = ev.title;
      img.loading = 'lazy';
      img.addEventListener('click', (e) => {
        if (timelineState.activeIndex !== index) return;
        e.stopPropagation();
        openPosterLightbox(rawCoverUrl, ev.title);
      });
      media.appendChild(img);

      const body = document.createElement('div');
      body.className = 'event-card__body';

      const meta = document.createElement('div');
      meta.className = 'event-card__meta';

      if (ev.category) {
        const badge = document.createElement('span');
        badge.className = 'event-badge';
        badge.textContent = ev.category;
        meta.appendChild(badge);
      }

      if (isPast) {
        const pastBadge = document.createElement('span');
        pastBadge.className = 'event-badge event-badge--past';
        pastBadge.textContent = 'Concluso';
        meta.appendChild(pastBadge);
      }

      const time = document.createElement('time');
      time.className = 'event-date';
      time.dateTime = ev.dateStart;
      time.textContent = formatItalianDate(ev.dateStart);
      meta.appendChild(time);

      if (ev.participationInfo && !isPast) {
        const partBadge = document.createElement('span');
        partBadge.className = 'event-badge';
        partBadge.style.backgroundColor = 'var(--color-accent-light)';
        partBadge.style.color = 'var(--color-accent-hover)';
        partBadge.textContent = ev.participationInfo;
        meta.appendChild(partBadge);
      }

      const title = document.createElement('h3');
      title.className = 'event-card__title';
      title.textContent = ev.title;

      const loc = document.createElement('p');
      loc.className = 'event-card__location';
      loc.textContent = `Luogo: ${ev.location || 'Monte di Procida'}`;

      const desc = document.createElement('p');
      desc.className = 'event-card__desc';
      desc.textContent = ev.description;

      const actions = document.createElement('div');
      actions.className = 'event-card__actions';

      const detailsBtn = document.createElement('button');
      detailsBtn.type = 'button';
      detailsBtn.className = isPast ? 'btn btn--secondary btn--sm' : 'btn btn--primary btn--sm';
      detailsBtn.textContent = isPast ? 'Dettagli e foto' : 'Maggiori info';
      detailsBtn.addEventListener('click', (e) => {
        if (timelineState.activeIndex !== index) return;
        e.stopPropagation();
        openEventDetailsModal(ev);
      });

      actions.appendChild(detailsBtn);
      body.append(meta, title, loc, desc, actions);
      article.append(media, body);
      slide.appendChild(article);
      track.appendChild(slide);
    });

    initEventsTimeline(nextIndex);
  } catch (err) {
    console.error('Errore lettura eventi:', err);
  }
}

function updateTimelineUI(index) {
  const slides = timelineState.slides;
  const prevBtn = document.getElementById('eventsPrevBtn');
  const nextBtn = document.getElementById('eventsNextBtn');
  const prevDateBtn = document.getElementById('timelineDatePrev');
  const currentDateEl = document.getElementById('timelineDateCurrent');
  const nextDateBtn = document.getElementById('timelineDateNext');

  timelineState.activeIndex = index;

  slides.forEach((s, i) => {
    const isActive = i === index;
    s.classList.toggle('is-active', isActive);
    s.classList.toggle('is-side', !isActive);
    s.setAttribute('aria-hidden', String(!isActive));
  });

  const prevText = index > 0 ? formatShortTimelineDate(timelineState.dates[index - 1]) : '';
  const currText = formatShortTimelineDate(timelineState.dates[index]);
  const nextText = index < slides.length - 1 ? formatShortTimelineDate(timelineState.dates[index + 1]) : '';

  if (prevDateBtn) {
    prevDateBtn.textContent = prevText;
    prevDateBtn.style.visibility = prevText ? 'visible' : 'hidden';
    prevDateBtn.disabled = !prevText;
  }
  if (currentDateEl) {
    currentDateEl.textContent = currText;
  }
  if (nextDateBtn) {
    nextDateBtn.textContent = nextText;
    nextDateBtn.style.visibility = nextText ? 'visible' : 'hidden';
    nextDateBtn.disabled = !nextText;
  }

  if (prevBtn) prevBtn.disabled = index <= 0;
  if (nextBtn) nextBtn.disabled = index >= slides.length - 1;
}

function goToTimelineSlide(index, smooth = true) {
  const viewport = document.getElementById('homeEventsViewport');
  const slides = timelineState.slides;
  if (!viewport || !slides.length) return;

  const clamped = Math.max(0, Math.min(index, slides.length - 1));
  const targetSlide = slides[clamped];
  if (!targetSlide) return;

  updateTimelineUI(clamped);

  const viewportRect = viewport.getBoundingClientRect();
  const slideRect = targetSlide.getBoundingClientRect();
  const offsetInsideViewport = slideRect.left - viewportRect.left;
  const targetLeft = Math.max(
    0,
    viewport.scrollLeft + offsetInsideViewport - (viewport.clientWidth - slideRect.width) / 2
  );

  if (timelineState.animTimer) {
    clearTimeout(timelineState.animTimer);
    timelineState.animTimer = null;
  }

  if (!smooth) {
    timelineState.isAnimating = false;
    viewport.style.scrollSnapType = 'none';
    viewport.scrollLeft = targetLeft;
    requestAnimationFrame(() => {
      viewport.style.scrollSnapType = '';
    });
    return;
  }

  // Disattiva temporaneamente scroll-snap durante l'animazione da click per evitare scatti
  timelineState.isAnimating = true;
  viewport.style.scrollSnapType = 'none';
  viewport.scrollTo({
    left: targetLeft,
    behavior: 'smooth',
  });

  timelineState.animTimer = setTimeout(() => {
    timelineState.isAnimating = false;
    viewport.style.scrollSnapType = '';
  }, 480);
}

function initEventsTimeline(initialIndex = 0) {
  const timeline = document.getElementById('homeEventsTimeline');
  const viewport = document.getElementById('homeEventsViewport');
  const track = document.getElementById('homeEventsTrack');
  const prevBtn = document.getElementById('eventsPrevBtn');
  const nextBtn = document.getElementById('eventsNextBtn');
  const prevDateBtn = document.getElementById('timelineDatePrev');
  const nextDateBtn = document.getElementById('timelineDateNext');

  if (!timeline || !viewport || !track) return;

  const slides = Array.from(track.querySelectorAll('.events-timeline__slide'));
  if (!slides.length) return;

  timelineState.slides = slides;
  timelineState.dates = slides.map((s) => s.dataset.date || '');
  timelineState.activeIndex = Math.max(0, Math.min(initialIndex, slides.length - 1));

  // Click su una slide laterale: la porta al centro con animazione fluida
  slides.forEach((slide, idx) => {
    slide.addEventListener(
      'click',
      (e) => {
        if (idx !== timelineState.activeIndex) {
          e.preventDefault();
          e.stopPropagation();
          goToTimelineSlide(idx, true);
        }
      },
      true
    );
  });

  if (!timelineState.isBound) {
    timelineState.isBound = true;

    prevBtn?.addEventListener('click', () => goToTimelineSlide(timelineState.activeIndex - 1, true));
    nextBtn?.addEventListener('click', () => goToTimelineSlide(timelineState.activeIndex + 1, true));
    prevDateBtn?.addEventListener('click', () => goToTimelineSlide(timelineState.activeIndex - 1, true));
    nextDateBtn?.addEventListener('click', () => goToTimelineSlide(timelineState.activeIndex + 1, true));

    timeline.addEventListener('keydown', (e) => {
      if (e.key === 'ArrowLeft') {
        e.preventDefault();
        goToTimelineSlide(timelineState.activeIndex - 1, true);
      } else if (e.key === 'ArrowRight') {
        e.preventDefault();
        goToTimelineSlide(timelineState.activeIndex + 1, true);
      }
    });

    // Sincronizzazione fluida durante lo swipe manuale
    viewport.addEventListener(
      'scroll',
      () => {
        if (timelineState.isAnimating) return;
        if (timelineState.scrollRaf) cancelAnimationFrame(timelineState.scrollRaf);

        timelineState.scrollRaf = requestAnimationFrame(() => {
          const currentSlides = timelineState.slides;
          if (!currentSlides.length) return;

          const viewportRect = viewport.getBoundingClientRect();
          const viewportCenter = viewportRect.left + viewportRect.width / 2;
          let closestIdx = 0;
          let minDist = Infinity;

          currentSlides.forEach((s, i) => {
            const rect = s.getBoundingClientRect();
            const slideCenter = rect.left + rect.width / 2;
            const dist = Math.abs(viewportCenter - slideCenter);
            if (dist < minDist) {
              minDist = dist;
              closestIdx = i;
            }
          });

          if (closestIdx !== timelineState.activeIndex) {
            updateTimelineUI(closestIdx);
          }
        });
      },
      { passive: true }
    );

    window.addEventListener('resize', () => {
      goToTimelineSlide(timelineState.activeIndex, false);
    });
  }

  // Posizionamento istantaneo sul prossimo evento al caricamento
  requestAnimationFrame(() => {
    goToTimelineSlide(timelineState.activeIndex, false);
  });
}

/* 5. Animazione Rivelazione allo Scroll */
function initScrollReveal() {
  const items = document.querySelectorAll('.reveal');
  if (!('IntersectionObserver' in window)) {
    items.forEach((el) => el.classList.add('is-visible'));
    return;
  }

  const observer = new IntersectionObserver(
    (entries) => {
      entries.forEach((entry) => {
        if (entry.isIntersecting) {
          entry.target.classList.add('is-visible');
          observer.unobserve(entry.target);
        }
      });
    },
    { threshold: 0.12 }
  );

  items.forEach((el) => observer.observe(el));
}

/* 6. Pulsanti Calendario */
function initCalendarButtons() {
  document.addEventListener('click', (e) => {
    const btn = e.target.closest('.js-download-ics');
    if (!btn) return;

    downloadICSFile({
      title: btn.dataset.title,
      start: btn.dataset.start,
      end: btn.dataset.end,
      location: btn.dataset.location,
      description: btn.dataset.desc,
    });
  });
}

/* 7. Salvataggio Iscritti Newsletter su Firestore */
function initNewsletterForm() {
  const form = document.getElementById('newsletterForm');
  const feedback = document.getElementById('newsletterFeedback');
  const submitBtn = document.getElementById('subSubmitBtn');
  if (!form || !feedback) return;

  form.addEventListener('submit', async (e) => {
    e.preventDefault();

    const honeypot = document.getElementById('subWebsite').value;
    if (honeypot) return;

    const name = document.getElementById('subName').value.trim();
    const email = document.getElementById('subEmail').value.trim().toLowerCase();
    const privacy = document.getElementById('subPrivacy').checked;

    feedback.className = 'form-feedback';

    if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      feedback.textContent = 'Inserisci un indirizzo email valido.';
      feedback.classList.add('is-error');
      return;
    }

    if (!privacy) {
      feedback.textContent = 'Spunta la casella per acconsentire alla ricezione degli avvisi.';
      feedback.classList.add('is-error');
      return;
    }

    submitBtn.disabled = true;

    try {
      if (isFirebaseConfigured()) {
        await addDoc(collection(db, 'subscribers'), {
          email,
          name,
          subscribedAt: serverTimestamp(),
        });
      }

      feedback.textContent = 'Grazie! Iscrizione registrata correttamente.';
      feedback.classList.add('is-success');
      form.reset();
    } catch (err) {
      feedback.textContent = 'Impossibile completare l’iscrizione al momento. Riprova più tardi.';
      feedback.classList.add('is-error');
    } finally {
      submitBtn.disabled = false;
    }
  });
}