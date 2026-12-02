import type { Request, Response } from "express"
import Playlist from "../database/entities/playlist.js"
import PlaylistService from "../services/playlist.service.js"
import { parseId, parsePagination } from "../utils/http.js"

const playlistService = new PlaylistService()

export async function getPlaylists(req: Request, res: Response) {
    try {
        const { limit, skip } = parsePagination(req.query)
        const playlists = await playlistService.getAll(limit, skip)

        return res.json({ playlists: playlists })
    } catch (e) {
        console.error(e)
        return res.status(500).json({ message: "Internal Server Error" })
    }
}

export async function getPlaylistById(req: Request, res: Response) {
    try {
        const id = parseId(req.params.id)
        if (!id) return res.status(400).json({ message: "Invalid playlist ID" })

        const playlist = await playlistService.getById(id)

        if (playlist === null) return res.status(404).json({ message: "Playlist not found" })

        return res.json(playlist)
    } catch (e) {
        console.error(e)
        return res.status(500).json({ message: "Internal Server Error" })
    }
}

export async function postPlaylist(req: Request, res: Response) {
    try {
        const playlist = new Playlist()

        playlist.title = req.body.title
        playlist.description = req.body.description
        playlist.photo = req.body.photo

        const playlistDB = await playlistService.post(playlist)

        return res.status(201).json(playlistDB)
    } catch (e) {
        console.error(e)
        return res.status(500).json({ message: "Internal Server Error" })
    }
}

export async function putPlaylistById(req: Request, res: Response) {
    try {
        const id = parseId(req.params.id)
        if (!id) return res.status(400).json({ message: "Invalid playlist ID" })

        const playlist = await playlistService.getById(id)

        if (playlist === null) return res.status(404).json({ message: "Playlist not found" })

        const updatedPlaylist = await playlistService.patch(playlist, {
            title: req.body.title,
            description: req.body.description,
            photo: req.body.photo,
        })

        return res.json(updatedPlaylist)
    } catch (e) {
        console.error(e)
        return res.status(500).json({ message: "Internal Server Error" })
    }
}

export async function patchPlaylistById(req: Request, res: Response) {
    try {
        const id = parseId(req.params.id)
        if (!id) return res.status(400).json({ message: "Invalid playlist ID" })

        const playlist = await playlistService.getById(id)

        if (playlist === null) return res.status(404).json({ message: "Playlist not found" })

        const updatedPlaylist = await playlistService.patch(playlist, req.body)

        return res.json(updatedPlaylist)
    } catch (e) {
        console.error(e)
        return res.status(500).json({ message: "Internal Server Error" })
    }
}

export async function deletePlaylistById(req: Request, res: Response) {
    try {
        const id = parseId(req.params.id)
        if (!id) return res.status(400).json({ message: "Invalid playlist ID" })

        const result = await playlistService.deleteById(id)

        if (result.affected === 0) return res.status(404).json({ message: "Playlist not found" })

        return res.json({ message: "Playlist deleted" })
    } catch (e) {
        console.error(e)
        return res.status(500).json({ message: "Internal Server Error" })
    }
}

export async function linkAudioToPlaylist(req: Request, res: Response) {
    try {
        const playlistId = parseId(req.params.id)
        const audioId = Number(req.body.audio_id)

        if (!playlistId || !Number.isInteger(audioId) || audioId <= 0) {
            return res.status(400).json({ message: "Invalid playlist ID or audio ID" })
        }

        const updatedPlaylist = await playlistService.linkAudioToPlaylist(playlistId, audioId)

        return res.json(updatedPlaylist)
    } catch (e: unknown) {
        const message = e instanceof Error ? e.message : ""
        if (message === "Playlist not found" || message === "Audio not found") {
            return res.status(404).json({ message })
        }
        console.error(e)
        return res.status(500).json({ message: "Internal Server Error" })
    }
}

export async function unlinkAudioFromPlaylist(req: Request, res: Response) {
    try {
        const playlistId = parseId(req.params.id)
        const audioId = parseId(req.params.audioId)

        if (!playlistId || !audioId) {
            return res.status(400).json({ message: "Invalid playlist ID or audio ID" })
        }

        const updatedPlaylist = await playlistService.unlinkAudioFromPlaylist(playlistId, audioId)

        return res.json(updatedPlaylist)
    } catch (e: unknown) {
        const message = e instanceof Error ? e.message : ""
        if (message === "Playlist not found" || message === "Audio not in playlist") {
            return res.status(404).json({ message })
        }
        console.error(e)
        return res.status(500).json({ message: "Internal Server Error" })
    }
}
