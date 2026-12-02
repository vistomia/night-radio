import { AppDataSource } from "../database/data-source.js"
import type Audio from "../database/entities/audio.js"
import AudioPlaylist from "../database/entities/audioPlaylist.js"
import type Playlist from "../database/entities/playlist.js"
import audioRepository from "../repositories/audio.repository.js"
import playlistRepository from "../repositories/playlist.repository.js"
import { Repository } from "typeorm"

export default class PlaylistService {
    repository: Repository<Playlist> = playlistRepository

    async getAll(limit?: number, skip?: number) {
        const options: {
            take?: number
            skip?: number
            relations: { audioPlaylists: { audio: true } }
        } = {
            relations: { audioPlaylists: { audio: true } },
        }
        if (limit !== undefined) options.take = limit
        if (skip !== undefined) options.skip = skip
        return await this.repository.find(options)
    }

    async getById(id: number) {
        return await this.repository.findOne({
            where: { id: id },
            relations: {
                audioPlaylists: {
                    audio: true,
                },
            },
        })
    }

    async deleteById(id: number) {
        return await this.repository.delete({ id: id })
    }

    async post(playlist: Playlist) {
        return await this.repository.save(playlist)
    }

    async linkAudioToPlaylist(playlistId: number, audioId: number) {
        const playlist = await this.repository.findOne({
            where: { id: playlistId },
            relations: { audioPlaylists: true },
        })

        if (!playlist) {
            throw new Error("Playlist not found")
        }

        const audio = await audioRepository.findOneBy({ id: audioId })
        if (!audio) {
            throw new Error("Audio not found")
        }

        const maxPosition = playlist.audioPlaylists.reduce(
            (max, item) => Math.max(max, item.position),
            0,
        )

        playlist.audioPlaylists.push({
            audio: audio as Audio,
            position: maxPosition + 1,
        } as AudioPlaylist)

        await this.repository.save(playlist)

        return await this.getById(playlistId)
    }

    async unlinkAudioFromPlaylist(playlistId: number, audioId: number) {
        const playlist = await this.repository.findOne({
            where: { id: playlistId },
        })

        if (!playlist) {
            throw new Error("Playlist not found")
        }

        const audioPlaylistRepo = AppDataSource.getRepository(AudioPlaylist)
        const result = await audioPlaylistRepo.delete({
            playlist: { id: playlistId },
            audio: { id: audioId },
        })

        if (!result.affected) {
            throw new Error("Audio not in playlist")
        }

        return await this.getById(playlistId)
    }

    async patch(playlist: Playlist, newPlaylist: Partial<Playlist>) {
        this.repository.merge(playlist, newPlaylist)
        return await this.repository.save(playlist)
    }
}
