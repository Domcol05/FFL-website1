# Flegrea Food Lovers (FFL) — Sito Web Ufficiale & Web App

Sito web ufficiale e Progressive Web App (PWA) dell'associazione culturale no-profit **Flegrea Food Lovers** di Monte di Procida (Campi Flegrei, NA).  
Progettato con un'estetica editoriale ispirata ai colori del territorio (**Crema** `#faf6f0` e **Bordeaux** `#4a1525`), il portale racchiude il calendario degli eventi gastronomici, la storia dell'associazione, le informazioni logistico-parcheggi e gli avvisi per soci e visitatori.

---

## Indice

- [Architettura e Stack Tecnologico](#architettura-e-stack-tecnologico)
- [Struttura del Progetto](#struttura-del-progetto)
- [Funzionalità Principali](#funzionalità-principali)
- [Configurazione e Avvio Locale](#configurazione-e-avvio-locale)
- [Gestione Stagionale Automatica](#gestione-stagionale-automatica)
- [Progressive Web App (PWA)](#progressive-web-app-pwa)
- [Dashboard Amministrativa](#dashboard-amministrativa)
- [Deploy](#deploy)

---

## Architettura e Stack Tecnologico

Il progetto adotta un'architettura **100% statica lato frontend** (compatibile con GitHub Pages e qualsiasi hosting statico) abbinata a servizi cloud serverless per la persistenza dei dati:

- **Frontend:** HTML5 semantico, CSS3 modulare (Custom Properties, Grid, Flexbox) e JavaScript ES6+ (`type="module"`), senza framework pesanti né build step obbligatori.
- **Database & Backend-as-a-Service:** Firebase Firestore (collezioni dinamiche per eventi e avvisi) e Firebase Authentication (accesso protetto alla dashboard).
- **PWA & Caching:** Web App Manifest (`manifest.json`) + Service Worker (`sw.js`) con strategia *Network-first*.
- **Design System:** Palette crema/bordeaux ad alto contrasto, tipografia editoriale e layout responsive mobile-first.

---

## Struttura del Progetto

```text
FlegreaFoodLovers/
├── index.html              # Home page: Hero, Countdown prossimo evento, Card evento in evidenza, Valori e Contatti
├── chi-siamo.html          # Storia dell'associazione, missione territoriale e galleria del team
├── eventi.html             # Calendario completo degli eventi (prossimi e passati) con filtri e modale dettagli
├── parcheggi.html          # Mappa e guida ai parcheggi consigliati a Monte di Procida durante gli eventi
├── avvisi.html             # Bacheca comunicazioni ufficiali, rinvii, contatti diretti e canali social
├── admin.html              # Pannello di controllo riservato al direttivo (CRUD eventi/avvisi + estrazione AI)
├── manifest.json           # Configurazione PWA (nome, colori tema, icona standard FFL)
├── sw.js                   # Service Worker per installabilità app e consultazione offline
├── css/
│   ├── variables.css       # Token di design (colori crema/bordeaux, spaziature, raggi, ombre)
│   └── style.css           # Stili globali, layout pagine, modali, responsive mobile e decorazioni stagionali
├── js/
│   ├── firebase-config.js  # Inizializzazione SDK Firebase (Auth e Firestore)
│   ├── utils.js            # Utility condivise, Single Source of Truth asset, tema natalizio automatico e PWA
│   ├── public.js           # Logica dinamica per Home, Chi siamo, Parcheggi, Avvisi, banner avvisi e countdown
│   ├── events-page.js      # Gestione pagina Eventi, filtri categoria/stato, modale locandina, .ics e WhatsApp
│   └── admin.js            # Logica area riservata: autenticazione, gestione Firestore e assistente AI post
└── assets/
    └── img/                # Loghi (standard e natalizio), locandine e fotografie ufficiali