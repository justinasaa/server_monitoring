# Patikros rezultatai

- Python failai: sintaksė patikrinta `py_compile`.
- JavaScript failai: sintaksė patikrinta `node --check`.
- Paleidimo skriptai: `bash -n` sėkmingai.
- Nginx konfigūracija: `nginx -t` sėkmingai (atskiroje testinėje konfigūracijoje).
- Chromium UI smoke testas: sėkmingas; 26 imituotos API užklausos, GET, POST, PUT, PATCH, DELETE, registracija, prisijungimas, CRUD navigacija, refresh, mobilus meniu, rolės ir logout-all. Testas naudoja imituotą API ir nėra tikro backendo integracijos patvirtinimas. Išorinio šrifto įkėlimas šiame teste išjungtas.
- Tikras Flask/Gunicorn vykdymas: nepatikrintas, nes kūrimo aplinkoje trūko Flask/Gunicorn ir nepavyko atsisiųsti paketų. Paleidus `setup.sh` savo kompiuteryje, vykdyti `python -m unittest discover -s tests -v` iš virtualios aplinkos.
- Viešas HTTPS adresas: nesukurtas; konfigūracija paruošta, diegimas ir tunelis vykdomi vartotojo serveryje. Publikavimo balai priklauso nuo realaus veikiančio diegimo.
- Sesijos pataisa: `node tests/session_api.js` sėkmingas (naujas JS kontekstas, žetonų atkūrimas iš sessionStorage, 401, rotacija, logout ir atšaukta sesija). Pakartotas Chromium UI smoke testas sėkmingas. Papildomas `tests/session_ui.py` testas realiam puslapio perkrovimui šioje aplinkoje užblokuotas Chromium navigacijos politikos; paleisti lokaliai, jei įdiegtas Playwright. Tikras Flask integracijos testas vis dar nepatvirtintas.

- Slapukų pataisa: Node imituotos API sesijos testas praėjo. Naujas JS kontekstas, refresh rotacija ir logout patikrinti. Chromium testas užblokuotas navigacijos politikos; tikras Flask integracijos testas neatliktas.

- URL hierarchijos pataisa: `node tests/routes.js` praėjo (10 kelių, įskaitant IPv6, imituota UI navigacija, detalės, istorijos įvykis, tiesioginio kelio atkūrimas ir filtrai). `node tests/session_api.js` praėjo. Vietinis `dev_proxy.py` HTTP testas grąžino 200 HTML giliems adresams ir 200 statiniams failams, 404 neegzistuojančiam failui. `nginx -t`, Python ir JS sintaksė sėkmingi. Chromium tikras navigacijos testas užblokuotas aplinkos politika (`ERR_BLOCKED_BY_ADMINISTRATOR`), Flask neprieinamas, todėl visos integracijos su tikra naršykle ir backendu patvirtinti negalima.

- Sąsajos pataisa: Node testai patvirtino programos pavadinimą detalėse ir resursų navigacijoje, API meniu nuorodų pašalinimą ir ankstesnius maršrutų bei sesijos testus. Tikra Flask/naršyklės integracija šiai pataisai netestuota.
