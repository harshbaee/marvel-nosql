require('dotenv').config();
const express        = require('express');
const mongoose       = require('mongoose');
const methodOverride = require('method-override');
const path           = require('path');
const movieRoutes    = require('./routes/movieRoutes');

const app  = express();
const PORT = process.env.PORT || 3000;

app.set('view engine', 'ejs');
app.set('views', path.join(__dirname, 'views'));

app.use(express.json());
app.use(express.urlencoded({ extended: true }));
app.use(methodOverride('_method'));
app.use(express.static(path.join(__dirname, 'public')));

app.use('/', movieRoutes);

app.use((req, res, next) => next({ status: 404 }));
app.use((err, req, res, next) => {
  // A bad id is a missing movie; a bad field value is a client error.
  const status = err.status
    || (err.name === 'CastError' && err.path === '_id' ? 404 : null)
    || (['ValidationError', 'CastError'].includes(err.name) ? 400 : 500);
  if (status === 500) console.error(err);

  const error = status === 404 ? 'Not found' : status === 400 ? 'Invalid request' : 'Server error';
  if (req.path.startsWith('/api/')) {
    const messages = err.errors ? Object.values(err.errors).map(e => e.message) : undefined;
    return res.status(status).json({ error, messages });
  }
  res.status(status).render('error', { title: String(status), status });
});

if (require.main === module) {
  mongoose.connect(process.env.MONGODB_URI)
    .then(() => {
      console.log('Connected to MongoDB');
      app.listen(PORT, () => console.log(`Server → http://localhost:${PORT}`));
    })
    .catch(err => { console.error('DB error:', err.message); process.exit(1); });
}

module.exports = app;
