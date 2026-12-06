require('dotenv').config();

const app = require('./app');
const pool = require('./config/db');

const PORT = Number(process.env.PORT || 3000);

async function startServer() {
  try {
    await pool.query('SELECT 1');
    console.log('Connected to PostgreSQL successfully.');
  } catch (error) {
    console.error('Database connection failed:', error.message);
    process.exitCode = 1;
    await pool.end();
    return;
  }

  const server = app.listen(PORT, () => {
    console.log(`Server running on http://localhost:${PORT}`);
  });

  const shutdown = async signal => {
    console.log(`${signal} received; shutting down gracefully.`);
    server.close(async () => {
      await pool.end();
      process.exit(0);
    });
  };

  process.once('SIGINT', () => shutdown('SIGINT'));
  process.once('SIGTERM', () => shutdown('SIGTERM'));
}

startServer().catch(error => {
  console.error('Server startup failed:', error);
  process.exitCode = 1;
});
