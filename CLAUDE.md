# FamilyDoc — CLAUDE.md

Family health companion app for managing patient records per user.

## Stack

- **Next.js 14** — App Router, `'use client'` for all interactive pages
- **Supabase** — Auth + Postgres database (RLS enabled)
- **Tailwind CSS v4** — `@import "tailwindcss"` in globals.css, no config file
- **Framer Motion** — Animations only (no bounce, use `easeOut`, 200–350ms)
- **React 18**

## Dev Commands

```bash
npm run dev      # start dev server (localhost:3000)
npm run build    # production build
npm run start    # start production server
```

## Project Structure

```
src/
  app/
    layout.js           # Root layout, body bg-slate-50 dark:bg-slate-950
    page.js             # Redirects / → /dashboard
    globals.css         # Tailwind v4 import + theme tokens
    login/page.js       # Auth guard: redirects to /dashboard if logged in
    signup/page.js      # Auth guard: redirects to /dashboard if logged in
    dashboard/page.js   # Protected: redirects to /login if not authed
  components/
    patient-card.js     # Single patient row card
    add-patient-modal.js # Modal to insert a new patient
  lib/
    supabase.js         # Supabase client + getSession/getCurrentUser helpers
    utils.js            # cn() for conditional class merging
```

## Auth Pattern

No middleware. Each protected page calls `supabase.auth.getUser()` in a `useEffect` and redirects to `/login` if no user. Auth pages redirect to `/dashboard` if a user is already present.

## Database

Table: `patients`

| Column | Type | Notes |
|--------|------|-------|
| id | uuid | PK |
| user_id | uuid | FK → auth.users, set on insert |
| name | text | required |
| relation | text | optional |
| avatar_url | text | optional |
| created_at | timestamptz | default now() |

RLS is enabled — queries do not need to filter by `user_id` manually.

## Design System

- **Accent**: `sky-500` / `sky-600` (primary), `teal-500` (gradient partner)
- **Backgrounds**: `slate-50` page, `white` / `slate-900` cards
- **Text**: `slate-900` headings, `slate-500` muted, `slate-400` placeholder
- **Borders**: `slate-200` light, `slate-800` dark
- **Radius**: `rounded-2xl` cards/modals, `rounded-xl` inputs/buttons
- **Shadows**: `shadow-sm` default, `shadow-md` on hover
- **Dark mode**: all components support `dark:` variants

## Component Conventions

- Use `cn()` from `@/lib/utils` for conditional classes
- All SVG icons inline — no icon library dependency
- `aria-hidden="true"` on decorative SVGs
- `aria-label` on icon-only buttons
- `htmlFor` + `id` on all form inputs
- Animations: `initial/animate/exit` via Framer Motion, `AnimatePresence` for mount/unmount
- No bounce (`type: 'spring'` avoided) — use `ease: 'easeOut'`
- Stagger list items: `delay: index * 0.06`

## UX States (required for every data-fetching component)

1. **Loading** — skeleton cards (`animate-pulse`) or spinner
2. **Error** — red banner with error message
3. **Empty** — illustrated empty state with CTA button
4. **Success** — animated toast (`bottom-24 sm:bottom-6`, auto-dismiss 3s)

## Responsive Rules

- Mobile-first single column, `max-w-2xl mx-auto` container
- Floating FAB on mobile (`sm:hidden fixed bottom-6 right-6`), inline button on desktop (`hidden sm:inline-flex`)
- Bottom padding `pb-28 sm:pb-10` on pages with FAB to prevent overlap
- Minimum touch target: 44×44px

---

## Session History

### Session 1 — 2026-04-14

**Built:** Patient management UI inside the dashboard.

**Changes:**
- `src/app/dashboard/page.js` — Full rewrite: patient list with skeleton loading, empty state, fetch error, success toast, mobile FAB, desktop inline button
- `src/components/patient-card.js` — Created: circular avatar (image or initial + deterministic gradient), name/relation, stagger animation
- `src/components/add-patient-modal.js` — Created: Supabase insert, name validation, ESC/backdrop close, spinner while submitting, AnimatePresence open/close

**Key decisions:**
- Auth guard via `useEffect` (no middleware), RLS handles per-user data filtering
- Toast auto-dismisses after 3s, positioned above mobile FAB (`bottom-24`)
- Gradients are deterministic from `name.charCodeAt(0)` so avatars are consistent across sessions

---

### Session 2 — 2026-04-14

**Built:** File upload UI with drag-drop + mobile camera scan.

**New dependencies:** `react-dropzone`

**Changes:**
- `src/components/patient-card.js` — Added `onSelect` / `isSelected` props: sky border ring + checkmark badge when selected, keyboard accessible (`Enter` key), `aria-pressed`
- `src/components/upload-box.js` — Created: react-dropzone (PDF/JPG/PNG, max 10 MB), 4 visual states (locked/idle/drag-active/file-selected), "Scan with Camera" button, file preview with type icon + size, remove button
- `src/components/camera-modal.js` — Created: full-screen camera via `navigator.mediaDevices.getUserMedia`, rear camera preferred (`facingMode: environment`), viewfinder corner guides, capture → freeze → retake/use flow, canvas `toBlob` → `File` output, 4 error states (denied/not found/in use/generic)
- `src/app/dashboard/page.js` — Added `selectedPatient` + `uploadFile` + `showCamera` state; patient cards now selectable; selected patient chip with avatar in upload section header; upload section hidden until patients exist

**Key decisions:**
- Selecting the same patient twice deselects them (toggle)
- Deselecting a patient also clears any staged upload file
- Camera output is a `File` object stored in the same `uploadFile` state as drag-drop — API integration only needs to read that one state
- Tailwind v4 canonical classes used: `bg-linear-to-br` (not `bg-gradient-to-br`), `max-w-25` (not `max-w-[100px]`)
