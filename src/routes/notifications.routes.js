const express = require("express");
const { authenticate, authorize } = require("../middleware/auth");
const controller = require("../controllers/notifications.controller");

const router = express.Router();

router.get("/", authenticate, authorize("rider"), controller.list);
router.get("/:id", authenticate, authorize("rider"), controller.getOne);

module.exports = router;