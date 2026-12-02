import express, { Router } from "express"
import {
    deletePlayoutQueueById,
    getPlayoutQueueById,
    getPlayoutQueues,
    patchPlayoutQueueById,
    postPlayoutQueue,
    putPlayoutQueueById,
    getCurrentPlayout,
    getPlayerStatus,
    playPlayout,
    pausePlayout,
    skipPlayout,
    postRecorder,
} from "../controllers/playoutQueue.controller.js"
import { authenticate, authorize } from "../middleware/auth.js"
import { validateBody } from "../middleware/validate.js"
import {
    playoutQueueCreate,
    playoutQueueSchema,
    playoutQueueUpdate,
} from "../schemas/playoutQueue.schema.js"

const playoutQueueRouter = Router()

const rawAudioParser = express.raw({
    type: ["audio/*", "application/octet-stream"],
    limit: "25mb",
})

playoutQueueRouter.get("/status", getPlayerStatus)
playoutQueueRouter.get("/current", getCurrentPlayout)
playoutQueueRouter.post("/play", authenticate, authorize("validator", "admin"), playPlayout)
playoutQueueRouter.post("/pause", authenticate, authorize("validator", "admin"), pausePlayout)
playoutQueueRouter.post("/skip", authenticate, authorize("validator", "admin"), skipPlayout)
playoutQueueRouter.post(
    "/recorder",
    authenticate,
    authorize("validator", "admin"),
    rawAudioParser,
    postRecorder,
)

playoutQueueRouter.get("/", getPlayoutQueues)
playoutQueueRouter.get("/:id", getPlayoutQueueById)
playoutQueueRouter.post(
    "/",
    authenticate,
    authorize("validator", "admin"),
    validateBody(playoutQueueSchema),
    postPlayoutQueue,
)
playoutQueueRouter.put(
    "/:id",
    authenticate,
    authorize("validator", "admin"),
    validateBody(playoutQueueCreate),
    putPlayoutQueueById,
)
playoutQueueRouter.patch(
    "/:id",
    authenticate,
    authorize("validator", "admin"),
    validateBody(playoutQueueUpdate),
    patchPlayoutQueueById,
)
playoutQueueRouter.delete(
    "/:id",
    authenticate,
    authorize("validator", "admin"),
    deletePlayoutQueueById,
)

export default playoutQueueRouter
