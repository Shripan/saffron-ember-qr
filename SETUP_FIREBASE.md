# Firebase Setup Guide for TableQR

This app is pre-wired for **Firebase Cloud Firestore** + **Firebase Authentication** (zero build step, works straight from Firebase Hosting or any static host).

Until you connect a Firebase project, the app runs seamlessly in **Local Demo Mode** (`BroadcastChannel` + `localStorage`). Once connected, real customer phones can scan table QRs and send orders straight to your kitchen tablet in real time.

---

## Step 1: Create Your Firebase Project (2 minutes)

1. Go to [Firebase Console](https://console.firebase.google.com/) and click **Add project** (e.g., `saffron-ember-qr`).
2. Inside the project, go to **Build → Firestore Database → Create database**.
   - Choose a region closest to your restaurant (e.g., `asia-south1` for India).
   - Start in **Production mode**.
3. Go to **Build → Authentication → Get started**, then under **Sign-in method**, enable:
   - **Anonymous** *(lets diners scan & order with zero login screen)*
   - **Email/Password** *(for your Kitchen & Admin staff)*

## Step 2: Register a Web App & Copy Config

1. Click the gear icon ⚙️ **Project settings → General → Your apps → Web (`</>`)**.
2. Register app name `tableqr-web` (optionally check Firebase Hosting).
3. Copy the `firebaseConfig` object.
4. You can connect it in **either** way:
   - **Fastest (in-app):** Open `index.html`, click **Local Demo / Cloud Sync** in the top-right bar, paste the `firebaseConfig`, and click **Connect Firebase**.
   - **For production (all customer phones auto-connect):** Paste your keys into [js/firebase-config.js](js/firebase-config.js).

## Step 3: Publish Security Rules

In Firebase Console → **Firestore Database → Rules**, replace the contents with [firestore.rules](firestore.rules) and click **Publish**.

Also create the two composite indexes listed in [firestore.indexes.json](firestore.indexes.json) (Firestore will also print a direct 1-click link in the browser console the first time a diner queries orders/alerts).

## Step 4: Create Your First Admin Staff Account

1. Open the app → **Cloud Sync** → **Staff Login** → switch to **Create Account** and register your email & password (or create the user in Firebase Console → Authentication → Users).
2. Copy your **User UID** shown in the Cloud Sync modal (or in Firebase Console → Authentication → Users).
3. In Firebase Console → **Firestore Database → Data**, click **Start collection**:
   - Collection ID: `staff`
   - Document ID: `<YOUR_USER_UID>`
   - Fields:
     - `email` (string): your email
     - `role` (string): `admin` *(use `kitchen` for kitchen-only tablets)*
     - `displayName` (string): e.g. `Owner`
     - `createdAt` (timestamp): click *now* (or number e.g. `1735300000000`)
4. Refresh the app and sign in via **Cloud Sync → Staff Login**.
5. Click **Upload Demo Menu & Tables to Cloud** once to seed your initial restaurant config, 8 tables (with unique QR tokens), and 12 menu items!

## Step 5: Deploy Publicly (Optional CLI)

Once you install Node.js, deploy everything in one command:

```bash
npx -y firebase-tools@latest login
npx -y firebase-tools@latest use --add
npx -y firebase-tools@latest deploy
```

Your hosted URL (e.g. `https://saffron-ember-qr.web.app/`) will automatically be used as the **Target Base URL** inside every table's QR code — print the standees and put them on your tables!
