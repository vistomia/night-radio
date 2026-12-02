import app from "./app.js"
import { AppDataSource } from "./database/data-source.js"
import { playerService } from "./services/player.service.js"
import PlayoutQueueService from "./services/playoutQueue.service.js"

const playoutQueueService = new PlayoutQueueService()

try {
    await AppDataSource.initialize()
    await playoutQueueService.resetStalePlaying()
} catch (e) {
    console.error("Failed to initialize database:", e)
    process.exit(1)
}

const port = Number(process.env.PORT) || 3000

const server = app.listen(port, () => {
    console.log(`ligou na porta ${port}!`)
})

const shutdown = async () => {
    await playerService.stop()
    server.close(() => process.exit(0))
}

process.on("SIGINT", shutdown)
process.on("SIGTERM", shutdown)
