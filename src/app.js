const express = require("express");
const cors = require("cors");

const app = express();

// Middlewares
app.use(cors());
app.use(express.json());

// Routes
const routes = require("./routes");
app.use("/api", routes);

// Default route
app.get("/", (req, res) => {
  res.json({
    message: "Smart Bike Rental API is running",
  });
});

// Error handling (must be last)
const errorHandler = require("./middleware/errorHandler");
app.use(errorHandler);

module.exports = app;