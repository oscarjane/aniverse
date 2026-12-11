# AniVerse

A static anime discovery site that uses the AniList GraphQL API.

## Pages

- `index.html` - Trending, popular, upcoming, and airing anime
- `anime.html?id=21` - Anime details
- `rankings.html` - Anime rankings
- `community.html` - Device-local community posts
- `watchlist.html` - Saved anime and viewing progress
- `profile.html` - Device-local profile
- `admin-login.html` and `admin.html` - Supabase owner administration

## Run locally

```bash
python3 -m http.server 4173
```

Open `http://localhost:4173/`.

## Configuration

Set contact submissions to use `aniverse152@gmail.com` in `contact.html`.

The optional Supabase analytics and admin features use the project URL and
publishable keys already configured in `analytics.js` and the admin pages.
Supabase must contain the matching analytics function, `contact_messages`
table, and Row Level Security policies.

Use `supabase-setup.sql` in the Supabase SQL Editor to create the tables,
analytics function, and owner-only policies.

## Tests

```bash
npm test
```
