# MarvelBase — the MCU on one shelf

A fan-made database of every Marvel Cinematic Universe film, built on **Node.js**, **Express**, **MongoDB** (Mongoose) and **EJS**, with a REST API and a motion-led front end.

Not affiliated with Marvel Studios or The Walt Disney Company.

![The shelf](docs/shelf.jpg)

![A film's page](docs/film-sheet.jpg)

---

## Features

- **The shelf** (`/`): every film as a boxed case on an endless 3D shelf, spines printed in their phase colour. Scroll, drag, use the arrow keys or the phase tabs; the active case turns to show its poster. Open it and a paper sheet grows out of the cover into the film's page, with the poster bleeding in like ink.
- **Film pages:** synopsis, cast, box office, budget, return on budget, fan rating, and one-click rating (1 to 5 stars). Edit or delete a film from here.
- **The index:** a searchable list of every film. Search runs on the server (title, director or cast).
- **Add a film** from the top bar; validation runs in the browser and again in the API.
- **The ledger** (`/stats`): an annual-report page of box office, budgets and ratings, with headlines computed from the data: profit film by film, takings per year with the running total, leaderboards, rating against box office, and each phase's spread.
- **Motion** with GSAP (a ticker-driven shelf, masked text swaps, ScrollTrigger reveals). `prefers-reduced-motion` turns it all off.

## Tech stack

| Layer | Tech |
|---|---|
| Server | Node.js, Express 4 |
| Database | MongoDB + Mongoose 8 |
| Views | EJS + partials |
| Front end | Vanilla JS, GSAP 3 (CDN), SVG charts (`public/js/charts.js`), Newsreader + Inter Tight |
| Tests | `node:test` + `mongodb-memory-server` (never touches your real database) |

## Getting started

```bash
npm install
cp .env.example .env     # then set MONGODB_URI to your cluster
npm run seed             # optional: loads the 36 films (replaces the movies collection)
npm run dev              # or: npm start
npm test                 # API tests on a throwaway in-memory MongoDB
```

Open [http://localhost:3000](http://localhost:3000).

`.env` holds your database credentials and is git-ignored; never commit it.

## API reference

Money fields (`budget`, `boxOffice`) are in **millions of US dollars**.

| Method | Endpoint | Description |
|---|---|---|
| `GET`    | `/`                    | The shelf |
| `GET`    | `/stats`               | The ledger |
| `GET`    | `/api/movies`          | List films in release order. `?search=` (text, not a regex) and `?phase=1..5` |
| `GET`    | `/api/movies/:id`      | One film (counts a page view) |
| `POST`   | `/api/movies`          | Create a film |
| `PUT`    | `/api/movies/:id`      | Update a film |
| `POST`   | `/api/movies/:id/rate` | Add a rating, a whole number from 1 to 5 |
| `DELETE` | `/api/movies/:id`      | Delete a film |
| `GET`    | `/api/stats`           | Totals, counts and leaderboards |

`views` and `ratings` cannot be set through create or update. Invalid input returns `400`, an unknown id `404`; error bodies never include server internals.

```bash
curl -X POST http://localhost:3000/api/movies \
  -H "Content-Type: application/json" \
  -d '{ "title": "Iron Man", "year": 2008, "phase": 1, "mcuOrder": 1,
        "director": "Jon Favreau", "budget": 140, "boxOffice": 585 }'
```

## Project structure

```
marvel-nosql/
├── controllers/   request handlers
├── models/        Mongoose schema (Movie, with averageRating and roi virtuals)
├── routes/        Express routes
├── views/         EJS pages and partials
├── public/        site.css, shelf.css, ledger.css · app.js, shelf.js, stats.js, charts.js
├── test/          API tests
├── seed.js        loads the 36 films
└── server.js      app entry (exports the app for tests)
```

## License

MIT.
