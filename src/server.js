require('dotenv').config();
const express = require('express');
const pool = require('./config/db');

const app = express();
app.use(express.json());

try {
  const routes = require('./routes');
  app.use('/api', routes);
} catch (err) {
  console.warn('Routes file not loaded yet:', err.message);
}

app.use((err, req, res, next) => {
  console.error(err);
  const status = err.status || err.statusCode || 500;
  res.status(status).json({
    success: false,
    message: err.message || 'Internal Server Error',
  });
});


const PORT = Number(process.env.PORT || 3000);

async function startServer() {
  try {
    await pool.query('SELECT 1');
    console.log('Connected to PostgreSQL successfully.');
  } catch (err) {
    console.error('Warning: Database connection check failed:', err.message);
  }

  app.listen(PORT, function () {
    console.log('Server running on http://localhost:' + PORT);
  });
}

startServer();