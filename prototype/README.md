# Gatehouse midpoint prototype

Gatehouse demonstrates room bookings and QR-based campus access. The phone app uses React Native with Expo. The administration website, project landing page, and laptop door simulator use React Native Web. All views share the Python Django API. PostgreSQL stores sample accounts, permissions, facilities, bookings, credentials, settings, and access decisions across restarts.

### Start the stack on Windows

Use Python 3.12+, Node.js 22.13+ and either Docker Compose or a running PostgreSQL 14+ instance. The steps below use the optional Compose database. Run them from the `prototype` directory.

**PowerShell window 1**

```powershell
$env:POSTGRES_PASSWORD = 'replace-with-your-own-local-demo-password'
docker compose up -d --wait db
py -3 -m venv .venv
& .\.venv\Scripts\python.exe -m pip install -r backend/requirements.txt
& .\.venv\Scripts\python.exe backend/manage.py migrate
& .\.venv\Scripts\python.exe backend/manage.py seed_demo
& .\.venv\Scripts\python.exe backend/manage.py runserver 127.0.0.1:8000
```

If you already have PostgreSQL, create a database owned by your demo role and skip the Docker command. Set `POSTGRES_DB`, `POSTGRES_USER`, `POSTGRES_PASSWORD`, `POSTGRES_HOST` and `POSTGRES_PORT` as needed. The default database and role names are both `gatehouse`.

**PowerShell window 2**

```powershell
cd frontend
corepack pnpm install --frozen-lockfile
corepack pnpm web
```

If the `corepack` command is unavailable, use a separately installed pnpm 11 and run `pnpm install --frozen-lockfile` and `pnpm web`. Open [http://localhost:8081/](http://localhost:8081/). Choose **Mobile app**, **Admin web**, or **Door simulator**. The API runs on port 8000 and the UI on port 8081.

### Run the Expo app on a phone

Connect the phone and laptop to the same trusted Wi-Fi. Replace the example IP address in these commands with the laptop's Wi-Fi IPv4 address.

1. In window 1, stop Django with `Ctrl+C`. Keep the PostgreSQL environment variables, then run:

   ```powershell
   $env:GATEHOUSE_HOSTS = 'localhost,127.0.0.1,192.168.1.50'
   & .\.venv\Scripts\python.exe backend/manage.py runserver 0.0.0.0:8000
   ```

2. In window 2, stop Expo, set the API address, and restart Expo in LAN mode:

   ```powershell
   $env:EXPO_PUBLIC_API_URL = 'http://192.168.1.50:8000'
   corepack pnpm start --lan
   ```

3. Open the project QR with a compatible Expo Go app. Use the native phone app to book Atlas Study Room and generate a pass. On the laptop, open [the browser door simulator](http://localhost:8081/#door) and scan it, or use **Use latest pass**. Expo Go compatibility depends on its supported SDK. If needed, use the browser mobile view for the same demo workflow.

To use a phone browser via the Expo LAN address, also add `http://192.168.1.50:8081` to the comma-separated `GATEHOUSE_WEB_ORIGINS` value when starting Django. Keep the browser camera scanner on laptop localhost or HTTPS.

The role picker, biometric outcomes, credential and door are demonstrations with sample records. The Django API is for local testing on a trusted network. The prototype does not implement production authentication, cryptographic access credentials or physical lock integration. GitHub Pages can host static files but does not run Django or PostgreSQL.

## Midpoint demo order

| View | Demonstrate | Expected result |
| --- | --- | --- |
| Mobile + admin | Sign out in **Profile**, submit a sample registration with an `@example.test` email, then review it in **Admin web → Registrations**. | Pending changes to Active or Rejected. An approved account can enter the sample app. |
| Admin | Grant the approved account **Campus Library** in **Accounts & access**. | The account can see its facility permission and book available Library rooms. |
| Mobile | Sign in as the approved sample account or use seeded Alex Morgan. Enable demo biometrics in **Profile** if needed. In **Rooms**, open the slots for **Atlas Study Room** and select **Reserve current demo slot**. | The mobile booking and admin reservation list show Confirmed. |
| Mobile + door | In **Pass**, select **Library East** and use **Verify & generate QR → Simulate success**. At the matching door, scan the QR or choose **Use latest pass → Simulate scan**. | A QR with a 30-second countdown is displayed. The door approves entry, unlocks for 5 seconds, and relocks. |
| Door + admin | Scan the same code again and switch to **Access activity → Replay**. | The second scan is denied and recorded as replay. |
| Mobile + door | Cancel the booking, generate a fresh Atlas pass, and scan. Then try an expired pass or select the timeout scenario. | Denial reasons appear on the door and in the relevant mobile history. The simulated timeout takes 3 seconds by default. |

For the quickest run, use the seeded Alex Morgan mobile session and start by reserving Atlas. Library North requires a facility permission and can be used without a booking. An entrance mismatch can be demonstrated by generating a pass for one entrance and pasting its value at another. To reset the demo, select **Reset sample data → Confirm reset of all sample data** in the admin console.

## What is ready to show

- Mobile sample account selection, registration status, facility permissions, device toggle, room availability and booking cancellation, simulated biometric outcomes, real QR rendering, expiry countdown, and per-account entry history with denial reasons.
- Admin sample session, application review, suspend and reactivate controls, grant and revoke permissions, entrance open and close control, booking list, activity filters, and configurable demo timing.
- Door camera decoding and manual scan flow, entrance-bound demo decisions, timeout and mismatched-response scenarios, single-use checks, temporary unlock and automatic relock, and access events shared with the other views.

Requirement references are the supplied Project Requirement Document, specifically §2.3 modules M1–M8, §2.4 user classes, and §6 demonstration setup. The Week 2 checklist informed the project landing page. The site uses an AI-generated campus entry concept image. The frontend uses qrcode-generator for QR encoding and jsQR for camera decoding.
