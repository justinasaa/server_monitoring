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



Administratoriaus kūrimas produkcijoje :

```bash
cd /opt/server-monitoring/backend
sudo -u monitoring /opt/server-monitoring/.venv/bin/python -m flask --app app3 create-admin
```

### 2.2. Viešas HTTPS (Cloudflare Tunnel)

- `https://monitoring.tavo-domenas.lt/` — frontend.
- `https://monitoring.tavo-domenas.lt/api/` — JSON backend.
- `https://monitoring.tavo-domenas.lt/api/docs` — Swagger.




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


