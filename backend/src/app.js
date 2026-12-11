require('dotenv').config();

const express = require('express');
const mongoose = require('mongoose');
const appRouter = require('./routes/app');
const edgeRouter = require('./routes/edge');

const app = express();

app.use(express.json());
app.use('/api', appRouter);
app.use('/v1/edge', edgeRouter);

app.use((err, req, res, next) => {
  if (process.env.NODE_ENV !== 'production') console.error(err);
  res.status(500).json({ detail: 'Internal server error' });
});

if (require.main === module) {
  const uri = process.env.MONGODB_URI;
  if (!uri) {
    console.error('MongoDB connection error: MONGODB_URI is required');
    process.exitCode = 1;
  } else {
    const hasDatabase = /^mongodb(?:\+srv)?:\/\/[^/?]+\/[^?]+/.test(uri);
    mongoose.connect(uri, hasDatabase ? {} : { dbName: 'surveillance' })
      .then(() => {
        console.log('MongoDB connected');
        app.listen(process.env.PORT || 3000, () => {
          console.log(`Server listening on port ${process.env.PORT || 3000}`);
        });
      })
      .catch((err) => {
        console.error('MongoDB connection error:', err.message);
        process.exitCode = 1;
      });
  }
}

module.exports = app;
