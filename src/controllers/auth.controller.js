const authService = require('../services/auth.service');

async function register(req, res, next) {
  try {
    const rider = await authService.registerRider(req.body);
    return res.status(201).json({ rider });
  } catch (err) {
    if (err.status) {
      return res.status(err.status).json({ error: err.message });
    }
    return next(err);
  }
}

async function login(req, res, next) {
  try {
    const result = await authService.login(req.body);
    return res.status(200).json(result);
  } catch (err) {
    if (err.status) {
      return res.status(err.status).json({ error: err.message });
    }
    return next(err);
  }
}

module.exports = { register, login };