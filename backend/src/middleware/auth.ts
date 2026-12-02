import type { Request, Response, NextFunction } from "express"
import TokenService from "../services/jwt.service.js"

const tokenService = new TokenService()

export const authenticate = async (req: Request, res: Response, next: NextFunction) => {
    const authHeader = req.headers.authorization
    const token = authHeader && authHeader.split(" ")[1]

    if (!token) {
        return res.status(401).json({ message: "Token não fornecido" })
    }

    const decoded = await tokenService.verifyToken(token)

    if (!decoded) {
        return res.status(403).json({ message: "Token inválido ou expirado" })
    }

    res.locals.user = decoded

    next()
}

export const authorize = (...roles: string[]) => {
    return (req: Request, res: Response, next: NextFunction) => {
        const role = res.locals.user?.role
        if (typeof role !== "string" || !roles.includes(role)) {
            return res.status(403).json({ message: "Permissão insuficiente" })
        }
        next()
    }
}
