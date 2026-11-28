# Video (meno di 2 minuti) e screenshot

Il video va registrato con la tua voce, in inglese (giuria internazionale). Sotto: cosa
mostrare, cosa dire (testo inglese da leggere o adattare) e quanto dura ogni parte.

## Prima di registrare

- Browser a schermo intero, zoom 110-125%, finestra larga almeno 1280 px.
- Apri una scheda nuova (o anonima) su https://town-hall-confronto.pages.dev, cosi'
  la chat e' vuota e le schede di consenso compaiono.
- Fai una prova completa prima: la prima risposta scalda i siti dei Comuni.
- Registratore: Xbox Game Bar (Win+Alt+R) o OBS. Taglia le attese in montaggio
  (ogni Comune impiega 10-20 secondi).

## Scaletta

**0:00-0:15 — Il problema** (home del sito dei Comuni,
https://town-hall-comuni.pages.dev)

> "Italy has eight thousand towns. Their rules and accounts are public, but scattered in
> PDFs. Federated Town Hall lets each town publish its own agent, on its own website."

**0:15-0:40 — Un Comune** (pagina di Sarego, chat in basso). Chiedi:
*"How many signatures are needed to call a referendum?"*

> "This is Sarego's agent. It searches the town's statute and answers with the article.
> Its actions are read-only and shared with any other agentic website."

**0:40-1:30 — Il confronto** (sito di confronto). Chiedi:
*"How has current spending per inhabitant changed since 2020 in each town?"*
Clicca "Allow" sulle tre schede.

> "The comparison site holds no data. It asks each town's agent, one at a time, after I
> agree. Each town answers from the official accounts of the Ministry of Economy, with
> exact figures. The result: a table with sources, and a chart. Lonigo grew twenty-eight
> percent; Brendola and Sarego about eleven and thirteen, both peaking in 2023."

Mostra il pannello "Agents working for you" mentre i Comuni si accendono uno alla volta.

**1:30-1:50 — Come funziona e chiusura** (README su GitHub o pannello agenti)

> "Each town is a static folder: a manifest, a network in JSON, and a runtime in the
> browser. Adding a town is one configuration file. No central database: each town keeps
> its own data. Federated Town Hall."

## Screenshot da fare (schermo intero, PNG)

1. Sito di confronto con la risposta sulla spesa per abitante: tabella e grafico a
   linee visibili, pannello degli agenti a destra con i tre Comuni (screenshot principale).
2. Una scheda di consenso ("Contact Comune di Lonigo on your behalf?").
3. Pagina di un Comune (Sarego) con una risposta che cita l'articolo dello statuto.
4. Home del sito dei Comuni con l'elenco.

Strumento di cattura di Windows: Win+Shift+S, poi salva come PNG. Mettili in
`docs/screenshots/` se vuoi che li controlli prima dell'invio.
