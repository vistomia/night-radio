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

  async getPlayerStatus() {
    return api.get("/playoutQueue/status");
  },

  async play() {
    return api.post("/playoutQueue/play");
  },

  async pause() {
    return api.post("/playoutQueue/pause");
  },

  async skip() {
    return api.post("/playoutQueue/skip");
  },

  async addToQueue({ audio_id, position, duration_seconds }) {
    return api.post("/playoutQueue", {
      audio_id: Number(audio_id),
      position: Number(position),
      duration_seconds: Math.max(1, Number(duration_seconds) || 1),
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

  async sendUrgentAnnouncement(payload = {}) {
    if (typeof payload.audio_id === "number") {
      return api.post("/playoutQueue/recorder", {
        audio_id: payload.audio_id,
      });
    }

    if (typeof payload.audio_base64 === "string" && payload.audio_base64.trim()) {
      return api.post("/playoutQueue/recorder", {
        audio_base64: payload.audio_base64.trim(),
        format: payload.format || "webm",
        title: payload.title || "Aviso ao vivo",
        creator: payload.creator || "locutor",
        message: payload.message || "",
        duration_seconds: payload.duration_seconds,
      });
    }

    throw new Error("Selecione um áudio do catálogo ou grave uma locução para enviar.");
  },
};

export default queueService;
