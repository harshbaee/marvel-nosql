const Movie = require('../models/Movie');

// Clients may not forge counters; those only change via /rate and GET /:id.
const editable = ({ ratings, views, ...fields }) => fields;
const escapeRegex = s => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

// ── Pages ──────────────────────────────────────────────────────
exports.index = (req, res) => res.render('index', { title: 'MCU Collection' });
exports.statsPage = (req, res) => res.render('stats', { title: 'Statistics' });

// ── API: list (with search + filter) ──────────────────────────
exports.apiGetAll = async (req, res, next) => {
  try {
    const { search, phase } = req.query;
    const filter = {};
    if (typeof search === 'string' && search.trim()) {
      const rx = new RegExp(escapeRegex(search.trim()), 'i');
      filter.$or = [{ title: rx }, { director: rx }, { cast: rx }];
    }
    if (phase && phase !== 'all') filter.phase = Number(phase);
    const movies = await Movie.find(filter).sort({ mcuOrder: 1 });
    res.json(movies.map(m => m.toObject()));
  } catch (err) { next(err); }
};

// ── API: single (increments views) ────────────────────────────
exports.apiGetOne = async (req, res, next) => {
  try {
    const movie = await Movie.findByIdAndUpdate(req.params.id, { $inc: { views: 1 } }, { new: true });
    if (!movie) return next({ status: 404 });
    res.json(movie.toObject());
  } catch (err) { next(err); }
};

// ── API: create ────────────────────────────────────────────────
exports.apiCreate = async (req, res, next) => {
  try {
    const movie = await Movie.create(editable(req.body));
    res.status(201).json(movie.toObject());
  } catch (err) { next(err); }
};

// ── API: update ────────────────────────────────────────────────
exports.apiUpdate = async (req, res, next) => {
  try {
    const movie = await Movie.findByIdAndUpdate(req.params.id, editable(req.body), { new: true, runValidators: true });
    if (!movie) return next({ status: 404 });
    res.json(movie.toObject());
  } catch (err) { next(err); }
};

// ── API: rate ──────────────────────────────────────────────────
exports.apiRate = async (req, res, next) => {
  try {
    const rating = Number(req.body.rating);
    if (!Number.isInteger(rating) || rating < 1 || rating > 5)
      return res.status(400).json({ error: 'Rating must be a whole number from 1 to 5' });
    const movie = await Movie.findByIdAndUpdate(req.params.id, { $push: { ratings: rating } }, { new: true });
    if (!movie) return next({ status: 404 });
    res.json({ averageRating: movie.averageRating, totalRatings: movie.ratings.length });
  } catch (err) { next(err); }
};

// ── API: delete ────────────────────────────────────────────────
exports.apiDelete = async (req, res, next) => {
  try {
    const movie = await Movie.findByIdAndDelete(req.params.id);
    if (!movie) return next({ status: 404 });
    res.json({ message: `"${movie.title}" deleted` });
  } catch (err) { next(err); }
};

// ── API: full stats + leaderboards ────────────────────────────
exports.apiStats = async (req, res, next) => {
  try {
    const objs = (await Movie.find().sort({ mcuOrder: 1 })).map(m => m.toObject());

    const countBy = (key, val = () => 1) => objs.reduce((acc, m) => {
      acc[key(m)] = (acc[key(m)] || 0) + val(m);
      return acc;
    }, {});
    const top = (list, value) => list
      .sort((a, b) => value(b) - value(a))
      .slice(0, 10)
      .map(m => ({ title: m.title, value: value(m), year: m.year, posterUrl: m.posterUrl }));

    const rated = objs.filter(m => m.ratings.length > 0);
    const sum = (list, f) => list.reduce((s, m) => s + (f(m) || 0), 0);

    res.json({
      totalMovies:      objs.length,
      totalBoxOffice:   Math.round(sum(objs, m => m.boxOffice)),
      totalBudget:      Math.round(sum(objs, m => m.budget)),
      overallAvgRating: rated.length ? Math.round(sum(rated, m => m.averageRating) / rated.length * 10) / 10 : 0,
      phaseCounts:      countBy(m => `Phase ${m.phase}`),
      directorCounts:   countBy(m => m.director),
      phaseBoxOffice:   countBy(m => `Phase ${m.phase}`, m => m.boxOffice || 0),
      boxOfficeTimeline: objs.filter(m => m.boxOffice)
        .map(m => ({ title: m.title, year: m.year, boxOffice: m.boxOffice, budget: m.budget || 0 })),
      ratingsChart:     objs.map(m => ({ title: m.title, avg: m.averageRating, count: m.ratings.length })),
      topRated:         top([...rated], m => m.averageRating),
      mostViewed:       top([...objs], m => m.views),
      highestGrossing:  top(objs.filter(m => m.boxOffice), m => m.boxOffice),
      bestROI:          top(objs.filter(m => m.roi !== null), m => m.roi),
    });
  } catch (err) { next(err); }
};
