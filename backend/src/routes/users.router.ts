import { Router } from "express"
import {
    deleteUserById,
    getUserById,
    getUsers,
    patchUserById,
    postUser,
    putUserById,
    getUserAudios,
    loginUser,
} from "../controllers/user.controller.js"
import { authenticate, authorize } from "../middleware/auth.js"
import { validateBody } from "../middleware/validate.js"
import { userCreate, userLogin, userPatch } from "../schemas/user.schema.js"

const userRouter = Router()

userRouter.post("/login", validateBody(userLogin), loginUser)
userRouter.get("/", getUsers)
userRouter.get("/:id", getUserById)
userRouter.post("/", validateBody(userCreate), postUser)
userRouter.delete("/:id", authenticate, authorize("admin"), deleteUserById)
userRouter.put("/:id", authenticate, validateBody(userCreate), putUserById)
userRouter.patch("/:id", authenticate, validateBody(userPatch), patchUserById)
userRouter.get("/:id/audios", getUserAudios)

export default userRouter
