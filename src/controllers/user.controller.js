const userService = require('../services/user.service');

async function getMe(req, res, next) {
  try {
    const profile = await userService.getProfile(req.user);
    return res.status(200).json({ user: profile });
  } catch (err) {
    if (err.status) {
      return res.status(err.status).json({ error: err.message });
    }
    return next(err);
  }
}

async function updateMe(req, res, next) {
  try {
    const updated = await userService.updateProfile(req.user, req.body);
    return res.status(200).json({ user: updated });
  } catch (err) {
    if (err.status) {
      return res.status(err.status).json({ error: err.message });
    }
    return next(err);
  }
}

async function getMyStats(req, res, next) {
  try {
    const stats = await userService.getMyStats(req.user);
    return res.status(200).json({ stats });
  } catch (err) {
    if (err.status) {
      return res.status(err.status).json({ error: err.message });
    }
    return next(err);
  }
}

module.exports = { getMe, updateMe, getMyStats };