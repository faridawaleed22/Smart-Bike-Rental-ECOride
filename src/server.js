require('dotenv').config();
const pool = require('./config/db');
const app = require('./app');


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
