import { Router } from "express"
import {
    deletePlaylistById,
    getPlaylistById,
    getPlaylists,
    linkAudioToPlaylist,
    patchPlaylistById,
    postPlaylist,
    putPlaylistById,
    unlinkAudioFromPlaylist,
} from "../controllers/playlist.controller.js"
import { authenticate, authorize } from "../middleware/auth.js"
import { validateBody } from "../middleware/validate.js"
import { playlistCreate, playlistLinkAudio, playlistUpdate } from "../schemas/playlist.schema.js"

const playlistRouter = Router()

playlistRouter.get("/", getPlaylists)
playlistRouter.post(
    "/:id/audios",
    authenticate,
    authorize("validator", "admin"),
    validateBody(playlistLinkAudio),
    linkAudioToPlaylist,
)
playlistRouter.delete(
    "/:id/audios/:audioId",
    authenticate,
    authorize("validator", "admin"),
    unlinkAudioFromPlaylist,
)
playlistRouter.get("/:id", getPlaylistById)
playlistRouter.post(
    "/",
    authenticate,
    authorize("validator", "admin"),
    validateBody(playlistCreate),
    postPlaylist,
)
playlistRouter.put(
    "/:id",
    authenticate,
    authorize("validator", "admin"),
    validateBody(playlistCreate),
    putPlaylistById,
)
playlistRouter.patch(
    "/:id",
    authenticate,
    authorize("validator", "admin"),
    validateBody(playlistUpdate),
    patchPlaylistById,
)
playlistRouter.delete("/:id", authenticate, authorize("validator", "admin"), deletePlaylistById)

export default playlistRouter
