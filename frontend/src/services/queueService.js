import api from "./api";

export const queueService = {
  async getQueue({ limit, skip } = {}) {
    const data = await api.get("/playoutQueue", { params: { limit, skip } });
    return data?.playoutQueue ?? [];
  },

  async getQueueItemById(id) {
    return api.get(`/playoutQueue/${id}`);
  },

  async getCurrentPlayout() {
    return api.get("/playoutQueue/current");
  },

  async addToQueue({ audio_id, position, duration_seconds }) {
    return api.post("/playoutQueue", {
      audio_id,
      position,
      duration_seconds,
    });
  },

  async updateQueueItem(id, payload) {
    return api.put(`/playoutQueue/${id}`, payload);
  },

  async patchQueueItem(id, payload) {
    return api.patch(`/playoutQueue/${id}`, payload);
  },

  async removeFromQueue(id) {
    return api.delete(`/playoutQueue/${id}`);
  },

  async sendUrgentAnnouncement({ duration_seconds = 30 } = {}) {
    return api.post("/playoutQueue/recorder", { duration_seconds });
  },
};

export default queueService;
