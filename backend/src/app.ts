import "dotenv/config"
import express from "express"
import cors from "cors"
import fs from "fs"
import userRouter from "./routes/users.router.js"
import playoutQueueRouter from "./routes/playoutQueue.router.js"
import playlistRouter from "./routes/playlist.router.js"
import audioRouter from "./routes/audio.router.js"
import { playerService } from "./services/player.service.js"

const app = express()

const route = express.Router()

const corsOrigin = process.env.CORS_ORIGIN
    ? process.env.CORS_ORIGIN.split(",").map((origin) => origin.trim())
    : true

app.use(cors({ origin: corsOrigin }))
app.use(express.json({ limit: "25mb" }))

fs.mkdirSync(playerService.streamDir, { recursive: true })
app.use(
    "/stream",
    express.static(playerService.streamDir, {
        setHeaders: (res, filePath) => {
            if (filePath.endsWith(".m3u8")) {
                res.setHeader("Content-Type", "application/vnd.apple.mpegurl")
                res.setHeader("Cache-Control", "no-cache, no-store, must-revalidate")
            } else if (filePath.endsWith(".ts")) {
                res.setHeader("Content-Type", "video/mp2t")
                res.setHeader("Cache-Control", "no-cache")
            }
        },
    }),
)

route.get("/", (req, res) => {
    res.json({ message: "opa mundo" })
})

app.use(route)
app.use("/users", userRouter)
app.use("/playlists", playlistRouter)
app.use("/playoutQueue", playoutQueueRouter)
app.use("/audios", audioRouter)

export default app
