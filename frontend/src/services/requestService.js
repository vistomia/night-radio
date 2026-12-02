import api from "./api";
import audioService from "./audioService";
import userService from "./userService";

export const requestService = {
  async createRequest({ from_url, message = "" }) {
    return api.post("/audios", { from_url, message });
  },

  async getPendingRequests({ limit, skip } = {}) {
    const audios = await audioService.getAudios({ limit, skip });
    return audios.filter((audio) => audio.status === "pending");
  },

  async getUserRequests(userId) {
    return userService.getUserAudios(userId);
  },

  async validateRequest(audioId, { status, other_details }) {
    const payload = { status };
    if (other_details !== undefined) {
      payload.other_details = other_details;
    }
    return api.patch(`/audios/${audioId}`, payload);
  },

  async approveRequest(audioId, other_details) {
    return this.validateRequest(audioId, { status: "active", other_details });
  },

  async rejectRequest(audioId, other_details) {
    return this.validateRequest(audioId, { status: "rejected", other_details });
  },
};

export default requestService;
