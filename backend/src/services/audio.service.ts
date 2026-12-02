import type Audio from "../database/entities/audio.js"
import audioRepository from "../repositories/audio.repository.js"
import { Repository } from "typeorm"
import YtdlpService from "./ytdlp.service.js"

const ytdlp = new YtdlpService()

export default class AudioService {
    repository: Repository<Audio> = audioRepository

    async getAll(limit?: number, skip?: number) {
        const options: {
            take?: number
            skip?: number
            relations: { user_requester: true; user_validator: true }
        } = {
            relations: { user_requester: true, user_validator: true },
        }
        if (limit !== undefined) options.take = limit
        if (skip !== undefined) options.skip = skip
        return await this.repository.find(options)
    }

    async getById(id: number) {
        return await this.repository.findOne({
            where: { id: id },
            relations: { user_requester: true, user_validator: true },
        })
    }

    async deleteById(id: number) {
        return await this.repository.delete({ id: id })
    }

    async post(audio: Audio) {
        const data = await ytdlp.getAudioFromYoutube(audio.from_url)

        audio.title = data.title
        audio.path = data.path
        audio.duration_seconds = data.duration
        audio.from_url = data.from_url
        audio.creator = data.channel
        audio.type = "mp3"
        audio.other_details = JSON.stringify({
            duration_string: data.duration_string,
            thumbnail: data.thumbnail,
        })

        return await this.repository.save(audio)
    }

    async patch(audio: Audio, newAudio: Partial<Audio>) {
        this.repository.merge(audio, newAudio)
        return await this.repository.save(audio)
    }
}
