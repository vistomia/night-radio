import PlayoutQueue, { PlayoutQueueStatus } from "../database/entities/playoutQueue.js"
import playoutQueueRepository from "../repositories/playoutQueue.repository.js"
import { Repository } from "typeorm"
import AudioService from "./audio.service.js"

export default class PlayoutQueueService {
    repository: Repository<PlayoutQueue> = playoutQueueRepository
    audio_service: AudioService = new AudioService()

    async getAll(limit?: number, skip?: number) {
        const options: {
            take?: number
            skip?: number
            order: { position: "ASC"; id: "ASC" }
            relations: { audio: true }
        } = {
            order: { position: "ASC", id: "ASC" },
            relations: { audio: true },
        }
        if (limit !== undefined) options.take = limit
        if (skip !== undefined) options.skip = skip
        return await this.repository.find(options)
    }

    async getById(id: number) {
        return await this.repository.findOne({
            where: { id: id },
            relations: { audio: true },
        })
    }

    async deleteById(id: number) {
        return await this.repository.delete({ id: id })
    }

    async post(playoutQueue: PlayoutQueue) {
        const audio = await this.audio_service.getById(playoutQueue.audio.id)
        if (!audio) {
            throw new Error("Audio not found")
        }
        if (audio.status !== "active") {
            throw new Error("Audio not active")
        }

        playoutQueue.audio = audio
        const savedQueue = await this.repository.save(playoutQueue)

        return await this.repository.findOne({
            where: { id: savedQueue.id },
            relations: { audio: true },
        })
    }

    async patch(playoutQueue: PlayoutQueue, newPlayoutQueue: Partial<PlayoutQueue>) {
        if (newPlayoutQueue.audio?.id) {
            const audio = await this.audio_service.getById(newPlayoutQueue.audio.id)
            if (!audio) {
                throw new Error("Audio not found")
            }
            newPlayoutQueue = { ...newPlayoutQueue, audio }
        }

        this.repository.merge(playoutQueue, newPlayoutQueue)
        return await this.repository.save(playoutQueue)
    }

    async updateStatus(id: number, status: PlayoutQueueStatus) {
        await this.repository.update({ id }, { status })
        return await this.getById(id)
    }

    async resetStalePlaying() {
        await this.repository.update(
            { status: PlayoutQueueStatus.PLAYING },
            { status: PlayoutQueueStatus.NOT_PLAYED },
        )
    }

    async getCurrent() {
        return await this.repository.findOne({
            where: { status: PlayoutQueueStatus.PLAYING },
            order: { position: "ASC", id: "DESC" },
            relations: { audio: true },
        })
    }

    async getNext() {
        return await this.repository.findOne({
            where: { status: PlayoutQueueStatus.NOT_PLAYED },
            order: { position: "ASC", id: "ASC" },
            relations: { audio: true },
        })
    }
}
