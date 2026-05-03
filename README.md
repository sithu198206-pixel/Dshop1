# Diamond Shop Live Setup

This project now has a lightweight Python backend so the customer website and the private admin page can control the same shared orders.

## What It Adds

- Shared SQLite database for orders and store settings
- Receipt files stored on disk in `data/receipts/`
- Customer storefront with order placement and order tracking
- Separate private admin page backed by real server auth

## Files

- `server.py`: serves the website, private admin page, and the `/api/*` backend
- `site.js`: customer storefront logic
- `admin.js`: private admin page logic
- `backend/store.py`: shared SQLite and receipt logic
- `.env.example`: environment variables to copy into `.env`

## Setup

1. Install Python 3.11+.
2. Copy `.env.example` to `.env`.
3. Put your admin passcode in `.env`.
4. Start the website server:

```powershell
python server.py
```

5. Open `http://127.0.0.1:8000`.
6. Open the private admin page at `http://127.0.0.1:8000/admin.html`.

## Notes

- The website must be opened through `server.py`, not by double-clicking `index.html`.
- Orders are now shared across devices that use the same server/database.
- The customer tracking page no longer exposes receipt downloads publicly.
- The customer storefront does not show any admin order controls.
- Old browser-only orders from the previous localStorage version do not migrate automatically into the new SQLite database.
