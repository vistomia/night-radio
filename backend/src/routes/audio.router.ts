import { Router } from "express"
import {
    deleteAudioById,
    getAudioById,
    getAudios,
    patchAudioById,
    postAudio,
    putAudioById,
} from "../controllers/audio.controller.js"
import { authenticate, authorize } from "../middleware/auth.js"
import { validateBody } from "../middleware/validate.js"
import { audioCreate, audioPut, audioUpdatePartial } from "../schemas/audio.schema.js"

const audioRouter = Router()

audioRouter.get("/", getAudios)
audioRouter.get("/:id", getAudioById)
audioRouter.post("/", authenticate, validateBody(audioCreate), postAudio)
audioRouter.delete("/:id", authenticate, authorize("validator", "admin"), deleteAudioById)
audioRouter.put(
    "/:id",
    authenticate,
    authorize("validator", "admin"),
    validateBody(audioPut),
    putAudioById,
)
audioRouter.patch("/:id", authenticate, validateBody(audioUpdatePartial), patchAudioById)

export default audioRouter
