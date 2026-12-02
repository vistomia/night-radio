import api from "./api";

export const playlistService = {
  async getPlaylists({ limit, skip } = {}) {
    const data = await api.get("/playlists", { params: { limit, skip } });
    return data?.playlists ?? [];
  },

  async getPlaylistById(id) {
    return api.get(`/playlists/${id}`);
  },

  async createPlaylist({ title, description = "", photo = null }) {
    return api.post("/playlists", {
      title: title.trim(),
      description: description.trim(),
      photo: photo && photo.trim() ? photo.trim() : null,
    });
  },

  async updatePlaylist(id, { title, description = "", photo = null }) {
    return api.put(`/playlists/${id}`, {
      title: title.trim(),
      description: description.trim(),
      photo: photo && photo.trim() ? photo.trim() : null,
    });
  },

  async patchPlaylist(id, payload) {
    return api.patch(`/playlists/${id}`, payload);
  },

  async deletePlaylist(id) {
    return api.delete(`/playlists/${id}`);
  },

  async linkAudio(playlistId, audioId) {
    return api.post(`/playlists/${playlistId}/audios`, {
      audio_id: Number(audioId),
    });
  },

  async unlinkAudio(playlistId, audioId) {
    return api.delete(`/playlists/${playlistId}/audios/${audioId}`);
  },
};

export default playlistService;
