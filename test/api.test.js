// Runs the real app against a throwaway in-memory MongoDB; never touches Atlas.
const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const mongoose = require('mongoose');
const { MongoMemoryServer } = require('mongodb-memory-server');
const app = require('../server');
const Movie = require('../models/Movie');

let mongo, server, base;
const api = (path, opts = {}) => fetch(base + path, {
  ...opts,
  headers: { 'Content-Type': 'application/json' },
  body: opts.body && JSON.stringify(opts.body),
});
const ironMan = { title: 'Iron Man', year: 2008, phase: 1, mcuOrder: 1, director: 'Jon Favreau',
  budget: 140, boxOffice: 585, cast: ['Robert Downey Jr.'] };

before(async () => {
  mongo = await MongoMemoryServer.create();
  await mongoose.connect(mongo.getUri());
  server = app.listen(0);
  base = `http://127.0.0.1:${server.address().port}`;
});
after(async () => {
  server.close();
  await mongoose.disconnect();
  await mongo.stop();
});

test('create, read, update, rate, delete', async () => {
  let res = await api('/api/movies', { method: 'POST', body: { ...ironMan, views: 999, ratings: [5, 5] } });
  assert.equal(res.status, 201);
  const created = await res.json();
  assert.equal(created.views, 0, 'views cannot be forged');
  assert.deepEqual(created.ratings, [], 'ratings cannot be forged');
  assert.equal(created.roi, 318);

  res = await api(`/api/movies/${created._id}`);
  assert.equal((await res.json()).views, 1);

  res = await api(`/api/movies/${created._id}`, { method: 'PUT', body: { runtime: 126 } });
  assert.equal((await res.json()).runtime, 126);

  res = await api(`/api/movies/${created._id}/rate`, { method: 'POST', body: { rating: 4 } });
  assert.deepEqual(await res.json(), { averageRating: 4, totalRatings: 1 });

  res = await api(`/api/movies/${created._id}`, { method: 'DELETE' });
  assert.equal(res.status, 200);
  res = await api(`/api/movies/${created._id}`);
  assert.equal(res.status, 404);
});

test('search treats input as text, not a regex', async () => {
  await Movie.create([ironMan, { ...ironMan, title: 'Ant-Man (and the Wasp)', mcuOrder: 2 }]);
  let res = await api('/api/movies?search=' + encodeURIComponent('(and'));
  assert.deepEqual((await res.json()).map(m => m.title), ['Ant-Man (and the Wasp)']);
  res = await api('/api/movies?search=' + encodeURIComponent('.*'));
  assert.equal((await res.json()).length, 0);
  res = await api('/api/movies?phase=1');
  assert.equal((await res.json()).length, 2);
  await Movie.deleteMany({});
});

test('bad input gets 4xx, not 500', async () => {
  let res = await api('/api/movies/not-an-id');
  assert.equal(res.status, 404);
  res = await api('/api/movies', { method: 'POST', body: { title: 'No year' } });
  assert.equal(res.status, 400);
  assert.ok((await res.json()).messages.length > 0);
  const { _id } = await Movie.create(ironMan);
  for (const rating of [0, 6, 2.5, 'x']) {
    res = await api(`/api/movies/${_id}/rate`, { method: 'POST', body: { rating } });
    assert.equal(res.status, 400, `rating ${rating}`);
  }
  res = await api(`/api/movies/${_id}`, { method: 'PUT', body: { year: 'soon' } });
  assert.equal(res.status, 400);
  res = await fetch(base + '/api/movies', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{bad' });
  assert.equal(res.status, 400);
  await Movie.deleteMany({});
});

test('stats aggregates and pages render', async () => {
  await Movie.create([ironMan, { ...ironMan, title: 'Thor', mcuOrder: 4, budget: 150, boxOffice: 449, ratings: [3, 4] }]);
  const stats = await (await api('/api/stats')).json();
  assert.equal(stats.totalMovies, 2);
  assert.equal(stats.totalBoxOffice, 1034);
  assert.deepEqual(stats.phaseCounts, { 'Phase 1': 2 });
  assert.equal(stats.topRated[0].title, 'Thor');
  assert.equal(stats.highestGrossing[0].title, 'Iron Man');

  for (const [path, status] of [['/', 200], ['/stats', 200], ['/nope', 404]]) {
    const res = await fetch(base + path);
    assert.equal(res.status, status, path);
    assert.match(res.headers.get('content-type'), /html/);
  }
});
