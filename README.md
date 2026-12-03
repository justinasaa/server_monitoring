# Server Monitoring — L3

Atskiras trečio laboratorinio darbo projektas. Frontend (HTML, CSS, JavaScript) ir backend (Flask, SQLite, JWT) yra atskiruose kataloguose, paleidžiami atskirais procesais. Frontend naudoja tik HTTP/JSON API, ne SQLite. Be React, be Node.js, be kompiliavimo.

## 1. Vietinis paleidimas (Debian / Ubuntu)

```bash
sudo apt install python3 python3-venv
cd ServerMonitoring_L3
chmod +x setup.sh run.sh create-admin.sh
./setup.sh
./run.sh
```

Naršyklėje atidaryti **http://127.0.0.1:8080**. Tiesioginis JSON API yra `http://127.0.0.1:5000`; per frontend tarpininką — `http://127.0.0.1:8080/api/`. Swagger: `http://127.0.0.1:8080/api/docs`. `Ctrl+C` sustabdo abu procesus. Nereikia Azure, domeno ar viešo IP. Priklausomybių diegimui pirmą kartą reikalingas internetas. Jei 5000 ar 8080 užimtas, sustabdyti anksčiau paleistą procesą.

### Naršyklės adresai (REST hierarchija)

Frontendo navigacija atitinka backendo kelių struktūrą, pvz.:

- `/users` – naudotojai (admin).
- `/users/foisd` – naudotojo duomenys.
- `/users/foisd/servers` – naudotojo serveriai.
- `/users/foisd/servers/192.0.2.1` – serverio informacija.
- `/users/foisd/servers/192.0.2.1/apps` – serverio programos.
- `/users/foisd/servers/192.0.2.1/apps/1` – programos informacija.
- `/users/foisd/servers/192.0.2.1/apps/1/resources` – programos matavimai.
- `/users/foisd/servers/192.0.2.1/apps/1/resources/42` – konkretus matavimas.
- `/dashboard` – administratoriaus suvestinė.

Tai pavyzdžiai: vardai, IP ir ID priklauso nuo realių DB įrašų. `router.js` ir `app.js` valdo History API, puslapio atkūrimą, filtrų URL ir pirmyn/atgal navigaciją. Atidarius saugomą URL be galiojančios sesijos, pirma rodoma prisijungimo forma. Sėkmingai prisijungus atveriamas prašytas objektas (jei leidžia backend teisės). Kūrimo ir redagavimo modaliniai langai lieka esamame puslapyje.

API užklausos ir toliau siunčiamos su `/api` prefiksu, pvz. `GET /api/users/foisd/servers`; Flask viduje maršrutas nepasikeitė. Atnaujinti tiek `dev_proxy.py`, tiek `deploy/nginx.conf`, kad tiesioginiai frontendo adresai ir F5 grąžintų `index.html`. Jei projektas jau publikuotas, atnaujink ir Nginx konfigūraciją, tada `sudo nginx -t && sudo systemctl reload nginx`.

### Duomenų bazė

Pateiktas tik tavo `app3.py`, todėl ankstesnė DB neįtraukta. Pirmą kartą paleidžiant automatiškai sukuriama tuščia `backend/database.db`. Jei nori naudoti senus duomenis, **prieš pirmą paleidimą** nukopijuok sustabdytos senos programos `database.db` (arba jos `database.sql`, kaip palaikoma originaliame kode) į `backend/`. Jei nauja DB jau sukurta, prieš pakeisdamas ją išsaugok atsarginę kopiją. Nenaudok senų JWT žetonų; L3 turi atskirą raktą.

Paprastą paskyrą susikurk naršyklėje per „Registruotis“. Administratorius kuriamas terminale, ne viešai:

```bash
./create-admin.sh
```

Pavyzdys: užregistruok naudotoją, prisijunk, pridėk serverį `192.168.1.10`, jo programą `nginx` su versija `1.26`, tada CPU matavimą `42.5`. Galima redaguoti, trinti ir filtruoti. Matavimai įvedami rankiniu būdu; agentas ir automatinis CPU nuskaitymas nėra šio L3 dalis. Trynimui gali reikėti pirmiau pašalinti susietus resursus ir programas (originali DB turi išorinius raktus).

## 2. Publikavimas nuosavame Debian serveryje

Visa sistema veikia vienu viešu HTTPS adresu: `/` pateikia frontendą, `/api/` nukreipia į atskirą backend procesą. Tai yra dvi atskirai talpinamos dalys, nors jų viešas domenas tas pats. Nginx ir Gunicorn klauso tik loopback adresu. Nginx persiunčia JSON užklausas, todėl CORS nereikalingas.

### 2.1. Įdiegimas

Perkelk išarchyvuotą projektą į savo serverį (pvz. `scp -r ServerMonitoring_L3 vartotojas@SERVERIO_IP:~/`). Tada serverio terminale:

```bash
sudo apt update
sudo apt install python3 python3-venv nginx
sudo useradd --system --no-create-home --shell /usr/sbin/nologin monitoring
sudo mkdir -p /opt/server-monitoring
sudo cp -r ~/ServerMonitoring_L3/backend ~/ServerMonitoring_L3/frontend /opt/server-monitoring/
sudo chown -R root:root /opt/server-monitoring
sudo chmod -R a+rX /opt/server-monitoring/frontend
sudo chown -R monitoring:monitoring /opt/server-monitoring/backend
sudo chmod 700 /opt/server-monitoring/backend
sudo python3 -m venv /opt/server-monitoring/.venv
sudo /opt/server-monitoring/.venv/bin/pip install -r /opt/server-monitoring/backend/requirements.txt
```

Jei naudotojas `monitoring` jau egzistuoja, `useradd` komandos nekartok. Prieš kopijuodamas seną DB sustabdyk seną procesą; duomenų bazės ir JWT rakto niekada nedėk į frontendą ar viešą Git saugyklą. Jei kopijuoji jau išbandytą L3 katalogą su DB, serveryje ji taip pat bus nukopijuota — patikrink, ar ten tik norimi duomenys. Viešam diegimui rekomenduojama švari DB.

```bash
sudo install -m 644 ~/ServerMonitoring_L3/deploy/server-monitoring.service /etc/systemd/system/server-monitoring.service
sudo systemctl daemon-reload
sudo systemctl enable --now server-monitoring
sudo install -m 644 ~/ServerMonitoring_L3/deploy/nginx.conf /etc/nginx/sites-available/server-monitoring
sudo ln -s /etc/nginx/sites-available/server-monitoring /etc/nginx/sites-enabled/server-monitoring
sudo nginx -t
sudo systemctl reload nginx
```

Nginx konfigūracija prideda naują virtualų serverį, nepakeičia kitų svetainių. Jei 8080 ar 5000 jau naudojamas, suderink portus `deploy/nginx.conf`, systemd konfigūracijoje ir tunelyje. Patikrink **dar prieš viešindamas**:

```bash
curl http://127.0.0.1:8080/api/
curl -I http://127.0.0.1:8080/
sudo systemctl status server-monitoring
sudo journalctl -u server-monitoring -n 50 --no-pager
```

Administratoriaus kūrimas produkcijoje (jei dar nesukurtas):

```bash
cd /opt/server-monitoring/backend
sudo -u monitoring /opt/server-monitoring/.venv/bin/python -m flask --app app3 create-admin
```

### 2.2. Viešas HTTPS (Cloudflare Tunnel)

Naudok Cloudflare Tunnel, jei neturi viešo IP ar negali atidaryti maršrutizatoriaus portų. Nuolatiniam adresui reikalingas Cloudflare valdomas domenas. Cloudflare valdymo skydelyje sukurk named tunnel, pasirink Debian/Linux instrukcijas, įdiek `cloudflared` ir paleisk jų pateiktą tunelio tarnybos diegimo komandą. Public hostname (published application) nustatyk, pvz., `monitoring.tavo-domenas.lt` → HTTP `127.0.0.1:8080`. Tikrasis domenas priklauso nuo tavo pasirinkimo. Cloudflare HTTPS adreso pavyzdžiai:

- `https://monitoring.tavo-domenas.lt/` — frontend.
- `https://monitoring.tavo-domenas.lt/api/` — JSON backend.
- `https://monitoring.tavo-domenas.lt/api/docs` — Swagger.

Laikinai demonstracijai, jei `cloudflared` jau įdiegtas: `cloudflared tunnel --url http://127.0.0.1:8080`. Sugeneruotas `trycloudflare.com` adresas laikinas, netinka nuolatiniam publikavimui. Arba naudok savo domeną, viešą IP, Nginx HTTPS ir TLS sertifikatą, bet šiame pakete paruoštas tunelio variantas. Nereikia atverti Flask porto 5000. Dokumentacija: https://developers.cloudflare.com/cloudflare-one/networks/connectors/cloudflare-tunnel/ .

### 2.3. Saugumas ir priežiūra

- Flask development serveris skirtas tik lokaliam bandymui. Viešai — Gunicorn ir Nginx; HTTPS privalomas.
- Žetonų pora laikoma JavaScript atmintyje ir ilgalaikiame `server_monitoring_session` slapuke (ne `localStorage`). Prisijungimas atkuriamas perkrovus puslapį, uždarius kortelę ar naršyklę, jei slapukas išliko ir Refresh žetonas dar galioja. Slapuko galiojimas siejamas su JWT `exp` (iki 7 dienų nuo žetonų poros išdavimo); sėkmingas refresh rotuoja porą ir pratęsia galiojimą pagal backend taisykles. Logout išvalo slapuką. Slapukas turi `SameSite=Strict`, `Path=/`, o HTTPS svetainėje ir `Secure`. Frontend-only slapukas negali būti `HttpOnly`, todėl žetonai prieinami JavaScript; produkcijoje rekomenduojamas backend nustatomas `HttpOnly` slapukas su CSRF apsauga. Viešam diegimui būtinas HTTPS.
- Registracija visada suteikia `user` rolę. Admin rolę suteik terminale arba esamas admin. Backend tikrina teises nepriklausomai nuo UI.
- DOM tekstas atvaizduojamas per `textContent`, ne per `innerHTML`. Nginx frontend nustatyta CSP; API atsakymai necache'inami. Google Fonts reikalingas interneto ryšys, neprisijungus naudojamas sisteminis šriftas. Swagger iš CDN veikia esant internetui.
- Nginx prisijungimo / registracijos / refresh užklausoms riboja dažnį. Tunelio atveju IP riba gali būti bendra visiems klientams; jei reikia individualaus ribojimo, sukonfigūruok patikimų proxy real-IP taisykles ir Cloudflare apsaugą. Viešam platesniam naudojimui papildomai reikalingi auditas, atnaujinimai, stiprūs slaptažodžiai, periodinės atsarginės kopijos ir stebėjimas.
- DB ir JWT raktas saugomi `backend/`, už statinių failų šaknies. Atsarginę DB kopiją daryk sustabdęs servisą arba naudodamas SQLite backup API. Niekada neviešink `.jwt-secret`.

## 3. L3 vertinimo kriterijai (Kriterijai.pdf, 6–8 p.)

| Balai | Reikalavimas | Realizacija |
|---:|---|---|
| 2 | REST API, CRUD 3 objektams, registracija, login, refresh, bent 4 skirtingi įvedimo elementai, JSON | Serveriai, apps, resources ir papildomai users. GET/POST/PUT/PATCH/DELETE, admin dashboard, logout, logout-all. Teksto, select, number/spinner, datetime-local, radio, email, password laukai. `frontend/api.js`, `frontend/app.js`. |
| 2 | Responsive paveikslėlis, SVG ikonėlės meniu, header/footer, modaliniai langai | `index.html`, `assets/monitoring.svg`, `assets/icons.svg`, `<dialog>`. |
| 1 | Animacijos | `style.css`: spinner `@keyframes spin`, hover `transition`. |
| 2 | Vientisa CSS stilistika, nestandartinis šriftas, grįžtamasis ryšys be alert | CSS kintamieji, Manrope, inline formų klaidos, pranešimai. |
| 1 | Responsive layout, breakpoint, hamburger | `@media (max-width:768px)`, CSS Grid, meniu mygtukas. |
| 2 | Frontend ir backend publikavimas | Nginx + Gunicorn + tunelis; šie balai pasiekiami tik realiai įdiegus ir pademonstravus. |

Papildomai: `docs/wireframes.html` (3 maketai), `docs/deployment.svg` (numatoma diegimo schema), ši README. Gynimui: Vanilla JS pasirinkta dėl nedidelės apimties ir paprastumo; React/Vue alternatyvos turi komponentus ir būsenos valdymo mechanizmus. Jei dėstytojas reikalauja būtent karkaso, patikslink — PDF atskiro balo už karkasą nėra, tačiau gynimo klausimai jį mini. Ataskaitai dar reikia tikrų galutinio diegimo ekranvaizdžių ir tavo ataskaitos pagal universiteto šabloną.

## 4. API pavyzdžiai

```bash
curl -X POST http://127.0.0.1:8080/api/register \
  -H 'Content-Type: application/json' \
  -d '{"username":"demo","name":"Demo","surname":"User","mail":"demo@example.test","password":"Demo-password-123"}'
curl -X POST http://127.0.0.1:8080/api/login \
  -H 'Content-Type: application/json' -d '{"username":"demo","password":"Demo-password-123"}'
# Nukopijuok access_token iš atsakymo (nekelk į Git).
read -rs ACCESS; echo
curl http://127.0.0.1:8080/api/users/demo/servers -H "Authorization: Bearer $ACCESS"
curl -X POST http://127.0.0.1:8080/api/users/demo/servers \
  -H "Authorization: Bearer $ACCESS" -H 'Content-Type: application/json' -d '{"ip":"192.0.2.1"}'
unset ACCESS
```

GET sąrašas grąžina `data`, `pagination` ir `_links`; sėkmingas POST — 201, DELETE — 204, netinkamas JWT — 401, nepakanka teisių — 403, DB konfliktas — 409. Pilna OpenAPI specifikacija: `/api/openapi.json`.

## 5. Testavimas

Maršrutų ir slapukų testai (reikalingas Node.js tik testavimui): `node tests/routes.js` ir `node tests/session_api.js`.

```bash
.venv/bin/python -m unittest discover -s tests -v
```

Papildomas UI testas su imituotu API (pasirinktinai): `.venv/bin/pip install playwright`, `.venv/bin/python -m playwright install chromium`, `.venv/bin/python tests/smoke_ui.py`. Tai nėra tikro Flask integracijos testas.

Backend testai naudoja atskirą laikiną DB ir nekeičia tavo duomenų. Rankinis testavimo scenarijus: registracija → login → serverio CRUD → programos CRUD → matavimo CRUD → filtrai/puslapiavimas → refresh → logout → admin ir user rolės → mobilus 390 px ekranas. Testuojant atskirai ištrinti objektus nuo žemiausio hierarchijos lygio. Per naršyklės Network skiltį galima matyti visus HTTP metodus ir JSON atsakymus.

## 6. Kas pakeista tavo backend kopijoje

Originalus įkeltas failas neliečiamas. L3 kopijoje pridėtas JWT rakto inicializavimas paleidimo metu, 64 KiB užklausos limitas, `API_BASE` nustatymas Swagger dokumentacijai, santykinis Swagger specifikacijos kelias, ir saugus naujų naudotojo vardų formatas (ASCII raidės, skaičiai, `.`, `_`, `-`; ne `.` ar `..`). Visi esami REST maršrutai ir duomenų modeliai išsaugoti. Nauja DB kuriama kaip originaliame projekte. Šio L3 tikslas nėra perrašyti LD2 autentifikaciją.

### Sąsajos pataisa

Programų lentelėje pirmiausia rodomas `name`, o `version` lieka atskiras laukas. Programos pavadinimas naudojamas detalėse ir resursų navigacijoje (URL išlaiko ID). API dokumentacijos nuorodos pašalintos iš naudotojo meniu ir poraštės; Swagger ir OpenAPI adresai lieka pasiekiami tiesiogiai.
