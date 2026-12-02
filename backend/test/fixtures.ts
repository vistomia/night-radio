import { AppDataSource } from "../src/database/data-source.js"
import Audio from "../src/database/entities/audio.js"
import User from "../src/database/entities/user.js"

export async function getUser() {
    const repo = AppDataSource.getRepository(User)
    const user = new User()
    user.login = "victorfarias"
    user.password = "12345678"
    user.email = "victorfarias@gmail.com"
    user.type = "common"

    return await repo.save(user)
}

export async function getAudio() {
    const repo = AppDataSource.getRepository(Audio)
    const audio = new Audio()
    audio.title = "Sample Audio"
    audio.path = "/path/to/audio.mp3"
    audio.duration_seconds = 120
    audio.type = "mp3"
    audio.from_url = "https://example.com/audio.mp3"
    audio.creator = "Carlos"
    audio.other_details = "Sample details"
    audio.message = "Sample message"
    audio.status = "active"

    return await repo.save(audio)
}

export async function initializeDatabase() {
    if (!AppDataSource.isInitialized) {
        await AppDataSource.initialize()
    }
}

export async function resetDatabase() {
    if (!AppDataSource.isInitialized) return
    const entities = AppDataSource.entityMetadatas
    await AppDataSource.query("PRAGMA foreign_keys = OFF")

    for (const entity of entities) {
        const repository = AppDataSource.getRepository(entity.name)
        await repository.clear()
    }

    await AppDataSource.query("PRAGMA foreign_keys = ON")
    await AppDataSource.query("DELETE FROM sqlite_sequence;")
}
