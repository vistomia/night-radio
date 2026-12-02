import type { Request, Response } from "express"
import User from "../database/entities/user.js"
import UserService from "../services/user.service.js"
import TokenService from "../services/jwt.service.js"
import { AppDataSource } from "../database/data-source.js"
import Audio from "../database/entities/audio.js"
import { userPublic } from "../schemas/user.schema.js"
import { parseId, parsePagination } from "../utils/http.js"

const userService = new UserService()
const tokenService = new TokenService()

function isUniqueConstraintError(error: unknown): boolean {
    if (!error || typeof error !== "object") return false
    const err = error as { code?: string; message?: string; driverError?: { code?: string } }
    const code = err.code ?? err.driverError?.code ?? ""
    const message = err.message ?? ""
    return code === "SQLITE_CONSTRAINT_UNIQUE" || message.includes("UNIQUE constraint failed")
}

export async function loginUser(req: Request, res: Response) {
    try {
        const auth = await tokenService.authenticateUser(req.body.email, req.body.password)
        if (!auth) {
            return res.status(401).json({ message: "Credenciais inválidas" })
        }

        return res.json({
            token: auth.token,
            user: userPublic.parse(auth.user),
        })
    } catch (e) {
        console.error(e)
        return res.status(500).json({ message: "Internal Server Error" })
    }
}

export async function getUsers(req: Request, res: Response) {
    try {
        const { limit, skip } = parsePagination(req.query)
        const users = await userService.getAll(limit, skip)

        const usersPublic = users.map((x) => userPublic.parse(x))
        return res.json({ users: usersPublic })
    } catch (e) {
        console.error(e)
        return res.status(500).json({ message: "Internal Server Error" })
    }
}

export async function getUserById(req: Request, res: Response) {
    try {
        const id = parseId(req.params.id)
        if (!id) return res.status(400).json({ message: "Invalid user ID" })

        const user = await userService.getById(id)

        if (user === null) return res.status(404).json({ message: "User not found" })

        return res.json(userPublic.parse(user))
    } catch (e) {
        console.error(e)
        return res.status(500).json({ message: "Internal Server Error" })
    }
}

export async function postUser(req: Request, res: Response) {
    try {
        const user = new User()
        user.login = req.body.login
        user.password = req.body.password
        user.email = req.body.email
        user.type = "common"

        const userDB = await userService.post(user)

        return res.status(201).json(userPublic.parse(userDB))
    } catch (e) {
        if (isUniqueConstraintError(e)) {
            return res.status(409).json({ message: "Email já cadastrado" })
        }
        console.error(e)
        return res.status(500).json({ message: "Internal Server Error" })
    }
}

export async function putUserById(req: Request, res: Response) {
    try {
        const id = parseId(req.params.id)
        if (!id) return res.status(400).json({ message: "Invalid user ID" })

        const authUser = res.locals.user as { id?: number; role?: string } | undefined
        if (!authUser || (authUser.id !== id && authUser.role !== "admin")) {
            return res.status(403).json({ message: "Permissão insuficiente" })
        }

        if (req.body.type !== undefined && authUser.role !== "admin") {
            return res.status(403).json({ message: "Permissão insuficiente" })
        }

        const user = await userService.getById(id)

        if (user === null) return res.status(404).json({ message: "User not found" })

        const updatedUser = await userService.patch(user, {
            login: req.body.login,
            password: req.body.password,
            email: req.body.email,
        })

        return res.json(userPublic.parse(updatedUser))
    } catch (e) {
        if (isUniqueConstraintError(e)) {
            return res.status(409).json({ message: "Email já cadastrado" })
        }
        console.error(e)
        return res.status(500).json({ message: "Internal Server Error" })
    }
}

export async function patchUserById(req: Request, res: Response) {
    try {
        const id = parseId(req.params.id)
        if (!id) return res.status(400).json({ message: "Invalid user ID" })

        const authUser = res.locals.user as { id?: number; role?: string } | undefined
        if (!authUser || (authUser.id !== id && authUser.role !== "admin")) {
            return res.status(403).json({ message: "Permissão insuficiente" })
        }

        if (req.body.type !== undefined && authUser.role !== "admin") {
            return res.status(403).json({ message: "Permissão insuficiente" })
        }

        const user = await userService.getById(id)

        if (user === null) return res.status(404).json({ message: "User not found" })

        const updatedUser = await userService.patch(user, req.body)

        return res.json(userPublic.parse(updatedUser))
    } catch (e) {
        if (isUniqueConstraintError(e)) {
            return res.status(409).json({ message: "Email já cadastrado" })
        }
        console.error(e)
        return res.status(500).json({ message: "Internal Server Error" })
    }
}

export async function deleteUserById(req: Request, res: Response) {
    try {
        const id = parseId(req.params.id)
        if (!id) return res.status(400).json({ message: "Invalid user ID" })

        const result = await userService.deleteById(id)

        if (result.affected === 0) return res.status(404).json({ message: "User not found" })

        return res.json({ message: "User deleted" })
    } catch (e) {
        console.error(e)
        return res.status(500).json({ message: "Internal Server Error" })
    }
}

export async function getUserAudios(req: Request, res: Response) {
    try {
        const id = parseId(req.params.id)
        if (!id) return res.status(400).json({ message: "Invalid user ID" })

        const audioRepo = AppDataSource.getRepository(Audio)
        const audios = await audioRepo.find({
            where: { user_requester: { id } },
            relations: { user_requester: true },
        })

        return res.json({ audios: audios })
    } catch (e) {
        console.error(e)
        return res.status(500).json({ message: "Internal Server Error" })
    }
}
