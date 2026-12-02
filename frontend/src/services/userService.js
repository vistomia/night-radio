import api from "./api";

export const userService = {
  async login({ email, password }) {
    return api.post("/users/login", {
      email: email.trim(),
      password,
    });
  },

  async getUsers({ limit, skip } = {}) {
    const data = await api.get("/users", { params: { limit, skip } });
    return data?.users ?? [];
  },

  async getUserById(id) {
    return api.get(`/users/${id}`);
  },

  async createUser({ login, email, password }) {
    return api.post("/users", {
      login: login.trim(),
      email: email.trim(),
      password,
    });
  },

  async updateUser(id, payload) {
    return api.put(`/users/${id}`, payload);
  },

  async patchUser(id, payload) {
    return api.patch(`/users/${id}`, payload);
  },

  async deleteUser(id) {
    return api.delete(`/users/${id}`);
  },

  async getUserAudios(id) {
    const data = await api.get(`/users/${id}/audios`);
    return data?.audios ?? [];
  },
};

export default userService;
