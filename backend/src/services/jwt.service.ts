import jwt from "jsonwebtoken"
import bcrypt from "bcrypt"
import UserService from "./user.service.js"

const userService = new UserService()

export default class TokenService {
    private getSecret(): string {
        const secret = process.env.SECRET
        if (!secret) {
            throw new Error("JWT SECRET is not configured")
        }
        return secret
    }

    async authenticateUser(email: string, password: string) {
        const user = await userService.getUserByEmailWithPassword(email)
        if (!user) return null

        const isPasswordValid = await bcrypt.compare(password, user.password)
        if (!isPasswordValid) return null

        const token = jwt.sign(
            { id: user.id, email: user.email, role: user.type ?? "common" },
            this.getSecret(),
            { expiresIn: "24h" },
        )

        return {
            token,
            user: {
                id: user.id,
                login: user.login,
                email: user.email,
                type: user.type ?? "common",
            },
        }
    }

    async getToken(email: string, password: string) {
        const auth = await this.authenticateUser(email, password)
        return auth?.token ?? null
    }

    async verifyToken(token: string) {
        try {
            const decoded = jwt.verify(token, this.getSecret())
            return decoded
        } catch {
            return null
        }
    }
}
