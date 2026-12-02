import api from "./api";

export const audioService = {
  async getAudios({ limit, skip } = {}) {
    const data = await api.get("/audios", { params: { limit, skip } });
    return data?.audios ?? [];
  },

  async getAudioById(id) {
    return api.get(`/audios/${id}`);
  },

  async createAudio({ from_url, message = "" }) {
    return api.post("/audios", { from_url, message });
  },

  async updateAudio(id, payload) {
    return api.put(`/audios/${id}`, payload);
  },

  async patchAudio(id, payload) {
    return api.patch(`/audios/${id}`, payload);
  },

  async deleteAudio(id) {
    return api.delete(`/audios/${id}`);
  },
};

export default audioService;
