# Deployment Guide: GitHub, Netlify & Supabase

This guide explains how to launch **ALPHA TREASURE 3D Fish Arcade** using **GitHub**, **Netlify**, and **Supabase**.

---

## 1. Push to GitHub

1. Use the **GitHub** button in the AI Studio chat or top bar to export or link this project to your GitHub repository.
2. Alternatively, clone/download your code and push with git:
   ```bash
   git init
   git add .
   git commit -m "Initial commit: ALPHA TREASURE 3D Fish Arcade"
   git branch -M main
   git remote add origin https://github.com/<your-username>/<your-repo-name>.git
   git push -u origin main
   ```

---

## 2. Set Up Supabase

1. Go to [Supabase](https://supabase.com) and create a new project.
2. Navigate to **SQL Editor** in your Supabase project dashboard.
3. Open the file `supabase/schema.sql` from this repository, copy its contents, paste them into the SQL Editor, and click **Run**.
   - This creates tables for `players`, `transactions` (Telebirr/CBE/Safaricom), `operators`, `room_config`, and `trophies` with preconfigured indexes and Row Level Security (RLS).
4. In your Supabase dashboard, go to **Project Settings > API**:
   - Copy **Project URL**
   - Copy **Project API Key (`anon` public)**
   - (Optional) Copy **`service_role`** key if using server-side direct operations.

---

## 3. Deploy Frontend on Netlify

1. Log into [Netlify](https://www.netlify.com/) and click **Add new site > Import an existing project**.
2. Select **GitHub** and authorize access to your repository.
3. The build settings will automatically be detected from `netlify.toml`:
   - **Build command**: `npm run build`
   - **Publish directory**: `dist`
4. In **Site Configuration > Environment Variables**, add:
   - `VITE_SUPABASE_URL`: `https://your-project-id.supabase.co`
   - `VITE_SUPABASE_ANON_KEY`: `<your-supabase-anon-key>`
5. Click **Deploy Site**.

---

## 4. Real-Time Multiplayer Backend (WebSockets)

ALPHA TREASURE features a real-time 3D multiplayer physics engine that requires a persistent Node.js process (`server.ts`) for WebSocket connections (`/ws`).

Because Netlify specializes in serverless static hosting without long-lived WebSockets, deploy the Node.js backend to a container host:

### Recommended Options:
- **AI Studio Cloud Run**: Click **Publish** in AI Studio to instantly host the full-stack game with persistent WebSockets on Google Cloud Run.
- **Render.com / Railway.app / Fly.io**:
  - Connect your GitHub repository as a Web Service.
  - Set **Build Command**: `npm install && npm run build`
  - Set **Start Command**: `node server.ts`
  - Set environment variables:
    - `PORT`: `3000`
    - `SUPABASE_URL`: `https://your-project-id.supabase.co`
    - `SUPABASE_ANON_KEY`: `<your-supabase-anon-key>`
    - `OPERATOR_PASSCODE`: `<your-secure-passcode>`
  - In `netlify.toml`, you can redirect `/api/*` and WebSocket traffic to your backend URL.
