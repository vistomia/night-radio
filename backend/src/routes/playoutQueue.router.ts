import { Router } from "express"
import {
    deletePlayoutQueueById,
    getPlayoutQueueById,
    getPlayoutQueues,
    patchPlayoutQueueById,
    postPlayoutQueue,
    putPlayoutQueueById,
    getCurrentPlayout,
    postRecorder,
} from "../controllers/playoutQueue.controller.js"
import { validateBody } from "../middleware/validate.js"
import {
    playoutQueueCreate,
    playoutQueueSchema,
    playoutQueueUpdate,
} from "../schemas/playoutQueue.schema.js"

const playoutQueueRouter = Router()

playoutQueueRouter.get("/current", getCurrentPlayout)
playoutQueueRouter.post("/recorder", postRecorder)

playoutQueueRouter.get("/", getPlayoutQueues)
playoutQueueRouter.get("/:id", getPlayoutQueueById)
playoutQueueRouter.post("/", validateBody(playoutQueueSchema), postPlayoutQueue)
playoutQueueRouter.put("/:id", validateBody(playoutQueueCreate), putPlayoutQueueById)
playoutQueueRouter.patch("/:id", validateBody(playoutQueueUpdate), patchPlayoutQueueById)
playoutQueueRouter.delete("/:id", deletePlayoutQueueById)

export default playoutQueueRouter
