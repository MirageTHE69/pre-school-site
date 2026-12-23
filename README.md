# Little Millennium Preschool · Saiyed Vasna

Website for Little Millennium Preschool, Vasna–Bhayli, Vadodara.

- `website/` contains the public pages and school dashboard.
- `website-design/` contains the original design source files.
- [Platform walkthrough](docs/Little-Millennium-Platform-Walkthrough.pdf) covers the public website, the administrator dashboard and two example staff accounts.
- [Admin walkthrough](Little-Millennium-Admin-Walkthrough.pdf) covers running the project, every dashboard section, the portrait A4 invoice and the end-to-end test results (December 2026).

## Run the website and dashboard

Install Node.js 20 or later. From the project directory, set a private administrator password of 12–128 characters before the first launch. In PowerShell:

    $env:SCHOOL_ADMIN_PASSWORD = '<private administrator password>'
    node server.mjs

Open http://127.0.0.1:3000/ for the public website and http://127.0.0.1:3000/admin/ for the dashboard. Sign in as `admin` using the password you supplied. The initial password is used only to create the first account. Later starts use the password stored by the server.

Open **Login accounts** to create an office or manager sign-in. Set **No access**, **View only**, or **View and edit** for each section. Student editing needs at least View access to both fee tables. Invoice editing needs at least View access to Students and both fee tables. Settings, backup and login account management are administrator-only.

Open **Corporates** to register corporate partners that pay for their employees' children. Link a child to a corporate in **Students → Edit** (Corporate partner, optional per-child monthly fee). **New bill** creates one monthly corporate invoice listing all of that corporate's children, numbered separately from student invoices (set the next number under **Corporate bill numbering**). Set the director's name in **Settings** so it prints on corporate bills. Corporate editing needs at least View access to Students and Day care fees. Saving changes to an account ends that account's existing sessions. To reset a staff password or disable access, use **Edit access**.

## Host and migrate

Deploy `server.mjs` together with `website/` to a Node-capable host. The existing static publish target serves the public site only. Serve the dashboard and its API from the same HTTPS origin, set `NODE_ENV=production` for secure session cookies, and configure `HOST` and `PORT` for the host. Run one service instance with `SCHOOL_DATA_FILE` pointing to a private, durable file location outside `website/`. Back up this file securely to preserve both school records and login accounts. The dashboard's JSON export contains school records only.

To migrate an older browser-only installation, first export a JSON backup under **Settings** in the old dashboard. Sign in to the new dashboard as the administrator and use **Settings → Restore backup**. The earlier PIN is replaced by the new administrator sign-in. Staff accounts are created in **Login accounts** after migration.

Before going live, set the WhatsApp number in `website/js/main.js` (`WHATSAPP_NUMBER`).

The public pages serve centre photos directly from ImageKit. The gallery uses public delivery URLs under `LMVB_DD-20261209T093659Z-1-001/LMVB_DD`.

Run `node --test` to check the account and permission API against an isolated temporary data store.
