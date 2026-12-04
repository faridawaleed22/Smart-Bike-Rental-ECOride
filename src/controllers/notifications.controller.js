const notificationsService = require("../services/notifications.service");

async function list(req, res, next) {
  try {
    const notifications = await notificationsService.listForRider(req.user.id);

    res.json({
      success: true,
      data: notifications,
    });
  } catch (error) {
    next(error);
  }
}

async function getOne(req, res, next) {
  try {
    const notification = await notificationsService.getForRider(
      req.params.id,
      req.user.id
    );

    res.json({
      success: true,
      data: notification,
    });
  } catch (error) {
    next(error);
  }
}

module.exports = { list, getOne };